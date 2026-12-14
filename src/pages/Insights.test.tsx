import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

function profileWith(permissions: string[], extra: object = {}) {
  return {
    id: "u1",
    email: "admin@solektra.rw",
    firstName: "Amina",
    lastName: "Uwase",
    status: "ACTIVE",
    timezone: "Africa/Kigali",
    departments: [],
    teams: [],
    roles: [],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
    ...extra,
  };
}

const ADMIN = ["reports.view", "reports.export", "tasks.view", "projects.view", "projects.update", "performance.view", "departments.view", "notifications.view"];

const project = (extra: object = {}) => ({
  id: "p1",
  key: "ENG",
  name: "Platform",
  status: "ACTIVE",
  priority: "HIGH",
  departmentId: "d1",
  department: "Engineering",
  ownerId: "u1",
  owner: "Amina Uwase",
  targetDate: null,
  health: "DELAYED",
  automatic: "DELAYED",
  override: null,
  note: null,
  factors: ["2 open items are not used as a health signal", "1 overdue items"],
  progress: 43,
  total: 3,
  done: 1,
  open: 2,
  blocked: 1,
  overdue: 1,
  points: 7,
  donePoints: 3,
  created: 3,
  completed: 1,
  needsAttention: true,
  reasons: ["1 overdue", "1 blocked"],
  ...extra,
});

const portfolio = {
  period: { from: "2026-11-14", to: "2026-12-13", timezone: "Africa/Kigali" },
  totals: { projects: 2, byStatus: { ACTIVE: 2 }, openTickets: 5, closedTickets: 4, blocked: 1, overdue: 1, created: 6, resolved: 4, deliveryReliability: 75, reliabilityBasis: 4 },
  trend: [
    { period: "2026-12-07", created: 4, resolved: 2 },
    { period: "2026-12-14", created: 2, resolved: 2 },
  ],
  projects: [project(), project({ id: "p2", key: "OPS", name: "Operations", health: "HEALTHY", needsAttention: false, reasons: [], progress: 100, open: 3, done: 3, overdue: 0, blocked: 0 })],
  attention: {
    projects: [{ id: "p1", key: "ENG", name: "Platform", health: "DELAYED", reasons: ["1 overdue", "1 blocked"] }],
    blockedTickets: [{ id: "w9", reference: "ENG-9", title: "Waiting on vendor", priority: "HIGH", projectId: "p1", project: "Platform", days: 9 }],
    blockedOverWeek: 1,
    overdueTickets: [{ id: "w2", reference: "ENG-2", title: "Missed commitment", priority: "HIGH", projectId: "p1", project: "Platform", dueDate: "2026-12-01" }],
    unassignedUrgent: 2,
  },
};

const team = {
  team: { id: "t1", name: "Core", department: "Engineering" },
  disclaimer: "Open work shows current workload. It is not a performance score and must not be used to rank people.",
  members: [
    { userId: "m1", name: "Jean Habimana", open: 3, inProgress: 1, blocked: 0, overdue: 1, points: 7 },
    { userId: "m2", name: "Aline Mukamana", open: 9, inProgress: 2, blocked: 1, overdue: 0, points: 18 },
  ],
  blocked: 1,
  overdue: 1,
};

const metrics = (delivered: number, rate: number | null) => ({
  delivered: { count: delivered, points: delivered * 3 },
  complexity: { average: 3, highComplexity: 1 },
  reliability: { measured: rate === null ? 0 : 4, onTime: rate === null ? 0 : 3, rate },
  cycleTime: { measured: delivered, medianDays: 2.5, p85Days: 5 },
  reopened: 0,
  reviewTurnaround: { visits: delivered, medianHours: 6 },
});

