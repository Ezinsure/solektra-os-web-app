import type { FormEvent } from "react";
import { Button, Modal, TextareaField } from "../../components/ui";

/** Asks why work is blocked. The reason is required and is kept in the ticket's history. */
export function BlockDialog({ reference, onSubmit, onCancel }: { reference: string | null; onSubmit: (reason: string) => void; onCancel: () => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(String(new FormData(event.currentTarget).get("reason") ?? "").trim());
  }
  return (
    <Modal
      open={reference !== null}
      title={reference ? `Block ${reference}` : "Block this work"}
      onClose={onCancel}
      size="sm"
      description="Say why this work cannot continue. The reason is kept in its history."
    >
      <form onSubmit={submit} className="grid gap-4">
        <TextareaField label="Reason" name="reason" required minLength={3} maxLength={500} rows={3} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit">Mark as blocked</Button>
        </div>
      </form>
    </Modal>
  );
}
