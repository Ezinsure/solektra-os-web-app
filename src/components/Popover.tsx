import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

interface PopoverProps {
  /** Accessible name of the panel. */
  label: string;
  renderTrigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-controls": string; "aria-haspopup": "dialog"; ref: (element: HTMLButtonElement | null) => void }, open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  panelClassName?: string;
  /** Which edge of the trigger the panel lines up with. */
  align?: "left" | "right";
  onOpenChange?: (open: boolean) => void;
}

/**
 * A disclosure panel opened from a button. Closes on Escape and on outside click,
 * and returns focus to the button when closed with the keyboard.
 */
export function Popover({ label, renderTrigger, children, panelClassName = "", align = "right", onOpenChange }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);

  const update = useCallback(
    (value: boolean) => {
      setOpen(value);
      onOpenChange?.(value);
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) update(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        update(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, update]);

  return (
    <div className="relative" ref={root}>
      {renderTrigger(
        {
          onClick: () => update(!open),
          "aria-expanded": open,
          "aria-controls": id,
          "aria-haspopup": "dialog",
          ref: (element) => {
            trigger.current = element;
          },
        },
        open,
      )}
      {open ? (
        <div id={id} data-popover role="dialog" aria-label={label} className={`absolute ${align === "left" ? "left-0" : "right-0"} z-20 mt-2 border border-line bg-surface p-2 shadow-pop ${panelClassName}`}>
          {children(() => update(false))}
        </div>
      ) : null}
    </div>
  );
}
