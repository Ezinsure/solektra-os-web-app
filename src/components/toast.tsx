import { useEffect, useState } from "react";

type Tone = "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

type Listener = (item: ToastItem) => void;

const listeners = new Set<Listener>();
let nextId = 1;

export function toast(message: string, tone: Tone = "success") {
  const item = { id: nextId++, message, tone };
  for (const listener of listeners) listener(item);
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener: Listener = (item) => {
      setItems((current) => [...current, item].slice(-4));
      window.setTimeout(() => {
        setItems((current) => current.filter((entry) => entry.id !== item.id));
      }, 3200);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[70] grid w-[min(22rem,calc(100vw-2rem))] gap-2">
      {items.map((item) => (
        <p
          key={item.id}
          role="status"
          className={`rounded-md border bg-white px-4 py-3 text-[13px] shadow-pop ${item.tone === "error" ? "border-danger text-danger" : "border-line text-ink"}`}
        >
          {item.message}
        </p>
      ))}
    </div>
  );
}
