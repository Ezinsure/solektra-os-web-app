/**
 * When the signed-in session ends if nothing else happens. The server sends it in the
 * `X-Session-Expires-At` header of every signed-in response. Any request counts as activity and
 * pushes it out, so the clock only needs to be read, never guessed.
 */
type Listener = () => void;

let expiresAt: number | null = null;
const listeners = new Set<Listener>();

export function setSessionExpiry(value: string | number | null): void {
  const next = value === null ? null : typeof value === "number" ? value : Date.parse(value);
  const normalized = next !== null && Number.isFinite(next) ? next : null;
  if (normalized === expiresAt) return;
  expiresAt = normalized;
  listeners.forEach((listener) => listener());
}

export function getSessionExpiry(): number | null {
  return expiresAt;
}

export function subscribeSessionExpiry(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** How long before the end the warning appears. */
export const WARNING_MS = 2 * 60_000;

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
