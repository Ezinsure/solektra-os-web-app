import { ArrowDown, ArrowUp, Eye, EyeOff, Search, X } from "lucide-react";
import { useEffect, useMemo, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";

const controlClass =
  "w-full rounded-md border border-line bg-white px-3 py-2.5 text-[14px] text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

export function Button({
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const styles = {
    primary: "bg-primary text-white hover:bg-[#2d4fe0]",
    secondary: "border border-line bg-white text-ink hover:bg-cloud",
    danger: "bg-danger text-white hover:bg-[#c95555]",
    ghost: "text-neutral hover:bg-cloud hover:text-ink",
  };
  return (
    <button
      {...props}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${props.className ?? ""}`}
    />
  );
}

export function Field({ label, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="grid gap-1.5 text-[13px]">
      <span className="font-medium text-ink">{label}</span>
      <input {...props} className={controlClass} />
      {error ? <span className="text-danger">{error}</span> : null}
    </label>
  );
}

export function PasswordField({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="grid gap-1.5 text-[13px]">
      <span className="font-medium text-ink">{label}</span>
      <span className="relative">
        <input {...props} type={visible ? "text" : "password"} className={`${controlClass} pr-10`} />
        <button
          type="button"
          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-neutral hover:text-ink"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </span>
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
      <select {...props} className={controlClass}>
        {children}
      </select>
    </label>
  );
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-md border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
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

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "primary" | "teal" | "amber" | "danger" }) {
  const tones = {
    neutral: "bg-cloud text-ink",
    primary: "bg-[#eef2ff] text-primary",
    teal: "bg-[#e8f7f3] text-[#0d7d66]",
    amber: "bg-[#fdf4e6] text-[#9a6b14]",
    danger: "bg-[#fdecec] text-[#b23b3b]",
  };
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[12px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function statusTone(status: string): "neutral" | "primary" | "teal" | "amber" | "danger" {
  if (["DONE", "RESOLVED", "CLOSED", "COMPLETED", "APPROVED", "HEALTHY", "ACTIVE"].includes(status)) return "teal";
  if (["BLOCKED", "REJECTED", "DELAYED", "CANCELLED", "DEACTIVATED"].includes(status)) return "danger";
  if (["IN_PROGRESS", "IN_REVIEW", "UNDER_REVIEW", "AT_RISK", "HIGH", "CRITICAL"].includes(status)) return "amber";
  if (["TODO", "CONFIRMED", "SCHEDULED"].includes(status)) return "primary";
  return "neutral";
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212f]/40 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-md border border-line bg-white p-5 shadow-pop sm:p-6"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <h2 id="dialog-title" className="text-[18px] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          <button type="button" className="cursor-pointer rounded-md p-1 text-neutral hover:bg-cloud hover:text-ink" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface TableFilter<T> {
  label: string;
  options: string[];
  value: (row: T) => string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchText,
  filters = [],
  loading = false,
  empty = "Nothing to show.",
  pageSizeOptions = [10, 20, 50],
  remoteSearch = false,
  onSearchChange,
  onRowClick,
  selectedKey,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchText: (row: T) => string;
  filters?: TableFilter<T>[];
  loading?: boolean;
  empty?: string;
  pageSizeOptions?: number[];
  remoteSearch?: boolean;
  onSearchChange?: (value: string) => void;
  onRowClick?: (row: T) => void;
  selectedKey?: string;
}) {
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState(pageSizeOptions[0] ?? 10);
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matched = rows.filter((row) => {
      const matchesSearch = remoteSearch || query.length === 0 || searchText(row).toLowerCase().includes(query);
      const matchesFilters = filters.every((filter) => {
        const selected = selectedFilters[filter.label];
        return !selected || filter.value(row) === selected;
      });
      return matchesSearch && matchesFilters;
    });
    if (!sortKey) return matched;
    const column = columns.find((item) => item.key === sortKey);
    if (!column?.sortValue) return matched;
    return [...matched].sort((left, right) => {
      const a = column.sortValue!(left);
      const b = column.sortValue!(right);
      const order = a < b ? -1 : a > b ? 1 : 0;
      return sortDirection === "asc" ? order : -order;
    });
  }, [columns, filters, remoteSearch, rows, search, searchText, selectedFilters, sortDirection, sortKey]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const start = filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;

  function toggleSort(key: string) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection("asc");
      return;
    }
    setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
  }

  return (
    <div className="overflow-hidden rounded-md border border-line bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <label className="relative min-w-0 flex-1 sm:min-w-56">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
              onSearchChange?.(event.target.value);
            }}
            placeholder="Search"
            className="w-full rounded-md border border-line bg-cloud py-2 pr-3 pl-9 text-[13px] outline-none focus:border-primary focus:bg-white"
          />
        </label>
        {filters.map((filter) => (
          <select
            key={filter.label}
            aria-label={filter.label}
            value={selectedFilters[filter.label] ?? ""}
            onChange={(event) => {
              setSelectedFilters((current) => ({ ...current, [filter.label]: event.target.value }));
              setPage(1);
            }}
            className="cursor-pointer rounded-md border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-primary"
          >
            <option value="">{filter.label}</option>
            {filter.options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
          <thead className="text-[12px] font-medium text-neutral">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="px-4 py-3 font-medium">
                  {column.sortable ? (
                    <button type="button" className="inline-flex cursor-pointer items-center gap-1" onClick={() => toggleSort(column.key)}>
                      {column.header}
                      {sortKey === column.key ? sortDirection === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : null}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-neutral">
                  Loading
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <Empty>{empty}</Empty>
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={`border-t border-line ${onRowClick ? "cursor-pointer" : ""} ${selectedKey === rowKey(row) ? "bg-[#eef2ff]" : "hover:bg-cloud/70"}`}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((column) => (
                    <td key={column.key} className="px-4 py-3 align-middle">
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12px] text-neutral">
        <p>
          {start}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2">
            Rows
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-line bg-white px-2 py-1"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" variant="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
            Previous
          </Button>
          <span>
            {currentPage} / {pageCount}
          </span>
          <Button type="button" variant="secondary" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
            Next
          </Button>
        </div>
      </footer>
    </div>
  );
}
