import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../app/App";
import { queryClient } from "../services/queryClient";

const dept = { id: "d1", name: "Engineering", code: "ENG" };

function profile(permissions: string[]) {
  return {
    id: "admin-1",
    firstName: "Ada",
    lastName: "Admin",
    email: "admin@solektra.rw",
    status: "ACTIVE",
    timezone: "Africa/Kigali",
    departments: [dept],
    teams: [],
    roles: [{ key: "platform_admin", name: "Platform Admin", departmentId: null, teamId: null }],
    grants: permissions.map((permission) => ({ permission, departmentId: null, teamId: null })),
  };
}

const person = (id: string, firstName: string, status = "ACTIVE") => ({
  id,
  firstName,
  lastName: "Tester",
  email: `${firstName.toLowerCase()}@solektra.rw`,
  status,
  departmentMemberships: [{ departmentId: "d1", department: dept }],
  teamMemberships: [],
  roleAssignments: [{ departmentId: "d1", role: { key: "employee", name: "Employee" } }],
});

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function mockApi(permissions: string[]) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "Done.", data }), { status: 200 });
      if (url.includes("/auth/me")) return ok(profile(permissions));
      if (url.includes("/auth/csrf")) return ok({ csrfToken: "t" });
      if (method !== "GET") return ok({});
      if (url.includes("/users")) return ok([person("u1", "Jean"), person("u2", "Grace", "DEACTIVATED"), { ...person("admin-1", "Ada"), lastName: "Admin" }]);
      if (url.includes("/teams/t1"))
        return ok({ id: "t1", name: "Core", description: null, departmentId: "d1", leaderId: null, leader: null, department: dept, _count: { memberships: 0 }, members: [] });
      if (url.includes("/teams"))
        return ok([{ id: "t1", name: "Core", description: null, departmentId: "d1", leaderId: null, leader: null, department: dept, _count: { memberships: 2 } }]);
      if (url.includes("/departments")) return ok([{ ...dept, description: null, _count: { memberships: 3, teams: 1 } }]);
      if (url.includes("/roles")) return ok([]);
      return ok([]);
    }),
  );
  return calls;
}

const all = ["users.view", "users.create", "users.update", "users.deactivate", "users.delete", "departments.view", "departments.manage", "teams.view", "teams.manage", "roles.view", "notifications.view"];

describe("People administration", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/people");
  });

  it("deactivates a person after confirmation and reactivates another without asking", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Deactivate Jean Tester" }));
    const dialog = await screen.findByRole("dialog", { name: "Deactivate Jean Tester?" });
    expect(calls.some((call) => call.url.endsWith("/deactivate"))).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/users/u1/deactivate"))).toBe(true));

    await user.click(screen.getByRole("button", { name: "Reactivate Grace Tester" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/users/u2/reactivate"))).toBe(true));
  });

  it("deletes only after the person confirms, and never offers it for the signed-in account", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await screen.findByRole("button", { name: "Delete Jean Tester" });
    expect(screen.queryByRole("button", { name: "Delete Ada Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate Ada Admin" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete Jean Tester" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Jean Tester?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/users/u1"))).toBe(true));
  });

  it("edits a person with their current details filled in", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit Jean Tester" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Jean Tester" });
    expect(within(dialog).getByLabelText("First name")).toHaveValue("Jean");
    expect(within(dialog).getByLabelText("Email")).toHaveValue("jean@solektra.rw");
    expect(await within(dialog).findByLabelText("Engineering")).toBeChecked();
    expect(within(dialog).queryByRole("option", { name: "Team Lead" })).not.toBeInTheDocument();
    const first = within(dialog).getByLabelText("First name");
    await user.clear(first);
    await user.type(first, "Jeanne");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH" && call.url.endsWith("/users/u1"))).toBe(true));
    const body = calls.find((call) => call.method === "PATCH")?.body;
    expect(body).toMatchObject({ firstName: "Jeanne", departmentIds: ["d1"], roles: [{ roleKey: "employee", departmentId: "d1" }] });
    expect(body).not.toHaveProperty("password");
  });

  it("hides the actions from someone who cannot manage people", async () => {
    mockApi(["users.view", "departments.view", "teams.view", "notifications.view"]);
    render(<App />);
    await screen.findByText("Jean Tester");
    expect(screen.queryByRole("button", { name: /^(Edit|Delete|Deactivate)/ })).not.toBeInTheDocument();
  });
});

describe("Company administration", () => {
  beforeEach(() => {
    queryClient.clear();
    window.history.pushState({}, "", "/company");
  });

  it("opens a team and adds a member without editing the person", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Core" }));
    const dialog = await screen.findByRole("dialog", { name: "Core members" });
    await user.selectOptions(await within(dialog).findByLabelText("Add a member"), "u1");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/teams/t1/members"))).toBe(true));
    expect(calls.find((call) => call.method === "POST" && call.url.endsWith("/teams/t1/members"))?.body).toEqual({ userId: "u1" });
  });

  it("names a team leader when editing a team", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit Core" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Core" });
    await user.selectOptions(await within(dialog).findByLabelText("Team lead"), "u1");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PATCH" && call.url.endsWith("/teams/t1"))).toBe(true));
    expect(calls.find((call) => call.method === "PATCH")?.body).toMatchObject({ name: "Core", leaderId: "u1" });
  });

  it("asks before deleting a department or a team", async () => {
    const user = userEvent.setup();
    const calls = mockApi(all);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Delete Core" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Core?" });
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/teams/t1"))).toBe(true));
    await user.click(screen.getByRole("button", { name: "Delete Engineering" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Delete Engineering?" })).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/departments/d1"))).toBe(true));
  });

  it("does not offer team or department changes without the permission", async () => {
    mockApi(["departments.view", "teams.view", "notifications.view"]);
    render(<App />);
    await screen.findByText("Core");
    expect(screen.queryByRole("button", { name: /^(Edit|Delete) / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add team" })).not.toBeInTheDocument();
  });
});
