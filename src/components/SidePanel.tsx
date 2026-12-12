import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "./useDialog";

interface SidePanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  side?: "right" | "left";
  /** Wider panels suit detail views. */
  width?: "md" | "lg";
  actions?: ReactNode;
}

function SidePanelContent({ title, onClose, children, side = "right", width = "md", actions }: Omit<SidePanelProps, "open">) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useDialog(true, ref, onClose);
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button type="button" tabIndex={-1} aria-label="Close panel" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`absolute top-0 flex h-full w-full flex-col border-line bg-surface shadow-pop outline-none ${width === "lg" ? "max-w-2xl" : "max-w-md"} ${side === "right" ? "right-0 border-l" : "left-0 border-r"}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="min-w-0 truncate text-[16px] font-semibold">
            {title}
          </h2>
          <div className="flex items-center gap-1">
            {actions}
            <button type="button" data-dialog-close className="rounded-control p-1.5 text-neutral hover:bg-cloud hover:text-ink" aria-label="Close panel" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

export function SidePanel({ open, ...rest }: SidePanelProps) {
  if (!open) return null;
  return <SidePanelContent {...rest} />;
}
