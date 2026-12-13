import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "../../components/toast";
import { ApiError, apiRequest, refreshCsrf, SESSION_EXPIRED_EVENT, setCsrfToken } from "../api/client";
import { queryClient } from "../queryClient";
import { getSessionExpiry, setSessionExpiry, subscribeSessionExpiry } from "./sessionClock";

export interface Grant {
  permission: string;
  departmentId: string | null;
  teamId: string | null;
}

export interface SessionProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  timezone: string;
  departments: { id: string; name: string; code: string }[];
  teams: { id: string; name: string; departmentId: string }[];
  roles: { key: string; name: string; departmentId: string | null; teamId: string | null }[];
  grants: Grant[];
  session?: { expiresAt: string; idleExpiresAt: string; absoluteExpiresAt: string; idleMinutes: number };
}

interface SessionState {
  profile: SessionProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function can(profile: SessionProfile | null, permission: string) {
  return Boolean(profile?.grants.some((grant) => grant.permission === permission));
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const signedIn = useRef(false);

  useEffect(() => {
    signedIn.current = profile !== null;
  }, [profile]);

  const refresh = useCallback(async () => {
    try {
      const result = await apiRequest<SessionProfile>("/auth/me");
      // Set at once so an expiry that arrives right after sign-in is not missed.
      signedIn.current = true;
      setProfile(result.data);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    function onExpired(event: Event) {
      if (!signedIn.current) return;
      signedIn.current = false;
      setCsrfToken(null);
      setSessionExpiry(null);
      queryClient.clear();
      setProfile(null);
      const reason = (event as CustomEvent<{ message?: string } | undefined>).detail?.message;
      toast(reason ?? "Your session has ended. Sign in again to continue.", "warning");
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // When the session reaches its end without another request, ask the server. It answers 401 and
  // the person lands on the sign-in screen with the reason, instead of finding out on the next click.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function arm() {
      if (timer) clearTimeout(timer);
      const expiry = getSessionExpiry();
      if (expiry === null || !signedIn.current) return;
      timer = setTimeout(async () => {
        try {
          await apiRequest("/auth/me");
        } catch (error) {
          // Only an answer from the server ends the session. Being offline does not.
          if (error instanceof ApiError && error.status === 401) {
            window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message: error.code === "SESSION_EXPIRED" ? error.message : undefined } }));
          }
        }
      }, Math.max(1_000, expiry - Date.now() + 1_500));
    }
    arm();
    const unsubscribe = subscribeSessionExpiry(arm);
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [profile]);
  async function login(email: string, password: string) {
    await refreshCsrf();
    const result = await apiRequest<{ csrfToken: string; user: SessionProfile }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setCsrfToken(result.data.csrfToken);
    queryClient.clear();
    await refresh();
  }

  async function logout() {
    await apiRequest("/auth/logout", { method: "POST" });
    setCsrfToken(null);
    setSessionExpiry(null);
    queryClient.clear();
    setProfile(null);
  }

  return <SessionContext.Provider value={{ profile, loading, refresh, login, logout }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("SessionProvider is missing.");
  }
  return value;
}
