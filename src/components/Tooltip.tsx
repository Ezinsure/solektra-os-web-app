import { cloneElement, useEffect, useId, useState, type ReactElement } from "react";

/** Shows a short label on hover and keyboard focus. Escape hides it. The child must accept `aria-describedby`. */
export function Tooltip({ label, children, side = "top" }: { label: string; children: ReactElement<{ "aria-describedby"?: string }>; side?: "top" | "bottom" }) {
  const id = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {cloneElement(children, { "aria-describedby": id })}
      <span
        role="tooltip"
        id={id}
        className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 border border-line-strong bg-ink px-2 py-1 text-[12px] whitespace-nowrap text-cloud ${side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"} ${open ? "visible" : "invisible"}`}
      >
        {label}
      </span>
    </span>
  );
}
