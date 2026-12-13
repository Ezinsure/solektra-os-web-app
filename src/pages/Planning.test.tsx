import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const permissions = ["projects.view", "tasks.view", "tasks.update", "tasks.assign", "tasks.create", "sprints.manage", "notifications.view"];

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

const reporter = { id: "u1", firstName: "Amina", lastName: "Uwase" };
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
  owner: reporter,
  totalCount: 3,
  doneCount: 0,
  openCount: 3,
  blockedCount: 0,
  overdueCount: 0,
  byStatus: {},
  progress: 0,
  members: [],
  canUpdate: true,
  canManageMembers: true,
};

function ticket(n: number, extra: Record<string, unknown> = {}) {
  return {
    id: `w${n}`,
    reference: `ENG-${n}`,
    title: `Ticket ${n}`,
    description: null,
    kind: "TASK",
    status: "TODO",
    priority: "MEDIUM",
    complexity: 2,
    version: 1,
    rank: n * 1024,
    sprintId: null,
    sprint: null,
    blockedReason: null,
    dueDate: null,
    completedAt: null,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-02T08:00:00.000Z",
    assignee: null,
    reporter,
    commentCount: 0,
    ...extra,
  };
}

const sprint = {
  id: "s1",
  projectId: "p1",
  name: "Sprint 1",
  goal: "Ship the board",
  status: "ACTIVE",
  startsOn: "2026-12-07",
  endsOn: "2026-12-20",
  startedAt: "2026-12-07T08:00:00.000Z",
  completedAt: null,
  version: 2,
  committedCount: null,
  completedCount: null,
  carriedCount: null,
  committedComplexity: null,
  completedComplexity: null,
};

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

interface Options {
  respond?: (call: Call) => Response | undefined;
  items?: ReturnType<typeof ticket>[];
  backlog?: ReturnType<typeof ticket>[];
  views?: unknown[];
}

function mockApi(options: Options = {}) {
  const calls: Call[] = [];
  const inSprint = options.items ?? [ticket(1, { sprintId: "s1", sprint: { id: "s1", name: "Sprint 1", status: "ACTIVE" } }), ticket(2, { sprintId: "s1", sprint: { id: "s1", name: "Sprint 1", status: "ACTIVE" } })];
  const backlog = options.backlog ?? [ticket(3), ticket(4)];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const call: Call = { url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      const ok = (data: unknown, message = "ok") => new Response(JSON.stringify({ success: true, message, data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile);
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      const custom = options.respond?.(call);
      if (custom) return custom;
      if (url.includes("/assignable")) return ok([{ id: "u2", firstName: "Jean", lastName: "Habimana" }]);
      if (url.includes("/projects/p1/planning")) {
        return ok({ canManage: true, sprints: [{ ...sprint, items: inSprint }], backlog, backlogTruncated: false, history: [] });
      }
      if (url.includes("/projects/p1/board")) {
        return ok({ mode: "sprint", sprint, sprints: [{ id: "s1", name: "Sprint 1", status: "ACTIVE" }], truncated: false, canManage: true, items: inSprint });
      }
      if (url.includes("/projects/p1/views")) return ok(options.views ?? []);
      if (method === "POST" && url.includes("/rank")) return ok({ id: "x" }, "Position saved.");
      if (method === "PATCH") return ok(ticket(1));
      if (url.includes("/engineering/work")) return new Response(JSON.stringify({ success: true, message: "ok", data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }), { status: 200 });
      if (url.includes("/engineering/projects/p1")) return ok(project);
      return ok([]);
    }),
  );
  return calls;
}

