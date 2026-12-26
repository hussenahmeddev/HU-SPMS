import React, { useMemo } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { useSpmsData } from '@/hooks/useSpmsData';
import type { MockStoreState } from '@/adapters/mockDatabase';
import type {
  AuditAssignment,
  AuditFinding,
  AuditReport,
  AuditSchedule,
  AuditScope,
  CorrectiveAction,
  DonorProject,
  EvidenceDocument,
  EvidenceVerificationRecord,
  KPIDefinition,
  OrgUnit,
  PerformanceEvaluation,
  PerformanceReport,
  PlanActivity,
  ReportInspection,
  ReportingCycle,
  StrategicObjective,
  StrategicPlan,
  ActionPlan,
} from '@/types/domain';

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const daysUntil = (dateStr?: string): number => {
  if (!dateStr) return 9999;
  const today = todayIso();
  const start = new Date(`${today}T00:00:00Z`).getTime();
  const end = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(end)) return 9999;
  return Math.round((end - start) / 86400000);
};

export const isActionOverdue = (action: CorrectiveAction): boolean => {
  if (action.status === 'verified' || action.status === 'closed') return false;
  if (action.status === 'overdue') return true;
  return Boolean(action.dueDate && action.dueDate < todayIso());
};

export const isFindingClosedOrResolved = (f: AuditFinding): boolean =>
  f.status === 'resolved' || f.status === 'closed';

export interface UnitComplianceRow {
  orgUnitId: string;
  orgUnitName: string;
  code: string;
  obligations: number;
  met: number;
  lateOrMissing: number;
  complianceRate: number;
}

/**
 * Calculates institutional reporting compliance using applicable reporting
 * obligations per organizational unit and reporting period (not simply counting
 * approved reports). A unit meets an obligation when a non-draft report is
 * submitted on or before the cycle's submission deadline.
 */
export function computeReportingCompliance(
  orgUnits: OrgUnit[],
  reportingCycles: ReportingCycle[],
  reports: PerformanceReport[]
): {
  overallRate: number;
  compliantObligations: number;
  totalObligations: number;
  byUnit: UnitComplianceRow[];
} {
  const reportingUnits = orgUnits.filter(
    (u) => u.status === 'active' && ['college', 'directorate', 'department'].includes(u.type)
  );
  const applicableCycles = reportingCycles.filter(
    (c) => c.periodType !== 'strategic' && c.status !== 'upcoming'
  );

  let totalObligations = 0;
  let compliantObligations = 0;

  const byUnit: UnitComplianceRow[] = reportingUnits.map((unit) => {
    let unitObligations = 0;
    let unitMet = 0;
    for (const cycle of applicableCycles) {
      unitObligations += 1;
      totalObligations += 1;
      const submitted = reports.find(
        (r) =>
          r.orgUnitId === unit.id &&
          r.reportingPeriod === cycle.name &&
          r.status !== 'draft'
      );
      const onTime =
        Boolean(submitted) &&
        (!submitted?.submittedAt ||
          submitted.submittedAt.slice(0, 10) <= cycle.submissionDeadline);
      if (onTime) {
        unitMet += 1;
        compliantObligations += 1;
      }
    }
    const complianceRate = unitObligations
      ? Number(((unitMet / unitObligations) * 100).toFixed(1))
      : 100;
    return {
      orgUnitId: unit.id,
      orgUnitName: unit.name,
      code: unit.code,
      obligations: unitObligations,
      met: unitMet,
      lateOrMissing: Math.max(0, unitObligations - unitMet),
      complianceRate,
    };
  });

  const overallRate = totalObligations
    ? Number(((compliantObligations / totalObligations) * 100).toFixed(1))
    : 0;

  return { overallRate, compliantObligations, totalObligations, byUnit };
}

export interface AuditorScopeData {
  allowedUnitIds: Set<string>;
  allowConfidential: boolean;
  allowStudentRecords: boolean;
  orgUnits: OrgUnit[];
  schedules: AuditSchedule[];
  assignments: AuditAssignment[];
  scopes: AuditScope[];
  evaluations: PerformanceEvaluation[];
  inspections: ReportInspection[];
  evidenceVerifications: EvidenceVerificationRecord[];
  auditReports: AuditReport[];
  findings: AuditFinding[];
  correctiveActions: CorrectiveAction[];
  reports: PerformanceReport[];
  evidence: EvidenceDocument[];
  strategicPlans: StrategicPlan[];
  objectives: StrategicObjective[];
  kpis: KPIDefinition[];
  actionPlans: ActionPlan[];
  activities: PlanActivity[];
  donorProjects: DonorProject[];
}

