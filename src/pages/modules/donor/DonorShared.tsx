import React, { useMemo } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { useSpmsData } from '@/hooks/useSpmsData';
import type { MockStoreState } from '@/adapters/mockDatabase';
import type {
  DonorExpenditure,
  DonorOrganization,
  DonorProject,
  EvidenceDocument,
  PerformanceReport,
  ProjectActivity,
  ProjectBudgetAllocation,
  ProjectBudgetRevision,
  ProjectDeliverable,
  ProjectIndicator,
  ProjectMilestone,
  ProjectPhysicalAccomplishment,
  ProjectWorkPackage,
} from '@/types/domain';

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const formatMoney = (amount: number, currency = 'ETB'): string => {
  const value = Number(amount || 0);
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M ${currency}`;
  }
  return `${value.toLocaleString()} ${currency}`;
};

export const formatExactMoney = (amount: number, currency = 'ETB'): string =>
  `${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;

export const daysUntil = (dateStr?: string): number => {
  if (!dateStr) return 9999;
  const today = todayIso();
  const start = new Date(`${today}T00:00:00Z`).getTime();
  const end = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(end)) return 9999;
  return Math.round((end - start) / 86400000);
};

export interface ProjectFinancialMetrics {
  currency: string;
  approvedBudget: number;
  fundingReceived: number;
  unreceivedFunding: number;
  allocatedBudget: number;
  committedAmount: number;
  verifiedExpenditure: number;
  pendingExpenditure: number;
  remainingApprovedBudget: number;
  remainingReceivedCash: number;
  utilizationPercent: number;
  absorptionGapPp: number;
  isUnusualUtilization: boolean;
  isLowPhysical: boolean;
  isHighSpendLowPhysical: boolean;
  isApproachingDeadline: boolean;
  daysRemaining: number;
}

export function computeProjectFinancials(
  project: DonorProject,
  expenditures: DonorExpenditure[],
  allocations: ProjectBudgetAllocation[]
): ProjectFinancialMetrics {
  const currency = project.currency || 'ETB';
  const rate = Number(project.exchangeRateToEtb || 1) || 1;
  const toNative = (etb: number) => (currency === 'ETB' ? etb : Number((etb / rate).toFixed(2)));

  const approvedBudget =
    currency === 'ETB'
      ? Number(project.approvedBudgetEtb || 0)
      : Number(project.approvedBudgetNative || toNative(project.approvedBudgetEtb));

  const fundingReceived =
    currency === 'ETB'
      ? Number(project.fundingReceivedEtb || 0)
      : Number(project.fundingReceivedNative || toNative(project.fundingReceivedEtb || 0));

  const projAllocs = allocations.filter((a) => a.projectId === project.id && a.status === 'approved');
  const allocatedBudget = projAllocs.length
    ? projAllocs.reduce((sum, a) => sum + Number(a.allocatedAmount || 0), 0)
    : toNative(Number(project.allocatedBudgetEtb || 0));
  const committedAmount = projAllocs.length
    ? projAllocs.reduce((sum, a) => sum + Number(a.committedAmount || 0), 0)
    : toNative(Number(project.committedAmountEtb || 0));

  const projExps = expenditures.filter((e) => e.projectId === project.id);
  const verifiedExps = projExps.filter((e) => !e.verificationStatus || e.verificationStatus === 'verified');
  const pendingExps = projExps.filter((e) => e.verificationStatus === 'pending');

  const verifiedExpenditure = verifiedExps.length
    ? verifiedExps.reduce((sum, e) => {
        if ((e.currency || 'ETB') === currency && e.originalAmount !== undefined) {
          return sum + Number(e.originalAmount);
        }
        return sum + toNative(Number(e.amountEtb || 0));
      }, 0)
    : toNative(Number(project.expenditureEtb || 0));

  const pendingExpenditure = pendingExps.reduce((sum, e) => {
    if ((e.currency || 'ETB') === currency && e.originalAmount !== undefined) {
      return sum + Number(e.originalAmount);
    }
    return sum + toNative(Number(e.amountEtb || 0));
  }, 0);

  const utilizationPercent = approvedBudget > 0 ? Number(((verifiedExpenditure / approvedBudget) * 100).toFixed(1)) : 0;
  const remainingApprovedBudget = Number((approvedBudget - verifiedExpenditure - committedAmount).toFixed(2));
  const remainingReceivedCash = Number((fundingReceived - verifiedExpenditure).toFixed(2));
  const unreceivedFunding = Number(Math.max(0, approvedBudget - fundingReceived).toFixed(2));
  const absorptionGapPp = Number((utilizationPercent - Number(project.physicalActualPercent || 0)).toFixed(1));
  const daysRemaining = daysUntil(project.endDate);

  const isLowPhysical =
    !['draft', 'pending_approval', 'cancelled', 'closed'].includes(project.status) &&
    Number(project.physicalTargetPercent || 0) - Number(project.physicalActualPercent || 0) >= 15;
  const isHighSpendLowPhysical =
    absorptionGapPp >= 15 && utilizationPercent >= 40;
  const isUnusualUtilization =
    isHighSpendLowPhysical || utilizationPercent > 95 || verifiedExpenditure > approvedBudget;
  const isApproachingDeadline =
    !['completed', 'closed', 'cancelled'].includes(project.status) &&
    daysRemaining <= 60;

  return {
    currency,
    approvedBudget,
    fundingReceived,
    unreceivedFunding,
    allocatedBudget,
    committedAmount,
    verifiedExpenditure,
    pendingExpenditure,
    remainingApprovedBudget,
    remainingReceivedCash,
    utilizationPercent,
    absorptionGapPp,
    isUnusualUtilization,
    isLowPhysical,
    isHighSpendLowPhysical,
    isApproachingDeadline,
    daysRemaining,
  };
}

export interface CurrencyPortfolioSummary {
  currency: string;
  projectCount: number;
  approvedBudget: number;
  fundingReceived: number;
  verifiedExpenditure: number;
  committedAmount: number;
  remainingAvailable: number;
  utilizationPercent: number;
}

export function summarizePortfolioByCurrency(
  projects: DonorProject[],
  expenditures: DonorExpenditure[],
  allocations: ProjectBudgetAllocation[]
): CurrencyPortfolioSummary[] {
  const byCurrency = new Map<string, CurrencyPortfolioSummary>();
  for (const project of projects) {
    const fin = computeProjectFinancials(project, expenditures, allocations);
    const current = byCurrency.get(fin.currency) || {
      currency: fin.currency,
      projectCount: 0,
      approvedBudget: 0,
      fundingReceived: 0,
      verifiedExpenditure: 0,
      committedAmount: 0,
      remainingAvailable: 0,
      utilizationPercent: 0,
    };
    current.projectCount += 1;
    current.approvedBudget += fin.approvedBudget;
    current.fundingReceived += fin.fundingReceived;
    current.verifiedExpenditure += fin.verifiedExpenditure;
    current.committedAmount += fin.committedAmount;
    current.remainingAvailable += fin.remainingApprovedBudget;
    byCurrency.set(fin.currency, current);
  }
  return Array.from(byCurrency.values()).map((row) => ({
    ...row,
    utilizationPercent:
      row.approvedBudget > 0 ? Number(((row.verifiedExpenditure / row.approvedBudget) * 100).toFixed(1)) : 0,
  }));
}

export interface DonorScope {
  donors: DonorOrganization[];
  projects: DonorProject[];
  expenditures: DonorExpenditure[];
  workPackages: ProjectWorkPackage[];
  activities: ProjectActivity[];
  milestones: ProjectMilestone[];
  deliverables: ProjectDeliverable[];
  allocations: ProjectBudgetAllocation[];
  revisions: ProjectBudgetRevision[];
  indicators: ProjectIndicator[];
  accomplishments: ProjectPhysicalAccomplishment[];
  reports: PerformanceReport[];
  documents: EvidenceDocument[];
}

export function useDonorScope(): {
  store: MockStoreState | undefined;
  scope: DonorScope | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { user } = useAuth();
  const { data: store, isLoading, error, refetch } = useSpmsData();

  const scope = useMemo<DonorScope | null>(() => {
    if (!store || !user) return null;
    const isCoord = user.role === 'DONOR_COORDINATOR';
    const projects = isCoord
      ? store.donorProjects.filter(
          (p) => !p.coordinatorId || p.coordinatorId === user.id || p.coordinatorName === user.fullName
        )
      : store.donorProjects;
    const projectIds = new Set(projects.map((p) => p.id));
    const donorIds = new Set(projects.map((p) => p.donorId));
    const donors = isCoord
      ? store.donors.filter((d) => donorIds.has(d.id) || d.createdById === user.id)
      : store.donors;
    const allowedDonorIds = new Set(donors.map((d) => d.id));

    return {
      donors,
      projects,
      expenditures: store.donorExpenditures.filter((e) => projectIds.has(e.projectId)),
      workPackages: (store.projectWorkPackages || []).filter((w) => projectIds.has(w.projectId)),
      activities: (store.projectActivities || []).filter((a) => projectIds.has(a.projectId)),
      milestones: (store.projectMilestones || []).filter((m) => projectIds.has(m.projectId)),
      deliverables: (store.projectDeliverables || []).filter((d) => projectIds.has(d.projectId)),
      allocations: (store.projectBudgetAllocations || []).filter((a) => projectIds.has(a.projectId)),
      revisions: (store.projectBudgetRevisions || []).filter((r) => projectIds.has(r.projectId)),
      indicators: (store.projectIndicators || []).filter((i) => projectIds.has(i.projectId)),
      accomplishments: (store.projectPhysicalAccomplishments || []).filter((a) =>
        projectIds.has(a.projectId)
      ),
      reports: store.reports.filter((r) => Boolean(r.projectId) && projectIds.has(r.projectId as string)),
      documents: store.evidence.filter(
        (d) =>
          (d.projectId && projectIds.has(d.projectId)) ||
          (d.donorId && allowedDonorIds.has(d.donorId)) ||
          d.uploadedBy === user.fullName
      ),
    };
  }, [store, user]);

  return { store, scope, isLoading, error, refetch };
}

export const CurrencyTotalsLine: React.FC<{
  summaries: CurrencyPortfolioSummary[];
  field: 'approvedBudget' | 'fundingReceived' | 'verifiedExpenditure' | 'remainingAvailable';
}> = ({ summaries, field }) => {
  if (!summaries.length) return <span>0 ETB</span>;
  return (
    <span className="flex flex-col gap-0.5">
      {summaries.map((s) => (
        <span key={s.currency}>{formatMoney(s[field], s.currency)}</span>
      ))}
    </span>
  );
};

export const DonorMetricTile: React.FC<{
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
