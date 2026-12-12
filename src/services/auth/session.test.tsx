import { act, render, screen, waitFor } from "@testing-library/react";
import { Toaster } from "../../components/toast";
import { SESSION_EXPIRED_EVENT } from "../api/client";
import { SessionProvider, useSession } from "./session";

const profile = {
  id: "u1",
  email: "a@solektra.rw",
  firstName: "Amina",
  lastName: "Uwase",
  status: "ACTIVE",
  timezone: "Africa/Kigali",
  departments: [],
  teams: [],
  roles: [],
  grants: [],
};

function Probe() {
  const { profile: current, loading } = useSession();
  return <p>{loading ? "loading" : current ? `signed in as ${current.firstName}` : "signed out"}</p>;
}

describe("session expiry", () => {
  it("signs the user out and explains why when a signed-in request returns 401", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true, message: "ok", data: profile }), { status: 200 })));
    render(
      <SessionProvider>
        <Toaster />
        <Probe />
      </SessionProvider>,
    );
    expect(await screen.findByText("signed in as Amina")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    });
    await waitFor(() => expect(screen.getByText("signed out")).toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Your session has ended. Sign in again to continue.");
  });

  it("does nothing when nobody was signed in", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false, message: "Authentication required." }), { status: 401 })));
    render(
      <SessionProvider>
        <Toaster />
        <Probe />
      </SessionProvider>,
    );
    expect(await screen.findByText("signed out")).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
