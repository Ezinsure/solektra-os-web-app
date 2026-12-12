import { Pencil } from "lucide-react";
import { useRef, useState, type ElementType, type KeyboardEvent } from "react";
import { Button } from "../../components/ui";

interface InlineTextProps {
  value: string;
  /** Called with the trimmed text when it changed. */
  onSave: (value: string) => void;
  /** Names the field for assistive technology, for example "title". */
  label: string;
  multiline?: boolean;
  editable?: boolean;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  /** The element that shows the text when not editing. */
  as?: ElementType;
  textClassName?: string;
}

/**
 * Text that becomes a field when edited in place. Enter saves a single line, Ctrl+Enter saves several lines,
 * Escape cancels. The draft is kept if the text on the server changes while editing.
 */
export function InlineText({ value, onSave, label, multiline = false, editable = true, required = false, maxLength, placeholder, as: Tag = "p", textClassName = "" }: InlineTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);

  function start() {
    setDraft(value);
    setError("");
    setEditing(true);
  }

  function stop(returnFocus: boolean) {
    setEditing(false);
    if (returnFocus) window.setTimeout(() => trigger.current?.focus(), 0);
  }

  function save() {
    const next = draft.trim();
    if (required && next === "") {
      setError(`The ${label} cannot be empty.`);
      return;
    }
    if (next !== value) onSave(next);
    stop(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      stop(true);
    } else if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      save();
    }
  }

  if (!editing) {
    return (
      <div className="group flex items-start gap-2">
        <Tag className={`min-w-0 whitespace-pre-wrap break-words ${value ? "" : "text-neutral"} ${textClassName}`}>{value || placeholder || `No ${label}`}</Tag>
        {editable ? (
          <button
            ref={trigger}
            type="button"
            onClick={start}
            aria-label={`Edit ${label}`}
            className="mt-0.5 shrink-0 rounded-control p-1 text-neutral opacity-60 hover:bg-cloud hover:text-ink hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  }

  const fieldClass = "w-full rounded-control border border-primary bg-surface px-2 py-1.5 text-[14px] outline-none";
  return (
    <div className="grid gap-2">
      {multiline ? (
        <textarea
          autoFocus
          aria-label={label}
          aria-invalid={error ? true : undefined}
          value={draft}
          maxLength={maxLength}
          rows={5}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className={fieldClass}
        />
      ) : (
        <input
          autoFocus
          aria-label={label}
          aria-invalid={error ? true : undefined}
          value={draft}
          maxLength={maxLength}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            // Leaving the field saves it, unless focus moved to Cancel.
            if (!event.relatedTarget || !(event.relatedTarget as HTMLElement).dataset.inlineCancel) save();
          }}
          className={fieldClass}
        />
      )}
      {error ? (
        <p role="alert" className="text-[12px] text-danger-ink">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button type="button" onClick={save} className="px-2.5 py-1 text-[12px]">
          Save
        </Button>
        <Button type="button" variant="secondary" data-inline-cancel onMouseDown={(event) => event.preventDefault()} onClick={() => stop(true)} className="px-2.5 py-1 text-[12px]">
          Cancel
        </Button>
        {multiline ? <span className="text-[12px] text-neutral">Ctrl+Enter to save, Esc to cancel</span> : null}
      </div>
    </div>
  );
}
