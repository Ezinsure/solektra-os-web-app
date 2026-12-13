import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

export { DataTable, type Column, type ServerTable, type TableFilter } from "./DataTable";
export { Modal } from "./Modal";

const controlClass =
  "w-full rounded-control border bg-surface px-3 py-2.5 text-[14px] text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60";

function controlBorder(error?: string) {
  return error ? "border-danger" : "border-line";
}

export function Button({
  variant = "primary",
  loading = false,
  loadingLabel,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean; loadingLabel?: string }) {
  const styles = {
    primary: "bg-primary text-on-accent hover:bg-primary-hover",
    secondary: "border border-line-strong bg-surface text-ink hover:bg-cloud",
    danger: "bg-danger-ink text-on-accent hover:opacity-90",
    ghost: "text-neutral hover:bg-cloud hover:text-ink",
  };
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-control px-3.5 py-2 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${props.className ?? ""}`}
    >
      {loading ? <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}

function FieldShell({ label, error, hint, id, children, labelAction }: { label: string; error?: string; hint?: string; id: string; children: ReactNode; labelAction?: ReactNode }) {
  return (
    <div className="grid gap-1.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-medium text-ink">
          {label}
        </label>
        {labelAction}
      </div>
      {children}
      {hint && !error ? (
        <span id={`${id}-hint`} className="text-neutral">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className="text-danger-ink">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: string) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export function Field({ label, error, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell label={label} error={error} hint={hint} id={id}>
      <input {...props} id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} className={`${controlClass} ${controlBorder(error)}`} />
    </FieldShell>
  );
}

export function TextareaField({ label, error, hint, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell label={label} error={error} hint={hint} id={id}>
      <textarea rows={4} {...props} id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} className={`${controlClass} ${controlBorder(error)} resize-y`} />
    </FieldShell>
  );
}

export function PasswordField({ label, error, hint, labelAction, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string; labelAction?: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell label={label} error={error} hint={hint} id={id} labelAction={labelAction}>
      <span className="relative">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={`${controlClass} ${controlBorder(error)} pr-10`}
        />
        <button
          type="button"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-control p-1 text-neutral hover:text-ink"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </span>
    </FieldShell>
  );
}

export function SelectField({
  label,
  error,
  hint,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; hint?: string; children: ReactNode }) {
  const generated = useId();
  const id = props.id ?? generated;
  return (
    <FieldShell label={label} error={error} hint={hint} id={id}>
      <select {...props} id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} className={`${controlClass} ${controlBorder(error)}`}>
        {children}
      </select>
    </FieldShell>
  );
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-panel border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 id={headingId} className="text-[15px] font-semibold">{title}</h2>
        {action}
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">{title}</h1>
        {description ? <p className="mt-1 text-[14px] text-neutral">{description}</p> : null}
      </div>
      {action}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-[14px] text-neutral">{children}</p>;
}

type Tone = "neutral" | "primary" | "teal" | "amber" | "danger";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-cloud text-ink border-line",
    primary: "bg-primary-soft text-primary border-transparent",
    teal: "bg-teal-soft text-teal-ink border-transparent",
    amber: "bg-amber-soft text-amber-ink border-transparent",
    danger: "bg-danger-soft text-danger-ink border-transparent",
  };
  return <span className={`inline-flex rounded-control border px-2 py-0.5 text-[12px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function statusTone(status: string): Tone {
  if (["DONE", "RESOLVED", "CLOSED", "COMPLETED", "APPROVED", "HEALTHY", "ACTIVE"].includes(status)) return "teal";
  if (["BLOCKED", "REJECTED", "DELAYED", "CANCELLED", "DEACTIVATED"].includes(status)) return "danger";
  if (["IN_PROGRESS", "IN_REVIEW", "UNDER_REVIEW", "AT_RISK", "HIGH", "CRITICAL"].includes(status)) return "amber";
  if (["TODO", "CONFIRMED", "SCHEDULED"].includes(status)) return "primary";
  return "neutral";
}