describe("Backlog and sprints", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?view=backlog");
  });

  it("lists the sprint and the backlog and moves a ticket into the sprint with the menu", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    expect(await screen.findByRole("region", { name: "Sprint 1" })).toBeInTheDocument();
    const backlog = screen.getByRole("region", { name: "Backlog" });
    expect(within(backlog).getByText("Ticket 3")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Move ENG-3 to"), "s1");

    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.includes("/work/w3/rank"))).toBe(true));
    const patch = calls.find((call) => call.method === "PATCH" && call.url.includes("/work/w3"));
    expect(patch?.body).toEqual({ sprintId: "s1", version: 1 });
  });

  it("changes only the position with the up and down buttons", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await screen.findByRole("region", { name: "Backlog" });
    expect(screen.getByRole("button", { name: "Move ENG-3 up" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Move ENG-3 down" }));

    await waitFor(() => expect(calls.some((call) => call.url.includes("/work/w3/rank"))).toBe(true));
    expect(calls.find((call) => call.url.includes("/work/w3/rank"))?.body).toEqual({ afterId: "w4" });
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("puts the ticket back and says so when the server refuses the move", async () => {
    const user = userEvent.setup();
    mockApi({
      respond: (call) =>
        call.method === "PATCH"
          ? new Response(JSON.stringify({ success: false, message: "This work item was changed by someone else.", code: "VERSION_CONFLICT", data: ticket(3, { version: 2 }) }), { status: 409 })
          : undefined,
    });
    render(<App />);
    await screen.findByRole("region", { name: "Backlog" });

    await user.selectOptions(screen.getByLabelText("Move ENG-3 to"), "s1");

    expect(await screen.findByText(/Someone else changed this ticket first/)).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Backlog" })).getByText("Ticket 3")).toBeInTheDocument());
  });

  it("reviews a bulk change before sending it and reports the tickets that could not change", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      respond: (call) =>
        call.url.includes("/work/bulk")
          ? new Response(JSON.stringify({ success: true, message: "1 changed, 1 not changed.", data: { updated: ["w3"], failed: [{ id: "w4", reference: "ENG-4", message: "Cannot move a ticket straight from To do to Done." }] } }), { status: 200 })
          : undefined,
    });
    render(<App />);
    await screen.findByRole("region", { name: "Backlog" });

    await user.click(screen.getByLabelText("Select ENG-3"));
    await user.click(screen.getByLabelText("Select ENG-4"));
    const bar = await screen.findByRole("region", { name: "Change selected tickets" });
    expect(within(bar).getByText("2 selected")).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Review change" })).toBeDisabled();

    await user.selectOptions(within(bar).getByLabelText("Change priority"), "HIGH");
    await user.click(within(bar).getByRole("button", { name: "Review change" }));
    const review = await screen.findByRole("dialog", { name: "Change 2 tickets?" });
    expect(calls.some((call) => call.url.includes("/work/bulk"))).toBe(false);
    expect(within(review).getByText("ENG-3")).toBeInTheDocument();
    await user.click(within(review).getByRole("button", { name: "Change tickets" }));

    const report = await screen.findByRole("dialog", { name: "Some tickets were not changed" });
    expect(within(report).getByText("ENG-4")).toBeInTheDocument();
    expect(within(report).getByText("Cannot move a ticket straight from To do to Done.")).toBeInTheDocument();
    expect(calls.find((call) => call.url.includes("/work/bulk"))?.body).toEqual({ ids: ["w3", "w4"], priority: "HIGH" });
  });

  it("asks for the unfinished tickets' destination when completing a sprint", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      respond: (call) =>
        call.url.includes("/sprints/s1/complete")
          ? new Response(JSON.stringify({ success: true, message: "Sprint completed.", data: { ...sprint, status: "COMPLETED" } }), { status: 200 })
          : undefined,
    });
    render(<App />);
    await screen.findByRole("region", { name: "Sprint 1" });

    await user.click(screen.getByRole("button", { name: "Complete Sprint 1" }));
    const dialog = await screen.findByRole("dialog", { name: /Complete Sprint 1/ });
    expect(within(dialog).getByText("0 finished. 2 not finished.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /^Complete sprint/ }));

    await waitFor(() => expect(calls.some((call) => call.url.includes("/sprints/s1/complete"))).toBe(true));
    expect(calls.find((call) => call.url.includes("/sprints/s1/complete"))?.body).toMatchObject({ version: 2 });
  });
});

describe("Board", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?view=board");
  });

  it("shows the active sprint in stage columns", async () => {
    mockApi();
    render(<App />);
    expect(await screen.findByRole("heading", { name: /Sprint 1/ })).toBeInTheDocument();
    const todo = screen.getByRole("region", { name: "Todo" });
    expect(within(todo).getByText("Ticket 1")).toBeInTheDocument();
    expect(within(todo).getByText("Ticket 2")).toBeInTheDocument();
  });

  it("moves a card to another stage with the menu", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await screen.findByRole("heading", { name: /Sprint 1/ });

    await user.selectOptions(screen.getByLabelText("Move ENG-1 to stage"), "IN_PROGRESS");

    await waitFor(() => expect(calls.some((call) => call.url.includes("/work/w1/rank"))).toBe(true));
    expect(calls.find((call) => call.method === "PATCH" && call.url.includes("/work/w1"))?.body).toEqual({ status: "IN_PROGRESS", version: 1 });
  });

  it("asks why before moving a card to Blocked", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await screen.findByRole("heading", { name: /Sprint 1/ });

    await user.selectOptions(screen.getByLabelText("Move ENG-1 to stage"), "BLOCKED");
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    const dialog = await screen.findByRole("dialog", { name: "Block ENG-1" });
    await user.type(within(dialog).getByLabelText("Reason"), "Waiting for the supplier API");
    await user.click(within(dialog).getByRole("button", { name: "Mark as blocked" }));

    await waitFor(() => expect(calls.some((call) => call.method === "PATCH")).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toEqual({ status: "BLOCKED", reason: "Waiting for the supplier API", version: 1 });
  });

  it("narrows the board with the search box and the quick filters", async () => {
    const user = userEvent.setup();
    mockApi();
    render(<App />);
    await screen.findByRole("heading", { name: /Sprint 1/ });

    await user.type(screen.getByLabelText("Search tickets"), "Ticket 2");

    await waitFor(() => expect(screen.queryByText("Ticket 1")).not.toBeInTheDocument());
    expect(screen.getByText("Ticket 2")).toBeInTheDocument();
  });

  it("offers saved views and sends the current filters when saving one", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      respond: (call) =>
        call.method === "POST" && call.url.includes("/projects/p1/views")
          ? new Response(JSON.stringify({ success: true, message: "View saved.", data: { id: "v1", projectId: "p1", name: "Mine", filters: { search: "Ticket" } } }), { status: 200 })
          : undefined,
    });
    render(<App />);
    await screen.findByRole("heading", { name: /Sprint 1/ });

    await user.type(screen.getByLabelText("Search tickets"), "Ticket");
    await user.click(screen.getByRole("button", { name: "Save current view" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Name/), "Mine");
    await user.click(within(dialog).getByRole("button", { name: /Save/ }));

    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.includes("/projects/p1/views"))).toBe(true));
    expect(calls.find((call) => call.method === "POST" && call.url.includes("/projects/p1/views"))?.body).toMatchObject({ name: "Mine", filters: { search: "Ticket" } });
  });
});
