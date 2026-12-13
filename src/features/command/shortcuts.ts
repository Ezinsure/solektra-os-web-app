export const SINGLE_KEY_STORAGE = "solektra.singleKeyShortcuts";

export function singleKeysEnabled(): boolean {
  try {
    return window.localStorage.getItem(SINGLE_KEY_STORAGE) !== "off";
  } catch {
    return true;
  }
}

export function setSingleKeysEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(SINGLE_KEY_STORAGE, on ? "on" : "off");
  } catch {
    /* Storage can be unavailable. */
  }
}

export interface ShortcutEntry {
  keys: string;
  action: string;
  /** When true, the shortcut is ignored while typing in a field. */
  single?: boolean;
}

/** Every shortcut the product ships. The help dialog lists these. */
export const SHORTCUTS: ShortcutEntry[] = [
  { keys: "Ctrl K", action: "Open the command palette" },
  { keys: "/", action: "Search from the palette", single: true },
  { keys: "C", action: "Create a ticket", single: true },
  { keys: "M", action: "Schedule a meeting", single: true },
  { keys: "P", action: "Create a project", single: true },
  { keys: "?", action: "Show keyboard shortcuts", single: true },
  { keys: "G then H", action: "Go to Overview", single: true },
  { keys: "G then E", action: "Go to Engineering", single: true },
  { keys: "G then M", action: "Go to Meetings", single: true },
  { keys: "G then P", action: "Go to People", single: true },
  { keys: "G then R", action: "Go to Reports", single: true },
  { keys: "Esc", action: "Close the palette or dialog" },
];

export function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
