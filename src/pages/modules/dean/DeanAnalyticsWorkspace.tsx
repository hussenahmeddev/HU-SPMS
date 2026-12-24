import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  Eye,
  FileSpreadsheet,
  Filter,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import {
  ChartCard,
  ComparisonBarChart,
  DistributionPieChart,
  TrendLineChart,
} from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type {
  ActionPlan,
  KPIDefinition,
  KPIMeasurement,
  PerformanceReport,
  PlanActivity,
  StrategicObjective,
} from '@/types/domain';
import {
  average,
  computeDeptMetrics,
  effectiveActivityStatus,
  findActiveReportingCycle,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeanScope,
} from './DeanShared';
import { exportToCsv } from '@/utils/export';

interface AnalyticsFilters {
  departmentId: string;
  academicYear: string;
  strategicPeriodId: string;
  reportingPeriod: string;
  objectiveId: string;
  kpiId: string;
  status: string;
}

const EMPTY_FILTERS: AnalyticsFilters = {
  departmentId: 'all',
  academicYear: 'all',
  strategicPeriodId: 'all',
  reportingPeriod: 'all',
  objectiveId: 'all',
  kpiId: 'all',
  status: 'all',
};

const periodYearToken = (academicYearLabel: string): string => {
  const first = academicYearLabel.trim().split(/\s+/)[0];
  return first || academicYearLabel;
};

const matchesAcademicYear = (text: string | undefined, label: string): boolean => {
  if (!label || label === 'all') return true;
  const token = periodYearToken(label);
  const haystack = String(text || '').toLowerCase();
  return haystack.includes(token.toLowerCase()) || haystack.includes(token.split('/')[0]);
};

const varianceFor = (kpi: KPIDefinition, actual: number, target: number) => {
  const lowerBetter = (kpi.direction || 'higher_is_better') === 'lower_is_better';
  const value = lowerBetter
    ? Number((target - actual).toFixed(2))
    : Number((actual - target).toFixed(2));
  const favourable = lowerBetter ? actual <= target : actual >= target;
  return { value, favourable, lowerBetter };
};