export function useAuditorScope(): {
  store: MockStoreState | undefined;
  scope: AuditorScopeData | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { user } = useAuth();
  const { data: store, isLoading, error, refetch } = useSpmsData();

  const scope = useMemo<AuditorScopeData | null>(() => {
    if (!store || !user) return null;

    const myAssignments = (store.auditAssignments || []).filter(
      (a) =>
        a.leadAuditorId === user.id ||
        a.reviewerId === user.id ||
        a.assignedAuditorIds.includes(user.id)
    );
    const assignIds = new Set(myAssignments.map((a) => a.id));
    const myScopes = (store.auditScopes || []).filter((s) => assignIds.has(s.assignmentId));

    const seedUnits = new Set<string>();
    myAssignments.forEach((a) => {
      if (a.orgUnitId) seedUnits.add(a.orgUnitId);
    });
    myScopes.forEach((s) => {
      s.organizationalCoverage.forEach((uid) => seedUnits.add(uid));
    });

    const childrenByParent = new Map<string, string[]>();
    store.orgUnits.forEach((u) => {
      if (u.parentId) {
        childrenByParent.set(u.parentId, [...(childrenByParent.get(u.parentId) || []), u.id]);
      }
    });

    const allowedUnitIds = new Set<string>();
    const queue = Array.from(seedUnits);
    while (queue.length) {
      const id = queue.pop()!;
      if (allowedUnitIds.has(id)) continue;
      allowedUnitIds.add(id);
      (childrenByParent.get(id) || []).forEach((cid) => {
        if (!allowedUnitIds.has(cid)) queue.push(cid);
      });
    }

    const allowConfidential = myAssignments.some((a) => Boolean(a.allowConfidential));
    const allowStudentRecords = myAssignments.some((a) => Boolean(a.allowStudentRecords));
    const inScope = (orgUnitId?: string) => Boolean(orgUnitId && allowedUnitIds.has(orgUnitId));

    const scopedDocs = store.evidence.filter(
      (d) => inScope(d.orgUnitId) && (!d.isConfidential || allowConfidential)
    );
    const scopedDocIds = new Set(scopedDocs.map((d) => d.id));

    return {
      allowedUnitIds,
      allowConfidential,
      allowStudentRecords,
      orgUnits: store.orgUnits.filter((u) => inScope(u.id)),
      schedules: store.auditSchedules || [],
      assignments: myAssignments,
      scopes: myScopes,
      evaluations: (store.performanceEvaluations || []).filter((e) => inScope(e.orgUnitId)),
      inspections: (store.reportInspections || []).filter((i) => inScope(i.orgUnitId)),
      evidenceVerifications: (store.evidenceVerifications || []).filter((v) =>
        scopedDocIds.has(v.documentId)
      ),
      auditReports: (store.auditReports || []).filter(
        (r) =>
          r.preparedById === user.id ||
          r.preparedBy === user.fullName ||
          r.coveredOrgUnitIds.some((uid) => inScope(uid))
      ),
      findings: store.auditFindings.filter((f) => inScope(f.orgUnitId)),
      correctiveActions: store.correctiveActions.filter((c) => inScope(c.orgUnitId)),
      reports: store.reports.filter((r) => inScope(r.orgUnitId)),
      evidence: scopedDocs,
      strategicPlans: store.strategicPlans,
      objectives: store.objectives.filter((o) => inScope(o.assignedUnitId)),
      kpis: store.kpis.filter((k) => inScope(k.orgUnitId)),
      actionPlans: store.actionPlans.filter((p) => inScope(p.orgUnitId)),
      activities: store.activities.filter((a) => inScope(a.orgUnitId)),
      donorProjects: store.donorProjects.filter((p) => inScope(p.orgUnitId)),
    };
  }, [store, user]);

  return { store, scope, isLoading, error, refetch };
}

export const AuditorMetricTile: React.FC<{
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'slate';
  onClick?: () => void;
}> = ({ label, value, sublabel, tone = 'blue', onClick }) => {
  const tones: Record<string, string> = {
    blue: 'border-slate-200 bg-white hover:border-[#1166A5]/50',
    emerald: 'border-emerald-200 bg-emerald-50/50 hover:border-emerald-400',
    amber: 'border-amber-200 bg-amber-50/50 hover:border-amber-400',
    rose: 'border-rose-200 bg-rose-50/50 hover:border-rose-400',
    purple: 'border-purple-200 bg-purple-50/50 hover:border-purple-400',
    slate: 'border-slate-200 bg-slate-50/70 hover:border-slate-400',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-2xl border p-4 text-left shadow-card transition ${tones[tone]} ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</p>
      <div className="mt-1 text-xl font-bold text-[#12324D]">{value}</div>
      {sublabel && <p className="mt-1 text-[11px] text-[#64748B]">{sublabel}</p>}
    </button>
  );
};
