import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { ServerTable } from "../components/DataTable";

interface Options {
  /** Maps a filter label shown in the table to the query parameter the API expects. */
  filterParams?: Record<string, string>;
  /** Maps a column key to the sort name the API expects, when they differ. */
  sortParams?: Record<string, string>;
  defaultPageSize?: number;
  defaultSort?: { key: string; direction: "asc" | "desc" };
}

const PAGE_SIZES = [10, 20, 50];

/**
 * Keeps the page, size, sort, search and filters of a server-driven table in the URL,
 * so a filtered view can be reloaded, shared, and reached with the back button.
 */
export function useServerTable({ filterParams = {}, sortParams = {}, defaultPageSize = 10, defaultSort }: Options = {}) {
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get("page")) || 1);
  const requestedSize = Number(params.get("limit"));
  const pageSize = PAGE_SIZES.includes(requestedSize) ? requestedSize : defaultPageSize;
  const sortKey = params.get("sort") ?? defaultSort?.key ?? null;
  const sortDirection = (params.get("order") as "asc" | "desc" | null) ?? defaultSort?.direction ?? "asc";
  const search = params.get("q") ?? "";
  const filterEntries = Object.entries(filterParams);
  const filters = useMemo(() => {
    const active: Record<string, string> = {};
    for (const [label, name] of filterEntries) {
      const value = params.get(name);
      if (value) active[label] = value;
    }
    return active;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  /** The query string to send to the API. */
  const query = useMemo(() => {
    const next = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (sortKey) {
      next.set("sort", sortParams[sortKey] ?? sortKey);
      next.set("order", sortDirection);
    }
    if (search) next.set("search", search);
    for (const [label, name] of filterEntries) {
      if (filters[label]) next.set(name, filters[label]);
    }
    return next.toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, sortKey, sortDirection, search, filters]);

  const onChange = useCallback<ServerTable["onChange"]>(
    (change) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          const set = (name: string, value: string | null | undefined) => {
            if (value) next.set(name, value);
            else next.delete(name);
          };
          if (change.page !== undefined) set("page", change.page > 1 ? String(change.page) : null);
          if (change.pageSize !== undefined) set("limit", change.pageSize === defaultPageSize ? null : String(change.pageSize));
          if (change.sortKey !== undefined) {
            set("sort", change.sortKey);
            set("order", change.sortKey ? (change.sortDirection ?? "asc") : null);
          }
          if (change.search !== undefined) set("q", change.search.trim() || null);
          if (change.filters) {
            for (const [label, name] of Object.entries(filterParams)) {
              set(name, change.filters[label]);
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultPageSize, setParams],
  );

  /** Builds the props for `DataTable`'s `server` option once the total is known. */
  const server = useCallback(
    (total: number): ServerTable => ({ page, pageSize, total, sortKey, sortDirection, search, filters, onChange }),
    [page, pageSize, sortKey, sortDirection, search, filters, onChange],
  );

  return { query, server, search, filters, page };
}
