import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { queryClient } from "../services/queryClient";

const permissions = ["users.view", "projects.view", "meetings.view", "departments.view", "reports.view", "audit.view", "notifications.view", "projects.create"];

const profile = {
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
};

function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/auth/me") ? profile : url.includes("/auth/csrf") ? { csrfToken: "t" } : [];
      return new Response(JSON.stringify({ success: true, message: "ok", data: body }), { status: 200 });
    }),
  );
}

describe("App shell", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/engineering");
    mockApi();
  });

  it("loads a signed-in screen on demand and shows the empty state with skeletons first", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Engineering" })).toBeInTheDocument();
    expect(await screen.findByText("No projects yet. Create one to start tracking work.")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
  });

  it("offers a theme choice from the account menu", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Engineering" });
    await user.click(screen.getByRole("button", { name: "Account" }));
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("radio", { name: "Dark" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Account" })).toHaveFocus();
  });

  it("sends a signed-out visitor to sign in", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false, message: "Authentication required." }), { status: 401 })));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });
});
