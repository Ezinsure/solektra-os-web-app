import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CategoryChart, ChartFrame, DistributionBar, ScatterChart } from "./Charts";

const series = [
  { id: "created", label: "Created", color: "var(--t-primary)" },
  { id: "resolved", label: "Resolved", color: "var(--t-teal)" },
];
const rows = [
  { x: "2026-12-07", created: 3, resolved: 1 },
  { x: "2026-12-14", created: 5, resolved: 4 },
];

describe("ChartFrame", () => {
  it("shows a title, a legend for several series, and the chart", () => {
    render(
      <ChartFrame title="Created versus resolved" description="Weekly counts" series={series}>
        <p>the chart</p>
      </ChartFrame>,
    );
    expect(screen.getByRole("heading", { name: "Created versus resolved" })).toBeInTheDocument();
    const legend = screen.getByRole("list", { name: "Legend" });
    expect(within(legend).getByText("Created")).toBeInTheDocument();
    expect(within(legend).getByText("Resolved")).toBeInTheDocument();
    expect(screen.getByText("the chart")).toBeInTheDocument();
  });

  it("shows a loading skeleton, an error, or an empty message instead of the chart", () => {
    const { rerender } = render(
      <ChartFrame title="Flow" loading>
        <p>the chart</p>
      </ChartFrame>,
    );
    expect(screen.getByLabelText("Loading Flow")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("the chart")).not.toBeInTheDocument();

    rerender(
      <ChartFrame title="Flow" error>
        <p>the chart</p>
      </ChartFrame>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded");

    rerender(
      <ChartFrame title="Flow" empty="Nothing finished in this period.">
        <p>the chart</p>
      </ChartFrame>,
    );
    expect(screen.getByText("Nothing finished in this period.")).toBeInTheDocument();
    expect(screen.queryByText("the chart")).not.toBeInTheDocument();
  });
});

describe("CategoryChart", () => {
  it("labels both axes and gives screen readers the same values in a table", () => {
    render(<CategoryChart title="Created versus resolved by week" rows={rows} series={series} bars xLabel="Week starting Monday" yLabel="Tickets" formatX={(x) => `Wk ${x.slice(5)}`} />);
    expect(screen.getByRole("img", { name: "Created versus resolved by week" })).toBeInTheDocument();
    expect(screen.getByText("Week starting Monday")).toBeInTheDocument();
    expect(screen.getByText("Tickets")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Created versus resolved by week" });
    expect(within(table).getByRole("row", { name: /Wk 12-14 5 4/ })).toBeInTheDocument();
  });

  it("shows the values for a point with the arrow keys and hides them on Escape", async () => {
    const user = userEvent.setup();
    render(<CategoryChart title="Created versus resolved by week" rows={rows} series={series} bars formatX={(x) => `Wk ${x.slice(5)}`} />);
    const chart = screen.getByRole("group", { name: /Use the left and right arrow keys/ });
    chart.focus();
    await user.keyboard("{ArrowRight}");
    const tip = screen.getAllByText("Wk 12-07").find((node) => node.tagName === "P" && node.className.includes("font-semibold"));
    expect(tip).toBeDefined();
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    await user.keyboard("{ArrowRight}");
    expect(screen.getAllByText("Wk 12-14").some((node) => node.tagName === "P" && node.className.includes("font-semibold"))).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Wk 12-14", { selector: "p.font-semibold" })).not.toBeInTheDocument();
  });

  it("leaves a gap for a missing value and reads it as no data", () => {
    render(<CategoryChart title="Burndown" rows={[{ x: "2026-12-07", remaining: 5 }, { x: "2026-12-08", remaining: null }]} series={[{ id: "remaining", label: "Remaining", color: "var(--t-primary)" }]} />);
    expect(screen.getByRole("table", { name: "Burndown" })).toHaveTextContent("no data");
  });

  it("stacks areas so the top of each band is the running total", () => {
    const { container } = render(
      <CategoryChart
        title="Flow"
        rows={[{ x: "2026-12-07", a: 2, b: 3 }, { x: "2026-12-08", a: 2, b: 4 }]}
        series={[
          { id: "a", label: "A", color: "red" },
          { id: "b", label: "B", color: "blue" },
        ]}
        stacked
        area
      />,
    );
    // Two bands, each drawn as a filled polygon.
    expect(container.querySelectorAll("polygon")).toHaveLength(2);
  });
});

describe("ScatterChart", () => {
  it("names each point for keyboard and screen reader users and draws the reference lines", () => {
    render(
      <ScatterChart
        title="Cycle time of each finished ticket"
        points={[
          { id: "a", t: Date.parse("2026-12-01T10:00:00Z"), y: 2, label: "ENG-1 Build" },
          { id: "b", t: Date.parse("2026-12-08T10:00:00Z"), y: 6, label: "ENG-2 Test" },
        ]}
        lines={[{ label: "Median", y: 4, color: "var(--t-teal)" }]}
        formatT={(t) => new Date(t).toISOString().slice(5, 10)}
        yLabel="Days"
      />,
    );
    expect(screen.getByLabelText("ENG-2 Test, 6 days, finished 12-08")).toBeInTheDocument();
    expect(screen.getByText("Median")).toBeInTheDocument();
    expect(screen.getByText("Days")).toBeInTheDocument();
  });
});

describe("DistributionBar", () => {
  it("describes the split in words and lists every part", () => {
    render(
      <DistributionBar
        title="Tickets by status"
        parts={[
          { id: "a", label: "Done", value: 3, color: "teal" },
          { id: "b", label: "Blocked", value: 0, color: "red" },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "Tickets by status: Done 3" })).toBeInTheDocument();
    expect(screen.getByText("Blocked")).toBeInTheDocument();
  });
});
