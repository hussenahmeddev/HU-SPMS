import React, { useMemo } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { useSpmsData } from '@/hooks/useSpmsData';
import { MockStoreState } from '@/adapters/mockDatabase';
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
  activity.status !== 'completed' && activity.dueDate && activity.dueDate < todayIso()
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
  value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export interface DeanScope {
  rootId: string;
  ids: Set<string>;
  root: OrgUnit | null;
  units: OrgUnit[];
  departments: OrgUnit[];
  reportingUnits: OrgUnit[];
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
 * Builds the organizational scope for a College Dean / Directorate Head from
 * the authenticated user's own org unit and its descendants. The backend
 * enforces the same scope; the frontend never requests or displays unrelated
 * units.
 */
export function useDeanScope(): {
  store: MockStoreState | undefined;
  scope: DeanScope | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { user } = useAuth();
  const { data: store, isLoading, error, refetch } = useSpmsData();

  const scope = useMemo<DeanScope | null>(() => {
    if (!store || !user) return null;
    const rootId = user.orgUnitId || '';
    const ids = new Set<string>();
    if (rootId) {
      ids.add(rootId);
      const childrenByParent = new Map<string, string[]>();
      store.orgUnits.forEach((unit) => {
        if (!unit.parentId) return;
        childrenByParent.set(unit.parentId, [
          ...(childrenByParent.get(unit.parentId) || []),
          unit.id,
        ]);
      });
      const queue = [rootId];
      while (queue.length) {
        const current = queue.pop() as string;
        for (const child of childrenByParent.get(current) || []) {
          if (!ids.has(child)) {
            ids.add(child);
            queue.push(child);
          }
        }
      }
    }
    const root = store.orgUnits.find((unit) => unit.id === rootId) || null;
    const units = store.orgUnits.filter((unit) => ids.has(unit.id));
    const departments = units.filter((unit) => unit.type === 'department');
    const reportingUnits = departments.length
      ? departments
      : units.filter((unit) => unit.id !== rootId);
    const kpis = store.kpis.filter((kpi) => ids.has(kpi.orgUnitId));
    const kpiIds = new Set(kpis.map((kpi) => kpi.id));
    const users = store.users.filter((account) => Boolean(account.orgUnitId) && ids.has(account.orgUnitId));

    return {
      rootId,
      ids,
      root,
      units,
      departments,
      reportingUnits,
      staff: users,
      users,
      objectives: store.objectives.filter((objective) => ids.has(objective.assignedUnitId)),
      plans: store.actionPlans.filter((plan) => ids.has(plan.orgUnitId)),
      activities: store.activities.filter((activity) => ids.has(activity.orgUnitId)),
      kpis,
      kpiIds,
      measurements: store.kpiMeasurements.filter((measurement) => kpiIds.has(measurement.kpiId)),
      reports: store.reports.filter((report) => ids.has(report.orgUnitId)),
      evidence: store.evidence.filter((item) => ids.has(item.orgUnitId)),
    };
  }, [store, user]);

  return { store, scope, isLoading, error, refetch };
}

export function computeDeptMetrics(dept: OrgUnit, store: MockStoreState) {
  const kpis = store.kpis.filter((kpi) => kpi.orgUnitId === dept.id);
  const plans = store.actionPlans.filter((plan) => plan.orgUnitId === dept.id);
  const activities = store.activities.filter((activity) => activity.orgUnitId === dept.id);
  const reports = store.reports.filter((report) => report.orgUnitId === dept.id);
  const kpiAvg = average(kpis.map((kpi) => Number(kpi.achievementPercent || 0)));
  const planAvg = average(plans.map((plan) => Number(plan.completionPercent || 0)));
  const planStatuses = plans.map((plan) => plan.status);
  const perf = dept.performanceScore || (kpiAvg || planAvg);
  return {
    kpis,
    plans,
    activities,
    reports,
    kpiAvg,
    planAvg,
    perf,
    submittedReports: reports.filter((r) => r.status === 'submitted' || r.status === 'under_review').length,
    pendingReviews: reports.filter((r) => r.status === 'submitted' || r.status === 'under_review').length,
    returnedReports: reports.filter((r) => r.status === 'returned').length,
    approvedReports: reports.filter((r) => r.status === 'approved').length,
    draftReports: reports.filter((r) => r.status === 'draft').length,
    overdueActivities: activities.filter((a) => effectiveActivityStatus(a) === 'overdue').length,
    activePlans: plans.filter((p) => p.status === 'active').length,
    overduePlans: plans.filter((p) => p.status === 'overdue').length || (planStatuses.includes('overdue') ? 1 : 0),
  };
}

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

export function isDeptReportOverdue(
  reports: PerformanceReport[],
  cycleName: string | undefined
): boolean {
  if (!cycleName) return false;
  const cycleReports = reports.filter((report) => reportMatchesCycle(report, cycleName));
  if (!cycleReports.length) return true;
  return !cycleReports.some((report) =>
    ['submitted', 'under_review', 'approved'].includes(report.status)
  );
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
      'No organizational records are available in your assigned college or directorate scope.'}
  </div>
);
