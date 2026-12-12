import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { useServerTable } from "./useServerTable";

function setup(initial: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[initial]}>{children}</MemoryRouter>;
  return renderHook(
    () => ({
      table: useServerTable({ filterParams: { Status: "status" }, sortParams: { reference: "number" }, defaultSort: { key: "name", direction: "asc" } }),
      location: useLocation(),
    }),
    { wrapper },
  );
}

describe("useServerTable", () => {
  it("builds the API query from the URL", () => {
    const { result } = setup("/?page=3&limit=20&sort=reference&order=desc&q=board&status=TODO");
    const query = new URLSearchParams(result.current.table.query);
    expect(Object.fromEntries(query)).toEqual({ page: "3", limit: "20", sort: "number", order: "desc", search: "board", status: "TODO" });
    expect(result.current.table.server(55)).toMatchObject({ page: 3, pageSize: 20, total: 55, sortKey: "reference", search: "board", filters: { Status: "TODO" } });
  });

  it("falls back to the defaults and ignores unsupported page sizes", () => {
    const { result } = setup("/?limit=999&page=-4");
    expect(Object.fromEntries(new URLSearchParams(result.current.table.query))).toEqual({ page: "1", limit: "10", sort: "name", order: "asc" });
  });

  it("writes changes to the URL and returns to the first page when filtering", () => {
    const { result } = setup("/?page=4");
    act(() => result.current.table.server(100).onChange({ filters: { Status: "DONE" }, page: 1 }));
    expect(result.current.location.search).toBe("?status=DONE");
    act(() => result.current.table.server(100).onChange({ page: 2 }));
    expect(result.current.location.search).toBe("?status=DONE&page=2");
    act(() => result.current.table.server(100).onChange({ search: "  api ", page: 1 }));
    expect(new URLSearchParams(result.current.location.search).get("q")).toBe("api");
    act(() => result.current.table.server(100).onChange({ filters: { Status: "" }, page: 1 }));
    expect(new URLSearchParams(result.current.location.search).has("status")).toBe(false);
  });

  it("stores the sort and clears it", () => {
    const { result } = setup("/");
    act(() => result.current.table.server(10).onChange({ sortKey: "reference", sortDirection: "desc", page: 1 }));
    expect(result.current.location.search).toBe("?sort=reference&order=desc");
    expect(new URLSearchParams(result.current.table.query).get("sort")).toBe("number");
  });
});
