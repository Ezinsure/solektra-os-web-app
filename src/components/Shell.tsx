import { BarChart3, Bell, Building2, ChevronRight, ClipboardList, FolderKanban, House, LogOut, Menu, MessagesSquare, Monitor, Moon, Search, Settings, Sun, Users, X } from "lucide-react";
import { createContext, FormEvent, Suspense, useContext, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTheme, type ThemePreference } from "../lib/theme";
import { apiRequest } from "../services/api/client";
import { can, useSession, type SessionProfile } from "../services/auth/session";
import { Avatar } from "./Avatar";
import { ErrorBoundary } from "./ErrorBoundary";
import { Logo } from "./Logo";
import { Popover } from "./Popover";
import { SessionWatch } from "./SessionWatch";
import { PageSkeleton } from "./Skeleton";
import { useDialog } from "./useDialog";

const destinations = [
  { to: "/", label: "Overview", icon: House, permission: null, end: true },
  { to: "/people", label: "People", icon: Users, permission: "users.view", end: false },
  { to: "/engineering", label: "Engineering", icon: FolderKanban, permission: "projects.view", end: false },
  { to: "/meetings", label: "Meetings", icon: MessagesSquare, permission: "meetings.view", end: false },
  { to: "/company", label: "Company", icon: Building2, permission: "departments.view", end: false },
  { to: "/reports", label: "Reports", icon: BarChart3, permission: "reports.view", end: false },
  { to: "/workspace", label: "Workspace", icon: Search, permission: null, end: false },
  { to: "/audit", label: "Audit", icon: ClipboardList, permission: "audit.view", end: false },
] as const;

export interface Crumb {
  label: string;
  /** Omit for the current page. */
  to?: string;
}

type PageDetail = string | Crumb[] | null;

const PageDetailContext = createContext<(detail: PageDetail) => void>(() => undefined);

/** Names the current page in the breadcrumb. */
export function usePageDetail(label: string | null) {
  const setDetail = useContext(PageDetailContext);
  useEffect(() => {
    setDetail(label);
    return () => setDetail(null);
  }, [label, setDetail]);
}

/** Replaces the part of the breadcrumb after the section with a full trail, for pages nested more than one level. */
export function usePageTrail(trail: Crumb[] | null) {
  const setDetail = useContext(PageDetailContext);
  const key = trail ? JSON.stringify(trail) : null;
  useEffect(() => {
    setDetail(key ? (JSON.parse(key) as Crumb[]) : null);
    return () => setDetail(null);
  }, [key, setDetail]);
}

const sections: Record<string, string> = {
  people: "People",
  engineering: "Engineering",
  meetings: "Meetings",
  company: "Company",
  reports: "Reports",
  workspace: "Workspace",
  audit: "Audit",
  profile: "Profile",
};

