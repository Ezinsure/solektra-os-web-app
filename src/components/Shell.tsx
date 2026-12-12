import { BarChart3, Bell, Building2, ChevronRight, ClipboardList, FolderKanban, House, LogOut, Menu, MessagesSquare, Search, Settings, Users, X } from "lucide-react";
import { createContext, FormEvent, useContext, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../services/api/client";
import { can, useSession, type SessionProfile } from "../services/auth/session";
import { Logo } from "./Logo";

const destinations = [
  { to: "/", label: "Overview", icon: House, permission: null, end: true },
  { to: "/people", label: "People", icon: Users, permission: "users.view", end: false },
  { to: "/engineering", label: "Engineering", icon: FolderKanban, permission: "projects.view", end: false },
  { to: "/collaboration", label: "Collaboration", icon: MessagesSquare, permission: "meetings.view", end: false },
  { to: "/company", label: "Company", icon: Building2, permission: "departments.view", end: false },
  { to: "/reports", label: "Reports", icon: BarChart3, permission: "reports.view", end: false },
  { to: "/workspace", label: "Workspace", icon: Search, permission: null, end: false },
  { to: "/audit", label: "Audit", icon: ClipboardList, permission: "audit.view", end: false },
] as const;

const PageDetailContext = createContext<(label: string | null) => void>(() => undefined);

export function usePageDetail(label: string | null) {
  const setDetail = useContext(PageDetailContext);
  useEffect(() => {
    setDetail(label);
    return () => setDetail(null);
  }, [label, setDetail]);
}

const sections: Record<string, string> = {
  people: "People",
  engineering: "Engineering",
  collaboration: "Collaboration",
  company: "Company",
  reports: "Reports",
  workspace: "Workspace",
  audit: "Audit",
  profile: "Profile",
};

function Breadcrumb({ detail }: { detail: string | null }) {
  const { pathname } = useLocation();
  const [section, nested] = pathname.split("/").filter(Boolean);
  const trail = [{ label: "Overview", to: "/" }];
  if (section && sections[section]) {
    trail.push({ label: sections[section], to: `/${section}` });
    if (nested) trail.push({ label: detail || "Project", to: pathname });
  }
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px] text-neutral">
      {trail.map((crumb, index) => {
        const current = index === trail.length - 1;
        return (
          <span key={`${crumb.to}-${crumb.label}`} className="inline-flex items-center gap-1.5">
            {index > 0 ? <ChevronRight size={14} /> : null}
            {current ? <span className="font-medium text-ink">{crumb.label}</span> : <Link to={crumb.to}>{crumb.label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}

function navClass(isActive: boolean) {
  return `flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium ${isActive ? "bg-[#eef2ff] text-primary" : "text-neutral hover:bg-cloud hover:text-ink"}`;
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
      <nav className="grid gap-1 p-3">
        {destinations.map((item) =>
          item.permission && !can(profile, item.permission) ? null : (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => navClass(isActive)} onClick={onNavigate}>
              <item.icon size={18} strokeWidth={1.75} />
              {item.label}
            </NavLink>
          ),
        )}
      </nav>
      <NavLink to="/profile" className={({ isActive }) => `mx-3 mt-auto mb-3 ${navClass(isActive)}`} onClick={onNavigate}>
        <Settings size={18} strokeWidth={1.75} />
        Profile
      </NavLink>
    </>
  );
}

export function Shell() {
  const { profile, logout } = useSession();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const notifications = useQuery({
    queryKey: ["notifications"],
    enabled: can(profile, "notifications.view"),
    queryFn: () => apiRequest<{ id: string; title: string; body: string; readAt: string | null }[]>("/collaboration/notifications"),
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("header input[name='q']")?.focus();
      }
      if (event.key === "Escape") setNavOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const unread = notifications.data?.data.filter((item) => !item.readAt).length ?? 0;
  if (!profile) return null;
  const initials = `${profile.firstName.slice(0, 1)}${profile.lastName.slice(0, 1)}`.toUpperCase();

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    navigate(query ? `/workspace?q=${encodeURIComponent(query)}` : "/workspace");
  }

  return (
    <div className="flex h-screen bg-cloud text-ink">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-white lg:flex">
        <SidebarNav profile={profile} />
      </aside>
      {navOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 cursor-pointer bg-[#17212f]/40" onClick={() => setNavOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-white">
            <button
              type="button"
              aria-label="Close"
              className="absolute top-4 right-3 z-10 cursor-pointer rounded-md p-1 text-neutral hover:bg-cloud hover:text-ink"
              onClick={() => setNavOpen(false)}
            >
              <X size={16} />
            </button>
            <SidebarNav profile={profile} reserveClose onNavigate={() => setNavOpen(false)} />
          </aside>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-3 lg:h-16 lg:flex-nowrap lg:px-6 lg:py-0">
          <button
            type="button"
            aria-label="Open navigation"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-neutral hover:bg-cloud hover:text-ink lg:hidden"
            onClick={() => {
              setNavOpen(true);
              setMenuOpen(false);
              setNotesOpen(false);
            }}
          >
            <Menu size={18} />
          </button>
          <p className="text-[15px] font-semibold tracking-[-0.02em] lg:hidden">Solektra OS</p>
          <form onSubmit={onSearch} className="relative order-last w-full min-w-0 lg:order-none lg:ml-auto lg:w-80">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-neutral" />
            <input
              name="q"
              placeholder="Search"
              className="w-full rounded-md border border-line bg-cloud py-2 pr-3 pl-9 text-[13px] outline-none focus:border-primary focus:bg-white sm:pr-16"
            />
            <span className="absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] text-neutral sm:inline">
              Ctrl K
            </span>
          </form>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            {can(profile, "notifications.view") ? (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-neutral hover:bg-cloud hover:text-ink"
                  onClick={() => {
                    setNotesOpen((open) => !open);
                    setMenuOpen(false);
                  }}
                >
                  <Bell size={18} strokeWidth={1.75} />
                  {unread > 0 ? <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-danger" /> : null}
                </button>
                {notesOpen ? (
                  <div className="absolute right-0 z-20 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-md border border-line bg-white p-2 shadow-pop">
                    {(notifications.data?.data.length ?? 0) === 0 ? <p className="px-3 py-4 text-[13px] text-neutral">No notifications.</p> : null}
                    {notifications.data?.data.slice(0, 6).map((item) => (
                      <p key={item.id} className="rounded-md px-3 py-2 text-[13px]">
                        <span className="block font-medium">{item.title}</span>
                        <span className="text-neutral">{item.body}</span>
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="relative">
              <button
                type="button"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#eef2ff] text-[12px] font-semibold text-primary"
                aria-label="Account"
                onClick={() => {
                  setMenuOpen((open) => !open);
                  setNotesOpen(false);
                }}
              >
                {initials}
              </button>
              {menuOpen ? (
                <div className="absolute right-0 z-20 mt-2 w-56 rounded-md border border-line bg-white p-2 shadow-pop">
                  <p className="px-3 py-2 text-[13px] font-medium">
                    {profile.firstName} {profile.lastName}
                  </p>
                  <p className="truncate px-3 pb-2 text-[12px] text-neutral">{profile.email}</p>
                  <NavLink to="/profile" className="block cursor-pointer rounded-md px-3 py-2 text-[13px] hover:bg-cloud" onClick={() => setMenuOpen(false)}>
                    Profile
                  </NavLink>
                  <button type="button" className="flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-[13px] text-neutral hover:bg-cloud" onClick={() => void logout()}>
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          <Breadcrumb detail={detail} />
          <PageDetailContext.Provider value={setDetail}>
            <Outlet />
          </PageDetailContext.Provider>
        </main>
      </div>
    </div>
  );
}
