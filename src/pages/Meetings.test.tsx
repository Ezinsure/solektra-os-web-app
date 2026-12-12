import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const amina = { id: "u1", firstName: "Amina", lastName: "Uwase" };
const jean = { id: "u2", firstName: "Jean", lastName: "Habimana" };
const grace = { id: "u3", firstName: "Grace", lastName: "Mukamana" };

function profileWith(permissions: string[]) {
  return {
    ...amina,
    email: "lead@solektra.rw",
    status: "ACTIVE",
    timezone: "Africa/Kigali",
    departments: [{ id: "d1", name: "Engineering", code: "ENG" }],
    teams: [],
    roles: [],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
  };
}

const planning = { id: "t1", key: "planning", name: "Planning meeting" };
const standup = { id: "t2", key: "standup", name: "Engineering stand-up" };

const summary = {
  id: "m1",
  title: "Sprint planning",
  status: "SCHEDULED",
  startsAt: "2026-12-20T08:00:00.000Z",
  endsAt: null,
  location: "Room 2",
  type: planning,
  organizer: amina,
  department: { id: "d1", name: "Engineering", code: "ENG" },
  project: null,
  _count: { participants: 2, agendaItems: 1, decisions: 1 },
};

const detail = {
  ...summary,
  description: "Agree the next slice.",
  notes: null,
  team: null,
  participants: [
    { userId: "u1", user: amina },
    { userId: "u2", user: jean },
  ],
  agendaItems: [{ id: "a1", position: 1, title: "Review the board", notes: "Ten minutes" }],
  decisions: [{ id: "x1", title: "Ship on Friday", description: "Unless QA objects.", createdAt: "2026-12-20T09:00:00.000Z", recordedBy: amina }],
  canUpdate: true,
};

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function mockApi(permissions: string[], options: { canUpdate?: boolean } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      const ok = (data: unknown, extra: object = {}) => new Response(JSON.stringify({ success: true, message: "Saved.", data, ...extra }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profileWith(permissions));
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (method !== "GET") return ok({ ...detail, id: "m9" });
      if (url.includes("/meetings/types")) return ok([planning, standup]);
      if (url.includes("/meetings/people")) return ok([amina, jean, grace]);
      if (url.includes("/meetings/m1")) return ok({ ...detail, canUpdate: options.canUpdate ?? true });
      if (url.includes("/meetings")) return ok([summary], { pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } });
      if (url.includes("/departments")) return ok([{ id: "d1", name: "Engineering" }]);
      return ok([]);
    }),
  );
  return calls;
}

const lead = ["meetings.view", "meetings.create", "meetings.update", "notifications.view", "departments.view"];

describe("Meetings list", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/meetings");
  });

  it("lists meetings from the server and links each to its page", async () => {
    const calls = mockApi(lead);
    render(<App />);
    const link = await screen.findByRole("link", { name: "Sprint planning" });
    expect(link).toHaveAttribute("href", "/meetings/m1");
    expect(screen.getByText("2 people · 1 topics · 1 decisions")).toBeInTheDocument();
    const listCall = calls.find((call) => call.url.includes("/meetings?"));
    expect(listCall?.url).toContain("sort=startsAt");
    expect(listCall?.url).toContain("order=desc");
    expect(screen.getByRole("navigation", { name: "Main" })).toHaveTextContent("Meetings");
    expect(screen.getByRole("navigation", { name: "Main" })).not.toHaveTextContent("Collaboration");
  });

  it("sends the search and the filters to the server and keeps them in the address", async () => {
    const user = userEvent.setup();
    const calls = mockApi(lead);
    render(<App />);
    await screen.findByRole("link", { name: "Sprint planning" });
    await user.selectOptions(screen.getByLabelText("When"), "upcoming");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/meetings?") && call.url.includes("when=upcoming"))).toBe(true));
    expect(window.location.search).toContain("when=upcoming");
    await user.selectOptions(screen.getByLabelText("Type"), "t2");
    await waitFor(() => expect(calls.some((call) => call.url.includes("typeId=t2"))).toBe(true));
  });

  it("does not offer scheduling to someone who cannot create meetings", async () => {
    mockApi(["meetings.view", "notifications.view"]);
    render(<App />);
    await screen.findByRole("link", { name: "Sprint planning" });
    expect(screen.queryByRole("button", { name: "Schedule meeting" })).not.toBeInTheDocument();
  });

  it("schedules a meeting with Kigali time and the chosen participants, then opens it", async () => {
    const user = userEvent.setup();
    const calls = mockApi(lead);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Schedule meeting" }));
    const dialog = await screen.findByRole("dialog", { name: "Schedule a meeting" });
    await user.type(within(dialog).getByLabelText("Title"), "Retro");
    await user.selectOptions(await within(dialog).findByLabelText("Type"), "t2");
    await user.type(within(dialog).getByLabelText("Starts (Kigali time)"), "2026-12-21T09:30");
    await user.click(await within(dialog).findByLabelText("Jean Habimana"));
    expect(within(dialog).queryByLabelText("Amina Uwase")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Create meeting" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/meetings"))).toBe(true));
    const body = calls.find((call) => call.method === "POST")?.body;
    expect(body).toMatchObject({ departmentId: "d1", typeId: "t2", title: "Retro", startsAt: "2026-12-21T07:30:00.000Z", participantIds: ["u2"] });
    await waitFor(() => expect(window.location.pathname).toBe("/meetings/m9"));
  });
});