const insight = {
  user: { id: "m1", name: "Jean Habimana" },
  period: { from: "2026-11-14", to: "2026-12-13", timezone: "Africa/Kigali" },
  previousPeriod: { from: "2026-10-15", to: "2026-11-13" },
  current: metrics(4, 75),
  previous: metrics(2, null),
  ownership: { open: 3, blocked: 0, overdue: 1, staleDays: 14, stale: 1 },
  weekly: Array.from({ length: 12 }, (_, index) => ({ period: `2026-0${(index % 9) + 1}-01`, delivered: index % 3, points: (index % 3) * 3, onTimeRate: index % 2 === 0 ? 100 : null, measured: 1 })),
  notes: ["These measures are shown together because no single one describes someone's work. There is no combined score.", "Compare a person with their own earlier periods."],
};

const overview = {
  period: portfolio.period,
  summary: project(),
  byStatus: { BACKLOG: 1, DONE: 1, BLOCKED: 1 },
  byPriority: { HIGH: 1, MEDIUM: 1 },
  wip: { inProgress: 0, inReview: 0, blocked: 1 },
  workload: { disclaimer: "Open work shows how work is spread. It is not a performance score and must not be used to rank people.", people: [{ userId: "m1", name: "Jean Habimana", open: 1, inProgress: 0, blocked: 1, overdue: 0, points: 2 }, { userId: null, name: null, open: 1, inProgress: 0, blocked: 0, overdue: 1, points: 2 }] },
  createdVersusResolved: portfolio.trend,
  cumulativeFlow: [
    { date: "2026-12-12", backlog: 1, todo: 0, progress: 0, review: 0, blocked: 1, done: 1 },
    { date: "2026-12-13", backlog: 1, todo: 0, progress: 0, review: 0, blocked: 1, done: 1 },
  ],
  cycleTime: { finished: 2, measured: 1, medianDays: 2.5, p85Days: 2.5, averageDays: 2.5, leadTimeMedianDays: 4, tickets: [{ id: "w1", reference: "ENG-1", title: "Delivered", completedAt: "2026-12-10T10:00:00.000Z", days: 2.5 }] },
  timeInStage: [{ status: "IN_REVIEW", visits: 1, medianHours: 6, averageHours: 6 }],
  reopened: 0,
  blockedTickets: [{ id: "w9", number: 9, reference: "ENG-9", title: "Waiting on vendor", priority: "HIGH", days: 9 }],
  upcoming: [],
  overdue: [{ id: "w2", reference: "ENG-2", title: "Missed commitment", dueDate: "2026-12-01", priority: "HIGH", assignee: null }],
  burndown: null,
  recentActivity: [{ id: "h1", message: "ENG-1: status changed", actor: "Amina Uwase", createdAt: "2026-12-10T10:00:00.000Z" }],
};

