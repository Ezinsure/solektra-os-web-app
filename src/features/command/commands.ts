import type { SessionProfile } from "../../services/auth/session";
import { can } from "../../services/auth/session";

export type CommandKind = "navigate" | "create" | "theme" | "action" | "help";

export interface Command {
  id: string;
  label: string;
  hint?: string;
  shortcut?: string;
  kind: CommandKind;
  /** Permission required, if any. */
  permission?: string;
  /** Path to open, for navigate commands. */
  to?: string;
  /** Create dialog to open. */
  create?: "ticket" | "meeting" | "project";
  theme?: "light" | "dark" | "system";
  action?: "sign-out" | "shortcuts";
}

const NAV: Command[] = [
  { id: "nav-home", label: "Go to Overview", kind: "navigate", to: "/", shortcut: "G H" },
  { id: "nav-engineering", label: "Go to Engineering", kind: "navigate", to: "/engineering", permission: "projects.view", shortcut: "G E" },
  { id: "nav-meetings", label: "Go to Meetings", kind: "navigate", to: "/meetings", permission: "meetings.view", shortcut: "G M" },
  { id: "nav-people", label: "Go to People", kind: "navigate", to: "/people", permission: "users.view", shortcut: "G P" },
  { id: "nav-company", label: "Go to Company", kind: "navigate", to: "/company", permission: "departments.view" },
  { id: "nav-reports", label: "Go to Reports", kind: "navigate", to: "/reports", permission: "reports.view", shortcut: "G R" },
  { id: "nav-workspace", label: "Go to Workspace", kind: "navigate", to: "/workspace" },
  { id: "nav-audit", label: "Go to Audit", kind: "navigate", to: "/audit", permission: "audit.view" },
  { id: "nav-profile", label: "Go to Profile", kind: "navigate", to: "/profile" },
];

const CREATE: Command[] = [
  { id: "create-ticket", label: "Create a ticket", kind: "create", create: "ticket", permission: "tasks.create", shortcut: "C" },
  { id: "create-meeting", label: "Schedule a meeting", kind: "create", create: "meeting", permission: "meetings.create", shortcut: "M" },
  { id: "create-project", label: "Create a project", kind: "create", create: "project", permission: "projects.create", shortcut: "P" },
];

const THEME: Command[] = [
  { id: "theme-light", label: "Use light theme", kind: "theme", theme: "light" },
  { id: "theme-dark", label: "Use dark theme", kind: "theme", theme: "dark" },
  { id: "theme-system", label: "Use system theme", kind: "theme", theme: "system" },
];

const ACTIONS: Command[] = [
  { id: "help-shortcuts", label: "Keyboard shortcuts", kind: "help", action: "shortcuts", shortcut: "?" },
  { id: "sign-out", label: "Sign out", kind: "action", action: "sign-out" },
];

export function commandsFor(profile: SessionProfile | null): Command[] {
  return [...CREATE, ...NAV, ...THEME, ...ACTIONS].filter((command) => !command.permission || can(profile, command.permission));
}

export function filterCommands(commands: Command[], query: string): Command[] {
  const term = query.trim().toLowerCase();
  if (!term) return commands;
  return commands.filter((command) => command.label.toLowerCase().includes(term) || command.hint?.toLowerCase().includes(term) || command.shortcut?.toLowerCase().includes(term));
}
