import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const permissions = ["projects.view", "tasks.view", "tasks.update", "tasks.assign", "tasks.create", "comments.create", "notifications.view"];
const amina = { id: "u1", firstName: "Amina", lastName: "Uwase" };
const jean = { id: "u2", firstName: "Jean", lastName: "Habimana" };
const grace = { id: "u3", firstName: "Grace", lastName: "Mukamana" };

const profile = {
  ...amina,
  email: "lead@solektra.rw",
  status: "ACTIVE",
  timezone: "Africa/Kigali",
  departments: [],
  teams: [],
  roles: [],
  grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
};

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
  owner: amina,
  totalCount: 1,
  doneCount: 0,
  openCount: 1,
  blockedCount: 0,
  overdueCount: 0,
  byStatus: {},
  progress: 0,
  members: [],
  canUpdate: true,
  canManageMembers: true,
};

const item = {
  id: "w1",
  reference: "ENG-1",
  title: "Build the board",
  description: "First draft",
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
  reporter: amina,
  commentCount: 1,
};

const detail = { ...item, dependsOn: [], blocks: [], stageTimes: [{ status: "TODO", seconds: 7200 }], project: { id: "p1", key: "ENG", name: "Platform", departmentId: "d1" } };

const history = [
  { id: "h2", type: "STATUS", fromValue: "BACKLOG", toValue: "TODO", fromUser: null, toUser: null, actor: jean, reason: null, createdAt: "2026-12-02T08:00:00.000Z", summary: "" },
  { id: "h1", type: "CREATED", fromValue: null, toValue: "BACKLOG", fromUser: null, toUser: null, actor: amina, reason: null, createdAt: "2026-12-01T08:00:00.000Z", summary: "" },
];
const comments = [{ id: "c1", body: "Needs a design review", author: grace, createdAt: "2026-12-01T10:00:00.000Z" }];

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

type PatchHandler = (call: Call) => Response | Promise<Response>;

function mockApi(onPatch: PatchHandler = () => new Response("{}"), serverItem: () => typeof item = () => item) {
  const calls: Call[] = [];
  const posted: Array<{ id: string; body: string; author: typeof amina; createdAt: string }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const call: Call = { url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      const ok = (data: unknown, extra: object = {}) => new Response(JSON.stringify({ success: true, message: "ok", data, ...extra }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile);
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (method === "PATCH") return onPatch(call);
      if (method === "POST" && url.includes("/comments")) {
        const created = { id: "c2", body: String(call.body?.body), author: amina, createdAt: "2026-12-12T09:00:00.000Z" };
        posted.unshift(created);
        return ok(created);
      }
      if (url.includes("/assignable")) return ok([jean, grace]);
      if (url.includes("/work/w1/history")) return ok(history);
      if (url.includes("/work/w1/comments")) return ok([...posted, ...comments]);
      if (url.includes("/work/w1")) return ok({ ...detail, ...serverItem() });
      if (url.includes("/engineering/work")) return ok([serverItem()], { pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } });
      if (url.includes("/engineering/projects/p1")) return ok(project);
      return ok([]);
    }),
  );
  return calls;
}

const saved = (data: object, message = "Work item updated.") => new Response(JSON.stringify({ success: true, message, data }), { status: 200 });
const patches = (calls: Call[]) => calls.filter((call) => call.method === "PATCH");

describe("Optimistic ticket updates", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?page=1");
  });

  it("shows the new status before the server answers", async () => {
    const user = userEvent.setup();
    mockApi(() => new Promise<Response>(() => undefined));
    render(<App />);
    const select = await screen.findByLabelText("Status for ENG-1");
    await user.selectOptions(select, "IN_REVIEW");
    expect(select).toHaveValue("IN_REVIEW");
  });

  it("puts the old value back and says so when the server refuses the change", async () => {
    const user = userEvent.setup();
    mockApi(() => new Response(JSON.stringify({ success: false, message: "You cannot change this work item." }), { status: 403 }));
    render(<App />);
    const select = await screen.findByLabelText("Status for ENG-1");
    await user.selectOptions(select, "IN_REVIEW");
    expect(await screen.findByText("You cannot change this work item.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Status for ENG-1")).toHaveValue("TODO"));
  });

  it("rolls back when the network fails", async () => {
    const user = userEvent.setup();
    mockApi(() => {
      throw new TypeError("Failed to fetch");
    });
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Priority for ENG-1"), "LOW");
    await waitFor(() => expect(screen.getByLabelText("Priority for ENG-1")).toHaveValue("HIGH"));
    expect(await screen.findByText(/Could not save the change/)).toBeInTheDocument();
  });

  it("offers Undo, which sends the reverse change with the newest version", async () => {
    const user = userEvent.setup();
    const calls = mockApi((call) => saved({ ...item, status: call.body?.status, version: (call.body?.version as number) + 1 }));
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status for ENG-1"), "IN_REVIEW");
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(patches(calls)).toHaveLength(2));
    expect(patches(calls)[1].body).toEqual({ status: "TODO", version: 4 });
    await waitFor(() => expect(screen.getByLabelText("Status for ENG-1")).toHaveValue("TODO"));
  });

  it("sends quick successive changes one after another, each with the version the last one produced", async () => {
    const user = userEvent.setup();
    const calls = mockApi((call) => saved({ ...item, ...call.body, version: (call.body?.version as number) + 1 }));
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Status for ENG-1"), "IN_PROGRESS");
    await user.selectOptions(screen.getByLabelText("Priority for ENG-1"), "LOW");
    await waitFor(() => expect(patches(calls)).toHaveLength(2));
    expect(patches(calls).map((call) => call.body?.version)).toEqual([3, 4]);
  });

  it("assigns a person chosen with the keyboard and shows the name at once", async () => {
    const user = userEvent.setup();
    const calls = mockApi(() => new Promise<Response>(() => undefined));
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Assignee for ENG-1: Unassigned" }));
    const search = await screen.findByPlaceholderText("Search people");
    expect(search).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(await screen.findByRole("button", { name: "Assignee for ENG-1: Jean Habimana" })).toBeInTheDocument();
    await waitFor(() => expect(patches(calls)).toHaveLength(1));
    expect(patches(calls)[0].body).toEqual({ assigneeId: "u2", version: 3 });
  });

  it("filters people as you type and closes the picker with Escape", async () => {
    const user = userEvent.setup();
    mockApi();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Assignee for ENG-1: Unassigned" }));
    await user.keyboard("gra");
    const list = screen.getByRole("listbox", { name: "People for Assignee for ENG-1" });
    expect(within(list).getAllByRole("option")).toHaveLength(1);
    expect(within(list).getByRole("option")).toHaveTextContent("Grace Mukamana");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });
});

