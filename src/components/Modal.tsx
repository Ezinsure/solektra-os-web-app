import { X } from "lucide-react";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "./useDialog";

const sizes = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" } as const;

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  description?: string;
  size?: keyof typeof sizes;
  /** Force the unsaved-input guard on or off. By default it turns on when the user edits a field. */
  dirty?: boolean;
  /** A save error shown inside the dialog so the user sees it and keeps their input. */
  error?: string;
}

function ModalContent({ title, onClose, children, description, size = "md", dirty, error }: Omit<ModalProps, "open">) {
  const titleId = useId();
  const descriptionId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [edited, setEdited] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hasChanges = dirty ?? edited;

  const requestClose = useCallback(() => {
    if (hasChanges) setConfirming(true);
    else onClose();
  }, [hasChanges, onClose]);

  const handleEscape = useCallback(() => {
    if (confirming) setConfirming(false);
    else requestClose();
  }, [confirming, requestClose]);

  useDialog(true, containerRef, handleEscape);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        // An outside click never discards typed input.
        if (event.target === event.currentTarget && !hasChanges) onClose();
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`max-h-[92vh] w-full ${sizes[size]} overflow-auto rounded-panel border border-line bg-surface p-5 shadow-pop outline-none sm:p-6`}
        onInput={() => setEdited(true)}
        onChange={() => setEdited(true)}
      >
        <header className="mb-5 flex items-start justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[18px] font-semibold tracking-[-0.02em]">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-[13px] text-neutral">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            data-dialog-close
            className="rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink"
            aria-label="Close dialog"
            onClick={requestClose}
          >
            <X size={16} />
          </button>
        </header>
        {error ? (
          <p role="alert" className="mb-4 border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">
            {error}
          </p>
        ) : null}
        {children}
        {confirming ? (
          <div role="alertdialog" aria-label="Discard changes" className="mt-5 grid gap-3 border border-amber bg-amber-soft p-4 text-[13px]">
            <p className="font-medium text-amber-ink">Discard what you typed?</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" ref={(element) => element?.focus()} className="rounded-control border border-line-strong bg-surface px-3 py-1.5 font-medium" onClick={() => setConfirming(false)}>
                Keep editing
              </button>
              <button type="button" className="rounded-control bg-danger-ink px-3 py-1.5 font-medium text-on-accent" onClick={onClose}>
                Discard
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function Modal({ open, ...rest }: ModalProps) {
  if (!open) return null;
  return <ModalContent {...rest} />;
}
