import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const permissions = ["projects.view", "tasks.view", "tasks.update", "tasks.assign", "tasks.create", "notifications.view"];

const profile = {
  id: "u1",
  email: "lead@solektra.rw",
  firstName: "Amina",
  lastName: "Uwase",
  status: "ACTIVE",
  timezone: "Africa/Kigali",
  departments: [],
  teams: [],
  roles: [],
  grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
};

const person = { id: "u2", firstName: "Jean", lastName: "Habimana" };

const project = {
  id: "p1",
  key: "ENG",
  name: "Platform",
  status: "ACTIVE",
  priority: "HIGH",
  description: null,
  startDate: null,
  targetDate: null,
  department: { id: "d1", name: "Engineering", code: "ENG" },
  owner: { id: "u1", firstName: "Amina", lastName: "Uwase" },
  totalCount: 4,
  doneCount: 1,
  openCount: 3,
  blockedCount: 0,
  overdueCount: 1,
  byStatus: {},
  progress: 40,
  members: [],
  canUpdate: true,
  canManageMembers: true,
};

const item = {
  id: "w1",
  reference: "ENG-1",
  title: "Build the board",
  description: null,
  kind: "TASK",
  status: "TODO",
  priority: "HIGH",
  complexity: 2,
  version: 3,
  blockedReason: null,
  dueDate: null,
  completedAt: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-02T08:00:00.000Z",
  assignee: null,
  reporter: { id: "u1", firstName: "Amina", lastName: "Uwase" },
  commentCount: 0,
};

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function mockApi(onPatch: (call: Call) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const call: Call = { url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      const ok = (data: unknown, extra: object = {}) =>
        new Response(JSON.stringify({ success: true, message: "ok", data, ...extra }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile);
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (method === "PATCH") return onPatch(call);
      if (url.includes("/assignable")) return ok([person]);
      if (url.includes("/engineering/work")) return ok([item], { pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } });
      if (url.includes("/engineering/projects/p1")) return ok(project);
      return ok([]);
    }),
  );
  return calls;
}

describe("Project page", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?page=1");
  });

  it("shows the project summary and loads work from the server with the table state", async () => {
    const calls = mockApi(() => new Response("{}"));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Platform" })).toBeInTheDocument();
    expect(await screen.findByText("Build the board")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progress of Platform" })).toHaveAttribute("aria-valuenow", "40");
    const listCall = calls.find((call) => call.url.includes("/engineering/work?"));
    expect(listCall?.url).toContain("projectId=p1");
    expect(listCall?.url).toContain("limit=10");
  });

  it("saves a chosen member and does not ask to discard the list", async () => {
    const user = userEvent.setup();
    const calls = mockApi(() => new Response("{}"));
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Members" }));
    const dialog = await screen.findByRole("dialog", { name: "Project members" });
    await user.selectOptions(within(dialog).getByLabelText("Add a member"), "u2");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.includes("/members"))).toBe(true));
    expect(calls.find((call) => call.method === "POST" && call.url.includes("/members"))?.body).toEqual({ userId: "u2" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Project members" })).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Members" }));
    const again = await screen.findByRole("dialog", { name: "Project members" });
    await user.selectOptions(within(again).getByLabelText("Add a member"), "u2");
    await user.click(within(again).getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByText("Discard what you typed?")).not.toBeInTheDocument();
    await waitFor(() => expect(calls.filter((call) => call.method === "POST" && call.url.includes("/members"))).toHaveLength(2));
  });

  it("sends the ticket version with a status change", async () => {
    const user = userEvent.setup();
    const calls = mockApi(() => new Response(JSON.stringify({ success: true, message: "Work item updated.", data: item }), { status: 200 }));
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status for ENG-1"), "IN_REVIEW");
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH")).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")).toMatchObject({
      url: expect.stringContaining("/engineering/work/w1"),
      body: { version: 3, status: "IN_REVIEW" },
    });
  });

  it("asks for a reason before blocking work and sends it", async () => {
    const user = userEvent.setup();
    const calls = mockApi(() => new Response(JSON.stringify({ success: true, message: "Work item updated.", data: item }), { status: 200 }));
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status for ENG-1"), "BLOCKED");
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    const dialog = await screen.findByRole("dialog", { name: "Block ENG-1" });
    await user.type(within(dialog).getByLabelText("Reason"), "Waiting for the supplier API");
    await user.click(within(dialog).getByRole("button", { name: "Mark as blocked" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH")).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({
      version: 3,
      status: "BLOCKED",
      reason: "Waiting for the supplier API",
    });
  });

  it("shows both versions when someone else changed the ticket and reloads it", async () => {
    const user = userEvent.setup();
    const conflict = new Response(
      JSON.stringify({ success: false, message: "This work item was changed by someone else.", code: "VERSION_CONFLICT", data: { ...item, version: 4 } }),
      { status: 409 },
    );
    const calls = mockApi(() => conflict);
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status for ENG-1"), "IN_REVIEW");
    expect(await screen.findByRole("dialog", { name: "This work item was changed" })).toBeInTheDocument();
    await waitFor(() => expect(calls.filter((call) => call.url.includes("/engineering/work?")).length).toBeGreaterThan(1));
  });
});
