import { BarChart3, Building2, ClipboardList, FolderKanban, House, LogOut, MessagesSquare, Search, Users } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { can, useSession } from "../services/auth/session";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-[8px] px-3 py-2 text-[14px] ${isActive ? "bg-[#eef2ff] font-medium text-primary" : "text-ink hover:bg-cloud"}`;

export function Shell() {
  const { profile, logout } = useSession();
  if (!profile) {
    return null;
  }

  return (
    <div className="flex min-h-screen bg-cloud text-ink">
      <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-5">
        <div className="px-3 pb-6">
          <p className="text-[12px] font-medium tracking-wide text-neutral uppercase">Solektra</p>
          <p className="text-[16px] font-semibold">Solektra OS</p>
        </div>
        <nav className="grid gap-1">
          <NavLink to="/" end className={linkClass}>
            <House size={16} /> Home
          </NavLink>
          {can(profile, "users.view") ? (
            <NavLink to="/people" className={linkClass}>
              <Users size={16} /> People
            </NavLink>
          ) : null}
          {can(profile, "projects.view") ? (
            <NavLink to="/engineering" className={linkClass}>
              <FolderKanban size={16} /> Engineering
            </NavLink>
          ) : null}
          {can(profile, "meetings.view") ? (
            <NavLink to="/collaboration" className={linkClass}>
              <MessagesSquare size={16} /> Collaboration
            </NavLink>
          ) : null}
          {can(profile, "departments.view") ? (
            <NavLink to="/company" className={linkClass}>
              <Building2 size={16} /> Company
            </NavLink>
          ) : null}
          {can(profile, "reports.view") ? (
            <NavLink to="/reports" className={linkClass}>
              <BarChart3 size={16} /> Reports
            </NavLink>
          ) : null}
          <NavLink to="/workspace" className={linkClass}>
            <Search size={16} /> Workspace
          </NavLink>
          {can(profile, "audit.view") ? (
            <NavLink to="/audit" className={linkClass}>
              <ClipboardList size={16} /> Audit
            </NavLink>
          ) : null}
        </nav>
        <div className="mt-auto px-3 pt-6">
          <p className="text-[14px] font-medium">
            {profile.firstName} {profile.lastName}
          </p>
          <p className="truncate text-[12px] text-neutral">{profile.email}</p>
          <NavLink to="/profile" className="mt-3 block text-[13px] text-primary">
            Profile
          </NavLink>
          <button type="button" onClick={() => void logout()} className="mt-3 inline-flex items-center gap-2 text-[13px] text-neutral">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}
