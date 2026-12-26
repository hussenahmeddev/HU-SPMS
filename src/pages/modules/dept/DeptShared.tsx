import React, { useMemo } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { useSpmsData } from '@/hooks/useSpmsData';
import type { MockStoreState } from '@/adapters/mockDatabase';
import type {
  KPIMeasurement,
  OrgUnit,
  PerformanceReport,
  PlanActivity,
  StrategicObjective,
} from '@/types/domain';

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const average = (values: number[]): number =>
  values.length
    ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
    : 0;

export const effectiveActivityStatus = (activity: PlanActivity): PlanActivity['status'] =>
  activity.status !== 'completed' &&
  activity.status !== 'cancelled' &&
  activity.dueDate &&
  activity.dueDate < todayIso()
    ? 'overdue'
    : activity.status;

export const formatDate = (value?: string): string => (value ? String(value).slice(0, 10) : '—');

export const pct = (value: number): string => `${Number(value || 0).toFixed(1)}%`;

export const progressTone = (value: number): string =>
  value >= 85
    ? 'bg-[#16A36A]'
    : value >= 70
      ? 'bg-[#E99A21]'
      : 'bg-[#DC4652]';

export const statusLabel = (value: string): string =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const daysUntil = (date: string): number => {
  const today = todayIso();
  const start = new Date(`${today}T00:00:00Z`).getTime();
  const end = new Date(`${date}T00:00:00Z`).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86400000);
};

export interface DeptScope {
  rootId: string;
  ids: Set<string>;
  root: OrgUnit | null;
  unitId: string;
  staff: MockStoreState['users'];
  objectives: StrategicObjective[];
  plans: MockStoreState['actionPlans'];
  activities: PlanActivity[];
  kpis: MockStoreState['kpis'];
  measurements: KPIMeasurement[];
  reports: PerformanceReport[];
  evidence: MockStoreState['evidence'];
  users: MockStoreState['users'];
  kpiIds: Set<string>;
}

/**
 * Builds the Department Head data scope from the authenticated user's own org
 * unit only. The backend enforces the same single-department scope; the
 * frontend never requests, merges or displays records from other departments.
 */
export function useDeptScope(): {
  store: MockStoreState | undefined;
  scope: DeptScope | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { user } = useAuth();
  const { data: store, isLoading, error, refetch } = useSpmsData();

  const scope = useMemo<DeptScope | null>(() => {
    if (!store || !user) return null;
    const rootId = user.orgUnitId || '';
    const ids = new Set<string>(rootId ? [rootId] : []);
    const root = store.orgUnits.find((unit) => unit.id === rootId) || null;
    const kpis = store.kpis.filter((kpi) => kpi.orgUnitId === rootId);
    const kpiIds = new Set(kpis.map((kpi) => kpi.id));
    const users = store.users.filter((account) => account.orgUnitId === rootId);

    return {
      rootId,
      ids,
      root,
      unitId: rootId,
      staff: users,
      users,
      objectives: store.objectives.filter((objective) => objective.assignedUnitId === rootId),
      plans: store.actionPlans.filter((plan) => plan.orgUnitId === rootId),
      activities: store.activities.filter((activity) => activity.orgUnitId === rootId),
      kpis,
      kpiIds,
      measurements: store.kpiMeasurements.filter((measurement) => kpiIds.has(measurement.kpiId)),
      reports: store.reports.filter((report) => report.orgUnitId === rootId),
      evidence: store.evidence.filter((item) => item.orgUnitId === rootId),
    };
  }, [store, user]);

  return { store, scope, isLoading, error, refetch };
}

