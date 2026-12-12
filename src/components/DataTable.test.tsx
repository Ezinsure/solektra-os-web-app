import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable, type Column } from "./DataTable";

interface Row {
  id: string;
  name: string;
}

const columns: Column<Row>[] = [
  { key: "name", header: "Name", sortable: true, sortValue: (row) => row.name, render: (row) => row.name },
];

const rows: Row[] = [
  { id: "1", name: "Charlie" },
  { id: "2", name: "Alpha" },
  { id: "3", name: "Bravo" },
];

describe("DataTable", () => {
  it("opens a row with the keyboard", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<DataTable rows={rows} columns={columns} rowKey={(row) => row.id} searchText={(row) => row.name} onRowClick={onRowClick} rowLabel={(row) => `Open ${row.name}`} />);
    const row = screen.getByRole("row", { name: "Open Alpha" });
    expect(row).toHaveAttribute("tabindex", "0");
    row.focus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
    await user.keyboard(" ");
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("sorts locally and announces the sort direction", async () => {
    const user = userEvent.setup();
    render(<DataTable rows={rows} columns={columns} rowKey={(row) => row.id} searchText={(row) => row.name} />);
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "ascending");
    const names = screen.getAllByRole("row").slice(1).map((row) => within(row).getByText(/Alpha|Bravo|Charlie/).textContent);
    expect(names).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("shows skeleton rows while loading instead of text", () => {
    const { container } = render(<DataTable rows={[]} columns={columns} rowKey={(row) => row.id} loading />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(0);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("shows the empty message", () => {
    render(<DataTable rows={[]} columns={columns} rowKey={(row) => row.id} empty="No people yet." />);
    expect(screen.getByText("No people yet.")).toBeInTheDocument();
  });

  it("reports page, sort, and search changes in server mode without slicing the rows", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        server={{ page: 2, pageSize: 3, total: 9, onChange }}
      />,
    );
    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(screen.getByText("4–6 of 9")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(onChange).toHaveBeenLastCalledWith({ page: 3 });

    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(onChange).toHaveBeenLastCalledWith({ sortKey: "name", sortDirection: "asc", page: 1 });

    await user.type(screen.getByRole("searchbox"), "al");
    await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ search: "al", page: 1 }));
  });
});
