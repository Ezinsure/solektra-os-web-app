import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { apiRequest, BACKGROUND, SESSION_EXPIRED_EVENT } from "../services/api/client";
import { getSessionExpiry, setSessionExpiry } from "../services/auth/sessionClock";
import { queryClient } from "../services/queryClient";

interface Call {
  url: string;
  method: string;
  body?: unknown;
}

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
    roles: [{ key: "platform_admin", name: "Platform administrator", departmentId: null, teamId: null }],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
    ...extra,
  };
}

const sessions = [
  { id: "s-current", current: true, device: "Chrome on Windows", ip: "10.0.0.2", signedInAt: "2026-12-13T08:00:00.000Z", lastActiveAt: "2026-12-13T08:30:00.000Z", expiresAt: "2026-12-13T16:00:00.000Z" },
  { id: "s-phone", current: false, device: "Safari on iOS", ip: "10.0.0.9", signedInAt: "2026-12-12T08:00:00.000Z", lastActiveAt: "2026-12-12T09:00:00.000Z", expiresAt: "2026-12-13T16:00:00.000Z" },
];

function mockApi(profile: object, respond?: (call: Call) => Response | undefined) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const call: Call = { url, method: (init?.method ?? "GET").toUpperCase(), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined };
      calls.push(call);
      const ok = (data: unknown, message = "ok") => new Response(JSON.stringify({ success: true, message, data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile);
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      const custom = respond?.(call);
      if (custom) return custom;
      if (url.includes("/auth/sessions/end-others")) return ok({ ended: 1 }, "1 other session ended.");
      if (url.includes("/auth/sessions")) return ok(sessions);
      if (url.includes("/auth/session/extend")) return ok({ expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), idleMinutes: 30 });
      return ok([]);
    }),
  );
  return calls;
}

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

describe("Session warning", () => {
  beforeEach(() => {
    queryClient.clear();
    setSessionExpiry(null);
    window.history.pushState({}, "", "/profile");
  });

  it("stays quiet while the session has time left", async () => {
    mockApi(profileWith([]));
    render(<App />);
    await screen.findByRole("heading", { name: "Profile" });
    act(() => setSessionExpiry(inMinutes(20)));
    expect(screen.queryByRole("dialog", { name: "Still there?" })).not.toBeInTheDocument();
  });

  it("warns before the inactivity limit and extends the session on request", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith([]));
    render(<App />);
    await screen.findByRole("heading", { name: "Profile" });
    act(() => setSessionExpiry(Date.now() + 90_000));

    const dialog = await screen.findByRole("dialog", { name: "Still there?" });
    expect(within(dialog).getByText(/no activity/)).toBeInTheDocument();
    expect(within(dialog).getByRole("status")).toHaveTextContent(/about 2 minutes/);

    await user.click(within(dialog).getByRole("button", { name: "Stay signed in" }));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/auth/session/extend") && call.method === "POST")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Still there?" })).not.toBeInTheDocument());
    expect(getSessionExpiry()).toBeGreaterThan(Date.now() + 25 * 60_000);
  });

  it("does not offer to extend a session that has reached its maximum length", async () => {
    const absolute = inMinutes(1.5);
    mockApi(profileWith([], { session: { expiresAt: absolute, idleExpiresAt: inMinutes(30), absoluteExpiresAt: absolute, idleMinutes: 30 } }));
    render(<App />);
    await screen.findByRole("heading", { name: "Profile" });
    act(() => setSessionExpiry(absolute));

    const dialog = await screen.findByRole("dialog", { name: "Your session is ending" });
    expect(within(dialog).getByText(/cannot be extended/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Stay signed in" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Sign out now" })).toBeInTheDocument();
  });

  it("returns to sign-in with the server's reason when the session has ended", async () => {
    mockApi(profileWith([]));
    render(<App />);
    await screen.findByRole("heading", { name: "Profile" });
    act(() => {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message: "You were signed out after a period of inactivity. Sign in again." } }));
    });
    expect(await screen.findByText(/signed out after a period of inactivity/)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Sign in/ })).toBeInTheDocument();
  });

  it("reads the session end from every response and marks polling as background", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ success: true, message: "ok", data: [] }), { status: 200, headers: { "X-Session-Expires-At": "2030-01-01T10:00:00.000Z" } })),
    );
    await apiRequest("/engineering/projects");
    expect(getSessionExpiry()).toBe(Date.parse("2030-01-01T10:00:00.000Z"));
    expect(BACKGROUND).toEqual({ "X-Background-Request": "1" });
  });
});

describe("Active sessions", () => {
  beforeEach(() => {
    queryClient.clear();
    setSessionExpiry(null);
    window.history.pushState({}, "", "/profile");
  });

  it("lists the user's sessions and ends another one", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith([]));
    render(<App />);
    const panel = await screen.findByRole("region", { name: "Where you are signed in" });
    expect(await within(panel).findByText("Chrome on Windows")).toBeInTheDocument();
    expect(within(panel).getByText("This device")).toBeInTheDocument();
    expect(within(panel).getByText("Safari on iOS")).toBeInTheDocument();
    // The current session offers no "end" button; the user signs out instead.
    expect(within(panel).getAllByRole("button", { name: /End session/ })).toHaveLength(1);

    await user.click(within(panel).getByRole("button", { name: "End session on Safari on iOS" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/auth/sessions/s-phone"))).toBe(true));
  });

  it("signs out the other devices in one step", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith([]));
    render(<App />);
    const panel = await screen.findByRole("region", { name: "Where you are signed in" });
    await within(panel).findByText("Safari on iOS");
    await user.click(within(panel).getByRole("button", { name: "Sign out other devices" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/auth/sessions/end-others"))).toBe(true));
  });
});

describe("Audit filters", () => {
  beforeEach(() => {
    queryClient.clear();
    setSessionExpiry(null);
    window.history.pushState({}, "", "/audit");
  });

  it("asks the server for one area and a date range in Kigali time", async () => {
    const user = userEvent.setup();
    const calls = mockApi(profileWith(["audit.view", "departments.view"]));
    render(<App />);
    await user.selectOptions(await screen.findByLabelText("Area"), "Sign-in and sessions");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/audit") && call.url.includes("action=auth."))).toBe(true));

    await user.type(screen.getByLabelText("From"), "2026-12-01");
    await user.type(screen.getByLabelText("To"), "2026-12-10");
    await waitFor(() => {
      const last = calls.filter((call) => call.url.includes("/audit")).at(-1)!;
      const query = new URL(last.url, "http://localhost").searchParams;
      expect(query.get("from")).toBe("2026-12-01T00:00:00.000+02:00");
      expect(query.get("to")).toBe("2026-12-10T23:59:59.999+02:00");
    });
  });

  it("explains a reversed range instead of showing a wrong list", async () => {
    const user = userEvent.setup();
    mockApi(profileWith(["audit.view", "departments.view"]));
    render(<App />);
    await user.type(await screen.findByLabelText("From"), "2026-12-10");
    await user.type(screen.getByLabelText("To"), "2026-12-01");
    expect(await screen.findByText("The end date is before the start date.")).toBeInTheDocument();
  });
});