describe("Meeting page", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/meetings/m1");
  });

  it("shows the meeting with its agenda, participants, and decisions", async () => {
    const user = userEvent.setup();
    mockApi(lead);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Sprint planning" })).toBeInTheDocument();
    expect(screen.getByText("Agree the next slice.")).toBeInTheDocument();
    expect(screen.getByText("Review the board")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Participants/ }));
    expect(screen.getByText("Jean Habimana")).toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel")).getByText("Organizer")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Decisions/ }));
    expect(screen.getByText("Ship on Friday")).toBeInTheDocument();
    expect(screen.getByText(/Recorded by Amina Uwase/)).toBeInTheDocument();
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(trail).getByRole("link", { name: "Meetings" })).toHaveAttribute("href", "/meetings");
  });

  it("adds an agenda topic and asks before removing one", async () => {
    const user = userEvent.setup();
    const calls = mockApi(lead);
    render(<App />);
    await screen.findByText("Review the board");
    await user.type(screen.getByLabelText("Topic"), "Plan releases");
    await user.click(screen.getByRole("button", { name: "Add topic" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/meetings/m1/agenda"))).toBe(true));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ title: "Plan releases", notes: "" });

    await user.click(screen.getByRole("button", { name: "Remove Review the board" }));
    const confirm = await screen.findByRole("dialog", { name: "Remove this topic?" });
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    await user.click(within(confirm).getByRole("button", { name: "Remove topic" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/meetings/m1/agenda/a1"))).toBe(true));
  });

  it("records a decision and adds a participant", async () => {
    const user = userEvent.setup();
    const calls = mockApi(lead);
    render(<App />);
    await screen.findByText("Review the board");
    await user.click(screen.getByRole("tab", { name: /Decisions/ }));
    await user.type(screen.getByLabelText("Decision"), "Keep one board");
    await user.click(screen.getByRole("button", { name: "Record decision" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/decisions"))).toBe(true));

    await user.click(screen.getByRole("tab", { name: /Participants/ }));
    await user.selectOptions(await screen.findByLabelText("Add a participant"), "u3");
    await user.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/participants"))).toBe(true));
    expect(calls.find((call) => call.url.endsWith("/participants"))?.body).toEqual({ userId: "u3" });
    expect(screen.queryByRole("button", { name: "Remove Amina Uwase" })).not.toBeInTheDocument();
  });

  it("edits the meeting details", async () => {
    const user = userEvent.setup();
    const calls = mockApi(lead);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit meeting" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit meeting" });
    expect(within(dialog).getByLabelText("Starts (Kigali time)")).toHaveValue("2026-12-20T10:00");
    const title = within(dialog).getByLabelText("Title");
    await user.clear(title);
    await user.type(title, "Sprint planning 2");
    await user.selectOptions(within(dialog).getByLabelText("Status"), "COMPLETED");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH")).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({
      title: "Sprint planning 2",
      status: "COMPLETED",
      startsAt: "2026-12-20T08:00:00.000Z",
      endsAt: null,
    });
  });

  it("shows a read-only meeting to someone who cannot change it", async () => {
    mockApi(["meetings.view", "notifications.view"], { canUpdate: false });
    render(<App />);
    expect(await screen.findByText("Review the board")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit meeting" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add topic" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument();
  });

  it("says so when the meeting does not exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "ok", data }), { status: 200 });
        if (url.includes("/auth/me")) return ok(profileWith(lead));
        if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
        return new Response(JSON.stringify({ success: false, message: "Meeting not found." }), { status: 404 });
      }),
    );
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Meeting not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to meetings" })).toHaveAttribute("href", "/meetings");
  });
});