const peopleReport = {
  period: { from: "2026-11-14", to: "2026-12-13", timezone: "Africa/Kigali" },
  disclaimer: "Listed by name. Tickets differ in size, risk, and how much help they need, so these figures are not a ranking.",
  truncated: false,
  people: [
    { userId: "u2", name: "Aline Mukamana", finished: 2, points: 5, onTimeRate: 50, onTimeMeasured: 2, open: 1, blocked: 0, overdue: 1 },
    { userId: "u3", name: "Jean Habimana", finished: 9, points: 21, onTimeRate: 100, onTimeMeasured: 8, open: 3, blocked: 1, overdue: 0 },
  ],
  filters: { teams: [{ id: "t1", name: "Core", departmentId: "d1" }], departments: [{ id: "d1", name: "Engineering" }] },
};

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function mockApi(profile: object, options: { respond?: (call: Call) => Response | undefined } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const call: Call = { url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "ok", data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile);
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      const custom = options.respond?.(call);
      if (custom) return custom;
      if (url.includes("/reporting/personal")) return ok({ assigned: [], overdue: [], upcoming: [], blocked: [], recentActivity: [] });
      if (url.includes("/reporting/portfolio")) return ok(portfolio);
      if (url.includes("/reporting/management")) return ok({ disclaimer: "Department summaries omit individual assignments.", departments: [{ departmentId: "d1", department: "Engineering", activeProjects: 2, health: "DELAYED", overdue: 1, blocked: 1, completed: 4 }] });
      if (url.includes("/reporting/teams/")) return ok(team);
      if (url.includes("/reporting/people/")) return ok(insight);
      if (url.includes("/reporting/people")) return ok(peopleReport);
      if (url.includes("/reporting/projects/p1/overview")) return ok(overview);
      if (url.includes("/reporting/definitions")) return ok([{ name: "Cycle time", purpose: "Show how long work takes.", calculation: "Days from In progress to done.", period: "Selected range.", limitations: "Size varies." }]);
      if (url.includes("/teams")) return ok([{ id: "t1", name: "Core" }]);
      if (url.includes("/departments")) return ok([{ id: "d1", name: "Engineering" }, { id: "d2", name: "Operations" }]);
      if (url.includes("/engineering/projects/p1")) return ok({ ...project(), members: [], canUpdate: true, canManageMembers: true, owner: { id: "u1", firstName: "Amina", lastName: "Uwase" }, department: { id: "d1", name: "Engineering", code: "ENG" }, description: null, startDate: null, totalCount: 3, doneCount: 1, openCount: 2, blockedCount: 1, overdueCount: 1, byStatus: {} });
      if (url.includes("/engineering/work")) return new Response(JSON.stringify({ success: true, message: "ok", data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }), { status: 200 });
      return ok([]);
    }),
  );
  return calls;
}

