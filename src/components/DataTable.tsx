import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Skeleton } from "./Skeleton";

export interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  /** Used for sorting in local mode. */
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface TableFilter<T> {
  label: string;
  options: string[];
  /** Text to show for an option whose value is not readable, such as an identifier. */
  labels?: Record<string, string>;
  /** Used for filtering in local mode. */
  value?: (row: T) => string;
}

/** State and callbacks for a table whose paging, sorting, and filtering run on the server. */
export interface ServerTable {
  page: number;
  pageSize: number;
  total: number;
  sortKey?: string | null;
  sortDirection?: "asc" | "desc";
  search?: string;
  filters?: Record<string, string>;
  onChange: (next: { page?: number; pageSize?: number; sortKey?: string | null; sortDirection?: "asc" | "desc"; search?: string; filters?: Record<string, string> }) => void;
}

interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchText?: (row: T) => string;
  filters?: TableFilter<T>[];
  loading?: boolean;
  empty?: string;
  pageSizeOptions?: number[];
  /** Kept for older callers. Prefer `server`. */
  remoteSearch?: boolean;
  onSearchChange?: (value: string) => void;
  onRowClick?: (row: T) => void;
  rowLabel?: (row: T) => string;
  selectedKey?: string;
  server?: ServerTable;
  caption?: string;
}

