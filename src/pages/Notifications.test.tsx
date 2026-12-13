import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

interface Call {
  url: string;
  method: string;
  body?: unknown;
  headers?: Headers;
}

function profileWith(permissions: string[]) {
  return {
    id: "u1",
    email: "amina@solektra.rw",
    firstName: "Amina",
    lastName: "Uwase",
    status: "ACTIVE",
    timezone: "Africa/Kigali",
    departments: [],
    teams: [],
    roles: [{ key: "employee", name: "Employee", departmentId: null, teamId: null }],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
  };
}

const now = Date.now();
interface Item {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const items = (): Item[] => [
  { id: "n1", title: "Work was assigned to you", body: "ENG-12: Write the rollout plan", link: "/engineering/p1/work/w1", readAt: null, createdAt: new Date(now - 5 * 60_000).toISOString() },
  { id: "n2", title: "New comment on your work", body: "Eric commented on ENG-9", link: null, readAt: new Date(now - 3_600_000).toISOString(), createdAt: new Date(now - 2 * 3_600_000).toISOString() },
];

function mockApi(permissions: string[], options: { unread?: number; preferences?: { inApp: boolean; email: boolean } } = {}) {
  const calls: Call[] = [];
  let preferences = options.preferences ?? { inApp: true, email: false };
  let list = items();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const call: Call = { url, method: (init?.method ?? "GET").toUpperCase(), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined, headers };
      calls.push(call);
      const ok = (data: unknown, message = "ok") => new Response(JSON.stringify({ success: true, message, data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profileWith(permissions));
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (url.endsWith("/notifications/unread-count")) return ok({ count: list.filter((item) => !item.readAt).length + (options.unread ?? 0) });
      if (url.endsWith("/notifications/read-all")) {
        list = list.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }));
        return ok({ updated: 1 });
      }
      if (/\/notifications\/[^/]+\/read$/.test(url)) {
        const id = url.split("/").slice(-2)[0];
        list = list.map((item) => (item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
        return ok({});
      }
      if (url.endsWith("/notifications/preferences")) {
        if (call.method === "PATCH") preferences = call.body as { inApp: boolean; email: boolean };
        return ok(preferences);
      }
      if (url.endsWith("/notifications")) return ok(list);
      return ok([]);
    }),
  );
  return calls;
}

describe("Notification menu", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/");
  });

  it("shows the unread count from one small request, sent as background activity", async () => {
    const calls = mockApi(["notifications.view"], { unread: 2 });
    render(<App />);
    expect(await screen.findByRole("button", { name: "Notifications, 3 unread" })).toBeInTheDocument();
    const count = calls.find((call) => call.url.endsWith("/notifications/unread-count"));
    expect(count?.headers?.get("X-Background-Request")).toBe("1");
    // The list is fetched only when the menu is opened.
    expect(calls.some((call) => call.url.endsWith("/notifications") && call.method === "GET")).toBe(false);
  });

  it("lists notifications when opened, opens one, marks it read, and goes to the ticket", async () => {
    const user = userEvent.setup();
    const calls = mockApi(["notifications.view", "projects.view", "tasks.view"]);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));

    const menu = await screen.findByText("Work was assigned to you");
    expect(screen.getByText("ENG-12: Write the rollout plan")).toBeInTheDocument();
    expect(screen.getByText("5 minutes ago")).toBeInTheDocument();
    await user.click(menu);

    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/notifications/n1/read") && call.method === "POST")).toBe(true));
    await waitFor(() => expect(window.location.pathname).toBe("/engineering/p1/work/w1"));
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("marks everything read in one step", async () => {
    const user = userEvent.setup();
    const calls = mockApi(["notifications.view"]);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Notifications, 1 unread" }));
    const markAll = await screen.findByRole("button", { name: "Mark all as read" });
    await waitFor(() => expect(markAll).toBeEnabled());
    await user.click(markAll);

    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/notifications/read-all") && call.method === "POST")).toBe(true));
    await waitFor(() => expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("tells people when they are caught up, and when the list cannot load", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "ok", data }), { status: 200 });
        if (url.includes("/auth/me")) return ok(profileWith(["notifications.view"]));
        if (url.endsWith("/notifications/unread-count")) return ok({ count: 0 });
        if (url.endsWith("/notifications")) return new Response(JSON.stringify({ success: false, message: "Failed" }), { status: 500 });
        return ok([]);
      }),
    );
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Notifications" }));
    expect(await screen.findByText("Notifications could not be loaded.")).toBeInTheDocument();
  });

  it("has no menu for someone without the permission", async () => {
    const calls = mockApi([]);
    render(<App />);
    await screen.findByRole("button", { name: "Account" });
    expect(screen.queryByRole("button", { name: /^Notifications/ })).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/notifications"))).toBe(false);
  });
});

describe("Notification preferences", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/profile");
  });

  it("saves each choice as it changes and says where email goes", async () => {
    const user = userEvent.setup();
    const calls = mockApi(["notifications.view"]);
    render(<App />);
    const heading = await screen.findByRole("heading", { name: "Notifications" });
    const panel = heading.closest("section") as HTMLElement;
    const email = await within(panel).findByRole("checkbox", { name: /By email/ });
    expect(within(panel).getByText(/amina@solektra.rw/)).toBeInTheDocument();
    expect(email).not.toBeChecked();
    await user.click(email);

    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/notifications/preferences") && call.method === "PATCH")).toBe(true));
    const saved = calls.find((call) => call.method === "PATCH");
    expect(saved?.body).toEqual({ inApp: true, email: true });
    await waitFor(() => expect(within(panel).getByRole("checkbox", { name: /By email/ })).toBeChecked());
  });
});

describe("Reset link", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  it("reads the token from the link, hides the token field, and removes it from the address", async () => {
    const calls = mockApi([]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, method: (init?.method ?? "GET").toUpperCase(), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
        const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "Password reset. You can sign in.", data }), { status: 200 });
        if (url.includes("/auth/me")) return new Response(JSON.stringify({ success: false, message: "Sign in" }), { status: 401 });
        if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
        return ok({ updated: true });
      }),
    );
    const user = userEvent.setup();
    window.history.pushState({}, "", "/reset-password#token=abc123");
    render(<App />);

    const password = await screen.findByLabelText("New password");
    expect(screen.queryByLabelText("Reset token")).not.toBeInTheDocument();
    expect(window.location.hash).toBe("");

    await user.type(password, "BrandNewPass9");
    await user.type(screen.getByLabelText("Confirm password"), "BrandNewPass9");
    await user.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/auth/password-reset/confirm"))).toBe(true));
    const sent = calls.find((call) => call.url.endsWith("/auth/password-reset/confirm"));
    expect(sent?.body).toEqual({ token: "abc123", newPassword: "BrandNewPass9" });
  });

  it("still asks for the token when the page is opened without a link", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/auth/me")) return new Response(JSON.stringify({ success: false, message: "Sign in" }), { status: 401 });
        return new Response(JSON.stringify({ success: true, message: "ok", data: { csrfToken: "t" } }), { status: 200 });
      }),
    );
    window.history.pushState({}, "", "/reset-password");
    render(<App />);
    expect(await screen.findByLabelText("Reset token")).toBeInTheDocument();
  });
});
