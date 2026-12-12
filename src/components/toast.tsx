import { TriangleAlert, CircleCheck, Info, X, CircleX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
  /** Milliseconds. Use 0 to keep the toast until it is dismissed. */
  duration?: number;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
  duration: number;
}

type Listener = (item: ToastItem) => void;

/** Durations follow doc/04-implementation/QUALITY_STANDARDS.md section 4.2. */
export const TOAST_DURATIONS: Record<ToastTone, number> = {
  success: 5000,
  info: 5000,
  warning: 8000,
  error: 0,
};

/** Toasts that offer an Undo action stay a little longer so the action can be reached. */
export const TOAST_ACTION_DURATION = 8000;

const listeners = new Set<Listener>();
let nextId = 1;

export function toast(message: string, tone: ToastTone = "success", options: ToastOptions = {}) {
  const duration = options.duration ?? (options.action && tone !== "error" ? TOAST_ACTION_DURATION : TOAST_DURATIONS[tone]);
  const item: ToastItem = { id: nextId++, message, tone, action: options.action, duration };
  for (const listener of listeners) listener(item);
  return item.id;
}

const icons = {
  success: CircleCheck,
  error: CircleX,
  warning: TriangleAlert,
  info: Info,
} as const;

const toneClass: Record<ToastTone, string> = {
  success: "border-teal text-ink [&_svg.tone]:text-teal-ink",
  info: "border-line-strong text-ink [&_svg.tone]:text-primary",
  warning: "border-amber text-ink [&_svg.tone]:text-amber-ink",
  error: "border-danger text-ink [&_svg.tone]:text-danger-ink",
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.duration);
  const startedAt = useRef(0);
  const Icon = icons[item.tone];

  useEffect(() => {
    if (item.duration === 0 || paused) return;
    startedAt.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(item.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(1000, remaining.current - (Date.now() - startedAt.current));
    };
  }, [item.duration, item.id, onDismiss, paused]);

  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      className={`toast-in pointer-events-auto flex items-start gap-3 border bg-surface px-4 py-3 text-[13px] shadow-pop ${toneClass[item.tone]}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={16} className="tone mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 break-words">{item.message}</p>
      {item.action ? (
        <button
          type="button"
          className="shrink-0 font-semibold text-primary underline-offset-2 hover:underline"
          onClick={() => {
            item.action?.onClick();
            onDismiss(item.id);
          }}
        >
          {item.action.label}
        </button>
      ) : null}
      <button type="button" aria-label="Dismiss notification" className="shrink-0 text-neutral hover:text-ink" onClick={() => onDismiss(item.id)}>
        <X size={14} />
      </button>
    </div>
  );
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener: Listener = (item) => setItems((current) => [...current, item].slice(-5));
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const dismiss = useRef((id: number) => setItems((current) => current.filter((entry) => entry.id !== id))).current;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[70] grid w-[min(24rem,calc(100vw-2rem))] gap-2" role="region" aria-label="Notifications">
      {items.map((item) => (
        <ToastCard key={item.id} item={item} onDismiss={dismiss} />
      ))}
    </div>
  );
}
