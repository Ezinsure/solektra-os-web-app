export type PointKind = "NOTE" | "DECISION" | "ACTION";

export const POINT_KINDS: { value: PointKind; label: string }[] = [
  { value: "NOTE", label: "Note" },
  { value: "DECISION", label: "Decision" },
  { value: "ACTION", label: "Action" },
];

/** A saved document tree. The server only stores the shapes the editor can produce. */
export interface DocNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: { href?: string } }[];
  content?: DocNode[];
}
export interface Doc {
  type: "doc";
  content: DocNode[];
}

interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

export interface LinkedTicket {
  id: string;
  projectId: string;
  number: number;
  title: string;
  status: string;
  assignee: Person | null;
  project: { key: string };
}

export interface SummaryPoint {
  id: string;
  sectionId: string;
  kind: PointKind;
  content: Doc;
  plainText: string;
  position: number;
  version: number;
  author: Person;
  work: LinkedTicket[];
  canEdit: boolean;
  updatedAt: string;
}

export interface SummarySection {
  id: string;
  title: string;
  position: number;
  version: number;
  canManage: boolean;
  points: SummaryPoint[];
}

export interface Summary {
  version: number;
  canCreateTickets: boolean;
  sections: SummarySection[];
}

export function emptyDoc(): Doc {
  return { type: "doc", content: [{ type: "paragraph" }] };
}
