import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Code, Italic, Link as LinkIcon, List, ListOrdered, ListTree, Strikethrough } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Button } from "../../../components/ui";
import type { Doc } from "./types";

function ToolButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`rounded-control p-1.5 hover:bg-cloud ${active ? "bg-primary-soft text-primary" : "text-neutral"}`}
    >
      {children}
    </button>
  );
}

function setLink(editor: Editor) {
  const previous = editor.getAttributes("link").href as string | undefined;
  const href = window.prompt("Link address (https://…)", previous ?? "https://");
  if (href === null) return;
  if (href.trim() === "") {
    editor.chain().focus().unsetLink().run();
    return;
  }
  editor.chain().focus().extendMarkRange("link").setLink({ href: href.trim() }).run();
}

/**
 * The point editor. Formatting is limited to what the server keeps: bold, italic, strikethrough,
 * inline code, links, and nested bullet and numbered lists. Ctrl+Enter saves and Escape cancels.
 */
export function RichEditor({
  initial,
  label,
  saving,
  saveLabel = "Save",
  onSave,
  onCancel,
  onChange,
}: {
  initial: Doc | null;
  label: string;
  saving?: boolean;
  saveLabel?: string;
  onSave: (doc: Doc) => void;
  onCancel: () => void;
  onChange?: (doc: Doc) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    // TipTap 3 skips React re-renders on each keystroke unless this is on. Without it the
    // save button stays disabled, and the toolbar does not show the active mark, until something
    // else re-renders the parent (for example changing Type).
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        underline: false,
        link: { openOnClick: false, autolink: true, protocols: ["http", "https", "mailto", "tel"] },
      }),
    ],
    content: initial ?? "",
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, class: "min-h-[4.5rem] px-3 py-2 text-[14px] outline-none" } },
    onUpdate: ({ editor: current }) => onChange?.(current.getJSON() as Doc),
  });

  useEffect(() => {
    editor?.commands.focus("end");
  }, [editor]);

  if (!editor) return null;
  const empty = editor.isEmpty;

  return (
    <div
      className="grid gap-2"
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          if (!empty && !saving) onSave(editor.getJSON() as Doc);
        } else if (event.key === "Escape") {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="rounded-control border border-line bg-surface focus-within:border-primary">
        <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b border-line px-1.5 py-1">
          <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></ToolButton>
          <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></ToolButton>
          <ToolButton label="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></ToolButton>
          <ToolButton label="Inline code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}><Code size={15} /></ToolButton>
          <ToolButton label="Link" active={editor.isActive("link")} onClick={() => setLink(editor)}><LinkIcon size={15} /></ToolButton>
          <ToolButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={15} /></ToolButton>
          <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={15} /></ToolButton>
          <ToolButton label="Indent" onClick={() => editor.chain().focus().sinkListItem("listItem").run()}><ListTree size={15} /></ToolButton>
        </div>
        <EditorContent editor={editor} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] text-neutral">Ctrl+Enter saves. Esc cancels.</span>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" disabled={empty} loading={saving} loadingLabel="Saving" onClick={() => onSave(editor.getJSON() as Doc)}>
            {saveLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
