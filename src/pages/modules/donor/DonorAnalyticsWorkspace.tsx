import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, Eye, Filter } from 'lucide-react';
import {
  ChartCard,
  ComparisonBarChart,
  DistributionPieChart,
  TrendLineChart,
} from '@/components/charts/PerformanceCharts';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { DonorProject } from '@/types/domain';
import {
  computeProjectFinancials,
  CurrencyTotalsLine,
  formatExactMoney,
  summarizePortfolioByCurrency,
  useDonorScope,
} from './DonorShared';

type AnalyticsTab = 'project' | 'financial' | 'physical' | 'combined';

export const DonorAnalyticsWorkspace: React.FC = () => {
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('project');
  const [donorFilter, setDonorFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [orgUnitFilter, setOrgUnitFilter] = useState('all');
  const [strategicPeriodFilter, setStrategicPeriodFilter] = useState('all');
  const [academicYearFilter, setAcademicYearFilter] = useState('all');
  const [reportingPeriodFilter, setReportingPeriodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [drillProject, setDrillProject] = useState<DonorProject | null>(null);

  const strategicPeriods = useMemo(
    () => Array.from(new Set((store?.strategicPlans || []).map((p) => p.periodLabel))),
    [store?.strategicPlans]
  );
  const academicYears = useMemo(
    () => Array.from(new Set((store?.reports || []).map((r) => r.academicYear).filter(Boolean))),
    [store?.reports]
  );
  const reportingPeriods = useMemo(
    () =>
      Array.from(
        new Set([
          ...(store?.reports || []).map((r) => r.reportingPeriod),
          ...(store?.donorExpenditures || []).map((e) => e.periodLabel),
        ].filter(Boolean))
      ),
    [store?.reports, store?.donorExpenditures]
  );
  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...(store?.donorExpenditures || []).map((e) => e.category),
            ...(store?.projectBudgetAllocations || []).map((a) => a.category),
          ].filter(Boolean)
        )
      ),
    [store?.donorExpenditures, store?.projectBudgetAllocations]
  );

  if (error) return <ErrorState message="Failed to load project analytics." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const matchingStrategicPlanIds = new Set(
    store.strategicPlans
      .filter((sp) => strategicPeriodFilter === 'all' || sp.periodLabel === strategicPeriodFilter)
      .map((sp) => sp.id)
  );
  const matchingObjectiveIds = new Set(
    store.objectives
      .filter((obj) => matchingStrategicPlanIds.has(obj.planId))
      .map((obj) => obj.id)
  );

  const filteredProjects = scope.projects.filter((p) => {
    if (donorFilter !== 'all' && p.donorId !== donorFilter) return false;
    if (projectFilter !== 'all' && p.id !== projectFilter) return false;
    if (orgUnitFilter !== 'all' && p.orgUnitId !== orgUnitFilter) return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (strategicPeriodFilter !== 'all' && p.strategicObjectiveId && !matchingObjectiveIds.has(p.strategicObjectiveId)) {
      return false;
    }
    if (academicYearFilter !== 'all') {
      const hasYearReport = scope.reports.some((r) => r.projectId === p.id && r.academicYear === academicYearFilter);
      if (!hasYearReport && !p.startDate.startsWith(academicYearFilter.slice(0, 4))) return false;
    }
    return true;
  });

  const filteredProjectIds = new Set(filteredProjects.map((p) => p.id));
  const filteredExpenditures = scope.expenditures.filter(
    (e) =>
      filteredProjectIds.has(e.projectId) &&
      (reportingPeriodFilter === 'all' || e.periodLabel === reportingPeriodFilter) &&
      (categoryFilter === 'all' || e.category === categoryFilter)
  );
  const filteredAllocations = scope.allocations.filter(
    (a) =>
      filteredProjectIds.has(a.projectId) &&
      (categoryFilter === 'all' || a.category === categoryFilter)
  );
  const filteredActivities = scope.activities.filter((a) => filteredProjectIds.has(a.projectId));
  const filteredMilestones = scope.milestones.filter((m) => filteredProjectIds.has(m.projectId));
  const filteredDeliverables = scope.deliverables.filter((d) => filteredProjectIds.has(d.projectId));
  const filteredIndicators = scope.indicators.filter((i) => filteredProjectIds.has(i.projectId));
  const filteredWorkPackages = scope.workPackages.filter((w) => filteredProjectIds.has(w.projectId));

  const currencySummaries = summarizePortfolioByCurrency(
    filteredProjects,
    filteredExpenditures,
    filteredAllocations
  );

  // Status distribution
  const statusCounts = Array.from(
    filteredProjects.reduce((map, p) => {
      const key = p.status.replace(/_/g, ' ').toUpperCase();
      map.set(key, (map.get(key) || 0) + 1);
      return map;
    }, new Map<string, number>())
  ).map(([name, value]) => ({ name, value }));

  // Implementation progress + budget utilization by project
  const projectComparisonData = filteredProjects.map((p) => {
    const fin = computeProjectFinancials(p, filteredExpenditures, filteredAllocations);
    return {
      name: p.code,
      physical: p.physicalActualPercent,
      target: p.physicalTargetPercent,
      utilization: fin.utilizationPercent,
      approved: fin.approvedBudget,
      expenditure: fin.verifiedExpenditure,
      variance: fin.remainingApprovedBudget,
      absorptionGap: fin.absorptionGapPp,
    };
  });

  // Monthly expenditure trend (in project currency groups)
  const monthlyTrendMap = new Map<string, { name: string; etbSpend: number; usdSpend: number }>();
  filteredExpenditures
    .filter((e) => !e.verificationStatus || e.verificationStatus === 'verified')
    .forEach((e) => {
      const month = (e.transactionDate || e.recordedAt || '2026-12').slice(0, 7);
      const curr = monthlyTrendMap.get(month) || { name: month, etbSpend: 0, usdSpend: 0 };
      if ((e.currency || 'ETB') === 'USD') {
        curr.usdSpend += Number(e.originalAmount || 0);
      } else {
        curr.etbSpend += Number(e.amountEtb || 0);
      }
      monthlyTrendMap.set(month, curr);
    });
  const monthlyTrendData = Array.from(monthlyTrendMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  // Milestone & deliverable achievement
  const milestoneData = [
    { name: 'Achieved', count: filteredMilestones.filter((m) => m.status === 'achieved').length },
    { name: 'In Progress', count: filteredMilestones.filter((m) => m.status === 'in_progress').length },
    { name: 'Pending', count: filteredMilestones.filter((m) => m.status === 'pending').length },
    { name: 'Delayed/Missed', count: filteredMilestones.filter((m) => m.status === 'delayed' || m.status === 'missed').length },
  ];
  const deliverableData = [
    { name: 'Verified', count: filteredDeliverables.filter((d) => d.submissionStatus === 'verified').length },
    { name: 'Submitted', count: filteredDeliverables.filter((d) => d.submissionStatus === 'submitted').length },
    { name: 'Pending', count: filteredDeliverables.filter((d) => d.submissionStatus === 'pending').length },
    { name: 'Returned', count: filteredDeliverables.filter((d) => d.submissionStatus === 'returned').length },
  ];

  // Expenditure by category (grouped cleanly without combining currencies arbitrarily)
  const categoryData = Array.from(
    filteredExpenditures
      .filter((e) => !e.verificationStatus || e.verificationStatus === 'verified')
      .reduce((map, e) => {
        const key = `${e.category} (${e.currency || 'ETB'})`;
        map.set(key, (map.get(key) || 0) + Number(e.originalAmount ?? e.amountEtb ?? 0));
        return map;
      }, new Map<string, number>())
  ).map(([name, amount]) => ({ name, amount }));

  // Donor funding performance
  const donorPerformance = scope.donors
    .filter((d) => donorFilter === 'all' || d.id === donorFilter)
    .map((d) => {
      const donorProjs = filteredProjects.filter((p) => p.donorId === d.id);
      const avgPhysical = donorProjs.length
        ? Math.round(donorProjs.reduce((s, p) => s + p.physicalActualPercent, 0) / donorProjs.length)
        : 0;
      const finList = donorProjs.map((p) => computeProjectFinancials(p, filteredExpenditures, filteredAllocations));
      const avgUtil = finList.length
        ? Number((finList.reduce((s, f) => s + f.utilizationPercent, 0) / finList.length).toFixed(1))
        : 0;
      return {
        name: d.code,
        donorName: d.name,
        projects: donorProjs.length,
        avgPhysical,
        avgUtil,
      };
    })
    .filter((d) => d.projects > 0);

  // High spend + low physical / risk matrix
  const riskAnalysis = filteredProjects.map((p) => {
    const fin = computeProjectFinancials(p, filteredExpenditures, filteredAllocations);
    const delayedActs = filteredActivities.filter((a) => a.projectId === p.id && a.status === 'delayed').length;
    return { project: p, fin, delayedActs };
  });

  const orgUnits = Array.from(
    new Map(scope.projects.map((p) => [p.orgUnitId, p.orgUnitName])).entries()
  );

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1166A5]">
            Project Analytics · Portfolio & Drill-Down
          </span>
          <h2 className="mt-1 text-xl font-bold text-[#12324D]">
            Multi-Dimensional Donor Project Performance Intelligence
          </h2>
          <p className="text-xs text-[#64748B]">
            Analyze project lifecycle trends, currency-segregated financial execution, physical indicator attainment, and high-expenditure/low-physical risk signals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['project', 'Project Performance'],
              ['financial', 'Financial Performance'],
              ['physical', 'Physical Performance'],
              ['combined', 'Combined & Risk'],
            ] as Array<[AnalyticsTab, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab
                  ? 'bg-[#1166A5] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-[#12324D] hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 8 Required Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#12324D]">
            <Filter className="h-3.5 w-3.5 text-[#1166A5]" /> Analytical Filters
          </span>
          <button
            type="button"
            onClick={() => {
              setDonorFilter('all');
              setProjectFilter('all');
              setOrgUnitFilter('all');
              setStrategicPeriodFilter('all');
              setAcademicYearFilter('all');
              setReportingPeriodFilter('all');
              setStatusFilter('all');
              setCategoryFilter('all');
            }}
            className="text-xs font-semibold text-[#1166A5] hover:underline"
          >
            Reset All Filters
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Filter by donor"
            value={donorFilter}
            onChange={(e) => setDonorFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Donors ({scope.donors.length})</option>
            {scope.donors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Projects ({scope.projects.length})</option>
            {scope.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by organizational unit"
            value={orgUnitFilter}
            onChange={(e) => setOrgUnitFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Organizational Units</option>
            {orgUnits.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by strategic period"
            value={strategicPeriodFilter}
            onChange={(e) => setStrategicPeriodFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Strategic Periods</option>
            {strategicPeriods.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by academic year"
            value={academicYearFilter}
            onChange={(e) => setAcademicYearFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Academic Years</option>
            {academicYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by reporting period"
            value={reportingPeriodFilter}
            onChange={(e) => setReportingPeriodFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Reporting Periods</option>
            {reportingPeriods.map((rp) => (
              <option key={rp} value={rp}>
                {rp}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by project status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Project Statuses</option>
            {['draft', 'pending_approval', 'approved', 'active', 'delayed', 'suspended', 'completed', 'closed', 'cancelled'].map(
              (st) => (
                <option key={st} value={st}>
                  {st.replace(/_/g, ' ').toUpperCase()}
                </option>
              )
            )}
          </select>

          <select
            aria-label="Filter by budget category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Budget Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Currency-segregated headline summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Filtered Projects</p>
          <p className="mt-1 text-2xl font-bold text-[#12324D]">{filteredProjects.length}</p>
          <p className="text-[11px] text-[#64748B]">
            {filteredProjects.filter((p) => p.status === 'delayed').length} delayed ·{' '}
            {filteredProjects.filter((p) => p.status === 'active').length} active
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Approved Budget (By Currency)</p>
          <div className="mt-1 text-base font-bold text-[#12324D]">
            <CurrencyTotalsLine summaries={currencySummaries} field="approvedBudget" />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Verified Expenditure</p>
          <div className="mt-1 text-base font-bold text-[#12324D]">
            <CurrencyTotalsLine summaries={currencySummaries} field="verifiedExpenditure" />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Avg Physical Attainment</p>
          <p className="mt-1 text-2xl font-bold text-[#1166A5]">
            {filteredProjects.length
              ? Math.round(
                  filteredProjects.reduce((s, p) => s + p.physicalActualPercent, 0) / filteredProjects.length
                )
              : 0}
            %
          </p>
        </div>
      </div>

      {/* Tab Views */}
      {activeTab === 'project' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Project Status Analysis" subtitle="Distribution across institutional lifecycle stages">
            <DistributionPieChart data={statusCounts} />
          </ChartCard>
          <ChartCard title="Project Implementation Progress" subtitle="Physical actual vs planned target (%)">
            <ComparisonBarChart
              data={projectComparisonData}
              xKey="name"
              bars={[
                { key: 'target', name: 'Target %', color: '#94A3B8' },
                { key: 'physical', name: 'Actual %', color: '#1166A5' },
              ]}
            />
          </ChartCard>
          <ChartCard title="Milestone Achievement Breakdown" subtitle="Achieved vs pending vs delayed/missed">
            <ComparisonBarChart
              data={milestoneData}
              xKey="name"
              bars={[{ key: 'count', name: 'Milestones', color: '#16A36A' }]}
            />
          </ChartCard>
          <ChartCard title="Deliverable Completion Status" subtitle="Submission and verification distribution">
            <ComparisonBarChart
              data={deliverableData}
              xKey="name"
              bars={[{ key: 'count', name: 'Deliverables', color: '#7C3AED' }]}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'financial' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Budget Utilization by Project (%)"
              subtitle="Verified eligible expenditure divided by approved budget"
            >
              <ComparisonBarChart
                data={projectComparisonData}
                xKey="name"
                bars={[{ key: 'utilization', name: 'Utilization %', color: '#0B5E8E' }]}
              />
            </ChartCard>
            <ChartCard
              title="Monthly Expenditure Trends"
              subtitle="ETB and USD monthly outflows plotted separately"
            >
              <TrendLineChart
                data={monthlyTrendData}
                xKey="name"
                lines={[
                  { key: 'etbSpend', name: 'ETB Verified Spend', color: '#1166A5' },
                  { key: 'usdSpend', name: 'USD Verified Spend', color: '#D97706' },
                ]}
              />
            </ChartCard>
            <ChartCard
              title="Expenditure by Budget Category"
              subtitle="Labeled with native transaction currency"
            >
              <ComparisonBarChart
                data={categoryData}
                xKey="name"
                bars={[{ key: 'amount', name: 'Amount (Category Currency)', color: '#16A36A' }]}
              />
            </ChartCard>
            <ChartCard title="Budget Utilization by Donor" subtitle="Average utilization % across donor projects">
              <ComparisonBarChart
                data={donorPerformance}
                xKey="name"
                bars={[{ key: 'avgUtil', name: 'Avg Utilization %', color: '#D97706' }]}
              />
            </ChartCard>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">
              Project Budget Variance & Utilization Analysis (Currency-Respecting)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-3">Project</th>
                    <th className="py-2 pr-3">Currency</th>
                    <th className="py-2 pr-3 text-right">Approved Budget</th>
                    <th className="py-2 pr-3 text-right">Funding Received</th>
                    <th className="py-2 pr-3 text-right">Verified Spend</th>
                    <th className="py-2 pr-3 text-right">Remaining Variance</th>
                    <th className="py-2 text-right">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProjects.map((p) => {
                    const fin = computeProjectFinancials(p, filteredExpenditures, filteredAllocations);
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#12324D]">{p.code} — {p.title}</td>
                        <td className="py-2.5 pr-3">{fin.currency}</td>
                        <td className="py-2.5 pr-3 text-right">{formatExactMoney(fin.approvedBudget, fin.currency)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatExactMoney(fin.fundingReceived, fin.currency)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatExactMoney(fin.verifiedExpenditure, fin.currency)}</td>
                        <td className="py-2.5 pr-3 text-right font-semibold">{formatExactMoney(fin.remainingApprovedBudget, fin.currency)}</td>
                        <td className="py-2.5 text-right font-bold">{fin.utilizationPercent}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'physical' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Project Target vs Actual (%)" subtitle="Physical accomplishment across selected scope">
            <ComparisonBarChart
              data={projectComparisonData}
              xKey="name"
              bars={[
                { key: 'target', name: 'Approved Target %', color: '#64748B' },
                { key: 'physical', name: 'Actual %', color: '#16A36A' },
              ]}
            />
          </ChartCard>
          <ChartCard title="Indicator Achievement %" subtitle="Configured higher-is-better / lower-is-better attainment">
            <ComparisonBarChart
              data={filteredIndicators.map((i) => ({
                name: i.code,
                achievement: i.achievementPercent,
              }))}
              xKey="name"
              bars={[{ key: 'achievement', name: 'Achievement %', color: '#1166A5' }]}
            />
          </ChartCard>
          <ChartCard title="Work Package Performance (%)" subtitle="Completion progress by work package">
            <ComparisonBarChart
              data={filteredWorkPackages.map((w) => ({
                name: w.code,
                progress: w.progressPercent,
              }))}
              xKey="name"
              bars={[{ key: 'progress', name: 'Completion %', color: '#7C3AED' }]}
            />
          </ChartCard>
          <ChartCard title="Donor Physical Performance" subtitle="Average physical accomplishment by donor partner">
            <ComparisonBarChart
              data={donorPerformance}
              xKey="name"
              bars={[{ key: 'avgPhysical', name: 'Avg Physical %', color: '#16A36A' }]}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'combined' && (
        <div className="space-y-4">
          <ChartCard
            title="Financial Utilization vs Physical Progress"
            subtitle="Projects where utilization substantially exceeds physical progress require intervention"
          >
            <ComparisonBarChart
              data={projectComparisonData}
              xKey="name"
              bars={[
                { key: 'utilization', name: 'Financial Utilization %', color: '#D97706' },
                { key: 'physical', name: 'Physical Accomplishment %', color: '#1166A5' },
              ]}
            />
          </ChartCard>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <BarChart3 className="h-4 w-4 text-[#1166A5]" /> Portfolio Drill-Down: Risk, Delay & Absorption Matrix
            </h3>
            <div className="space-y-2">
              {riskAnalysis.map(({ project, fin, delayedActs }) => (
                <div
                  key={project.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                    fin.isHighSpendLowPhysical || project.status === 'delayed'
                      ? 'border-rose-200 bg-rose-50/40'
                      : 'border-slate-200 bg-slate-50/40'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#12324D]">{project.code} — {project.title}</span>
                      <StatusBadge status={project.status} />
                      {fin.isHighSpendLowPhysical && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          <AlertTriangle className="h-3 w-3" /> High Spend / Low Physical (+{fin.absorptionGapPp} pp)
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {project.donorName} · Utilized {fin.utilizationPercent}% vs Physical {project.physicalActualPercent}% ·{' '}
                      {delayedActs} delayed activities · {fin.daysRemaining <= 60 ? `${fin.daysRemaining}d remaining` : `Ends ${project.endDate}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDrillProject(project)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" /> Drill Down
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/donor/projects')}
                      className="rounded-xl bg-[#1166A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D4D82]"
                    >
                      Open Workspace
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Drill-down Modal */}
      <Modal
        open={Boolean(drillProject)}
        onClose={() => setDrillProject(null)}
        title={drillProject ? `${drillProject.code} — ${drillProject.title}` : ''}
        subtitle={drillProject ? `${drillProject.donorName} · ${drillProject.orgUnitName}` : ''}
        size="xl"
      >
        {drillProject && (() => {
          const fin = computeProjectFinancials(drillProject, scope.expenditures, scope.allocations);
          const projInds = scope.indicators.filter((i) => i.projectId === drillProject.id);
          const projExps = scope.expenditures.filter((e) => e.projectId === drillProject.id);
          const projMilestones = scope.milestones.filter((m) => m.projectId === drillProject.id);
          const projDeliverables = scope.deliverables.filter((d) => d.projectId === drillProject.id);
          const projReports = scope.reports.filter((r) => r.projectId === drillProject.id);

          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[#64748B]">Approved Budget</p>
                  <p className="mt-1 font-bold text-[#12324D]">{formatExactMoney(fin.approvedBudget, fin.currency)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[#64748B]">Verified Spend</p>
                  <p className="mt-1 font-bold text-[#12324D]">
                    {formatExactMoney(fin.verifiedExpenditure, fin.currency)} ({fin.utilizationPercent}%)
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[#64748B]">Physical Progress</p>
                  <p className="mt-1 font-bold text-[#12324D]">
                    {drillProject.physicalActualPercent}% / {drillProject.physicalTargetPercent}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[#64748B]">Milestones / Deliverables</p>
                  <p className="mt-1 font-bold text-[#12324D]">
                    {projMilestones.filter((m) => m.status === 'achieved').length}/{projMilestones.length} MS ·{' '}
                    {projDeliverables.filter((d) => d.submissionStatus === 'verified').length}/{projDeliverables.length} Del
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3">
                  <h4 className="mb-2 font-bold text-[#12324D]">Project Indicators ({projInds.length})</h4>
                  {projInds.length === 0 ? (
                    <p className="text-[#64748B]">No indicators linked.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {projInds.map((ind) => (
                        <li key={ind.id} className="flex justify-between">
                          <span>{ind.code}: {ind.name}</span>
                          <strong>{ind.achievementPercent}%</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <h4 className="mb-2 font-bold text-[#12324D]">Recent Expenditures ({projExps.length})</h4>
                  {projExps.length === 0 ? (
                    <p className="text-[#64748B]">No expenditures recorded.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {projExps.slice(0, 5).map((ex) => (
                        <li key={ex.id} className="flex justify-between">
                          <span>{ex.category} ({ex.referenceNumber || ex.periodLabel})</span>
                          <strong>{formatExactMoney(ex.originalAmount ?? ex.amountEtb, ex.currency || 'ETB')}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <h4 className="mb-2 font-bold text-[#12324D]">Submitted Project Reports ({projReports.length})</h4>
                {projReports.length === 0 ? (
                  <p className="text-[#64748B]">No reports created for this project yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {projReports.map((rep) => (
                      <div key={rep.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
                        <span className="font-semibold text-[#12324D]">{rep.code}</span>
                        <span className="text-[#64748B]">{rep.reportingPeriod}</span>
                        <StatusBadge status={rep.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