describe("Reports", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/reports");
  });

  it("shows the portfolio with totals, what needs attention, and every project", async () => {
    mockApi(profileWith(ADMIN));
    render(<App />);
    const attention = await screen.findByRole("region", { name: "Needs attention" });
    expect(await within(attention).findByText("1 overdue. 1 blocked")).toBeInTheDocument();
    expect(within(attention).getByRole("link", { name: "Waiting on vendor" })).toHaveAttribute("href", "/engineering/p1?ticket=w9");
    expect(within(attention).getByText("9 days")).toBeInTheDocument();
    expect(within(attention).getByText(/2 critical or high-priority tickets have no assignee/)).toBeInTheDocument();

    const figures = screen.getAllByRole("term").map((term) => term.textContent);
    expect(figures).toEqual(expect.arrayContaining(["Projects", "Open tickets", "Closed tickets", "Overdue", "Blocked", "Delivered on time"]));
    expect(screen.getByRole("img", { name: "Created versus resolved by week, all projects" })).toBeInTheDocument();

    const projects = screen.getByRole("region", { name: "Projects" });
    expect(within(projects).getByRole("link", { name: "Platform" })).toHaveAttribute("href", "/engineering/p1?view=overview");
    expect(within(projects).getByRole("link", { name: "Operations" })).toBeInTheDocument();
  });

  it("asks the server for the chosen period and the chosen department", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith(ADMIN));
    render(<App />);
    await screen.findByRole("region", { name: "Needs attention" });

    await user.selectOptions(await screen.findByLabelText("Department"), "d2");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/reporting/portfolio") && call.url.includes("departmentId=d2"))).toBe(true));

    await user.selectOptions(screen.getByLabelText("Period"), "7");
    await waitFor(() => expect(calls.filter((call) => call.url.includes("/reporting/portfolio")).some((call) => /from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/.test(call.url))).toBe(true));
  });

  it("explains an unreachable server instead of showing empty charts", async () => {
    mockApi(profileWith(ADMIN), { respond: (call) => (call.url.includes("/reporting/portfolio") ? new Response(JSON.stringify({ success: false, message: "Down" }), { status: 500 }) : undefined) });
    render(<App />);
    expect(await screen.findByText(/The portfolio could not be loaded/)).toBeInTheDocument();
  });

  it("lists team members by name and offers delivery insight only to those who may see it", async () => {
    const user = userEvent.setup();
    mockApi(profileWith(ADMIN.filter((permission) => permission !== "performance.view")));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "People" }));
    await user.selectOptions(await screen.findByLabelText("Team"), "t1");

    const table = await screen.findByRole("table", { name: "Team members in alphabetical order" });
    const names = within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent);
    // The server sends them by name. The table must not reorder them by how much work they hold.
    expect(names).toEqual(["Jean Habimana", "Aline Mukamana"]);
    expect(screen.getByText(/must not be used to rank people/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /View delivery insight/ })).not.toBeInTheDocument();
    expect(screen.getByText(/needs a separate permission/)).toBeInTheDocument();
  });

  it("shows several dimensions for one person beside their own earlier period, with no score", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith(ADMIN));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "People" }));
    await user.selectOptions(await screen.findByLabelText("Team"), "t1");
    await user.click(await screen.findByRole("button", { name: "View delivery insight for Jean Habimana" }));

    const panel = await screen.findByRole("region", { name: "Delivery insight for Jean Habimana" });
    expect(within(panel).getByText("4 tickets, 12 points")).toBeInTheDocument();
    expect(within(panel).getByText("Up 2 tickets from 2 tickets")).toBeInTheDocument();
    expect(within(panel).getByText("75%")).toBeInTheDocument();
    expect(within(panel).getByText("No earlier period to compare")).toBeInTheDocument();
    expect(within(panel).getByText(/no combined score/)).toBeInTheDocument();
    expect(within(panel).queryByText(/rank(ed|ing)? \d|score:|leaderboard/i)).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/reporting/people/m1"))).toBe(true);
  });

  it("shows department summaries and the metric definitions", async () => {
    const user = userEvent.setup();
    mockApi(profileWith(ADMIN));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "Departments" }));
    expect(await screen.findByText("Department summaries omit individual assignments.")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Metric definitions" }));
    expect(await screen.findByText("Days from In progress to done.")).toBeInTheDocument();
  });

  it("downloads the portfolio for the chosen period", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith(ADMIN), {
      respond: (call) => (call.url.includes("/reporting/export") ? new Response(JSON.stringify({ success: true, message: "ok", data: { filename: "engineering-report.csv", csv: "Project\n" } }), { status: 200 }) : undefined),
    });
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
    render(<App />);
    await screen.findByRole("region", { name: "Needs attention" });
    await user.click(screen.getByRole("button", { name: "Export as a spreadsheet" }));
    await waitFor(() => expect(calls.some((call) => call.url.includes("/reporting/export?kind=engineering"))).toBe(true));
  });
});

describe("Project overview", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering/p1?view=overview");
  });

  it("shows figures, flow charts, deadlines, and open work by person", async () => {
    mockApi(profileWith(["projects.view", "tasks.view", "notifications.view"]));
    render(<App />);
    expect(await screen.findByRole("img", { name: "Cumulative flow by day" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Created versus resolved by week" })).toBeInTheDocument();
    expect(screen.getByText((_, node) => node?.tagName === "P" && (node.textContent ?? "").startsWith("Median 2.5 days, 85th percentile 2.5 days"))).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cycle time of each finished ticket" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Median hours in each stage" })).toBeInTheDocument();

    const blocked = screen.getByRole("region", { name: "Blocked tickets" });
    expect(within(blocked).getByText("9 days")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Overdue" })).getByText("Missed commitment")).toBeInTheDocument();

    const workload = screen.getByRole("region", { name: "Open work by person" });
    const rows = within(workload).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByRole("rowheader")).toHaveTextContent("Jean Habimana");
    expect(within(rows[rows.length - 1]).getByRole("rowheader")).toHaveTextContent("Unassigned");
    expect(within(workload).getByText(/must not be used to rank people/)).toBeInTheDocument();
  });

  it("opens a ticket from a list in the overview", async () => {
    const user = userEvent.setup();
    mockApi(profileWith(["projects.view", "tasks.view", "notifications.view"]));
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Open ENG-9: Waiting on vendor" }));
    await waitFor(() => expect(window.location.search).toContain("ticket=w9"));
  });
});

