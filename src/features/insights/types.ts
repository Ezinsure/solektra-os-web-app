export interface Period {
  from: string;
  to: string;
  timezone: string;
}

export type Health = "HEALTHY" | "AT_RISK" | "DELAYED" | "ON_HOLD" | "COMPLETED";

export interface ProjectSummary {
  id: string;
  key: string;
  name: string;
  status: string;
  priority: string;
  departmentId: string;
  department: string;
  ownerId: string;
  owner: string;
  targetDate: string | null;
  health: Health;
  automatic: Health;
  override: Health | null;
  note: string | null;
  factors: string[];
  progress: number | null;
  total: number;
  done: number;
  open: number;
  blocked: number;
  overdue: number;
  points: number;
  donePoints: number;
  created: number;
  completed: number;
  needsAttention: boolean;
  reasons: string[];
}

export interface WeekPoint {
  period: string;
  created: number;
  resolved: number;
}

export interface Portfolio {
  period: Period;
  totals: {
    projects: number;
    byStatus: Record<string, number>;
    openTickets: number;
    closedTickets: number;
    blocked: number;
    overdue: number;
    created: number;
    resolved: number;
    deliveryReliability: number | null;
    reliabilityBasis: number;
  };
  trend: WeekPoint[];
  projects: ProjectSummary[];
  attention: {
    projects: Array<{ id: string; key: string; name: string; health: Health; reasons: string[] }>;
    blockedTickets: Array<{ id: string; reference: string; title: string; priority: string; projectId: string; project: string; days: number | null }>;
    blockedOverWeek: number;
    overdueTickets: Array<{ id: string; reference: string; title: string; priority: string; projectId: string; project: string; dueDate: string }>;
    unassignedUrgent: number;
  };
}

export interface FlowDay {
  date: string;
  backlog: number;
  todo: number;
  progress: number;
  review: number;
  blocked: number;
  done: number;
}

export interface TicketLine {
  id: string;
  reference: string;
  title: string;
  dueDate: string | null;
  priority: string;
  assignee: string | null;
}

export interface ProjectOverview {
  period: Period;
  summary: ProjectSummary;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  wip: { inProgress: number; inReview: number; blocked: number };
  workload: {
    disclaimer: string;
    people: Array<{ userId: string | null; name: string | null; open: number; inProgress: number; blocked: number; overdue: number; points: number }>;
  };
  createdVersusResolved: WeekPoint[];
  cumulativeFlow: FlowDay[];
  cycleTime: {
    finished: number;
    measured: number;
    medianDays: number | null;
    p85Days: number | null;
    averageDays: number | null;
    leadTimeMedianDays: number | null;
    tickets: Array<{ id: string; reference: string; title: string; completedAt: string; days: number | null }>;
  };
  timeInStage: Array<{ status: string; visits: number; medianHours: number | null; averageHours: number | null }>;
  reopened: number;
  blockedTickets: Array<{ id: string; reference: string; title: string; priority: string; days: number | null }>;
  upcoming: TicketLine[];
  overdue: TicketLine[];
  burndown: null | {
    sprint: { id: string; name: string; startsOn: string; endsOn: string };
    committed: number;
    note: string;
    days: Array<{ date: string; ideal: number; remaining: number | null }>;
  };
  recentActivity: Array<{ id: string; message: string; actor: string; createdAt: string }>;
}

export interface PeopleReport {
  period: Period;
  disclaimer: string;
  /** True when more people matched than one table lists. Narrow by department or team. */
  truncated: boolean;
  people: Array<{
    userId: string;
    name: string;
    finished: number;
    points: number;
    /** Share of finished tickets that had a due date and met it. Null when none had a due date. */
    onTimeRate: number | null;
    onTimeMeasured: number;
    open: number;
    blocked: number;
    overdue: number;
  }>;
  filters: { teams: Array<{ id: string; name: string; departmentId: string }>; departments: Array<{ id: string; name: string }> };
}

export interface TeamReport {
  team: { id: string; name: string; department: string };
  disclaimer: string;
  members: Array<{ userId: string; name: string; open: number; inProgress: number; blocked: number; overdue: number; points: number }>;
  blocked: number;
  overdue: number;
}

export interface PeriodMetrics {
  delivered: { count: number; points: number };
  complexity: { average: number | null; highComplexity: number };
  reliability: { measured: number; onTime: number; rate: number | null };
  cycleTime: { measured: number; medianDays: number | null; p85Days: number | null };
  reopened: number;
  reviewTurnaround: { visits: number; medianHours: number | null };
}

export interface PersonInsight {
  user: { id: string; name: string };
  period: { from: string; to: string; timezone: string };
  previousPeriod: { from: string; to: string };
  current: PeriodMetrics;
  previous: PeriodMetrics;
  ownership: { open: number; blocked: number; overdue: number; staleDays: number; stale: number };
  weekly: Array<{ period: string; delivered: number; points: number; onTimeRate: number | null; measured: number }>;
  notes: string[];
}

export interface Definition {
  name: string;
  purpose: string;
  calculation: string;
  period: string;
  limitations: string;
}

export interface ManagementReport {
  disclaimer: string;
  departments: Array<{ departmentId: string; department: string; activeProjects: number; health: string; overdue: number; blocked: number; completed: number }>;
}