describe("Ticket panel", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?page=1&ticket=w1");
  });

  it("opens from the address, shows who did what, and filters the activity", async () => {
    const user = userEvent.setup();
    mockApi();
    render(<App />);
    const panel = await screen.findByRole("dialog", { name: "ENG-1" });
    expect(await within(panel).findByText("Needs a design review")).toBeInTheDocument();
    expect(within(panel).getByText("Jean Habimana")).toBeInTheDocument();
    expect(within(panel).getByText("2h")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /Open full page/ })).toHaveAttribute("href", "/engineering/p1/work/w1");

    await user.click(within(panel).getByRole("tab", { name: /Comments/ }));
    expect(within(panel).getByText("Needs a design review")).toBeInTheDocument();
    expect(within(panel).queryByText("Jean Habimana")).not.toBeInTheDocument();
    await user.click(within(panel).getByRole("tab", { name: /History/ }));
    expect(within(panel).queryByText("Needs a design review")).not.toBeInTheDocument();
    expect(within(panel).getByText("Jean Habimana")).toBeInTheDocument();
  });

  it("shows a new comment at once and keeps it after it is saved", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    const panel = await screen.findByRole("dialog", { name: "ENG-1" });
    await user.type(await within(panel).findByLabelText("Add a comment"), "Ready for review");
    await user.click(within(panel).getByRole("button", { name: "Comment" }));
    expect(await within(panel).findByText("Ready for review")).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.includes("/comments"))).toBe(true));
    expect(within(panel).getByLabelText("Add a comment")).toHaveValue("");
  });

  it("keeps the user's text and shows both versions when the ticket changed underneath them", async () => {
    const user = userEvent.setup();
    const conflict = new Response(
      JSON.stringify({ success: false, message: "Changed by someone else.", code: "VERSION_CONFLICT", data: { ...item, description: "Rewritten by Jean", version: 4 } }),
      { status: 409 },
    );
    const calls = mockApi(() => conflict);
    render(<App />);
    const panel = await screen.findByRole("dialog", { name: "ENG-1" });
    await user.click(await within(panel).findByRole("button", { name: "Edit description" }));
    const field = within(panel).getByLabelText("description");
    await user.clear(field);
    await user.type(field, "My careful rewrite");
    await user.click(within(panel).getByRole("button", { name: "Save" }));

    const dialog = await screen.findByRole("dialog", { name: "This work item was changed" });
    expect(within(dialog).getByLabelText("Your description")).toHaveValue("My careful rewrite");
    expect(within(dialog).getByText("Rewritten by Jean")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Copy my text" })).toBeInTheDocument();
    expect(patches(calls)).toHaveLength(1);

    await user.click(within(dialog).getByRole("button", { name: "Use the current version" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "This work item was changed" })).not.toBeInTheDocument());
  });

  it("applies the user's change on top of the current version when asked", async () => {
    const user = userEvent.setup();
    let first = true;
    let current = item;
    const calls = mockApi(
      (call) => {
        if (first) {
          first = false;
          current = { ...item, version: 4 };
          return new Response(JSON.stringify({ success: false, message: "Changed.", code: "VERSION_CONFLICT", data: current }), { status: 409 });
        }
        return saved({ ...item, ...call.body, version: 5 });
      },
      () => current,
    );
    render(<App />);
    const panel = await screen.findByRole("dialog", { name: "ENG-1" });
    await user.selectOptions(await within(panel).findByLabelText("Status for ENG-1"), "IN_REVIEW");
    const dialog = await screen.findByRole("dialog", { name: "This work item was changed" });
    await user.click(within(dialog).getByRole("button", { name: "Apply my change" }));
    await waitFor(() => expect(patches(calls)).toHaveLength(2));
    expect(patches(calls)[1].body).toEqual({ status: "IN_REVIEW", version: 4 });
  });
});

describe("Ticket page", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1/work/w1");
  });

  it("shows the ticket on its own page with a trail back to the project", async () => {
    mockApi();
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Build the board" })).toBeInTheDocument();
    const trail = await screen.findByRole("navigation", { name: /breadcrumb/i });
    expect(within(trail).getByRole("link", { name: "Platform" })).toHaveAttribute("href", "/engineering/p1");
    expect(within(trail).getByText("ENG-1")).toBeInTheDocument();
  });
});

describe("Project settings", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1");
  });

  it("saves changes to the project from the edit dialog", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit project" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit project" });
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Platform v2");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH" && call.url.endsWith("/engineering/projects/p1"))).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({ name: "Platform v2", status: "ACTIVE", ownerId: "u1" });
  });
});
