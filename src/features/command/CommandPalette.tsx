import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useDialog } from "../../components/useDialog";
import { useTheme, type ThemePreference } from "../../lib/theme";
import { apiRequest } from "../../services/api/client";
import { can, useSession } from "../../services/auth/session";
import { Command, commandsFor, filterCommands } from "./commands";
import { QuickCreate, type QuickKind } from "./QuickCreate";
import { readRecent, RecentItem, rememberRecent } from "./recent";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { singleKeysEnabled, typingTarget } from "./shortcuts";

export interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  link: string;
  updatedAt?: string;
}

type Row =
  | { kind: "recent"; item: RecentItem }
  | { kind: "result"; item: SearchHit }
  | { kind: "command"; item: Command };

/**
 * Ctrl+K / Cmd+K opens this from anywhere. Typing / searches records. Esc closes it and restores focus.
 * Commands can navigate, create, switch theme, show shortcuts, or sign out.
 */
export function CommandPalette() {
  const { profile, logout } = useSession();
  const { setPreference } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [create, setCreate] = useState<QuickKind | null>(null);
  const [help, setHelp] = useState(false);
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [goPending, setGoPending] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const listId = useId();

  const searching = query.startsWith("/");
  const searchTerm = searching ? query.slice(1).trim() : "";
  const commandQuery = searching ? "" : query;

  const search = useQuery({
    queryKey: ["palette-search", searchTerm],
    enabled: open && searching && searchTerm.length >= 1,
    queryFn: () => apiRequest<SearchHit[]>(`/workspace/search?q=${encodeURIComponent(searchTerm)}`),
  });

  const commands = useMemo(() => filterCommands(commandsFor(profile), commandQuery), [profile, commandQuery]);

  const rows: Row[] = useMemo(() => {
    if (searching) {
      const hits = search.data?.data ?? [];
      return hits.map((item) => ({ kind: "result" as const, item }));
    }
    if (!query.trim() && recent.length > 0) {
      return [
        ...recent.map((item) => ({ kind: "recent" as const, item })),
        ...commands.map((item) => ({ kind: "command" as const, item })),
      ];
    }
    return commands.map((item) => ({ kind: "command" as const, item }));
  }, [searching, search.data, query, recent, commands]);

  useEffect(() => setActive(0), [query, open, searching, search.dataUpdatedAt]);

  function openPalette(seed = "") {
    setRecent(readRecent());
    setQuery(seed);
    setActive(0);
    setOpen(true);
  }

  function closePalette() {
    setOpen(false);
    setQuery("");
  }

  useDialog(open, panelRef, closePalette);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.ctrlKey || event.metaKey;
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) closePalette();
        else openPalette();
        return;
      }
      if (open) return;
      if (typingTarget(event.target)) return;
      if (!singleKeysEnabled()) return;

      if (goPending) {
        event.preventDefault();
        const next = event.key.toLowerCase();
        const map: Record<string, string> = { h: "/", e: "/engineering", m: "/meetings", p: "/people", r: "/reports" };
        setGoPending(null);
        if (map[next]) navigate(map[next]);
        return;
      }

      if (event.key === "/" && !event.shiftKey) {
        event.preventDefault();
        openPalette("/");
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        setHelp(true);
        return;
      }
      if (event.key.toLowerCase() === "g") {
        event.preventDefault();
        setGoPending("g");
        window.setTimeout(() => setGoPending(null), 1500);
        return;
      }
      if (event.key.toLowerCase() === "c" && canCreate("ticket")) {
        event.preventDefault();
        setCreate("ticket");
        return;
      }
      if (event.key.toLowerCase() === "m" && canCreate("meeting")) {
        event.preventDefault();
        setCreate("meeting");
        return;
      }
      if (event.key.toLowerCase() === "p" && canCreate("project")) {
        event.preventDefault();
        setCreate("project");
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function canCreate(kind: QuickKind) {
    const map = { ticket: "tasks.create", meeting: "meetings.create", project: "projects.create" } as const;
    return can(profile, map[kind]);
  }

  function runCommand(command: Command) {
    closePalette();
    if (command.kind === "navigate" && command.to) {
      navigate(command.to);
      return;
    }
    if (command.kind === "create" && command.create) {
      setCreate(command.create);
      return;
    }
    if (command.kind === "theme" && command.theme) {
      setPreference(command.theme as ThemePreference);
      return;
    }
    if (command.action === "shortcuts") {
      setHelp(true);
      return;
    }
    if (command.action === "sign-out") void logout();
  }

  function openHit(item: { type: string; id: string; title: string; subtitle: string; link: string }) {
    rememberRecent(item);
    closePalette();
    navigate(item.link);
  }

  function choose(index: number) {
    const row = rows[index];
    if (!row) return;
    if (row.kind === "command") runCommand(row.item);
    else openHit(row.item);
  }

  return (
    <>
      <button
        type="button"
        aria-label="Open command palette"
        className="relative order-last flex w-full min-w-0 items-center gap-2 rounded-control border border-line bg-cloud px-3 py-2 text-left text-[13px] text-neutral hover:border-line-strong hover:bg-surface lg:order-none lg:ml-auto lg:w-80"
        onClick={() => openPalette()}
      >
        <Search size={15} aria-hidden="true" />
        <span className="flex-1 truncate">Search or jump to…</span>
        <kbd className="hidden rounded-control border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>

      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-start justify-center bg-scrim p-3 pt-[12vh] sm:p-6 sm:pt-[14vh]"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) closePalette();
              }}
            >
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className="flex w-full max-w-xl flex-col overflow-hidden rounded-panel border border-line bg-surface shadow-pop outline-none"
              >
                <h2 id={titleId} className="sr-only">
                  Command palette
                </h2>
                <div className="flex items-center gap-2 border-b border-line px-3">
                  <Search size={16} className="text-neutral" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowDown") {
                        event.preventDefault();
                        setActive((value) => Math.min(value + 1, Math.max(rows.length - 1, 0)));
                      } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        setActive((value) => Math.max(value - 1, 0));
                      } else if (event.key === "Enter") {
                        event.preventDefault();
                        choose(active);
                      }
                    }}
                    aria-controls={listId}
                    aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
                    placeholder="Type a command, or / to search (ENG-12, titles, people)…"
                    className="min-w-0 flex-1 border-0 bg-transparent py-3 text-[14px] outline-none"
                  />
                </div>
                <ul id={listId} role="listbox" aria-label="Commands and results" className="max-h-[min(24rem,50vh)] overflow-y-auto py-1">
                  {searching && searchTerm.length >= 1 && search.isPending ? <li className="px-3 py-3 text-[13px] text-neutral">Searching…</li> : null}
                  {searching && searchTerm.length >= 1 && search.isError ? (
                    <li role="alert" className="px-3 py-3 text-[13px] text-danger-ink">
                      Search could not run.
                    </li>
                  ) : null}
                  {searching && searchTerm.length >= 1 && search.isSuccess && rows.length === 0 ? <li className="px-3 py-3 text-[13px] text-neutral">No matching records.</li> : null}
                  {!searching && rows.length === 0 ? <li className="px-3 py-3 text-[13px] text-neutral">No matching commands.</li> : null}
                  {rows.map((row, index) => {
                    const selected = index === active;
                    const label = row.kind === "command" ? row.item.label : row.item.title;
                    const hint = row.kind === "command" ? row.item.shortcut : row.item.subtitle;
                    const prefix = row.kind === "recent" ? "Recent" : row.kind === "result" ? row.item.type : null;
                    return (
                      <li key={`${row.kind}-${row.kind === "command" ? row.item.id : row.item.id}-${index}`} role="option" id={`${listId}-${index}`} aria-selected={selected}>
                        <button
                          type="button"
                          className={`flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] ${selected ? "bg-cloud" : "hover:bg-cloud"}`}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => choose(index)}
                        >
                          <span className="min-w-0 flex-1">
                            {prefix ? <span className="mr-2 text-[11px] tracking-wide text-neutral uppercase">{prefix}</span> : null}
                            <span className="font-medium">{label}</span>
                            {row.kind !== "command" ? <span className="mt-0.5 block truncate text-neutral">{row.item.subtitle}</span> : null}
                          </span>
                          {hint ? <kbd className="shrink-0 rounded-control border border-line px-1.5 py-0.5 font-mono text-[11px] text-neutral">{hint}</kbd> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="border-t border-line px-3 py-2 text-[11px] text-neutral">↑↓ to move · Enter to open · Esc to close · / to search</p>
              </div>
            </div>,
            document.body,
          )
        : null}

      <QuickCreate kind={create} open={create !== null} onClose={() => setCreate(null)} />
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} />
    </>
  );
}
