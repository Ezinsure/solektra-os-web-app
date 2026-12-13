import { useState } from "react";
import { Modal } from "../../components/Modal";
import { setSingleKeysEnabled, SHORTCUTS, singleKeysEnabled } from "./shortcuts";

export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [single, setSingle] = useState(singleKeysEnabled);

  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={onClose} size="md" dirty={false} description="Shortcuts that use a single key can be turned off so they never fire while you type elsewhere.">
      <div className="grid gap-4">
        <label className="flex items-start gap-3 text-[14px]">
          <input
            type="checkbox"
            className="mt-1"
            checked={single}
            onChange={(event) => {
              setSingle(event.target.checked);
              setSingleKeysEnabled(event.target.checked);
            }}
          />
          <span>
            <span className="block font-medium">Single-key shortcuts</span>
            <span className="block text-[13px] text-neutral">C, M, P, ?, / and G then a letter. They never run while a field has focus.</span>
          </span>
        </label>
        <table className="w-full text-left text-[13px]">
          <caption className="sr-only">Keyboard shortcuts</caption>
          <thead>
            <tr className="border-b border-line text-neutral">
              <th scope="col" className="py-2 pr-3 font-medium">
                Keys
              </th>
              <th scope="col" className="py-2 font-medium">
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((entry) => (
              <tr key={entry.keys} className="border-b border-line last:border-0">
                <td className="py-2 pr-3 whitespace-nowrap">
                  <kbd className="rounded-control border border-line bg-cloud px-1.5 py-0.5 font-mono text-[12px]">{entry.keys}</kbd>
                  {entry.single ? <span className="sr-only"> (single-key)</span> : null}
                </td>
                <td className="py-2">{entry.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