export const DeanAnalyticsWorkspace: React.FC<{ mode?: 'all' | 'overview' | 'comparison' | 'trends' | 'variance' }> = ({
  mode = 'all',
}) => {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDeanScope();
  const [filters, setFilters] = useState<AnalyticsFilters>(EMPTY_FILTERS);
  const [drillDeptId, setDrillDeptId] = useState<string | null>(null);
  const [drillObjective, setDrillObjective] = useState<StrategicObjective | null>(null);

  const setFilter = <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const activeCycle = store ? findActiveReportingCycle(store) : null;
  const strategicPeriod = store?.strategicPeriods.find((p) => p.id === filters.strategicPeriodId) || null;
  const academicYear = store?.academicYears.find((a) => a.label === filters.academicYear) || null;

  // ---------------- Filtered datasets ----------------
  const filtered = useMemo(() => {
    if (!store || !scope) {
      return {
        reports: [] as PerformanceReport[],
        objectives: [] as StrategicObjective[],
        kpis: [] as KPIDefinition[],
        plans: [] as ActionPlan[],
        activities: [] as PlanActivity[],
        measurements: [] as KPIMeasurement[],
      };
    }
    const inDept = (unitId: string) =>
      filters.departmentId === 'all' || filters.departmentId === scope.rootId
        ? scope.ids.has(unitId)
        : unitId === filters.departmentId;

    const periodMatches = (text: string | undefined) => {
      if (filters.reportingPeriod === 'all') return true;
      return String(text || '').toLowerCase().includes(filters.reportingPeriod.toLowerCase());
    };
    const strategicMatches = (planId: string) => {
      if (!strategicPeriod) return true;
      const plan = store.strategicPlans.find((p) => p.id === planId);
      if (!plan) return false;
      return (
        plan.startYear <= strategicPeriod.endYear &&
        plan.endYear >= strategicPeriod.startYear
      );
    };

    const reports = scope.reports.filter((r) => {
      if (!inDept(r.orgUnitId)) return false;
      if (filters.objectiveId !== 'all' && r.objectiveId !== filters.objectiveId) return false;
      if (filters.kpiId !== 'all' && r.kpiId !== filters.kpiId) return false;
      if (filters.status !== 'all' && r.status !== filters.status) return false;
      if (filters.academicYear !== 'all' && !matchesAcademicYear(r.academicYear, filters.academicYear)) return false;
      if (!periodMatches(r.reportingPeriod)) return false;
      if (strategicPeriod) {
        const year = Number(String(r.reportingPeriod).match(/20\d{2}/)?.[0] || 0);
        if (year && (year < strategicPeriod.startYear || year > strategicPeriod.endYear)) return false;
      }
      return true;
    });

    const objectives = scope.objectives.filter((o) => {
      if (filters.objectiveId !== 'all' && o.id !== filters.objectiveId) return false;
      if (!inDept(o.assignedUnitId)) return false;
      if (!strategicMatches(o.planId)) return false;
      if (filters.academicYear !== 'all' && !matchesAcademicYear(o.deadline, filters.academicYear)) {
        // Objectives are strategic-period bound; keep them when the selected academic year
        // falls within the linked strategic plan's year range.
        const plan = store.strategicPlans.find((p) => p.id === o.planId);
        const y = Number(String(academicYear?.startDate || '').slice(0, 4) || 0);
        if (!plan || !y || y < plan.startYear || y > plan.endYear) return false;
      }
      return true;
    });

    const kpis = scope.kpis.filter((k) => {
      if (filters.kpiId !== 'all' && k.id !== filters.kpiId) return false;
      if (!inDept(k.orgUnitId)) return false;
      if (filters.objectiveId !== 'all' && k.objectiveId !== filters.objectiveId) return false;
      if (filters.status !== 'all' && k.status !== filters.status) return false;
      return true;
    });
    const kpiIds = new Set(kpis.map((k) => k.id));
    const measurements = scope.measurements.filter((m) => {
      if (!kpiIds.has(m.kpiId)) return false;
      if (!periodMatches(m.periodLabel)) return false;
      if (filters.academicYear !== 'all' && !matchesAcademicYear(m.periodLabel, filters.academicYear)) return false;
      return true;
    });

    const plans = scope.plans.filter((p) => {
      if (!inDept(p.orgUnitId)) return false;
      if (filters.objectiveId !== 'all' && p.objectiveId !== filters.objectiveId) return false;
      if (filters.status !== 'all' && p.status !== filters.status) return false;
      if (filters.academicYear !== 'all' && !matchesAcademicYear(p.reportingPeriod, filters.academicYear)) return false;
      if (!periodMatches(p.reportingPeriod)) return false;
      return true;
    });
    const planIds = new Set(plans.map((p) => p.id));
    const activities = scope.activities.filter((a) => {
      if (!inDept(a.orgUnitId)) return false;
      if (filters.objectiveId !== 'all') {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        if (!parent || parent.objectiveId !== filters.objectiveId) return false;
      }
      if (plans.length > 0 && !planIds.has(a.actionPlanId) && filters.reportingPeriod !== 'all') return false;
      if (filters.status !== 'all' && a.status !== filters.status && effectiveActivityStatus(a) !== filters.status) return false;
      return true;
    });

    return { reports, objectives, kpis, plans, activities, measurements };
  }, [academicYear, filters, scope, store, strategicPeriod]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load performance analytics." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const scoped = scope;
  const deptUnits = scoped.reportingUnits.length ? scoped.reportingUnits : scoped.units;
  const selectedDept = filters.departmentId !== 'all' ? deptUnits.find((u) => u.id === filters.departmentId) || null : null;

  // ---------------- Analytics computations ----------------
  const submittedReports = filtered.reports.filter((r) => r.status !== 'draft');
  const avgReportAchievement = average(submittedReports.map((r) => Number(r.achievementPercent || 0)));
  const avgKpiAchievement = average(filtered.kpis.map((k) => Number(k.achievementPercent || 0)));
  const avgObjectiveAchievement = average(filtered.objectives.map((o) => Number(o.achievementPercent || 0)));
  const avgPlanCompletion = average(filtered.plans.map((p) => Number(p.completionPercent || 0)));

  const deptAnalytics = deptUnits.map((unit) => {
    const metrics = computeDeptMetrics(unit, store);
    const reports = filtered.reports.filter((r) => r.orgUnitId === unit.id);
    const kpis = filtered.kpis.filter((k) => k.orgUnitId === unit.id);
    const objectives = filtered.objectives.filter((o) => o.assignedUnitId === unit.id);
    const plans = filtered.plans.filter((p) => p.orgUnitId === unit.id);
    const cycleReports = activeCycle
      ? store.reports.filter(
          (r) =>
            r.orgUnitId === unit.id &&
            (r.reportingPeriod.toLowerCase().includes(activeCycle.name.toLowerCase()) ||
              activeCycle.name.toLowerCase().includes(r.reportingPeriod.toLowerCase()))
        )
      : [];
    const compliant = activeCycle
      ? cycleReports.some((r) => ['submitted', 'under_review', 'approved'].includes(r.status))
      : true;
    return {
      unit,
      metrics,
      reportCount: reports.length,
      avgAchievement: average(
        reports.filter((r) => r.status !== 'draft').map((r) => Number(r.achievementPercent || 0))
      ),
      kpiAvg: average(kpis.map((k) => Number(k.achievementPercent || 0))),
      objectiveAvg: average(objectives.map((o) => Number(o.achievementPercent || 0))),
      planAvg: average(plans.map((p) => Number(p.completionPercent || 0))),
      performance: metrics.perf,
      compliant,
      kpis,
      objectives,
      plans,
      reports,
    };
  });

  const departmentChart = deptAnalytics.map((row) => ({
    name: row.unit.code.replace('DEP-', ''),
    performance: row.performance,
    kpi: row.kpiAvg,
    objective: row.objectiveAvg,
    plan: row.planAvg,
    compliance: activeCycle ? (row.compliant ? 100 : 0) : 0,
  }));

  const kpiChart = filtered.kpis.map((k) => ({
    name: k.code,
    achievement: Number(k.achievementPercent || 0),
    target: 100,
  }));

  const objectiveChart = filtered.objectives.map((o) => ({
    name: o.code,
    achievement: Number(o.achievementPercent || 0),
    target: Number(o.targetPercent || 0),
  }));

  const trendSeries = Array.from(new Set(submittedReports.map((r) => r.reportingPeriod)))
    .sort()
    .map((period) => {
      const periodReports = submittedReports.filter((r) => r.reportingPeriod === period);
      return {
        period: period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
        achievement: average(periodReports.map((r) => Number(r.achievementPercent || 0))),
        benchmark: 85,
        reports: periodReports.length,
      };
    });

  const planChart = filtered.plans.map((p) => ({
    name: `${p.orgUnitName.replace('Department of ', '').slice(0, 10)} · ${p.periodType}`,
    completion: Number(p.completionPercent || 0),
    target: 100,
  }));

  const planStatusDistribution = ['active', 'completed', 'overdue', 'draft']
    .map((status) => ({ name: statusLabel(status), value: filtered.plans.filter((p) => p.status === status).length }))
    .filter((entry) => entry.value > 0);

  const reportingStatusDistribution = ['pending', 'approved', 'returned', 'draft'].map((key) => ({
    name:
      key === 'pending'
        ? 'Pending / Under Review'
        : statusLabel(key),
    value: filtered.reports.filter((r) =>
      key === 'pending'
        ? r.status === 'submitted' || r.status === 'under_review'
        : key === 'draft'
          ? r.status === 'draft'
          : r.status === key
    ).length,
  }));

  const totalReportsInScope = deptAnalytics.reduce((sum, row) => sum + row.reportCount, 0);
  const totalSubmitted = deptAnalytics.reduce(
    (sum, row) => sum + row.reports.filter((r) => r.status !== 'draft').length,
    0
  );
  const compliancePct = totalReportsInScope
    ? Math.round((totalSubmitted / totalReportsInScope) * 100)
    : 0;
  const cycleCompliancePct = activeCycle && deptAnalytics.length
    ? Math.round((deptAnalytics.filter((row) => row.compliant).length / deptAnalytics.length) * 100)
    : 0;

  const varianceRows = filtered.kpis.map((k) => {
    const v = varianceFor(k, Number(k.currentActual || 0), Number(k.annualTarget || 0));
    return { kpi: k, ...v, achievement: Number(k.achievementPercent || 0) };
  });

  const hasActiveFilters = Object.entries(filters).some(([key, value]) => key !== 'departmentId' && value !== 'all');

  const activeFilterChips: string[] = [];
  if (filters.departmentId !== 'all') {
    activeFilterChips.push(`Department: ${deptUnits.find((u) => u.id === filters.departmentId)?.name || filters.departmentId}`);
  }
  if (filters.academicYear !== 'all') activeFilterChips.push(`Academic Year: ${filters.academicYear}`);
  if (filters.strategicPeriodId !== 'all') activeFilterChips.push(`Strategic Period: ${strategicPeriod?.name || filters.strategicPeriodId}`);
  if (filters.reportingPeriod !== 'all') activeFilterChips.push(`Reporting Period: ${filters.reportingPeriod}`);
  if (filters.objectiveId !== 'all') {
    const obj = store.objectives.find((o) => o.id === filters.objectiveId);
    activeFilterChips.push(`Objective: ${obj ? `${obj.code} · ${obj.title}` : filters.objectiveId}`);
  }
  if (filters.kpiId !== 'all') {
    const kpi = scope.kpis.find((k) => k.id === filters.kpiId);
    activeFilterChips.push(`KPI: ${kpi ? `${kpi.code} · ${kpi.title}` : filters.kpiId}`);
  }
  if (filters.status !== 'all') activeFilterChips.push(`Status: ${statusLabel(filters.status)}`);

  const reportingPeriodOptions = Array.from(
    new Set([
      ...scope.reports.map((r) => r.reportingPeriod),
      ...scope.measurements.map((m) => m.periodLabel),
      ...scope.plans.map((p) => p.reportingPeriod),
    ])
  ).sort();

  const resetFilters = () => setFilters(EMPTY_FILTERS);

  const exportAnalytics = () => {
    const rows = deptAnalytics.map((row) => ({
      Department: row.unit.name,
      Code: row.unit.code,
      'Overall Performance (%)': row.performance,
      'KPI Achievement (%)': row.kpiAvg,
      'Objective Achievement (%)': row.objectiveAvg,
      'Action Plan Completion (%)': row.planAvg,
      'Reports in Filter': row.reportCount,
      'Average Report Achievement (%)': row.avgAchievement,
      'Active Cycle': activeCycle?.name || 'None',
      'Cycle Compliant': activeCycle ? (row.compliant ? 'Yes' : 'No') : 'N/A',
    }));
    if (!rows.length) {
      notify({ type: 'warning', title: 'Nothing to Export', message: 'No analytics rows match the current filters.' });
      return;
    }
    exportToCsv('dean-performance-analytics', rows);
    notify({ type: 'success', title: 'Analytics Exported', message: 'Filtered department analytics exported as CSV.' });
  };

  const drillRow = drillDeptId
    ? deptAnalytics.find((row) => row.unit.id === drillDeptId) || null
    : null;

  const deptColumns: TableColumn<(typeof deptAnalytics)[number]>[] = [
    {
      key: 'dept',
      header: 'Department',
      accessor: (row) => `${row.unit.code} ${row.unit.name} ${row.unit.headName || ''}`,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.unit.name}</p>
          <p className="text-[11px] text-[#64748B]">{row.unit.code} · Head: {row.unit.headName || 'Not assigned'}</p>
        </div>
      ),
    },
    {
      key: 'performance',
      header: 'Overall Performance',
      accessor: (row) => row.performance,
      render: (row) => <ProgressBar value={row.performance} />,
    },
    {
      key: 'kpi',
      header: 'KPI Achievement',
      accessor: (row) => row.kpiAvg,
      render: (row) => <span className="text-[11px] font-semibold text-[#12324D]">{row.kpiAvg.toFixed(1)}%</span>,
    },
    {
      key: 'objective',
      header: 'Objective Achievement',
      accessor: (row) => row.objectiveAvg,
      render: (row) => <span className="text-[11px] font-semibold text-[#12324D]">{row.objectiveAvg.toFixed(1)}%</span>,
    },
    {
      key: 'plan',
      header: 'Plan Completion',
      accessor: (row) => row.planAvg,
      render: (row) => <span className="text-[11px] font-semibold text-[#12324D]">{row.planAvg.toFixed(1)}%</span>,
    },
    {
      key: 'reports',
      header: 'Reports',
      accessor: (row) => row.reportCount,
      align: 'right',
      render: (row) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{row.reportCount} in filter</p>
          <p className="text-[#64748B]">Avg {row.avgAchievement.toFixed(1)}%</p>
        </div>
      ),
    },
    {
      key: 'compliance',
      header: 'Cycle Compliance',
      accessor: (row) => (row.compliant ? 1 : 0),
      render: (row) =>
        activeCycle ? (
          <span className={`text-[11px] font-semibold ${row.compliant ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
            {row.compliant ? 'Compliant' : 'Overdue / Not submitted'}
          </span>
        ) : (
          <span className="text-[11px] text-[#64748B]">No open cycle</span>
        ),
    },
    {
      key: 'actions',
      header: 'Drill Down',
      sortable: false,
      accessor: (row) => row.unit.id,
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDrillDeptId(row.unit.id);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
        >
          <Eye className="h-3 w-3" /> Drill Down
        </button>
      ),
    },
  ];

  const deptFilters: TableFilterConfig<(typeof deptAnalytics)[number]>[] = [
    {
      key: 'compliance',
      label: 'Cycle Compliance',
      options: [
        { value: 'compliant', label: 'Compliant' },
        { value: 'overdue', label: 'Overdue / Not submitted' },
      ],
      predicate: (row, value) => (value === 'compliant' ? row.compliant : !row.compliant),
    },
    {
      key: 'performance',
      label: 'Performance Band',
      options: [
        { value: 'high', label: 'High (≥ 85%)' },
        { value: 'medium', label: 'Moderate (70–84.9%)' },
        { value: 'low', label: 'Underperforming (< 70%)' },
      ],
      predicate: (row, value) =>
        value === 'high'
          ? row.performance >= 85
          : value === 'medium'
            ? row.performance >= 70 && row.performance < 85
            : row.performance < 70,
    },
  ];

  const historyColumns: TableColumn<PerformanceReport>[] = [
    {
      key: 'report',
      header: 'Report',
      accessor: (r) => `${r.code} ${r.title} ${r.orgUnitName} ${r.reportingPeriod}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.code} · {r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.orgUnitName} · {r.reportingPeriod} · {statusLabel(r.reportType)}</p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (r) => Number(r.achievementPercent || 0),
      render: (r) => (
        <div className="min-w-[110px]">
          <ProgressBar value={Number(r.achievementPercent || 0)} label={`${Number(r.achievementPercent || 0).toFixed(1)}%`} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">{r.actualAchievement} / {r.plannedTarget}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'submitted',
      header: 'Submitted / Reviewed',
      accessor: (r) => `${r.submittedBy} ${r.submittedAt} ${r.reviewedBy || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.submittedBy}</p>
          <p className="text-[#64748B]">{formatDate(r.submittedAt)}</p>
          {r.reviewedBy && (
            <p className="text-[#64748B]">Reviewed by {r.reviewedBy} · {formatDate(r.reviewedAt)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      accessor: (r) => r.version || 1,
      align: 'right',
      render: (r) => <span className="text-[11px] font-semibold text-[#12324D]">v{r.version || 1}</span>,
    },
  ];

  const varianceColumns: TableColumn<(typeof varianceRows)[number]>[] = [
    {
      key: 'kpi',
      header: 'KPI',
      accessor: (row) => `${row.kpi.code} ${row.kpi.title} ${row.kpi.orgUnitName}`,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.kpi.code} · {row.kpi.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {row.kpi.orgUnitName} · {(row.kpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
          </p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Annual Target',
      accessor: (row) => row.kpi.annualTarget,
      align: 'right',
      render: (row) => <span className="text-[11px] font-semibold text-[#12324D]">{row.kpi.annualTarget} {row.kpi.unitLabel}</span>,
    },
    {
      key: 'actual',
      header: 'Current Actual',
      accessor: (row) => row.kpi.currentActual,
      align: 'right',
      render: (row) => <span className="text-[11px] font-semibold text-[#12324D]">{row.kpi.currentActual} {row.kpi.unitLabel}</span>,
    },
    {
      key: 'variance',
      header: 'Variance',
      accessor: (row) => row.value,
      render: (row) => (
        <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${row.favourable ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
          {row.favourable ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {row.value > 0 ? '+' : ''}{row.value} {row.favourable ? '(favourable)' : '(unfavourable)'}
        </span>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (row) => row.achievement,
      render: (row) => <ProgressBar value={row.achievement} />,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (row) => row.kpi.status,
      render: (row) => <StatusBadge status={row.kpi.status} />,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'comparison' && 'Performance Analytics — Department Comparison'}
            {mode === 'trends' && 'Performance Analytics — Trends & History'}
            {mode === 'variance' && 'Performance Analytics — Variance Analysis'}
            {(mode === 'all' || mode === 'overview') && 'Performance Analytics — Organizational Overview'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Interactive analytics for {scope.root?.name || 'your unit'} and its departments: comparison, achievement,
            trends, completion, compliance and variance with drill-down to underlying records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportAnalytics}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Analytics CSV
          </button>
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilters && filters.departmentId === 'all'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </button>
        </div>
      </div>

      {/* ---------------- Filter Bar ---------------- */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
            <Filter className="h-3.5 w-3.5 text-[#1166A5]" /> Filters
          </span>
          {activeFilterChips.map((chip) => (
            <span key={chip} className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-semibold text-[#1166A5]">
              {chip}
            </span>
          ))}
          {activeFilterChips.length === 0 && (
            <span className="text-[11px] text-[#64748B]">Showing all departments and periods in your organizational scope.</span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div>
            <label htmlFor="dean-an-dept" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Department</label>
            <select
              id="dean-an-dept"
              value={filters.departmentId}
              onChange={(e) => setFilter('departmentId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All in scope</option>
              {deptUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>{unit.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-year" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Academic Year</label>
            <select
              id="dean-an-year"
              value={filters.academicYear}
              onChange={(e) => setFilter('academicYear', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All academic years</option>
              {store.academicYears.map((a) => (
                <option key={a.id} value={a.label}>{a.label}</option>
              ))}
              {store.academicYears.length === 0 && (
                <option value={store.settings.currentAcademicYear}>{store.settings.currentAcademicYear}</option>
              )}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-sp" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Strategic Period</label>
            <select
              id="dean-an-sp"
              value={filters.strategicPeriodId}
              onChange={(e) => setFilter('strategicPeriodId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All strategic periods</option>
              {store.strategicPeriods.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-period" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Period</label>
            <select
              id="dean-an-period"
              value={filters.reportingPeriod}
              onChange={(e) => setFilter('reportingPeriod', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All periods</option>
              {reportingPeriodOptions.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-objective" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective</label>
            <select
              id="dean-an-objective"
              value={filters.objectiveId}
              onChange={(e) => setFilter('objectiveId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All objectives</option>
              {scope.objectives.map((o) => (
                <option key={o.id} value={o.id}>{o.code} · {o.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-kpi" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">KPI</label>
            <select
              id="dean-an-kpi"
              value={filters.kpiId}
              onChange={(e) => setFilter('kpiId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All KPIs</option>
              {scope.kpis.map((k) => (
                <option key={k.id} value={k.id}>{k.code} · {k.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dean-an-status" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Status</label>
            <select
              id="dean-an-status"
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All statuses</option>
              {Array.from(
                new Set([
                  ...scope.kpis.map((k) => k.status),
                  ...scope.reports.map((r) => r.status),
                  ...scope.objectives.map((o) => o.status),
                ])
              ).map((s) => (
                <option key={s} value={s}>{statusLabel(s)}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ---------------- Metric Tiles ---------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <MetricTile label="Reports in Filter" value={filtered.reports.length} hint={`${submittedReports.length} submitted`} tone="blue" />
        <MetricTile label="Avg Report Achievement" value={`${avgReportAchievement}%`} tone="emerald" />
        <MetricTile label="KPI Achievement" value={`${avgKpiAchievement}%`} hint={`${filtered.kpis.length} KPI(s)`} tone="purple" />
        <MetricTile label="Objective Achievement" value={`${avgObjectiveAchievement}%`} hint={`${filtered.objectives.length} objective(s)`} tone="amber" />
        <MetricTile label="Plan Completion" value={`${avgPlanCompletion}%`} hint={`${filtered.plans.length} plan(s)`} tone="blue" />
        <MetricTile
          label="Reporting Compliance"
          value={`${hasActiveFilters || filters.departmentId !== 'all' ? compliancePct : cycleCompliancePct}%`}
          hint={activeCycle ? `${activeCycle.name} · cycle ${cycleCompliancePct}%` : 'Submission rate'}
          tone={compliancePct >= 80 ? 'emerald' : 'rose'}
        />
      </div>

      {selectedDept && (
        <InfoNote>
          <strong>Drill-down active:</strong> {selectedDept.name} ({selectedDept.code}) · Head:{' '}
          {selectedDept.headName || 'Not assigned'} · {deptAnalytics.find((row) => row.unit.id === selectedDept.id)?.performance.toFixed(1)}% overall
          performance. All charts and tables below reflect this department.
        </InfoNote>
      )}

      {/* ---------------- Charts ---------------- */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={mode === 'trends' ? 'lg:col-span-12' : 'lg:col-span-8'}>
          <ChartCard
            title="Department Comparison"
            subtitle="Overall performance, KPI, objective and plan completion across departments in scope"
            unit="%"
          >
            <ComparisonBarChart
              data={departmentChart}
              xKey="name"
              height={280}
              bars={[
                { key: 'performance', name: 'Overall Performance', color: '#12324D' },
                { key: 'kpi', name: 'KPI Achievement', color: '#1166A5' },
                { key: 'objective', name: 'Objective Achievement', color: '#16A36A' },
                { key: 'plan', name: 'Plan Completion', color: '#7C3AED' },
              ]}
            />
          </ChartCard>
        </div>
        {mode !== 'trends' && (
          <div className="lg:col-span-4">
            <ChartCard
              title="Reporting Compliance"
              subtitle={activeCycle ? `Active cycle: ${activeCycle.name}` : 'No open reporting cycle'}
              unit="%"
            >
              <ComparisonBarChart
                data={departmentChart}
                xKey="name"
                height={280}
                bars={[{ key: 'compliance', name: 'Compliant (100) / Not submitted (0)', color: '#16A36A' }]}
              />
            </ChartCard>
          </div>
        )}
      </div>

      {mode !== 'comparison' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <ChartCard title="Quarterly / Annual Performance Trend" subtitle="Average achievement of submitted reports by reporting period" unit="%">
              <TrendLineChart
                data={trendSeries}
                xKey="period"
                lines={[
                  { key: 'achievement', name: 'Average Achievement (%)', color: '#1166A5' },
                  { key: 'benchmark', name: 'Institutional Benchmark (%)', color: '#E99A21' },
                ]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-4">
            <ChartCard title="Reporting Status Mix" subtitle="Status distribution of filtered reports">
              <DistributionPieChart data={reportingStatusDistribution} height={260} />
            </ChartCard>
          </div>
        </div>
      )}

      {mode !== 'trends' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <ChartCard title="KPI Achievement" subtitle="Filtered KPIs against the 100% achievement target" unit="%">
              <ComparisonBarChart
                data={kpiChart}
                xKey="name"
                bars={[
                  { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                  { key: 'target', name: 'Target Achievement (%)', color: '#16A36A' },
                ]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-6">
            <ChartCard title="Objective Achievement" subtitle="Filtered strategic objectives against approved targets" unit="%">
              <ComparisonBarChart
                data={objectiveChart}
                xKey="name"
                bars={[
                  { key: 'achievement', name: 'Achievement (%)', color: '#7C3AED' },
                  { key: 'target', name: 'Approved Target (%)', color: '#16A36A' },
                ]}
              />
            </ChartCard>
          </div>
        </div>
      )}

      {mode !== 'trends' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Action Plan Completion" subtitle="Completion percentage by filtered action plan" unit="%">
              <ComparisonBarChart
                data={planChart}
                xKey="name"
                bars={[
                  { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                  { key: 'target', name: 'Target (%)', color: '#16A36A' },
                ]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Action Plan Status" subtitle="Distribution of filtered action plans by status">
              <DistributionPieChart data={planStatusDistribution} height={260} />
            </ChartCard>
          </div>
        </div>
      )}

      {/* ---------------- Department comparison table with drill-down ---------------- */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <Building2 className="h-4 w-4 text-[#1166A5]" /> Department Comparison & Drill-Down
          </h3>
          <span className="text-[11px] text-[#64748B]">Click a row or “Drill Down” to inspect the department&apos;s objectives, KPIs, plans, activities and reports.</span>
        </div>
        <DataTable
          data={[...deptAnalytics].sort((a, b) => b.performance - a.performance)}
          columns={deptColumns}
          rowKey={(row) => row.unit.id}
          filters={deptFilters}
          searchPlaceholder="Search departments for comparison..."
          exportFilename="dean-analytics-departments"
          onRowClick={(row) => setDrillDeptId(row.unit.id)}
          emptyTitle="No departments in scope"
          emptyDescription="No subordinate departments are available for analysis."
        />
      </div>

      {/* ---------------- Variance table ---------------- */}
      {mode !== 'trends' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <BarChart3 className="h-4 w-4 text-[#1166A5]" /> KPI Variance Analysis ({varianceRows.length})
            </h3>
            <span className="text-[11px] text-[#64748B]">Direction-aware variance: favourable when actual meets or beats target.</span>
          </div>
          {varianceRows.length === 0 ? (
            <EmptyState title="No KPIs match the filters" description="Adjust the department, objective, KPI or status filters to view variance." />
          ) : (
            <DataTable
              data={varianceRows}
              columns={varianceColumns}
              rowKey={(row) => row.kpi.id}
              searchPlaceholder="Search KPI variance..."
              exportFilename="dean-analytics-kpi-variance"
              emptyTitle="No KPI variance rows"
              emptyDescription="Adjust the filters to view KPI variance."
            />
          )}
        </div>
      )}

      {/* ---------------- Performance history table ---------------- */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <FileSpreadsheet className="h-4 w-4 text-[#1166A5]" /> Performance History ({filtered.reports.length} report records)
          </h3>
          <span className="text-[11px] text-[#64748B]">Historical submitted and reviewed reports matching the active filters.</span>
        </div>
        {filtered.reports.length === 0 ? (
          <EmptyState title="No historical records match the filters" description="Adjust or reset the filters to view report history." />
        ) : (
          <DataTable
            data={[...filtered.reports].sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))}
            columns={historyColumns}
            rowKey={(r) => r.id}
            searchPlaceholder="Search report history by code, department, period or submitter..."
            exportFilename="dean-analytics-history"
            emptyTitle="No matching history records"
            emptyDescription="Try clearing your search."
          />
        )}
      </div>

      {/* ---------------- Department Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillRow)}
        onClose={() => setDrillDeptId(null)}
        title={drillRow ? `${drillRow.unit.name} (${drillRow.unit.code})` : ''}
        subtitle={drillRow ? `Head: ${drillRow.unit.headName || 'Not assigned'} · Performance ${drillRow.performance.toFixed(1)}%` : undefined}
        size="xl"
      >
        {drillRow && (
          <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Overall Performance" value={`${drillRow.performance.toFixed(1)}%`} tone="blue" />
              <MetricTile label="KPI Achievement" value={`${drillRow.kpiAvg.toFixed(1)}%`} tone="emerald" />
              <MetricTile label="Objective Achievement" value={`${drillRow.objectiveAvg.toFixed(1)}%`} tone="purple" />
              <MetricTile label="Plan Completion" value={`${drillRow.planAvg.toFixed(1)}%`} tone="amber" />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Objectives ({drillRow.objectives.length})</p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {drillRow.objectives.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3">
                      <button type="button" onClick={() => setDrillObjective(o)} className="text-left text-[#12324D] hover:text-[#1166A5] hover:underline">
                        {o.code} · {o.title}
                      </button>
                      <span className="font-semibold text-[#1166A5]">{o.achievementPercent}% / {o.targetPercent}%</span>
                    </li>
                  ))}
                  {drillRow.objectives.length === 0 && <li className="text-[#64748B]">No objectives match the filters for this department.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">KPIs ({drillRow.kpis.length})</p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {drillRow.kpis.map((k) => (
                    <li key={k.id} className="flex items-center justify-between gap-3">
                      <span className="text-[#12324D]">{k.code} · {k.title}</span>
                      <span className={`font-semibold ${k.achievementPercent >= 80 ? 'text-[#16A36A]' : k.achievementPercent >= 60 ? 'text-amber-700' : 'text-[#DC4652]'}`}>
                        {k.achievementPercent}% · {statusLabel(k.status)}
                      </span>
                    </li>
                  ))}
                  {drillRow.kpis.length === 0 && <li className="text-[#64748B]">No KPIs match the filters for this department.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Action Plans ({drillRow.plans.length})</p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {drillRow.plans.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3">
                      <span className="text-[#12324D]">{p.title}</span>
                      <span className="font-semibold text-[#1166A5]">{p.completionPercent}%</span>
                    </li>
                  ))}
                  {drillRow.plans.length === 0 && <li className="text-[#64748B]">No action plans match the filters for this department.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Reports ({drillRow.reports.length})</p>
                <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto text-[11px]">
                  {drillRow.reports.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3">
                      <span className="truncate text-[#12324D]" title={`${r.code} · ${r.title}`}>{r.code} · {r.reportingPeriod}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="font-semibold text-[#1166A5]">{Number(r.achievementPercent || 0).toFixed(1)}%</span>
                        <StatusBadge status={r.status} />
                      </span>
                    </li>
                  ))}
                  {drillRow.reports.length === 0 && <li className="text-[#64748B]">No reports match the filters for this department.</li>}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Department Activities ({drillRow.metrics.activities.length})</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {drillRow.metrics.activities.map((a) => {
                  const eff = effectiveActivityStatus(a);
                  return (
                    <div key={a.id} className="rounded-lg bg-slate-50 p-2.5 text-[11px]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[#12324D]">{a.title}</p>
                        <StatusBadge status={eff} />
                      </div>
                      <p className="mt-0.5 text-[#64748B]">Due {formatDate(a.dueDate)} · {a.ownerName} · {a.progressPercent ?? (a.status === 'completed' ? 100 : 0)}%</p>
                    </div>
                  );
                })}
                {drillRow.metrics.activities.length === 0 && (
                  <p className="text-[11px] text-[#64748B]">No activities registered for this department.</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => { setDrillDeptId(null); navigate('/dean/departments/details'); }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                Department Details
              </button>
              <button
                type="button"
                onClick={() => { setDrillDeptId(null); navigate('/dean/kpis'); }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                KPI Monitoring
              </button>
              <button
                type="button"
                onClick={() => { setDrillDeptId(null); navigate('/dean/reports/submissions'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                Performance Reports
              </button>
              <button
                type="button"
                onClick={() => { setFilter('departmentId', drillRow.unit.id); setDrillDeptId(null); }}
                className="rounded-xl border border-[#1166A5] bg-sky-50 px-3 py-2 text-[11px] font-semibold text-[#1166A5]"
              >
                Apply as Analytics Filter
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Objective Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillObjective)}
        onClose={() => setDrillObjective(null)}
        title={drillObjective ? `${drillObjective.code} · ${drillObjective.title}` : ''}
        subtitle={drillObjective ? `${drillObjective.assignedUnitName} · ${drillObjective.achievementPercent}% of ${drillObjective.targetPercent}% target` : undefined}
        size="lg"
      >
        {drillObjective && (
          <div className="space-y-4">
            <ProgressBar value={Number(drillObjective.achievementPercent || 0)} />
            <p className="text-xs text-[#475569]">{drillObjective.description}</p>
            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Responsible unit: </span><strong>{drillObjective.assignedUnitName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Deadline: </span><strong>{formatDate(drillObjective.deadline)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Status: </span><StatusBadge status={drillObjective.status} /></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Linked KPIs: </span><strong>{store.kpis.filter((k) => k.objectiveId === drillObjective.id).map((k) => k.code).join(', ') || 'None'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Linked reports: </span><strong>{store.reports.filter((r) => r.objectiveId === drillObjective.id).length}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Management comment: </span><strong>{drillObjective.managementComment || 'None'}</strong></p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDrillObjective(null); setDrillDeptId(null); navigate('/dean/objectives/details'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white"
              >
                Open Objective Details
              </button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  );
};
