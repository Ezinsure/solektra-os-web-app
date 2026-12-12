import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast, Toaster } from "./toast";

describe("toast", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dismisses success toasts after about five seconds", () => {
    render(<Toaster />);
    act(() => {
      toast("Project created.");
    });
    expect(screen.getByRole("status")).toHaveTextContent("Project created.");
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(screen.getByText("Project created.")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByText("Project created.")).not.toBeInTheDocument();
  });

  it("keeps warnings for about eight seconds", () => {
    render(<Toaster />);
    act(() => {
      toast("Two edits overlapped.", "warning");
    });
    act(() => {
      vi.advanceTimersByTime(7500);
    });
    expect(screen.getByText("Two edits overlapped.")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Two edits overlapped.")).not.toBeInTheDocument();
  });

  it("keeps errors until dismissed and announces them as alerts", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<Toaster />);
    act(() => {
      toast("Could not save the task.", "error");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save the task.");
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText("Could not save the task.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText("Could not save the task.")).not.toBeInTheDocument();
  });

  it("runs the Undo action and closes the toast", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const undo = vi.fn();
    render(<Toaster />);
    act(() => {
      toast("Assigned to Amina.", "success", { action: { label: "Undo", onClick: undo } });
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Assigned to Amina.")).not.toBeInTheDocument();
  });
});
