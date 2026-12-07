import { useSession } from "../services/auth/session";

export function HomePage() {
  const { profile } = useSession();
  if (!profile) {
    return null;
  }
  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-[28px] font-semibold">Home</h1>
        <p className="mt-1 text-[14px] text-neutral">
          {profile.firstName}, your work for {profile.departments.map((department) => department.name).join(", ") || "Solektra Rwanda"}.
        </p>
      </header>
      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-[12px] border border-line bg-surface p-5">
          <p className="text-[12px] text-neutral">Departments</p>
          <p className="mt-2 text-[24px] font-semibold">{profile.departments.length}</p>
        </article>
        <article className="rounded-[12px] border border-line bg-surface p-5">
          <p className="text-[12px] text-neutral">Teams</p>
          <p className="mt-2 text-[24px] font-semibold">{profile.teams.length}</p>
        </article>
        <article className="rounded-[12px] border border-line bg-surface p-5">
          <p className="text-[12px] text-neutral">Roles</p>
          <p className="mt-2 text-[14px] font-medium">{profile.roles.map((role) => role.name).join(", ") || "None"}</p>
        </article>
      </section>
    </div>
  );
}