function Breadcrumb({ detail }: { detail: PageDetail }) {
  const { pathname } = useLocation();
  const [section, nested] = pathname.split("/").filter(Boolean);
  const trail = [{ label: "Overview", to: "/" }];
  if (section && sections[section]) {
    trail.push({ label: sections[section], to: `/${section}` });
    if (Array.isArray(detail)) {
      for (const crumb of detail) trail.push({ label: crumb.label, to: crumb.to ?? pathname });
    } else if (nested) {
      trail.push({ label: detail || "Project", to: pathname });
    }
  }
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px] text-neutral">
      {trail.map((crumb, index) => {
        const current = index === trail.length - 1;
        return (
          <span key={`${crumb.to}-${crumb.label}`} className="inline-flex items-center gap-1.5">
            {index > 0 ? <ChevronRight size={14} aria-hidden="true" /> : null}
            {current ? (
              <span className="font-medium text-ink" aria-current="page">
                {crumb.label}
              </span>
            ) : (
              <Link to={crumb.to} className="hover:text-ink">
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function navClass(isActive: boolean) {
  return `flex items-center gap-3 rounded-control px-3 py-2.5 text-[14px] font-medium ${isActive ? "bg-primary-soft text-primary" : "text-neutral hover:bg-cloud hover:text-ink"}`;
}

function SidebarNav({ profile, onNavigate, reserveClose = false }: { profile: SessionProfile; onNavigate?: () => void; reserveClose?: boolean }) {
  return (
    <>
      <div className={`flex h-16 items-center gap-3 border-b border-line px-4 ${reserveClose ? "pr-12" : ""}`}>
        <Logo />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold tracking-[-0.02em]">Solektra OS</p>
          <p className="truncate text-[12px] text-neutral">Solektra Rwanda</p>
        </div>
      </div>
      <nav aria-label="Main" className="grid gap-1 p-3">
        {destinations.map((item) =>
          item.permission && !can(profile, item.permission) ? null : (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => navClass(isActive)} onClick={onNavigate}>
              <item.icon size={18} strokeWidth={1.75} aria-hidden="true" />
              {item.label}
            </NavLink>
          ),
        )}
      </nav>
      <NavLink to="/profile" className={({ isActive }) => `mx-3 mt-auto mb-3 ${navClass(isActive)}`} onClick={onNavigate}>
        <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
        Profile
      </NavLink>
    </>
  );
}

function MobileNav({ profile, onClose }: { profile: SessionProfile; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useDialog(true, ref, onClose);
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button type="button" tabIndex={-1} aria-label="Close navigation" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <aside ref={ref} role="dialog" aria-modal="true" aria-label="Navigation" tabIndex={-1} className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-surface outline-none">
        <button type="button" data-dialog-close aria-label="Close navigation" className="absolute top-4 right-3 z-10 rounded-control p-1 text-neutral hover:bg-cloud hover:text-ink" onClick={onClose}>
          <X size={16} />
        </button>
        <SidebarNav profile={profile} reserveClose onNavigate={onClose} />
      </aside>
    </div>
  );
}

const themeOptions: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

function ThemeChoice() {
  const { preference, setPreference } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="mx-1 my-1 grid grid-cols-3 border border-line">
      {themeOptions.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={preference === option.value}
          className={`flex flex-col items-center gap-1 px-2 py-2 text-[11px] not-first:border-l not-first:border-line ${preference === option.value ? "bg-primary-soft text-primary" : "text-neutral hover:bg-cloud hover:text-ink"}`}
          onClick={() => setPreference(option.value)}
        >
          <option.icon size={14} aria-hidden="true" />
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Shell() {
  const { profile, logout } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [detail, setDetail] = useState<PageDetail>(null);
  const notifications = useQuery({
    queryKey: ["notifications"],
    enabled: can(profile, "notifications.view"),
    queryFn: () => apiRequest<{ id: string; title: string; body: string; readAt: string | null }[]>("/notifications"),
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("header input[name='q']")?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const unread = notifications.data?.data.filter((item) => !item.readAt).length ?? 0;
  if (!profile) return null;

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    navigate(query ? `/workspace?q=${encodeURIComponent(query)}` : "/workspace");
  }

  return (
    <div className="flex h-screen bg-cloud text-ink">
      <SessionWatch />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium">
        Skip to content
      </a>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <SidebarNav profile={profile} />
      </aside>
      {navOpen ? <MobileNav profile={profile} onClose={() => setNavOpen(false)} /> : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:h-16 lg:flex-nowrap lg:px-6 lg:py-0">
          <button
            type="button"
            aria-label="Open navigation"
            className="flex h-10 w-10 items-center justify-center rounded-control text-neutral hover:bg-cloud hover:text-ink lg:hidden"
            onClick={() => setNavOpen(true)}
          >
            <Menu size={18} />
          </button>
          <p className="text-[15px] font-semibold tracking-[-0.02em] lg:hidden">Solektra OS</p>
          <form onSubmit={onSearch} role="search" className="relative order-last w-full min-w-0 lg:order-none lg:ml-auto lg:w-80">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral" aria-hidden="true" />
            <input
              name="q"
              type="search"
              aria-label="Search"
              placeholder="Search"
              className="w-full rounded-control border border-line bg-cloud py-2 pr-3 pl-9 text-[13px] outline-none focus:border-primary focus:bg-surface sm:pr-16"
            />
            <kbd className="absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-control border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-neutral sm:inline">Ctrl K</kbd>
          </form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            {can(profile, "notifications.view") ? (
              <Popover
                label="Notifications"
                panelClassName="w-[min(20rem,calc(100vw-1.5rem))]"
                renderTrigger={({ ref, ...triggerProps }) => (
                  <button
                    {...triggerProps}
                    ref={ref}
                    type="button"
                    aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                    className="relative flex h-10 w-10 items-center justify-center rounded-control text-neutral hover:bg-cloud hover:text-ink"
                  >
                    <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
                    {unread > 0 ? <span aria-hidden="true" className="absolute top-2 right-2 h-2 w-2 rounded-full bg-danger" /> : null}
                  </button>
                )}
              >
                {() => (
                  <ul className="grid">
                    {(notifications.data?.data.length ?? 0) === 0 ? <li className="px-3 py-4 text-[13px] text-neutral">No notifications.</li> : null}
                    {notifications.data?.data.slice(0, 6).map((item) => (
                      <li key={item.id} className="border-line px-3 py-2 text-[13px] not-first:border-t">
                        <span className="block font-medium">{item.title}</span>
                        <span className="text-neutral">{item.body}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Popover>
            ) : null}
            <Popover
              label="Account"
              panelClassName="w-60"
              renderTrigger={({ ref, ...triggerProps }) => (
                <button {...triggerProps} ref={ref} type="button" aria-label="Account" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-cloud">
                  <Avatar firstName={profile.firstName} lastName={profile.lastName} id={profile.id} />
                </button>
              )}
            >
              {(close) => (
                <div className="grid">
                  <p className="px-3 pt-2 text-[13px] font-medium">
                    {profile.firstName} {profile.lastName}
                  </p>
                  <p className="truncate border-b border-line px-3 pb-2 text-[12px] text-neutral">{profile.email}</p>
                  <ThemeChoice />
                  <NavLink to="/profile" className="block rounded-control border-t border-line px-3 py-2 text-[13px] hover:bg-cloud" onClick={close}>
                    Profile
                  </NavLink>
                  <button type="button" className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-[13px] text-neutral hover:bg-cloud hover:text-ink" onClick={() => void logout()}>
                    <LogOut size={14} aria-hidden="true" /> Sign out
                  </button>
                </div>
              )}
            </Popover>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-auto px-4 py-5 outline-none sm:px-6 lg:px-8 lg:py-6">
          <Breadcrumb detail={detail} />
          <PageDetailContext.Provider value={setDetail}>
            <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </PageDetailContext.Provider>
        </main>
      </div>
    </div>
  );
}