describe("Overview and Projects for those who oversee projects", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  it("opens on every project in scope for someone who may see reports, with their own work one tab away", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/");
    const calls = mockApi(profileWith(ADMIN));
    render(<App />);

    const projects = await screen.findByRole("region", { name: "Projects" });
    expect(await within(projects).findByRole("link", { name: "Platform" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All projects" })).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("tab", { name: "My work" }));
    expect(await screen.findByRole("heading", { name: "Assigned work" })).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.url.includes("/reporting/personal"))).toBe(true));
  });

  it("shows only their own work to someone without the reports permission", async () => {
    window.history.pushState({}, "", "/");
    const calls = mockApi(profileWith(["tasks.view", "projects.view", "notifications.view"]));
    render(<App />);

    expect(await screen.findByRole("heading", { name: "Assigned work" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "All projects" })).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/reporting/portfolio"))).toBe(false);
  });

  it("filters projects by department from the Projects page", async () => {
    const user = userEvent.setup();
    window.history.pushState({}, "", "/engineering");
    const calls = mockApi(profileWith(ADMIN));
    render(<App />);

    await user.selectOptions(await screen.findByLabelText("Department"), "d2");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/engineering/projects") && call.url.includes("departmentId=d2"))).toBe(true));
  });
});

describe("Delivery for a period", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/people");
  });

  const LEAD = { roles: [{ key: "team_lead", name: "Team Lead", departmentId: "d1", teamId: null }] };

  it("lists people by name for an administrator and lets the reader sort without adding ranks", async () => {
    const user = userEvent.setup();
    mockApi(profileWith([...ADMIN, "users.view"]));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "Delivery" }));

    const table = await screen.findByRole("table", { name: "People, with what they finished in the period" });
    const firstNames = () => within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent);
    await waitFor(() => expect(firstNames()).toEqual(["Aline Mukamana", "Jean Habimana"]));
    expect(screen.getByText(/not a ranking/)).toBeInTheDocument();
    expect(within(table).queryByRole("columnheader", { name: /rank|score|#/i })).not.toBeInTheDocument();

    await user.click(within(table).getByRole("button", { name: /Finished$/ }));
    await user.click(within(table).getByRole("button", { name: /Finished$/ }));
    await waitFor(() => expect(firstNames()).toEqual(["Jean Habimana", "Aline Mukamana"]));
  });

  it("asks the server for the chosen team and period", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith([...ADMIN, "users.view"]));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "Delivery" }));
    await user.selectOptions(await screen.findByLabelText("Team"), "t1");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/reporting/people?") && call.url.includes("teamId=t1"))).toBe(true));
    await user.selectOptions(screen.getByLabelText("Period"), "7");
    await waitFor(() => expect(calls.filter((call) => call.url.includes("/reporting/people?")).some((call) => /from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/.test(call.url))).toBe(true));
  });

  it("offers the tab to a team lead who has no delivery permission, and to nobody else", async () => {
    const user = userEvent.setup();
    mockApi(profileWith(["users.view", "tasks.view", "projects.view", "departments.view", "teams.view", "notifications.view"], LEAD));
    render(<App />);
    await user.click(await screen.findByRole("tab", { name: "Delivery" }));
    expect(await screen.findByRole("table", { name: "People, with what they finished in the period" })).toBeInTheDocument();
  });

  it("shows no Delivery tab to someone who neither administers nor leads a team", async () => {
    mockApi(profileWith(["users.view", "tasks.view", "projects.view", "notifications.view"]));
    render(<App />);
    await screen.findByRole("heading", { name: "People" });
    expect(screen.queryByRole("tab", { name: "Delivery" })).not.toBeInTheDocument();
  });
});