export function computeDeptMetrics(store: MockStoreState, unitId: string) {
  const kpis = store.kpis.filter((kpi) => kpi.orgUnitId === unitId);
  const plans = store.actionPlans.filter((plan) => plan.orgUnitId === unitId);
  const activities = store.activities.filter((activity) => activity.orgUnitId === unitId);
  const reports = store.reports.filter((report) => report.orgUnitId === unitId);
  const evidence = store.evidence.filter((doc) => doc.orgUnitId === unitId);
  const objectives = store.objectives.filter((objective) => objective.assignedUnitId === unitId);
  const kpiIds = new Set(kpis.map((kpi) => kpi.id));
  const measurements = store.kpiMeasurements.filter((m) => kpiIds.has(m.kpiId));
  const kpiAvg = average(kpis.map((kpi) => Number(kpi.achievementPercent || 0)));
  const planAvg = average(plans.map((plan) => Number(plan.completionPercent || 0)));
  const perf = kpiAvg || planAvg || 0;
  const completedActivities = activities.filter((a) => a.status === 'completed');
  const inProgressActivities = activities.filter((a) => a.status === 'in_progress');
  const overdueActivities = activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
  return {
    objectives,
    kpis,
    plans,
    activities,
    reports,
    evidence,
    measurements,
    kpiAvg,
    planAvg,
    perf,
    completedActivities,
    inProgressActivities,
    overdueActivities,
    pendingReviewReports: reports.filter((r) => r.status === 'submitted' || r.status === 'resubmitted' || r.status === 'under_review'),
    returnedReports: reports.filter((r) => r.status === 'returned'),
    approvedReports: reports.filter((r) => r.status === 'approved'),
    draftReports: reports.filter((r) => r.status === 'draft'),
    outstandingReports: reports.filter((r) => ['draft', 'returned'].includes(r.status)),
    activePlans: plans.filter((p) => p.status === 'active'),
    overduePlans: plans.filter((p) => p.status === 'overdue'),
    pendingEvidence: evidence.filter((e) => e.verificationStatus === 'pending'),
    submittedEvidence: evidence.filter((e) => e.verificationStatus !== 'pending'),
    verifiedEvidence: evidence.filter((e) => e.verificationStatus === 'verified'),
  };
}

export const InfoNote: React.FC<{ children: React.ReactNode; tone?: 'info' | 'warning' }> = ({
  children,
  tone = 'info',
}) => (
  <div
    className={`rounded-xl border px-4 py-3 text-xs ${
      tone === 'warning'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-sky-200 bg-sky-50 text-[#12324D]'
    }`}
  >
    {children}
  </div>
);

export const MetricTile: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'purple' | 'rose';
}> = ({ label, value, hint, tone = 'blue' }) => {
  const tones: Record<string, string> = {
    blue: 'border-slate-200 bg-white',
    emerald: 'border-emerald-200 bg-emerald-50/60',
    amber: 'border-amber-200 bg-amber-50/60',
    purple: 'border-purple-200 bg-purple-50/60',
    rose: 'border-rose-200 bg-rose-50/60',
  };
  return (
    <div className={`rounded-2xl border p-4 shadow-card ${tones[tone]}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#12324D]">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-[#64748B]">{hint}</p>}
    </div>
  );
};

export const ProgressBar: React.FC<{ value: number; label?: string }> = ({ value, label }) => (
  <div className="min-w-[90px]">
    <div className="flex items-center justify-between text-[11px] font-semibold text-[#12324D]">
      <span>{label ?? pct(value)}</span>
    </div>
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={`h-full rounded-full ${progressTone(value)}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  </div>
);

export const ModalStatus: React.FC<{ error?: string; children: React.ReactNode }> = ({
  error,
  children,
}) => (
  <div className="space-y-4">
    {children}
    {error && (
      <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
        {error}
      </p>
    )}
  </div>
);

export const ScopeEmpty: React.FC<{ message?: string }> = ({ message }) => (
  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-800">
    {message ||
      'No records are available in your assigned department scope. Contact the system administrator if your account is not yet linked to a department.'}
  </div>
);

export function findActiveReportingCycle(store: MockStoreState) {
  const cycles = store.reportingCycles.filter(
    (cycle) => cycle.status === 'open' && cycle.periodType !== 'strategic'
  );
  return cycles.find((cycle) => cycle.periodType === 'quarterly') || cycles[0] || null;
}

export function reportMatchesCycle(report: PerformanceReport, cycleName: string): boolean {
  const a = report.reportingPeriod.toLowerCase();
  const b = cycleName.toLowerCase();
  return a === b || a.includes(b) || b.includes(a);
}

export const normalizePeriod = (value: string): string =>
  String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();

export const reportsForMode = (
  reports: PerformanceReport[],
  mode: 'drafts' | 'quarterly' | 'midterm' | 'annual' | 'submitted' | 'returned' | 'approved' | 'all'
): PerformanceReport[] => {
  switch (mode) {
    case 'drafts':
      return reports.filter((r) => r.status === 'draft');
    case 'quarterly':
      return reports.filter((r) => r.reportType === 'quarterly');
    case 'midterm':
      return reports.filter((r) => r.reportType === 'midterm');
    case 'annual':
      return reports.filter((r) => r.reportType === 'annual');
    case 'submitted':
      return reports.filter((r) => ['submitted', 'resubmitted', 'under_review'].includes(r.status));
    case 'returned':
      return reports.filter((r) => r.status === 'returned');
    case 'approved':
      return reports.filter((r) => r.status === 'approved');
    default:
      return reports;
  }
};
