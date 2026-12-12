import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const amina = { id: "u1", firstName: "Amina", lastName: "Uwase" };
const jean = { id: "u2", firstName: "Jean", lastName: "Habimana" };

function doc(text: string) {
  return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
}

function point(id: string, text: string, extra: object = {}) {
  return { id, sectionId: "s1", kind: "NOTE", content: doc(text), plainText: text, position: 0, version: 1, author: jean, work: [], canEdit: true, updatedAt: "2026-12-20T09:00:00.000Z", ...extra };
}

function summaryWith(points: object[], extra: object = {}) {
  return {
    version: 3,
    canCreateTickets: true,
    sections: [{ id: "s1", title: "Next steps", position: 0, version: 1, canManage: true, points }],
    ...extra,
  };
}

const meeting = {
  id: "m1",
  title: "Sprint planning",
  status: "SCHEDULED",
  startsAt: "2026-12-20T08:00:00.000Z",
  endsAt: null,
  location: null,
  type: { id: "t1", key: "planning", name: "Planning meeting" },
  organizer: amina,
  department: { id: "d1", name: "Engineering", code: "ENG" },
  project: null,
  description: null,
  notes: null,
  team: null,
  participants: [],
  agendaItems: [],
  decisions: [],
  canUpdate: true,
};

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

interface Options {
  summary: () => object;
  version?: () => number;
  patch?: (body: Record<string, unknown>) => Response;
}

function mockApi(options: Options) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "Saved.", data }), { status: 200 });
      if (url.includes("/auth/me")) {
        return ok({
          ...amina,
          email: "lead@solektra.rw",
          status: "ACTIVE",
          timezone: "Africa/Kigali",
          departments: [{ id: "d1", name: "Engineering", code: "ENG" }],
          teams: [],
          roles: [],
          grants: ["meetings.view", "tasks.create", "notifications.view"].map((permission) => ({ permission, departmentId: null, teamId: null })),
        });
      }
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (url.includes("/summary/version")) return ok({ version: options.version ? options.version() : (options.summary() as { version: number }).version });
      if (method === "PATCH" && url.includes("/summary/points/") && options.patch) return options.patch(body ?? {});
      if (method === "POST" && url.includes("/tickets")) return ok({ id: "w1", reference: "ENG-7", projectId: "p1" });
      if (method !== "GET") return ok({});
      if (url.includes("/meetings/m1/summary")) return ok(options.summary());
      if (url.includes("/meetings/m1")) return ok(meeting);
      if (url.includes("/engineering/projects/options")) return ok([{ id: "p1", key: "ENG", name: "Platform" }]);
      if (url.includes("/assignable")) return ok([jean]);
      return ok([]);
    }),
  );
  return calls;
}

async function openSummary(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await user.click(await screen.findByRole("tab", { name: "Summary" }));
}

describe("Meeting summary", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/meetings/m1");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows sections, points, who wrote them, and the tasks made from them", async () => {
    const user = userEvent.setup();
    mockApi({
      summary: () =>
        summaryWith([point("p1", "Ship the board on Friday", { kind: "DECISION", work: [{ id: "w1", projectId: "p1", number: 4, title: "Ship board", status: "IN_PROGRESS", assignee: jean, project: { key: "ENG" } }] })]),
    });
    await openSummary(user);
    const section = await screen.findByRole("region", { name: "Next steps" });
    expect(within(section).getByText("Ship the board on Friday")).toBeInTheDocument();
    expect(within(section).getByText("Decision")).toBeInTheDocument();
    expect(within(section).getByText(/Jean Habimana · 20 Dec/)).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "ENG-4" })).toHaveAttribute("href", "/engineering/p1/work/w1");
  });

  it("hides edit and task controls from people who cannot use them", async () => {
    const user = userEvent.setup();
    mockApi({ summary: () => summaryWith([point("p1", "Read only", { canEdit: false })], { canCreateTickets: false }) });
    await openSummary(user);
    await screen.findByText("Read only");
    expect(screen.queryByRole("button", { name: "Edit point" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove point" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create a task from this point" })).not.toBeInTheDocument();
  });

  it("adds a section", async () => {
    const user = userEvent.setup();
    const calls = mockApi({ summary: () => summaryWith([]) });
    await openSummary(user);
    await user.type(await screen.findByLabelText("Add a section"), "Risks");
    await user.click(screen.getByRole("button", { name: "Add section" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/meetings/m1/summary/sections"))).toBe(true));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ title: "Risks" });
  });

  it("removes a point only after confirming", async () => {
    const user = userEvent.setup();
    const calls = mockApi({ summary: () => summaryWith([point("p1", "Drop me")]) });
    await openSummary(user);
    await user.click(await screen.findByRole("button", { name: "Remove point" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove point" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/summary/points/p1"))).toBe(true));
  });

  it("shows both texts when someone else saved first, and applies the person's text on request", async () => {
    const user = userEvent.setup();
    const theirs = point("p1", "Their newer text", { version: 2 });
    let attempts = 0;
    const calls = mockApi({
      summary: () => summaryWith([point("p1", "Original text")]),
      patch: () => {
        attempts += 1;
        if (attempts === 1) return new Response(JSON.stringify({ success: false, message: "Changed.", code: "VERSION_CONFLICT", data: theirs }), { status: 409 });
        return new Response(JSON.stringify({ success: true, message: "Saved.", data: theirs }), { status: 200 });
      },
    });
    await openSummary(user);
    await user.click(await screen.findByRole("button", { name: "Edit point" }));
    const editor = await screen.findByRole("textbox", { name: "Point text" });
    await user.click(editor);
    await user.keyboard(" plus mine");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("dialog", { name: "This point was changed" });
    expect(within(dialog).getByText("Their newer text")).toBeInTheDocument();
    expect(within(dialog).getByText(/plus mine/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Replace it with mine" }));
    await waitFor(() => expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(2));
    const second = calls.filter((call) => call.method === "PATCH")[1];
    expect(second.body?.version).toBe(2);
  });

  it("creates a task from a point and links to it", async () => {
    const user = userEvent.setup();
    const calls = mockApi({ summary: () => summaryWith([point("p1", "Fix the login redirect\nsecond line")]) });
    await openSummary(user);
    await user.click(await screen.findByRole("button", { name: "Create a task from this point" }));
    const dialog = await screen.findByRole("dialog", { name: "Create a task from this point" });
    expect(within(dialog).getByLabelText("Title")).toHaveValue("Fix the login redirect");
    await user.click(await within(dialog).findByRole("button", { name: "Create task" }));
    const link = await screen.findByRole("link", { name: "ENG-7" });
    expect(link).toHaveAttribute("href", "/engineering/p1/work/w1");
    const post = calls.find((call) => call.method === "POST" && call.url.includes("/tickets"));
    expect(post?.url).toContain("/meetings/summary/points/p1/tickets");
    expect(post?.body).toMatchObject({ projectId: "p1", title: "Fix the login redirect", priority: "MEDIUM" });
  });

  it("reads the summary again when the cheap version check reports a newer one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let latest = 3;
    let text = "First draft";
    const calls = mockApi({ summary: () => summaryWith([point("p1", text)], { version: latest }), version: () => latest });
    await openSummary(user);
    await screen.findByText("First draft");
    latest = 4;
    text = "Edited by a teammate";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
    expect(await screen.findByText("Edited by a teammate")).toBeInTheDocument();
    expect(calls.filter((call) => call.url.endsWith("/summary") && call.method === "GET").length).toBeGreaterThanOrEqual(2);
  });
});
