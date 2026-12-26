import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileText,
  Flag,
  Handshake,
  PauseCircle,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import {
  ChartCard,
  ComparisonBarChart,
  DistributionPieChart,
  TrendLineChart,
} from '@/components/charts/PerformanceCharts';
import { WelcomeBanner } from '@/components/dashboard/DashboardWidgets';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { exportToCsv } from '@/utils/export';
import {
  computeProjectFinancials,
  CurrencyTotalsLine,
  DonorMetricTile,
  formatMoney,
  summarizePortfolioByCurrency,
  todayIso,
  useDonorScope,
} from '@/pages/modules/donor/DonorShared';

interface DonorDashFilters {
  donorId: string;
  projectId: string;
  fundingSource: string;
  strategicPeriodId: string;
  academicYear: string;
  reportingPeriod: string;
}

const DEFAULT_FILTERS: DonorDashFilters = {
  donorId: 'all',
  projectId: 'all',
  fundingSource: 'all',
  strategicPeriodId: 'all',
  academicYear: 'all',
  reportingPeriod: 'all',
};

export const DonorDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDonorScope();
  const [filters, setFilters] = useState<DonorDashFilters>(DEFAULT_FILTERS);

  const setFilter = <K extends keyof DonorDashFilters>(key: K, value: DonorDashFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const derived = useMemo(() => {
    if (!store || !scope || !user) return null;

    const strategicPeriod =
      store.strategicPeriods.find((sp) => sp.id === filters.strategicPeriodId) || null;
    const academicYear = store.academicYears.find((ay) => ay.label === filters.academicYear) || null;

    const projects = scope.projects.filter((p) => {
      if (filters.donorId !== 'all' && p.donorId !== filters.donorId) return false;
      if (filters.projectId !== 'all' && p.id !== filters.projectId) return false;
      if (filters.fundingSource !== 'all') {
        const donor = scope.donors.find((d) => d.id === p.donorId);
        if (donor?.category !== filters.fundingSource && p.agreementReference !== filters.fundingSource) {
          return false;
        }
      }
      if (strategicPeriod) {
        const pStart = Number(p.startDate.slice(0, 4) || 0);
        const pEnd = Number(p.endDate.slice(0, 4) || 9999);
        if (pEnd < strategicPeriod.startYear || pStart > strategicPeriod.endYear) return false;
      }
      if (academicYear) {
        if (p.endDate < academicYear.startDate || p.startDate > academicYear.endDate) return false;
      }
      return true;
    });
    const projectIds = new Set(projects.map((p) => p.id));
    const donorIds = new Set(projects.map((p) => p.donorId));
    const donors = scope.donors.filter((d) => {
      if (filters.donorId !== 'all' && d.id !== filters.donorId) return false;
      return projects.length === scope.projects.length || donorIds.has(d.id);
    });

    const expenditures = scope.expenditures.filter((e) => {
      if (!projectIds.has(e.projectId)) return false;
      if (
        filters.reportingPeriod !== 'all' &&
        !e.periodLabel.toLowerCase().includes(filters.reportingPeriod.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    const allocations = scope.allocations.filter((a) => projectIds.has(a.projectId));
    const milestones = scope.milestones.filter((m) => projectIds.has(m.projectId));
    const activities = scope.activities.filter((a) => projectIds.has(a.projectId));
    const reports = scope.reports.filter((r) => {
      if (!r.projectId || !projectIds.has(r.projectId)) return false;
      if (
        filters.reportingPeriod !== 'all' &&
        !r.reportingPeriod.toLowerCase().includes(filters.reportingPeriod.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    const projectMetrics = projects.map((project) => ({
      project,
      fin: computeProjectFinancials(project, expenditures, allocations),
    }));

    const currencySummaries = summarizePortfolioByCurrency(projects, expenditures, allocations);

    const activeCount = projects.filter((p) => p.status === 'active').length;
    const completedCount = projects.filter((p) => p.status === 'completed' || p.status === 'closed').length;
    const delayedCount = projects.filter((p) => p.status === 'delayed').length;
    const suspendedCount = projects.filter((p) => p.status === 'suspended').length;
    const awaitingApproval = projects.filter((p) => p.status === 'pending_approval' || p.status === 'draft');

    const avgPhysical = projects.length
      ? Number(
          (
            projects.reduce((sum, p) => sum + Number(p.physicalActualPercent || 0), 0) /
            projects.length
          ).toFixed(1)
        )
      : 0;

    const avgUtilization = currencySummaries.length
      ? Number(
          (
            currencySummaries.reduce((sum, c) => sum + c.utilizationPercent, 0) /
            currencySummaries.length
          ).toFixed(1)
        )
      : 0;

    const approachingDeadlines = projectMetrics.filter((m) => m.fin.isApproachingDeadline);
    const delayedProjects = projectMetrics.filter((m) => m.project.status === 'delayed');
    const lowPhysicalProjects = projectMetrics.filter((m) => m.fin.isLowPhysical);
    const unusualBudgetProjects = projectMetrics.filter((m) => m.fin.isUnusualUtilization);
    const attentionProjects = projectMetrics.filter(
      (m) =>
        m.project.status === 'delayed' ||
        m.project.status === 'suspended' ||
        m.fin.isUnusualUtilization ||
        m.fin.isLowPhysical ||
        m.fin.isApproachingDeadline
    );

    const pendingFinancialReports = reports.filter(
      (r) =>
        (r.donorReportCategory === 'financial' || r.title.toLowerCase().includes('financial')) &&
        ['draft', 'returned', 'submitted', 'under_review', 'resubmitted'].includes(r.status)
    );
    const pendingPhysicalReports = reports.filter(
      (r) =>
        (r.donorReportCategory === 'physical' || r.title.toLowerCase().includes('physical')) &&
        ['draft', 'returned', 'submitted', 'under_review', 'resubmitted'].includes(r.status)
    );
    const upcomingMilestones = milestones
      .filter((m) => m.status !== 'achieved')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const recentExpenditures = expenditures
      .slice()
      .sort((a, b) => (b.transactionDate || b.recordedAt).localeCompare(a.transactionDate || a.recordedAt));
    const recentSubmittedReports = reports
      .filter((r) => r.status !== 'draft')
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    const donorDeadlines = donors
      .filter((d) => d.reportingRequirements || d.agreementEndDate)
      .map((d) => ({
        donor: d,
        nextPeriod: store.reportingCycles.find((c) => c.status === 'open')?.submissionDeadline || d.agreementEndDate || 'TBD',
      }));

    const myNotifications = store.notifications.filter((n) => n.targetRoles.includes('DONOR_COORDINATOR'));

    // Charts
    const statusChart = [
      { name: 'Active', value: activeCount },
      { name: 'Completed / Closed', value: completedCount },
      { name: 'Delayed', value: delayedCount },
      { name: 'Suspended', value: suspendedCount },
      { name: 'Draft / Pending', value: awaitingApproval.length },
    ].filter((s) => s.value > 0);

    const budgetVsExpChart = projectMetrics.map(({ project, fin }) => ({
      code: project.code,
      approved: Number((fin.approvedBudget / 1_000_000).toFixed(2)),
      spent: Number((fin.verifiedExpenditure / 1_000_000).toFixed(2)),
      received: Number((fin.fundingReceived / 1_000_000).toFixed(2)),
    }));

    const monthlyMap = new Map<string, number>();
    expenditures.forEach((e) => {
      if (e.verificationStatus === 'rejected') return;
      const month = (e.transactionDate || e.recordedAt || todayIso()).slice(0, 7);
      monthlyMap.set(month, (monthlyMap.get(month) || 0) + Number(e.amountEtb || 0));
    });
    const monthlyTrendChart = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({
        month,
        expenditureM: Number((amount / 1_000_000).toFixed(2)),
      }));

    const implementationChart = projectMetrics.map(({ project, fin }) => ({
      code: project.code,
      planned: project.physicalTargetPercent,
      actual: project.physicalActualPercent,
      financialUtil: fin.utilizationPercent,
    }));

    const milestoneChart = projects.map((p) => {
      const projMs = milestones.filter((m) => m.projectId === p.id);
      const achieved = projMs.length
        ? projMs.filter((m) => m.status === 'achieved').length
        : p.milestonesCompleted;
      const total = projMs.length ? projMs.length : p.totalMilestones;
      return {
        code: p.code,
        achieved,
        remaining: Math.max(0, total - achieved),
      };
    });

    const donorFundingChart = donors.map((d) => ({
      name: d.code,
      value: Number((d.totalCommittedEtb / 1_000_000).toFixed(1)),
    }));

    const utilizationChart = projectMetrics.map(({ project, fin }) => ({
      code: project.code,
      utilization: fin.utilizationPercent,
      physical: project.physicalActualPercent,
    }));

    return {
      donors,
      projects,
      projectMetrics,
      currencySummaries,
      activeCount,
      completedCount,
      delayedCount,
      suspendedCount,
      awaitingApproval,
      avgPhysical,
      avgUtilization,
      approachingDeadlines,
      delayedProjects,
      lowPhysicalProjects,
      unusualBudgetProjects,
      attentionProjects,
      pendingFinancialReports,
      pendingPhysicalReports,
      upcomingMilestones,
      recentExpenditures,
      recentSubmittedReports,
      donorDeadlines,
      activities,
      myNotifications,
      statusChart,
      budgetVsExpChart,
      monthlyTrendChart,
      implementationChart,
      milestoneChart,
      donorFundingChart,
      utilizationChart,
    };
  }, [store, scope, user, filters]);

  if (error) return <ErrorState message="Failed to load donor portfolio dashboard." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope || !derived) return <DashboardSkeleton />;

  const fundingSources = Array.from(new Set(scope.donors.map((d) => d.category || 'Multilateral')));
  const reportPeriods = Array.from(
    new Set([
      ...store.reportingCycles.filter((c) => c.periodType !== 'strategic').map((c) => c.name),
      ...scope.expenditures.map((e) => e.periodLabel),
    ])
  );

  const exportDashboardCsv = () => {
    const rows = derived.projectMetrics.map(({ project, fin }) => ({
      Project_Code: project.code,
      Project_Title: project.title,
      Donor: project.donorName,
      Unit: project.orgUnitName,
      Status: project.status,
      Currency: fin.currency,
      Approved_Budget: fin.approvedBudget,
      Funding_Received: fin.fundingReceived,
      Allocated_Budget: fin.allocatedBudget,
      Committed_Amount: fin.committedAmount,
      Verified_Expenditure: fin.verifiedExpenditure,
      Remaining_Available_Budget: fin.remainingApprovedBudget,
      Budget_Utilization_Percent: fin.utilizationPercent,
      Physical_Target_Percent: project.physicalTargetPercent,
      Physical_Actual_Percent: project.physicalActualPercent,
      Milestones: `${project.milestonesCompleted}/${project.totalMilestones}`,
      End_Date: project.endDate,
    }));
    if (!rows.length) {
      notify({ type: 'warning', title: 'No Rows', message: 'Adjust filters before exporting.' });
      return;
    }
    exportToCsv('hu-donor-coordinator-portfolio', rows);
    notify({ type: 'success', title: 'Dashboard Exported', message: `${rows.length} project(s) exported to CSV.` });
  };

  return (
    <div className="space-y-6">
      {/* Executive Welcome Banner */}
      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Donor-Funded Project Portfolio, Financial Integrity & Physical Accomplishment Monitoring"
        periodBadge={`${store.settings.currentAcademicYear} · ${derived.projects.length} Assigned Projects`}
        onRefresh={() => refetch()}
        onExport={exportDashboardCsv}
        metrics={[
          {
            label: 'ASSIGNED DONORS',
            value: derived.donors.length,
            delta: `${derived.donors.filter((d) => d.status !== 'inactive').length} active partners`,
            icon: Handshake,
          },
          {
            label: 'APPROVED PORTFOLIO BUDGET',
            value: derived.currencySummaries.map((c) => formatMoney(c.approvedBudget, c.currency)).join(' | ') || '0 ETB',
            delta: 'Separated by agreement currency',
            icon: Wallet,
          },
          {
            label: 'BUDGET UTILIZATION',
            value: `${derived.avgUtilization}%`,
            delta: 'Verified expenditure / approved budget',
            icon: TrendingUp,
          },
          {
            label: 'PHYSICAL ACCOMPLISHMENT',
            value: `${derived.avgPhysical}%`,
            delta: `${derived.delayedCount} delayed · ${derived.attentionProjects.length} needing attention`,
            icon: CheckCircle2,
          },
        ]}
      />

      {/* Multi-Faceted Dashboard Filters */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Portfolio Analytics Filters
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportDashboardCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-[#1166A5]" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" /> Reset
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <select
            aria-label="Filter by donor"
            value={filters.donorId}
            onChange={(e) => setFilter('donorId', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Donors</option>
            {scope.donors.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter by project"
            value={filters.projectId}
            onChange={(e) => setFilter('projectId', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Projects</option>
            {scope.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
            ))}
          </select>
          <select
            aria-label="Filter by funding source"
            value={filters.fundingSource}
            onChange={(e) => setFilter('fundingSource', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Funding Sources</option>
            {fundingSources.map((fs) => (
              <option key={fs} value={fs}>{fs}</option>
            ))}
          </select>
          <select
            aria-label="Filter by strategic period"
            value={filters.strategicPeriodId}
            onChange={(e) => setFilter('strategicPeriodId', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Strategic Periods</option>
            {store.strategicPeriods.map((sp) => (
              <option key={sp.id} value={sp.id}>{sp.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter by academic year"
            value={filters.academicYear}
            onChange={(e) => setFilter('academicYear', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Academic Years</option>
            {store.academicYears.map((ay) => (
              <option key={ay.id} value={ay.label}>{ay.label}</option>
            ))}
          </select>
          <select
            aria-label="Filter by reporting period"
            value={filters.reportingPeriod}
            onChange={(e) => setFilter('reportingPeriod', e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#12324D]"
          >
            <option value="all">All Reporting Periods</option>
            {reportPeriods.map((rp) => (
              <option key={rp} value={rp}>{rp}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 14 Executive KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <DonorMetricTile
          label="Total Donors"
          value={derived.donors.length}
          sublabel="Funding partners"
          tone="blue"
          onClick={() => navigate('/donor/donors')}
        />
        <DonorMetricTile
          label="Total Projects"
          value={derived.projects.length}
          sublabel="Assigned portfolio"
          tone="blue"
          onClick={() => navigate('/donor/projects')}
        />
        <DonorMetricTile
          label="Active Projects"
          value={derived.activeCount}
          sublabel="In implementation"
          tone="emerald"
          onClick={() => navigate('/donor/projects/active')}
        />
        <DonorMetricTile
          label="Completed Projects"
          value={derived.completedCount}
          sublabel="Completed / closed"
          tone="emerald"
          onClick={() => navigate('/donor/projects/completed')}
        />
        <DonorMetricTile
          label="Delayed Projects"
          value={derived.delayedCount}
          sublabel="Require intervention"
          tone={derived.delayedCount > 0 ? 'rose' : 'slate'}
          onClick={() => navigate('/donor/projects/active')}
        />
        <DonorMetricTile
          label="Suspended Projects"
          value={derived.suspendedCount}
          sublabel="Paused execution"
          tone={derived.suspendedCount > 0 ? 'amber' : 'slate'}
          onClick={() => navigate('/donor/projects/suspended')}
        />
        <DonorMetricTile
          label="Total Approved Budget"
          value={<CurrencyTotalsLine summaries={derived.currencySummaries} field="approvedBudget" />}
          sublabel="Per currency"
          tone="blue"
          onClick={() => navigate('/donor/budget/approved')}
        />
        <DonorMetricTile
          label="Total Funding Received"
          value={<CurrencyTotalsLine summaries={derived.currencySummaries} field="fundingReceived" />}
          sublabel="Cash disbursed by donors"
          tone="emerald"
          onClick={() => navigate('/donor/budget/remaining')}
        />
        <DonorMetricTile
          label="Total Expenditure"
          value={<CurrencyTotalsLine summaries={derived.currencySummaries} field="verifiedExpenditure" />}
          sublabel="Verified eligible spend"
          tone="blue"
          onClick={() => navigate('/donor/budget/expenditure')}
        />
        <DonorMetricTile
          label="Remaining Available Budget"
          value={<CurrencyTotalsLine summaries={derived.currencySummaries} field="remainingAvailable" />}
          sublabel="After verified & commitments"
          tone="purple"
          onClick={() => navigate('/donor/budget/remaining')}
        />
        <DonorMetricTile
          label="Budget Utilization Rate"
          value={`${derived.avgUtilization}%`}
          sublabel="Verified spend / approved"
          tone="blue"
          onClick={() => navigate('/donor/analytics')}
        />
        <DonorMetricTile
          label="Physical Accomplishment Rate"
          value={`${derived.avgPhysical}%`}
          sublabel="Portfolio physical avg"
          tone={derived.avgPhysical >= 75 ? 'emerald' : 'amber'}
          onClick={() => navigate('/donor/physical/accomplishments')}
        />
        <DonorMetricTile
          label="Projects Requiring Attention"
          value={derived.attentionProjects.length}
          sublabel="Variance, delay or risk"
          tone={derived.attentionProjects.length > 0 ? 'rose' : 'emerald'}
          onClick={() => navigate('/donor/projects')}
        />
        <DonorMetricTile
          label="Upcoming Project Deadlines"
          value={derived.approachingDeadlines.length}
          sublabel="Within 60 days"
          tone={derived.approachingDeadlines.length > 0 ? 'amber' : 'slate'}
          onClick={() => navigate('/donor/activities/milestones')}
        />
      </div>

      {/* 8 Analytical Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Project Status Distribution"
          subtitle="Portfolio breakdown across lifecycle states"
          unit="Projects"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/projects')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              View All
            </button>
          }
        >
          <DistributionPieChart data={derived.statusChart} />
        </ChartCard>

        <ChartCard
          title="Approved Budget vs Actual Expenditure"
          subtitle="Approved budget, donor receipts, and verified expenditure (in millions)"
          unit="M (Project Currency)"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/budget/approved')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Open Budget
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.budgetVsExpChart}
            xKey="code"
            bars={[
              { key: 'approved', name: 'Approved (M)', color: '#94A3B8' },
              { key: 'received', name: 'Funding Received (M)', color: '#16A36A' },
              { key: 'spent', name: 'Verified Expenditure (M)', color: '#1166A5' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Monthly Expenditure Trends"
          subtitle="Verified and pending expenditure disbursements by month (ETB equiv.)"
          unit="M ETB"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/budget/expenditure')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Log Expense
            </button>
          }
        >
          <TrendLineChart
            data={derived.monthlyTrendChart}
            xKey="month"
            lines={[{ key: 'expenditureM', name: 'Monthly Spend (M ETB)', color: '#1166A5' }]}
          />
        </ChartCard>

        <ChartCard
          title="Project Implementation Progress"
          subtitle="Planned physical targets vs actual physical accomplishment"
          unit="%"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/physical/targets')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              View Targets
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.implementationChart}
            xKey="code"
            bars={[
              { key: 'planned', name: 'Physical Target (%)', color: '#94A3B8' },
              { key: 'actual', name: 'Physical Actual (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Milestone Achievement"
          subtitle="Achieved vs remaining project milestones"
          unit="Milestones"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/activities/milestones')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Manage Milestones
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.milestoneChart}
            xKey="code"
            bars={[
              { key: 'achieved', name: 'Achieved', color: '#16A36A' },
              { key: 'remaining', name: 'Remaining', color: '#E99A21' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Financial Progress vs Physical Progress"
          subtitle="High budget spend with low physical progress indicates implementation risk"
          unit="%"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/analytics')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Deep Analytics
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.implementationChart}
            xKey="code"
            bars={[
              { key: 'financialUtil', name: 'Budget Utilization (%)', color: '#1166A5' },
              { key: 'actual', name: 'Physical Accomplishment (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Donor Funding Distribution"
          subtitle="Committed funding share across partner donors (M ETB equiv.)"
          unit="M ETB"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/donors')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Donors
            </button>
          }
        >
          <DistributionPieChart data={derived.donorFundingChart} />
        </ChartCard>

        <ChartCard
          title="Project Budget Utilization Comparison"
          subtitle="Verified expenditure as percentage of approved project budget"
          unit="%"
          rightSlot={
            <button type="button" onClick={() => navigate('/donor/budget/remaining')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Remaining Budgets
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.utilizationChart}
            xKey="code"
            bars={[
              { key: 'utilization', name: 'Budget Utilization (%)', color: '#07518C' },
              { key: 'physical', name: 'Physical Progress (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
      </div>

      {/* 12 Operational Monitoring Panels */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* 1. Projects approaching deadlines */}
        <DashboardPanel
          title="Projects Approaching Deadlines"
          count={derived.approachingDeadlines.length}
          icon={CalendarClock}
          tone="amber"
          actionLabel="View Projects"
          onAction={() => navigate('/donor/projects/active')}
          emptyText="No projects within 60 days of completion deadline."
        >
          {derived.approachingDeadlines.map(({ project, fin }) => (
            <PanelItem
              key={project.id}
              title={`${project.code}: ${project.title}`}
              subtitle={`Due ${project.endDate} (${fin.daysRemaining < 0 ? `${Math.abs(fin.daysRemaining)}d overdue` : `${fin.daysRemaining}d left`})`}
              badge={<StatusBadge status={project.status} />}
              onClick={() => navigate(`/donor/projects?project=${project.id}`)}
            />
          ))}
        </DashboardPanel>

        {/* 2. Delayed projects requiring intervention */}
        <DashboardPanel
          title="Delayed Projects Requiring Intervention"
          count={derived.delayedProjects.length}
          icon={AlertTriangle}
          tone="rose"
          actionLabel="Inspect Delays"
          onAction={() => navigate('/donor/projects/active')}
          emptyText="No projects currently flagged as delayed."
        >
          {derived.delayedProjects.map(({ project, fin }) => (
            <PanelItem
              key={project.id}
              title={`${project.code}: ${project.title}`}
              subtitle={`Physical ${project.physicalActualPercent}% vs target ${project.physicalTargetPercent}% · Spend ${fin.utilizationPercent}%`}
              badge={<StatusBadge status="delayed" />}
              onClick={() => navigate(`/donor/projects?project=${project.id}`)}
            />
          ))}
        </DashboardPanel>

        {/* 3. Projects with low physical accomplishment */}
        <DashboardPanel
          title="Projects With Low Physical Accomplishment"
          count={derived.lowPhysicalProjects.length}
          icon={Activity}
          tone="amber"
          actionLabel="Open Physical"
          onAction={() => navigate('/donor/physical/accomplishments')}
          emptyText="All active projects are within 15pp of physical targets."
        >
          {derived.lowPhysicalProjects.map(({ project }) => (
            <PanelItem
              key={project.id}
              title={`${project.code}: ${project.title}`}
              subtitle={`Actual ${project.physicalActualPercent}% vs target ${project.physicalTargetPercent}% (${project.milestonesCompleted}/${project.totalMilestones} milestones)`}
              badge={<StatusBadge status="warning" />}
              onClick={() => navigate('/donor/physical/accomplishments')}
            />
          ))}
        </DashboardPanel>

        {/* 4. Projects with unusual budget utilization */}
        <DashboardPanel
          title="Projects With Unusual Budget Utilization"
          count={derived.unusualBudgetProjects.length}
          icon={Wallet}
          tone="rose"
          actionLabel="Inspect Budgets"
          onAction={() => navigate('/donor/budget/remaining')}
          emptyText="Budget absorption aligns with physical progress."
        >
          {derived.unusualBudgetProjects.map(({ project, fin }) => (
            <PanelItem
              key={project.id}
              title={`${project.code}: ${project.title}`}
              subtitle={`Utilization ${fin.utilizationPercent}% vs Physical ${project.physicalActualPercent}% (Gap ${fin.absorptionGapPp >= 0 ? '+' : ''}${fin.absorptionGapPp}pp)`}
              badge={<StatusBadge status="critical" />}
              onClick={() => navigate('/donor/analytics')}
            />
          ))}
        </DashboardPanel>

        {/* 5. Pending financial reports */}
        <DashboardPanel
          title="Pending Financial Reports"
          count={derived.pendingFinancialReports.length}
          icon={FileText}
          tone="blue"
          actionLabel="Financial Reports"
          onAction={() => navigate('/donor/reports/financial')}
          emptyText="No pending financial reports."
        >
          {derived.pendingFinancialReports.map((r) => (
            <PanelItem
              key={r.id}
              title={`${r.code}: ${r.title}`}
              subtitle={`${r.reportingPeriod} · ${r.reviewerComment || 'Awaiting completion/review'}`}
              badge={<StatusBadge status={r.status} />}
              onClick={() => navigate('/donor/reports/financial')}
            />
          ))}
        </DashboardPanel>

        {/* 6. Pending physical progress reports */}
        <DashboardPanel
          title="Pending Physical Progress Reports"
          count={derived.pendingPhysicalReports.length}
          icon={ClipboardList}
          tone="blue"
          actionLabel="Physical Reports"
          onAction={() => navigate('/donor/reports/physical')}
          emptyText="No pending physical progress reports."
        >
          {derived.pendingPhysicalReports.map((r) => (
            <PanelItem
              key={r.id}
              title={`${r.code}: ${r.title}`}
              subtitle={`${r.reportingPeriod} · Achievement ${r.achievementPercent}%`}
              badge={<StatusBadge status={r.status} />}
              onClick={() => navigate('/donor/reports/physical')}
            />
          ))}
        </DashboardPanel>

        {/* 7. Upcoming milestones */}
        <DashboardPanel
          title="Upcoming Milestones"
          count={derived.upcomingMilestones.length}
          icon={Flag}
          tone="blue"
          actionLabel="Milestones"
          onAction={() => navigate('/donor/activities/milestones')}
          emptyText="All registered milestones have been achieved."
        >
          {derived.upcomingMilestones.slice(0, 4).map((m) => (
            <PanelItem
              key={m.id}
              title={m.title}
              subtitle={`Due ${m.dueDate} · ${m.responsiblePerson}`}
              badge={<StatusBadge status={m.status} />}
              onClick={() => navigate('/donor/activities/milestones')}
            />
          ))}
        </DashboardPanel>

        {/* 8. Recently recorded expenditures */}
        <DashboardPanel
          title="Recently Recorded Expenditures"
          count={derived.recentExpenditures.length}
          icon={Wallet}
          tone="emerald"
          actionLabel="Expenditures"
          onAction={() => navigate('/donor/budget/expenditure')}
          emptyText="No expenditures recorded in this filter."
        >
          {derived.recentExpenditures.slice(0, 4).map((e) => (
            <PanelItem
              key={e.id}
              title={`${e.referenceNumber || e.category} — ${formatMoney(e.originalAmount ?? e.amountEtb, e.currency || 'ETB')}`}
              subtitle={`${e.periodLabel} · ${e.transactionDate || e.recordedAt} · ${e.description}`}
              badge={<StatusBadge status={e.verificationStatus || 'pending'} />}
              onClick={() => navigate('/donor/budget/expenditure')}
            />
          ))}
        </DashboardPanel>

        {/* 9. Recently submitted project reports */}
        <DashboardPanel
          title="Recently Submitted Project Reports"
          count={derived.recentSubmittedReports.length}
          icon={FileText}
          tone="emerald"
          actionLabel="All Reports"
          onAction={() => navigate('/donor/reports/quarterly')}
          emptyText="No submitted project reports yet."
        >
          {derived.recentSubmittedReports.slice(0, 4).map((r) => (
            <PanelItem
              key={r.id}
              title={`${r.code}: ${r.title}`}
              subtitle={`${r.reportingPeriod} · ${r.submittedBy}`}
              badge={<StatusBadge status={r.status} />}
              onClick={() => navigate(`/donor/reports/${r.donorReportCategory || 'quarterly'}`)}
            />
          ))}
        </DashboardPanel>

        {/* 10. Projects awaiting review or approval */}
        <DashboardPanel
          title="Projects Awaiting Review or Approval"
          count={derived.awaitingApproval.length}
          icon={PauseCircle}
          tone="amber"
          actionLabel="Review Queue"
          onAction={() => navigate('/donor/projects')}
          emptyText="No draft or pending-approval projects."
        >
          {derived.awaitingApproval.map((p) => (
            <PanelItem
              key={p.id}
              title={`${p.code}: ${p.title}`}
              subtitle={`${p.donorName} · Budget ${formatMoney(p.approvedBudgetNative ?? p.approvedBudgetEtb, p.currency || 'ETB')}`}
              badge={<StatusBadge status={p.status} />}
              onClick={() => navigate(`/donor/projects?project=${p.id}`)}
            />
          ))}
        </DashboardPanel>

        {/* 11. Donor reporting deadlines */}
        <DashboardPanel
          title="Donor Reporting Deadlines"
          count={derived.donorDeadlines.length}
          icon={Clock}
          tone="blue"
          actionLabel="Donor Profiles"
          onAction={() => navigate('/donor/donors')}
          emptyText="No donor reporting schedules configured."
        >
          {derived.donorDeadlines.slice(0, 4).map(({ donor, nextPeriod }) => (
            <PanelItem
              key={donor.id}
              title={`${donor.code}: ${donor.name}`}
              subtitle={`Next due ${nextPeriod} · ${donor.reportingRequirements || 'Standard donor schedule'}`}
              badge={<StatusBadge status={donor.status || 'active'} />}
              onClick={() => navigate(`/donor/donors/details?donor=${donor.id}`)}
            />
          ))}
        </DashboardPanel>

        {/* 12. Recent project activities and notifications */}
        <DashboardPanel
          title="Recent Project Activities & Notifications"
          count={derived.activities.length + derived.myNotifications.length}
          icon={Bell}
          tone="blue"
          actionLabel="Notifications"
          onAction={() => navigate('/donor/notifications')}
          emptyText="No recent activities or alerts."
        >
          {derived.myNotifications.slice(0, 2).map((n) => (
            <PanelItem
              key={n.id}
              title={n.title}
              subtitle={n.message}
              badge={<StatusBadge status={n.type} />}
              onClick={() => navigate(n.linkPath || '/donor/notifications')}
            />
          ))}
          {derived.activities.slice(0, 2).map((a) => (
            <PanelItem
              key={a.id}
              title={a.title}
              subtitle={`Due ${a.dueDate} · ${a.progressPercent}% · ${a.responsiblePerson}`}
              badge={<StatusBadge status={a.status} />}
              onClick={() => navigate('/donor/activities')}
            />
          ))}
        </DashboardPanel>
      </div>
    </div>
  );
};

const DashboardPanel: React.FC<{
  title: string;
  count: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'blue' | 'amber' | 'rose' | 'emerald';
  actionLabel: string;
  onAction: () => void;
  emptyText: string;
  children: React.ReactNode;
}> = ({ title, count, icon: Icon, tone, actionLabel, onAction, emptyText, children }) => {
  const badgeClass =
    tone === 'rose'
      ? 'bg-rose-50 text-[#DC4652] border-rose-200'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : tone === 'emerald'
          ? 'bg-emerald-50 text-[#16A36A] border-emerald-200'
          : 'bg-sky-50 text-[#1166A5] border-sky-200';

  const hasChildren = React.Children.count(children) > 0;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-[#1166A5]" />
          <h3 className="text-sm font-bold text-[#12324D]">{title}</h3>
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}>
          {count}
        </span>
      </div>
      <div className="mt-3 flex-1 space-y-2">
        {hasChildren ? (
          children
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B]">
            {emptyText}
          </p>
        )}
      </div>
      <div className="mt-3 border-t border-slate-100 pt-2.5 text-right">
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1166A5] hover:underline"
        >
          {actionLabel} <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};

const PanelItem: React.FC<{
  title: string;
  subtitle: string;
  badge: React.ReactNode;
  onClick: () => void;
}> = ({ title, subtitle, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-left transition hover:border-[#1166A5]/40 hover:bg-white"
  >
    <div className="min-w-0 flex-1">
      <p className="truncate text-xs font-bold text-[#12324D]">{title}</p>
      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">{subtitle}</p>
    </div>
    <div className="shrink-0">{badge}</div>
  </button>
);
