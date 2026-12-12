import type { ReactNode } from "react";
import type { Doc, DocNode } from "./types";

function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  try {
    const url = new URL(href);
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) ? href : null;
  } catch {
    return null;
  }
}

function inline(node: DocNode, key: number): ReactNode {
  if (node.type === "hardBreak") return <br key={key} />;
  let out: ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") out = <strong>{out}</strong>;
    else if (mark.type === "italic") out = <em>{out}</em>;
    else if (mark.type === "strike") out = <s>{out}</s>;
    else if (mark.type === "code") out = <code className="rounded-control bg-cloud px-1 font-mono text-[12px]">{out}</code>;
    else if (mark.type === "link") {
      const href = safeHref(mark.attrs?.href);
      if (href) {
        out = (
          <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline">
            {out}
          </a>
        );
      }
    }
  }
  return <span key={key}>{out}</span>;
}

function block(node: DocNode, key: number): ReactNode {
  if (node.type === "paragraph") return <p key={key} className="min-h-[1.25em]">{(node.content ?? []).map(inline)}</p>;
  if (node.type === "bulletList" || node.type === "orderedList") {
    const List = node.type === "bulletList" ? "ul" : "ol";
    return (
      <List key={key} className={`ml-5 grid gap-1 ${node.type === "bulletList" ? "list-disc" : "list-decimal"}`}>
        {(node.content ?? []).map((item, index) => (
          <li key={index} className="grid gap-1">
            {(item.content ?? []).map(block)}
          </li>
        ))}
      </List>
    );
  }
  return null;
}

/** Shows a saved point. Only the shapes the server keeps are drawn. */
export function DocView({ doc }: { doc: Doc }) {
  return <div className="grid gap-1.5 text-[14px] leading-relaxed">{doc.content.map(block)}</div>;
}
