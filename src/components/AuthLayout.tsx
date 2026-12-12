import { ClipboardCheck, ListChecks, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Wordmark } from "./Logo";

const steps = [
  { icon: Users, title: "Meet", text: "Write the meeting summary together." },
  { icon: ListChecks, title: "Assign", text: "Turn points into tasks for the right people." },
  { icon: ClipboardCheck, title: "Track", text: "Follow every project from first stage to done." },
] as const;

const columns = ["To do", "In progress", "In review", "Done"] as const;

/** A small, label-only drawing of the board. It shows no project data. */
function BoardPreview() {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 border border-on-accent/40 bg-on-accent/10">
      {columns.map((column, index) => (
        <div key={column} className="grid content-start gap-2 p-2.5 not-first:border-l not-first:border-on-accent/40">
          <p className="truncate text-[10px] font-medium">{column}</p>
          {Array.from({ length: 3 - (index % 3) + (index === 3 ? 1 : 0) }, (_, row) => (
            <div key={row} className="grid gap-1.5 border border-on-accent/40 p-1.5">
              <div className="h-1.5 w-full bg-on-accent/60" />
              <div className="h-1.5 w-2/3 bg-on-accent/30" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Sign-in layout. The form sits on a neutral page. A colored shape with an angled edge
 * occupies the right side on wide screens and shrinks to a corner accent on small ones.
 * The page needs no data and loads no outside resources.
 */
export function AuthLayout({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-cloud text-ink">
      {/* The width equals the right column of the grid below (56% of the 1440px content box), so the text always clears the edge. */}
      <div aria-hidden="true" className="auth-shape-band absolute inset-y-0 right-0 hidden w-[min(56vw,calc(50vw+86.4px))] lg:block" />
      <div aria-hidden="true" className="auth-shape absolute inset-y-0 right-0 hidden w-[min(56vw,calc(50vw+86.4px))] bg-primary lg:block" />
      <div aria-hidden="true" className="auth-accent absolute top-0 right-0 h-28 w-28 bg-primary lg:hidden" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1440px] lg:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
        <main className="flex items-center justify-center px-4 py-12 sm:px-8">
          <div className="grid w-full max-w-[420px] gap-6 border border-line bg-surface px-6 py-8 sm:px-8 sm:py-10">
            <Wordmark />
            <div className="border-t border-line pt-6">
              <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">{title}</h1>
              <p className="mt-1 text-[14px] text-neutral">{description}</p>
            </div>
            {children}
          </div>
        </main>
        <aside className="hidden items-center py-12 pr-10 pl-[29%] text-on-accent lg:flex" aria-label="About Solektra OS">
          <div className="grid w-full max-w-[560px] gap-8">
            <div className="grid gap-3">
              <p className="text-[13px] font-medium tracking-wide opacity-90">Solektra OS</p>
              <h2 className="text-[34px] leading-[1.15] font-semibold tracking-[-0.03em]">Every meeting, task, and project in one place.</h2>
            </div>
            <BoardPreview />
            <ol className="grid border border-on-accent/40 bg-on-accent/10 sm:grid-cols-3">
              {steps.map((step) => (
                <li key={step.title} className="grid content-start gap-2 p-4 not-first:border-l not-first:border-on-accent/40">
                  <step.icon size={18} strokeWidth={1.75} aria-hidden="true" />
                  <p className="text-[14px] font-semibold">{step.title}</p>
                  <p className="text-[13px] leading-snug opacity-95">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
