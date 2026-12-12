import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Modal } from "./Modal";

function Harness({ onClosed }: { onClosed?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Modal
        open={open}
        title="Add a project"
        onClose={() => {
          setOpen(false);
          onClosed?.();
        }}
      >
        <form>
          <label>
            Name
            <input name="name" />
          </label>
          <button type="submit">Create</button>
        </form>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("is labelled, moves focus inside, and returns focus when closed", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);

    const dialog = screen.getByRole("dialog", { name: "Add a project" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByLabelText("Name")).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("keeps Tab focus inside the dialog", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = screen.getByRole("dialog");

    for (let step = 0; step < 6; step += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    await user.tab({ shift: true });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it("locks page scroll while open and restores it after", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    expect(document.body.style.overflow).toBe("hidden");
    await user.keyboard("{Escape}");
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("closes on an outside click when nothing was typed", async () => {
    const user = userEvent.setup();
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    await user.pointer({ keys: "[MouseLeft]", target: screen.getByRole("dialog").parentElement as HTMLElement });
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("does not discard typed input on an outside click and asks before closing", async () => {
    const user = userEvent.setup();
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    await user.type(screen.getByLabelText("Name"), "Billing");

    await user.pointer({ keys: "[MouseLeft]", target: screen.getByRole("dialog").parentElement as HTMLElement });
    expect(onClosed).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Name")).toHaveValue("Billing");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog", { name: "Discard changes" })).toBeInTheDocument();
    expect(onClosed).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Billing");

    await user.click(screen.getByRole("button", { name: "Close dialog" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("shows a save error inside the dialog and keeps the input", () => {
    render(
      <Modal open title="Add" onClose={() => undefined} error="That key is already used.">
        <input aria-label="Key" defaultValue="ENG" />
      </Modal>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("That key is already used.");
    expect(screen.getByLabelText("Key")).toHaveValue("ENG");
  });
});
