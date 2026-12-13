import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

function profileWith(permissions: string[]) {
  return {
    id: "u1",
    email: "admin@solektra.rw",
    firstName: "Amina",
    lastName: "Uwase",
    status: "ACTIVE",
    timezone: "Africa/Kigali",
    departments: [{ id: "d1", name: "Engineering", code: "ENG" }],
    teams: [],
    roles: [{ key: "platform_admin", name: "Platform administrator", departmentId: null, teamId: null }],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
  };
}

const ALL = ["projects.view", "projects.create", "tasks.view", "tasks.create", "meetings.view", "meetings.create", "users.view", "departments.view", "reports.view", "notifications.view", "audit.view"];

function mockApi(permissions: string[] = ALL) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      const ok = (data: unknown, message = "ok") => new Response(JSON.stringify({ success: true, message, data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profileWith(permissions));
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (url.includes("/workspace/search")) {
        return ok([
          { type: "work", id: "w1", title: "Write the rollout plan", subtitle: "ENG-12", link: "/engineering/p1/work/w1", updatedAt: new Date().toISOString() },
          { type: "project", id: "p1", title: "Platform", subtitle: "ENG", link: "/engineering/p1", updatedAt: new Date().toISOString() },
        ]);
      }
      if (url.includes("/engineering/projects/options")) return ok([{ id: "p1", key: "ENG", name: "Platform" }]);
      if (url.includes("/engineering/work") && method === "POST") return ok({ id: "w2", title: "New ticket", number: 13 }, "Work item created.");
      if (url.includes("/notifications/unread-count")) return ok({ count: 0 });
      return ok([]);
    }),
  );
  return calls;
}

describe("Command palette", () => {
  beforeEach(() => {
    queryClient.clear();
    window.localStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("opens from the header and from Ctrl+K, including while a field is focused", async () => {
    const user = userEvent.setup();
    mockApi();
    render(<App />);
    await screen.findByRole("button", { name: "Open command palette" });
    await user.click(screen.getByRole("button", { name: "Open command palette" }));
    expect(await screen.findByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument());

    // Focus the skip link area then open with the shortcut from a text field.
    const field = document.createElement("input");
    document.body.appendChild(field);
    field.focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    field.remove();
  });

  it("searches with / and opens a ticket by reference", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Open command palette" }));
    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    const input = within(dialog).getByPlaceholderText(/Type a command/);
    await user.type(input, "/ENG-12");
    await waitFor(() => expect(calls.some((call) => call.url.includes("/workspace/search?q=ENG-12"))).toBe(true));
    expect(await within(dialog).findByText("Write the rollout plan")).toBeInTheDocument();
    await user.click(within(dialog).getByText("Write the rollout plan"));
    await waitFor(() => expect(window.location.pathname).toBe("/engineering/p1/work/w1"));
  });

  it("runs a navigation command and lists recent items first", async () => {
    const user = userEvent.setup();
    mockApi();
    window.localStorage.setItem(
      "solektra.recent",
      JSON.stringify([{ type: "work", id: "w1", title: "Recent ticket", subtitle: "ENG-1", link: "/engineering/p1/work/w1" }]),
    );
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Open command palette" }));
    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    expect(within(dialog).getByText("Recent ticket")).toBeInTheDocument();
    await user.type(within(dialog).getByPlaceholderText(/Type a command/), "Go to Meetings");
    await user.click(within(dialog).getByText("Go to Meetings"));
    await waitFor(() => expect(window.location.pathname).toBe("/meetings"));
  });

  it("opens quick create for a ticket and submits with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const calls = mockApi();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Open command palette" }));
    const palette = await screen.findByRole("dialog", { name: "Command palette" });
    await user.click(within(palette).getByText("Create a ticket"));
    const create = await screen.findByRole("dialog", { name: "Create a ticket" });
    await user.type(within(create).getByLabelText("Title"), "Ship the palette");
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/engineering/work") && call.method === "POST")).toBe(true));
    const body = calls.find((call) => call.url.endsWith("/engineering/work") && call.method === "POST")?.body as { title: string };
    expect(body.title).toBe("Ship the palette");
  });

  it("lists shortcuts and can turn single-key shortcuts off", async () => {
    const user = userEvent.setup();
    mockApi();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Open command palette" }));
    const palette = await screen.findByRole("dialog", { name: "Command palette" });
    await user.click(within(palette).getByText("Keyboard shortcuts"));
    const help = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(help).getByText("Open the command palette")).toBeInTheDocument();
    const toggle = within(help).getByRole("checkbox", { name: /Single-key shortcuts/ });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(window.localStorage.getItem("solektra.singleKeyShortcuts")).toBe("off");
  });
});
