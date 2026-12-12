import type { Person } from "./engineering";

export const MEETING_STATUSES = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export interface MeetingType {
  id: string;
  key: string;
  name: string;
}

export interface MeetingSummary {
  id: string;
  title: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  type: MeetingType;
  organizer: Person;
  department: { id: string; name: string; code: string };
  project: { id: string; key: string; name: string } | null;
  _count: { participants: number; agendaItems: number; decisions: number };
}

export interface AgendaItem {
  id: string;
  position: number;
  title: string;
  notes: string | null;
}

export interface DecisionEntry {
  id: string;
  title: string;
  description: string | null;
  createdAt: string;
  recordedBy: Person;
}

export interface MeetingDetail extends Omit<MeetingSummary, "_count"> {
  description: string | null;
  notes: string | null;
  team: { id: string; name: string } | null;
  participants: Array<{ userId: string; user: Person }>;
  agendaItems: AgendaItem[];
  decisions: DecisionEntry[];
  canUpdate: boolean;
}
