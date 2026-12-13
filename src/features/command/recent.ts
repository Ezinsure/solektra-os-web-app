const KEY = "solektra.recent";
const LIMIT = 8;

export interface RecentItem {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  link: string;
}

export function readRecent(): RecentItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentItem[];
    return Array.isArray(parsed) ? parsed.slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(item: RecentItem): void {
  const next = [item, ...readRecent().filter((entry) => !(entry.type === item.type && entry.id === item.id))].slice(0, LIMIT);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Storage can be unavailable. */
  }
}
