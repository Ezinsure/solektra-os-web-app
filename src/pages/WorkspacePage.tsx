import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Button, DataTable, Field, Modal, PageHeader, Panel } from "../components/ui";
import { apiRequest, ApiError } from "../services/api/client";
import { can, useSession } from "../services/auth/session";

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
}

interface StoredFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

interface ActivityEntry {
  id: string;
  message: string;
  actor: string;
  createdAt: string;
}

interface ModuleCatalog {
  note: string;
  sharedServices: string[];
  departments: { id: string; code: string; name: string; module: string | null }[];
}

export function WorkspacePage() {
  const { profile } = useSession();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [error, setError] = useState("");
  const search = useQuery({
    queryKey: ["search", query],
    enabled: query.trim().length >= 2,
    queryFn: () => apiRequest<SearchResult[]>(`/workspace/search?q=${encodeURIComponent(query.trim())}`),
  });
  const files = useQuery({
    queryKey: ["files"],
    enabled: can(profile, "files.manage"),
    queryFn: () => apiRequest<StoredFile[]>("/workspace/files"),
  });
  const activity = useQuery({
    queryKey: ["activity"],
    enabled: can(profile, "tasks.view"),
    queryFn: () => apiRequest<ActivityEntry[]>("/workspace/activity"),
  });
  const modules = useQuery({
    queryKey: ["modules"],
    enabled: can(profile, "departments.view"),
    queryFn: () => apiRequest<ModuleCatalog>("/workspace/modules"),
  });
  const preferences = useQuery({
    queryKey: ["notification-preferences"],
    enabled: can(profile, "notifications.view"),
    queryFn: () => apiRequest<{ inApp: boolean; email: boolean }>("/collaboration/notification-preferences"),
  });
  const savePreferences = useMutation({
    mutationFn: (body: { inApp: boolean; email: boolean }) =>
      apiRequest("/collaboration/notification-preferences", { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["notification-preferences"] }),
  });
  const upload = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const response = await apiRequest("/workspace/files", { method: "POST", body: new FormData(form) });
      return response;
    },
    onSuccess: async () => {
      setError("");
      setUploadOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["files"] });
    },
    onError: (caught) => setError(caught instanceof ApiError ? caught.message : "Could not store the file."),
  });

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Workspace"
        description="Search, files, notifications, and shared platform services."
        action={can(profile, "files.manage") ? <Button type="button" onClick={() => setUploadOpen(true)}>Upload file</Button> : null}
      />
      {error ? <p role="alert" className="text-[13px] text-danger-ink">{error}</p> : null}
      <Panel title="Search">
        <form
          className="flex items-end gap-3"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            setQuery(String(new FormData(event.currentTarget).get("q") ?? ""));
          }}
        >
          <Field label="Find work, meetings, or contributions" name="q" required />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
      </Panel>
      <DataTable
          rows={search.data?.data ?? []}
          rowKey={(result) => `${result.type}-${result.id}`}
          searchText={(result) => `${result.title} ${result.subtitle} ${result.type}`}
          empty={query.trim().length < 2 ? "Enter at least two characters." : "No matching records."}
          columns={[
            { key: "type", header: "Type", sortable: true, sortValue: (result) => result.type, render: (result) => result.type },
            { key: "title", header: "Title", sortable: true, sortValue: (result) => result.title, render: (result) => <span className="font-medium">{result.title}</span> },
            { key: "subtitle", header: "Reference", sortable: true, sortValue: (result) => result.subtitle, render: (result) => result.subtitle },
          ]}
        />
      {can(profile, "files.manage") ? (
        <DataTable
          rows={files.data?.data ?? []}
          rowKey={(file) => file.id}
          searchText={(file) => `${file.fileName} ${file.mimeType}`}
          empty="No files stored yet."
          columns={[
            { key: "name", header: "File", sortable: true, sortValue: (file) => file.fileName, render: (file) => <span className="font-medium">{file.fileName}</span> },
            { key: "type", header: "Type", sortable: true, sortValue: (file) => file.mimeType, render: (file) => file.mimeType },
            { key: "size", header: "Size", sortable: true, sortValue: (file) => file.sizeBytes, render: (file) => `${Math.ceil(file.sizeBytes / 1024)} KB` },
            { key: "download", header: "", render: (file) => <a className="text-primary" href={`/api/v1/workspace/files/${file.id}`}>Download</a> },
          ]}
        />
      ) : null}
      {preferences.data ? (
        <Panel title="Notification preferences">
          <form
            className="flex items-center gap-4 text-[14px]"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              savePreferences.mutate({ inApp: form.get("inApp") === "on", email: form.get("email") === "on" });
            }}
          >
            <label className="flex items-center gap-2">
              <input name="inApp" type="checkbox" defaultChecked={preferences.data.data.inApp} /> In app
            </label>
            <label className="flex items-center gap-2">
              <input name="email" type="checkbox" defaultChecked={preferences.data.data.email} /> Email outbox
            </label>
            <Button type="submit" variant="secondary">
              Save
            </Button>
          </form>
          <p className="mt-2 text-[13px] text-neutral">Email delivery is recorded in the mail outbox. No external mail service is configured.</p>
        </Panel>
      ) : null}
      {activity.data ? (
        <Panel title="Work activity">
          <p className="mb-3 text-[13px] text-neutral">This timeline records delivery changes. Security events stay in the audit log.</p>
          <ul className="divide-y divide-line">
            {activity.data.data.map((entry) => (
              <li key={entry.id} className="py-2 text-[14px]">
                {entry.actor}: {entry.message}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {modules.data ? (
        <Panel title="Platform services">
          <p className="text-[14px] text-neutral">{modules.data.data.note}</p>
          <ul className="mt-3 grid gap-1 text-[14px]">
            {modules.data.data.sharedServices.map((service) => (
              <li key={service}>{service}</li>
            ))}
          </ul>
          <ul className="mt-4 divide-y divide-line">
            {modules.data.data.departments.map((department) => (
              <li key={department.id} className="py-2 text-[14px]">
                {department.name} · {department.module ?? "No department workflow module yet"}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Modal error={error} open={uploadOpen} title="Upload a file" onClose={() => setUploadOpen(false)}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            upload.mutate(event.currentTarget);
          }}
        >
          <label className="grid gap-1.5 text-[13px]">
            <span className="font-medium">Department</span>
            <select name="departmentId" required className="rounded-control border border-line bg-surface px-3 py-2.5 text-[14px]">
              {profile?.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-[13px]">
            <span className="font-medium">File</span>
            <input name="file" type="file" required className="text-[14px]" />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={upload.isPending}>Upload</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