const controlClass = "rounded-control border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-primary";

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
  rowLabel,
  selectedKey,
  server,
  caption,
}: DataTableProps<T>) {
  const [localSearch, setLocalSearch] = useState("");
  const [localPageSize, setLocalPageSize] = useState(pageSizeOptions[0] ?? 10);
  const [localPage, setLocalPage] = useState(1);
  const [localSortKey, setLocalSortKey] = useState<string | null>(null);
  const [localSortDirection, setLocalSortDirection] = useState<"asc" | "desc">("asc");
  const [localFilters, setLocalFilters] = useState<Record<string, string>>({});

  const [searchInput, setSearchInput] = useState(server?.search ?? "");
  const debounce = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(debounce.current), []);

  const sortKey = server ? (server.sortKey ?? null) : localSortKey;
  const sortDirection = server ? (server.sortDirection ?? "asc") : localSortDirection;
  const pageSize = server ? server.pageSize : localPageSize;
  const activeFilters = server ? (server.filters ?? {}) : localFilters;

  const filtered = useMemo(() => {
    if (server) return rows;
    const query = localSearch.trim().toLowerCase();
    const matched = rows.filter((row) => {
      const matchesSearch = remoteSearch || query.length === 0 || !searchText || searchText(row).toLowerCase().includes(query);
      const matchesFilters = filters.every((filter) => {
        const selected = localFilters[filter.label];
        return !selected || !filter.value || filter.value(row) === selected;
      });
      return matchesSearch && matchesFilters;
    });
    if (!localSortKey) return matched;
    const column = columns.find((item) => item.key === localSortKey);
    if (!column?.sortValue) return matched;
    return [...matched].sort((left, right) => {
      const a = column.sortValue!(left);
      const b = column.sortValue!(right);
      const order = a < b ? -1 : a > b ? 1 : 0;
      return localSortDirection === "asc" ? order : -order;
    });
  }, [columns, filters, localFilters, localSearch, localSortDirection, localSortKey, remoteSearch, rows, searchText, server]);

  const total = server ? server.total : filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(server ? server.page : localPage, pageCount);
  const visible = server ? rows : filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, total);

  function goToPage(page: number) {
    if (server) server.onChange({ page });
    else setLocalPage(page);
  }

  function changePageSize(size: number) {
    if (server) server.onChange({ pageSize: size, page: 1 });
    else {
      setLocalPageSize(size);
      setLocalPage(1);
    }
  }

  function toggleSort(key: string) {
    const nextDirection = sortKey === key && sortDirection === "asc" ? "desc" : "asc";
    if (server) server.onChange({ sortKey: key, sortDirection: nextDirection, page: 1 });
    else {
      setLocalSortKey(key);
      setLocalSortDirection(nextDirection);
    }
  }

  function changeSearch(value: string) {
    setSearchInput(value);
    onSearchChange?.(value);
    if (server) {
      window.clearTimeout(debounce.current);
      debounce.current = window.setTimeout(() => server.onChange({ search: value, page: 1 }), 300);
    } else {
      setLocalSearch(value);
      setLocalPage(1);
    }
  }

  function changeFilter(label: string, value: string) {
    if (server) server.onChange({ filters: { ...activeFilters, [label]: value }, page: 1 });
    else {
      setLocalFilters((current) => ({ ...current, [label]: value }));
      setLocalPage(1);
    }
  }

  function onRowKey(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (event.target !== event.currentTarget || !onRowClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  }

  const skeletonRows = Math.min(pageSize, 5);

  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        {searchText || server ? (
          <label className="relative min-w-0 flex-1 sm:min-w-56">
            <span className="sr-only">Search</span>
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral" aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Search"
              className="w-full rounded-control border border-line bg-cloud py-2 pr-3 pl-9 text-[13px] outline-none focus:border-primary focus:bg-surface"
            />
          </label>
        ) : (
          <span className="flex-1" />
        )}
        {filters.map((filter) => (
          <select key={filter.label} aria-label={filter.label} value={activeFilters[filter.label] ?? ""} onChange={(event) => changeFilter(filter.label, event.target.value)} className={controlClass}>
            <option value="">{filter.label}</option>
            {filter.options.map((option) => (
              <option key={option} value={option}>
                {filter.labels?.[option] ?? option}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="responsive-table w-full min-w-0 border-collapse text-left text-[14px] md:min-w-[640px]" aria-busy={loading}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="text-[12px] font-medium text-neutral">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className="px-4 py-3 font-medium"
                  aria-sort={column.sortable && sortKey === column.key ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}
                >
                  {column.sortable ? (
                    <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => toggleSort(column.key)}>
                      {column.header}
                      {sortKey === column.key ? sortDirection === "asc" ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" /> : <ChevronsUpDown size={12} aria-hidden="true" className="opacity-50" />}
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
              Array.from({ length: skeletonRows }, (_, index) => (
                <tr key={`skeleton-${index}`} className="border-t border-line">
                  {columns.map((column) => (
                    <td key={column.key} data-label={column.header} className="px-4 py-3">
                      <Skeleton className="h-4 w-full max-w-40" />
                    </td>
                  ))}
                </tr>
              ))
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-[14px] text-neutral md:table-cell">
                  {empty}
                </td>
              </tr>
            ) : (
              visible.map((row) => {
                const key = rowKey(row);
                return (
                  <tr
                    key={key}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={onRowClick ? rowLabel?.(row) : undefined}
                    aria-current={selectedKey === key ? "true" : undefined}
                    className={`border-t border-line ${onRowClick ? "cursor-pointer focus-visible:outline-offset-[-2px]" : ""} ${selectedKey === key ? "bg-primary-soft" : "hover:bg-cloud"}`}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={(event) => onRowKey(event, row)}
                  >
                    {columns.map((column) => (
                      <td key={column.key} data-label={column.header} className="px-4 py-3 align-middle">
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12px] text-neutral">
        <p aria-live="polite" className="tabular">
          {start}–{end} of {total}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            Rows
            <select value={pageSize} onChange={(event) => changePageSize(Number(event.target.value))} className="rounded-control border border-line bg-surface px-2 py-1 text-ink">
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={`${controlClass} font-medium disabled:opacity-50`} disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>
            Previous
          </button>
          <span className="tabular" aria-label={`Page ${currentPage} of ${pageCount}`}>
            {currentPage} / {pageCount}
          </span>
          <button type="button" className={`${controlClass} font-medium disabled:opacity-50`} disabled={currentPage >= pageCount} onClick={() => goToPage(currentPage + 1)}>
            Next
          </button>
        </div>
      </footer>
    </div>
  );
}
