import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Button({
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) {
  const styles = {
    primary: "bg-primary text-white hover:bg-[#2d4fe0]",
    secondary: "border border-line bg-surface text-ink hover:bg-cloud",
    danger: "bg-danger text-white",
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center rounded-[8px] px-3 py-2 text-[13px] font-medium disabled:opacity-50 ${styles[variant]} ${props.className ?? ""}`}
    />
  );
}

export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="grid gap-1.5 text-[13px]">
      <span className="font-medium text-ink">{label}</span>
      <input
        {...props}
        className="rounded-[8px] border border-line bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-primary"
      />
      {error ? <span className="text-danger">{error}</span> : null}
    </label>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[13px]">
      <span className="font-medium text-ink">{label}</span>
      <select
        {...props}
        className="rounded-[8px] border border-line bg-surface px-3 py-2 text-[14px] text-ink outline-none focus:border-primary"
      >
        {children}
      </select>
    </label>
  );
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[12px] border border-line bg-surface">
      <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {action}
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-[14px] text-neutral">{children}</p>;
}
