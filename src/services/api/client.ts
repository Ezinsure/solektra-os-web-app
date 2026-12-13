import { setSessionExpiry } from "../auth/sessionClock";

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiFailure {
  success: false;
  message: string;
  errors?: Record<string, string[]>;
  code?: string;
  data?: unknown;
}

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  /** Machine readable reason, for example VERSION_CONFLICT. */
  code?: string;
  /** Extra detail from the server, such as the current ticket on a conflict. */
  data?: unknown;

  constructor(status: number, message: string, errors?: Record<string, string[]>, code?: string, data?: unknown) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.code = code;
    this.data = data;
  }
}

/** Fired when a signed-in request is answered with 401, meaning the session ended. */
export const SESSION_EXPIRED_EVENT = "solektra:session-expired";

/** Returns the first server-side validation message for a field, if the error carries one. */
export function fieldError(error: unknown, field: string): string | undefined {
  if (error instanceof ApiError) return error.errors?.[field]?.[0];
  return undefined;
}

/**
 * Marks a request the person did not make, such as polling. The server does not count it as activity,
 * so a tab left open does not keep a session alive past the inactivity limit.
 */
export const BACKGROUND = { "X-Background-Request": "1" } as const;

const API_URL = import.meta.env.VITE_API_URL ?? "/api/v1";
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

async function readPayload(response: Response) {
  const text = await response.text();
  if (!text) {
    return { success: response.ok, message: response.statusText, data: null };
  }
  return JSON.parse(text) as ApiSuccess<unknown> | ApiFailure;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<ApiSuccess<T>> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD") {
    if (!csrfToken) {
      await refreshCsrf();
    }
    headers.set("x-csrf-token", csrfToken ?? "");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const payload = await readPayload(response);
  const expires = response.headers.get("X-Session-Expires-At");
  if (expires) setSessionExpiry(expires);
  if (response.status === 401 && !path.startsWith("/auth/")) {
    const reason = (payload as ApiFailure).code === "SESSION_EXPIRED" ? (payload as ApiFailure).message : undefined;
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { message: reason } }));
  }
  if (!response.ok || !payload.success) {
    const failure = payload as ApiFailure;
    throw new ApiError(response.status, failure.message || "Request failed.", failure.errors, failure.code, failure.data);
  }
  return payload as ApiSuccess<T>;
}

export async function refreshCsrf() {
  const response = await fetch(`${API_URL}/auth/csrf`, { credentials: "include" });
  const payload = (await response.json()) as ApiSuccess<{ csrfToken: string }>;
  csrfToken = payload.data.csrfToken;
  return csrfToken;
}
