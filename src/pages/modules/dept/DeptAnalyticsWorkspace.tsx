import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Eye,
  FileSpreadsheet,
  Filter,
  Gauge,
  RotateCcw,
  Target,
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
import { exportToCsv } from '@/utils/export';
import {
  average,
  effectiveActivityStatus,
  findActiveReportingCycle,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeptScope,
} from './DeptShared';

interface AnalyticsFilters {
  academicYear: string;
  strategicPeriodId: string;
  reportingPeriod: string;
  objectiveId: string;
  kpiId: string;
  status: string;
}

const EMPTY_FILTERS: AnalyticsFilters = {
  academicYear: 'all',
  strategicPeriodId: 'all',
  reportingPeriod: 'all',
  objectiveId: 'all',
  kpiId: 'all',
  status: 'all',
};

type DrillState =
  | { type: 'objective'; id: string }
  | { type: 'kpi'; id: string }
  | { type: 'plan'; id: string }
  | { type: 'report'; id: string }
  | null;

const yearToken = (label: string): string => label.trim().split(/\s+/)[0] || label;

const matchesAcademicYear = (text: string | undefined, label: string): boolean => {
  if (!label || label === 'all') return true;
  const token = yearToken(label);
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

const periodShort = (period: string): string =>
  String(period || '')
    .replace('FY 2026/27 ', '')
    .replace('FY 2025/26 ', '')
    .replace('FY 2026/27', '')
    .replace('FY 2025/26', '') || 'Period';

export const DeptAnalyticsWorkspace: React.FC<{ mode?: 'all' | 'overview' | 'comparison' | 'trends' | 'variance' }> = ({
  mode = 'all',
}) => {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDeptScope();
  const [filters, setFilters] = useState<AnalyticsFilters>(EMPTY_FILTERS);
  const [drill, setDrill] = useState<DrillState>(null);

  const setFilter = <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const activeCycle = store ? findActiveReportingCycle(store) : null;
  const strategicPeriod = store?.strategicPeriods.find((p) => p.id === filters.strategicPeriodId) || null;
  const academicYear = store?.academicYears.find((a) => a.label === filters.academicYear) || null;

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
    const periodMatches = (text: string | undefined) => {
      if (filters.reportingPeriod === 'all') return true;
      return String(text || '').toLowerCase().includes(filters.reportingPeriod.toLowerCase());
    };
    const strategicMatches = (planId: string) => {
      if (!strategicPeriod) return true;
      const plan = store.strategicPlans.find((p) => p.id === planId);
      if (!plan) return false;
      return plan.startYear <= strategicPeriod.endYear && plan.endYear >= strategicPeriod.startYear;
    };

    const reports = scope.reports.filter((r) => {
      if (filters.objectiveId !== 'all' && r.objectiveId !== filters.objectiveId) return false;
      if (filters.kpiId !== 'all' && r.kpiId !== filters.kpiId) return false;
      if (filters.academicYear !== 'all' && !matchesAcademicYear(r.academicYear, filters.academicYear)) return false;
      if (!periodMatches(r.reportingPeriod)) return false;
      if (strategicPeriod) {
        const year = Number(String(r.reportingPeriod).match(/20\d{2}/)?.[0] || 0);
        if (year && (year < strategicPeriod.startYear || year > strategicPeriod.endYear)) return false;
      }
      // Status filter matches reports by report status only where status vocabulary overlaps.
      if (filters.status !== 'all' && ['draft', 'submitted', 'under_review', 'resubmitted', 'returned', 'approved', 'rejected'].includes(filters.status)) {
        if (r.status !== filters.status) return false;
      }
      return true;
    });

    const objectives = scope.objectives.filter((o) => {
      if (filters.objectiveId !== 'all' && o.id !== filters.objectiveId) return false;
      if (!strategicMatches(o.planId)) return false;
      if (filters.academicYear !== 'all') {
        const plan = store.strategicPlans.find((p) => p.id === o.planId);
        const y = Number(String(academicYear?.startDate || '').slice(0, 4) || 0);
        if (plan && y && (y < plan.startYear || y > plan.endYear)) return false;
      }
      if (
        filters.status !== 'all' &&
        ['on_track', 'at_risk', 'delayed', 'completed'].includes(filters.status) &&
        o.status !== filters.status
      ) {
        return false;
      }
      return true;
    });

    const kpis = scope.kpis.filter((k) => {
      if (filters.kpiId !== 'all' && k.id !== filters.kpiId) return false;
      if (filters.objectiveId !== 'all' && k.objectiveId !== filters.objectiveId) return false;
      if (
        filters.status !== 'all' &&
        ['exceeding', 'on_track', 'warning', 'critical'].includes(filters.status) &&
        k.status !== filters.status
      ) {
        return false;
      }
      // When an objective filter is applied, ensure KPI remains aligned to a filtered objective in scope.
      if (filters.objectiveId !== 'all' && !objectives.some((o) => o.id === k.objectiveId)) {
        return false;
      }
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
      if (filters.objectiveId !== 'all' && p.objectiveId !== filters.objectiveId) return false;
      if (
        filters.status !== 'all' &&
        ['draft', 'active', 'completed', 'overdue'].includes(filters.status) &&
        p.status !== filters.status
      ) {
        return false;
      }
      if (filters.academicYear !== 'all' && !matchesAcademicYear(p.reportingPeriod, filters.academicYear)) return false;
      if (!periodMatches(p.reportingPeriod)) return false;
      if (strategicPeriod) {
        const obj = store.objectives.find((o) => o.id === p.objectiveId);
        if (obj && !strategicMatches(obj.planId)) return false;
      }
      return true;
    });
    const planIds = new Set(plans.map((p) => p.id));
    const activities = scope.activities.filter((a) => {
      if (filters.objectiveId !== 'all') {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        if (!parent || parent.objectiveId !== filters.objectiveId) return false;
      }
      if (filters.objectiveId !== 'all' && planIds.size > 0 && !planIds.has(a.actionPlanId)) return false;
      if (filters.status !== 'all' && a.status !== filters.status && effectiveActivityStatus(a) !== filters.status) {
        return false;
      }
      if (strategicPeriod && filters.objectiveId === 'all') {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        const obj = parent ? store.objectives.find((o) => o.id === parent.objectiveId) : null;
        if (obj && !strategicMatches(obj.planId)) return false;
      }
      return true;
    });

    return { reports, objectives, kpis, plans, activities, measurements };
  }, [academicYear, filters, scope, store, strategicPeriod]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load performance analytics." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so performance analytics cannot be shown. Contact the system administrator." />
    );
  }

  const submittedReports = filtered.reports.filter((r) => r.status !== 'draft');
  const avgReportAchievement = average(submittedReports.map((r) => Number(r.achievementPercent || 0)));
  const avgKpiAchievement = average(filtered.kpis.map((k) => Number(k.achievementPercent || 0)));
  const avgObjectiveAchievement = average(filtered.objectives.map((o) => Number(o.achievementPercent || 0)));
  const avgPlanCompletion = average(filtered.plans.map((p) => Number(p.completionPercent || 0)));
  const completedActivities = filtered.activities.filter((a) => a.status === 'completed');
  const activityCompletionRate = filtered.activities.length
    ? Math.round((completedActivities.length / filtered.activities.length) * 100)
    : 0;
  const overdueActivities = filtered.activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
  const delayedActivities = filtered.activities.filter((a) => effectiveActivityStatus(a) === 'delayed');
  const inProgressActivities = filtered.activities.filter((a) => effectiveActivityStatus(a) === 'in_progress');

  const kpiAchievementGap = filtered.kpis.map((k) => ({
    kpi: k,
    gap: Number(Math.max(0, 100 - Number(k.achievementPercent || 0)).toFixed(1)),
  }));

  // ---------------- Chart series ----------------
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

  const planChart = filtered.plans.map((p) => ({
    name: p.title.length > 22 ? `${p.title.slice(0, 22)}...` : p.title,
    completion: Number(p.completionPercent || 0),
    target: 100,
  }));

  const planStatusDistribution = ['active', 'completed', 'overdue', 'draft']
    .map((status) => ({ name: statusLabel(status), value: filtered.plans.filter((p) => p.status === status).length }))
    .filter((entry) => entry.value > 0);

  const activityStatusList = ['completed', 'in_progress', 'pending', 'delayed', 'overdue', 'cancelled'];
  const activityCompletionChart = activityStatusList.map((status) => ({
    name: statusLabel(status),
    count: filtered.activities.filter((a) => effectiveActivityStatus(a) === status).length,
  }));

  const activityStatusDistribution = activityCompletionChart
    .filter((entry) => entry.count > 0)
    .map((entry) => ({ name: entry.name, value: entry.count }));

  // Quarterly comparison combines report achievement by reporting period and measurement achievement.
  const reportPeriods = Array.from(new Set(submittedReports.map((r) => r.reportingPeriod)))
    .sort()
    .map((period) => {
      const periodReports = submittedReports.filter((r) => r.reportingPeriod === period);
      const periodMeasurements = filtered.measurements.filter((m) =>
        String(m.periodLabel).toLowerCase().includes(period.toLowerCase()) ||
        period.toLowerCase().includes(String(m.periodLabel).toLowerCase())
      );
      return {
        period: periodShort(period),
        fullPeriod: period,
        reportAchievement: average(periodReports.map((r) => Number(r.achievementPercent || 0))),
        measurementAchievement: average(periodMeasurements.map((m) => Number(m.achievementPercent || 0))),
        target: 85,
        reports: periodReports.length,
        measurements: periodMeasurements.length,
      };
    });

  const measurementPeriods = Array.from(
    new Set([
      ...filtered.measurements.map((m) => m.periodLabel),
      ...reportPeriods.map((r) => r.fullPeriod),
    ])
  )
    .sort()
    .map((period, index, arr) => {
      const periodMeasurements = filtered.measurements.filter((m) => m.periodLabel === period);
      const periodReports = submittedReports.filter((r) => r.reportingPeriod === period);
      const achievement = average([
        ...periodMeasurements.map((m) => Number(m.achievementPercent || 0)),
        ...periodReports.map((r) => Number(r.achievementPercent || 0)),
      ]);
      const previous = index > 0 ? arr[index - 1] : '';
      const previousPeriodMeasurements = previous
        ? filtered.measurements.filter((m) => m.periodLabel === previous)
        : [];
      const previousPeriodReports = previous ? submittedReports.filter((r) => r.reportingPeriod === previous) : [];
      const previousAchievement = average([
        ...previousPeriodMeasurements.map((m) => Number(m.achievementPercent || 0)),
        ...previousPeriodReports.map((r) => Number(r.achievementPercent || 0)),
      ]);
      return {
        period: periodShort(period),
        achievement,
        cumulative: index > 0 ? Number(((achievement + previousAchievement) / 2).toFixed(1)) : achievement,
        benchmark: 85,
      };
    });

  const annualTrends = (() => {
    const years = Array.from(
      new Set([
        ...store.academicYears.map((a) => a.label),
        ...(store.settings.currentAcademicYear ? [store.settings.currentAcademicYear] : []),
      ])
    ).sort();
    const targetYears = filters.academicYear !== 'all' ? [filters.academicYear] : years;
    return targetYears.map((year) => {
      const yearReports = scope.reports.filter(
        (r) => r.status !== 'draft' && matchesAcademicYear(r.academicYear, year) && r.reportingPeriod
      );
      const yearKpis = scope.kpis.map((k) => {
        const kpiMeasurements = scope.measurements.filter(
          (m) => m.kpiId === k.id && matchesAcademicYear(m.periodLabel, year)
        );
        if (!kpiMeasurements.length) return null;
        return average(kpiMeasurements.map((m) => Number(m.achievementPercent || 0)));
      }).filter((v): v is number => v !== null);
      return {
        year: yearToken(year),
        fullYear: year,
        reportAchievement: average(yearReports.map((r) => Number(r.achievementPercent || 0))),
        measurementAchievement: average(yearKpis),
        target: 85,
      };
    });
  })();

  const reportingStatusDistribution = [
    { key: 'draft', label: 'Draft', value: filtered.reports.filter((r) => r.status === 'draft').length },
    {
      key: 'pending',
      label: 'Submitted / Under Review',
      value: filtered.reports.filter((r) => ['submitted', 'resubmitted', 'under_review'].includes(r.status)).length,
    },
    { key: 'returned', label: 'Returned', value: filtered.reports.filter((r) => r.status === 'returned').length },
    { key: 'approved', label: 'Approved', value: filtered.reports.filter((r) => r.status === 'approved').length },
  ]
    .filter((entry) => entry.value > 0)
    .map((entry) => ({ name: entry.label, value: entry.value }));

  const cycleComplianceReports = activeCycle
    ? scope.reports.filter(
        (r) =>
          r.reportingPeriod.toLowerCase().includes(activeCycle.name.toLowerCase()) ||
          activeCycle.name.toLowerCase().includes(r.reportingPeriod.toLowerCase())
      )
    : [];
  const cycleCompliant = activeCycle
    ? cycleComplianceReports.some((r) => ['submitted', 'resubmitted', 'under_review', 'approved'].includes(r.status))
    : false;

  const reportingCompletion = [
    {
      name: 'Reports submitted',
      completion: filtered.reports.length
        ? Math.round((submittedReports.length / filtered.reports.length) * 100)
        : 0,
      target: 100,
    },
    {
      name: 'Approved reports',
      completion: filtered.reports.length
        ? Math.round(
            (filtered.reports.filter((r) => r.status === 'approved').length / filtered.reports.length) * 100
          )
        : 0,
      target: 100,
    },
    {
      name: 'Cycle submission',
      completion: activeCycle ? (cycleCompliant ? 100 : 0) : 0,
      target: 100,
    },
  ];

  const varianceRows = filtered.kpis.map((k) => {
    const v = varianceFor(k, Number(k.currentActual || 0), Number(k.annualTarget || 0));
    return { kpi: k, ...v, achievement: Number(k.achievementPercent || 0) };
  });

  const hasActiveFilters = Object.values(filters).some((value) => value !== 'all');

  const activeFilterChips: string[] = [];
  if (filters.academicYear !== 'all') activeFilterChips.push(`Academic Year: ${filters.academicYear}`);
  if (filters.strategicPeriodId !== 'all') activeFilterChips.push(`Strategic Period: ${strategicPeriod?.name || filters.strategicPeriodId}`);
  if (filters.reportingPeriod !== 'all') activeFilterChips.push(`Reporting Period: ${filters.reportingPeriod}`);
  if (filters.objectiveId !== 'all') {
    const obj = scope.objectives.find((o) => o.id === filters.objectiveId);
    activeFilterChips.push(`Objective: ${obj ? `${obj.code} - ${obj.title}` : filters.objectiveId}`);
  }
  if (filters.kpiId !== 'all') {
    const kpi = scope.kpis.find((k) => k.id === filters.kpiId);
    activeFilterChips.push(`KPI: ${kpi ? `${kpi.code} - ${kpi.title}` : filters.kpiId}`);
  }
  if (filters.status !== 'all') activeFilterChips.push(`Status: ${statusLabel(filters.status)}`);

  const reportingPeriodOptions = Array.from(
    new Set([
      ...scope.reports.map((r) => r.reportingPeriod),
      ...scope.measurements.map((m) => m.periodLabel),
      ...scope.plans.map((p) => p.reportingPeriod),
    ])
  ).sort();

  const statusOptions = Array.from(
    new Set([
      ...scope.kpis.map((k) => k.status),
      ...scope.reports.map((r) => r.status),
      ...scope.objectives.map((o) => o.status),
      ...scope.plans.map((p) => p.status),
    ])
  );

  const resetFilters = () => setFilters(EMPTY_FILTERS);

  const exportAnalytics = () => {
    const rows = varianceRows.map((row) => ({
      Department: scope.root?.name || '',
      KPI: `${row.kpi.code} - ${row.kpi.title}`,
      Objective: (() => {
        const obj = store.objectives.find((o) => o.id === row.kpi.objectiveId);
        return obj ? `${obj.code} - ${obj.title}` : row.kpi.objectiveId;
      })(),
      Direction: row.lowerBetter ? 'Lower is better' : 'Higher is better',
      Baseline: row.kpi.baselineValue,
      AnnualTarget: row.kpi.annualTarget,
      CurrentActual: row.kpi.currentActual,
      AchievementPercent: row.achievement,
      Variance: row.value,
      VarianceFavourable: row.favourable ? 'Yes' : 'No',
      Status: statusLabel(row.kpi.status),
    }));
    if (!rows.length) {
      notify({ type: 'warning', title: 'Nothing to Export', message: 'No analytics rows match the current filters.' });
      return;
    }
    exportToCsv(`department-performance-analytics-${scope.root?.code || scope.unitId}`, rows);
    notify({ type: 'success', title: 'Analytics Exported', message: 'Filtered department analytics exported as CSV.' });
  };

  const exportSummary = () => {
    exportToCsv(`department-analytics-summary-${scope.root?.code || scope.unitId}`, [
      {
        Department: scope.root?.name || '',
        Code: scope.root?.code || '',
        'Assigned Objectives': filtered.objectives.length,
        'Assigned KPIs': filtered.kpis.length,
        'Action Plans': filtered.plans.length,
        'Activities': filtered.activities.length,
        'Activities Completed': completedActivities.length,
        'Overdue Activities': overdueActivities.length,
        'Average KPI Achievement (%)': avgKpiAchievement,
        'Average Objective Achievement (%)': avgObjectiveAchievement,
        'Average Plan Completion (%)': avgPlanCompletion,
        'Activity Completion Rate (%)': activityCompletionRate,
        'Reports in Filter': filtered.reports.length,
        'Submitted Reports': submittedReports.length,
        'Average Report Achievement (%)': avgReportAchievement,
        'Active Cycle': activeCycle?.name || 'None',
        'Cycle Compliant': activeCycle ? (cycleCompliant ? 'Yes' : 'No') : 'N/A',
      },
    ]);
    notify({ type: 'success', title: 'Summary Exported', message: 'Department analytics summary exported as CSV.' });
  };

  // ---------------- Drill-down data ----------------
  const drillObjective =
    drill?.type === 'objective' ? scope.objectives.find((o) => o.id === drill.id) || null : null;
  const drillKpi = drill?.type === 'kpi' ? scope.kpis.find((k) => k.id === drill.id) || null : null;
  const drillPlan = drill?.type === 'plan' ? scope.plans.find((p) => p.id === drill.id) || null : null;
  const drillReport = drill?.type === 'report' ? scope.reports.find((r) => r.id === drill.id) || null : null;

  const objectiveLabel = (id: string) => {
    const obj = scope.objectives.find((o) => o.id === id) || store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} - ${obj.title}` : id;
  };
  const kpiLabel = (id: string) => {
    const kpi = scope.kpis.find((k) => k.id === id);
    return kpi ? `${kpi.code} - ${kpi.title}` : id;
  };

  // ---------------- Table columns ----------------
  const objectiveColumns: TableColumn<StrategicObjective>[] = [
    {
      key: 'objective',
      header: 'Strategic Objective',
      accessor: (o) => `${o.code} ${o.title} ${o.assignedUnitName}`,
      render: (o) => (
        <div className="max-w-[300px]">
          <p className="font-bold text-[#12324D]">{o.code} - {o.title}</p>
          <p className="text-[11px] text-[#64748B]">{o.assignedUnitName}</p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement vs Target',
      accessor: (o) => Number(o.achievementPercent || 0),
      render: (o) => (
        <div className="min-w-[130px]">
          <ProgressBar value={Number(o.achievementPercent || 0)} label={`${Number(o.achievementPercent || 0).toFixed(1)}%`} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">
            Target {o.targetPercent}%{o.baselinePercent !== undefined ? ` / Baseline ${o.baselinePercent}%` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'gap',
      header: 'Gap to Target',
      accessor: (o) => Number((Number(o.targetPercent || 0) - Number(o.achievementPercent || 0)).toFixed(1)),
      align: 'right',
      render: (o) => {
        const gap = Number((Number(o.targetPercent || 0) - Number(o.achievementPercent || 0)).toFixed(1));
        return (
          <span className={`text-[11px] font-semibold ${gap <= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
            {gap <= 0 ? 'Target met' : `${gap} pts`}
          </span>
        );
      },
    },
    {
      key: 'linked',
      header: 'Linked KPIs / Plans',
      accessor: (o) => `${scope.kpis.filter((k) => k.objectiveId === o.id).length} ${scope.plans.filter((p) => p.objectiveId === o.id).length}`,
      render: (o) => (
        <span className="text-[11px] text-[#64748B]">
          {scope.kpis.filter((k) => k.objectiveId === o.id).length} KPI(s) / {scope.plans.filter((p) => p.objectiveId === o.id).length} plan(s)
        </span>
      ),
    },
    { key: 'deadline', header: 'Deadline', accessor: (o) => o.deadline || '', render: (o) => <span className="text-[11px]">{formatDate(o.deadline)}</span> },
    { key: 'status', header: 'Status', accessor: (o) => o.status, render: (o) => <StatusBadge status={o.status} /> },
    {
      key: 'actions',
      header: 'Drill Down',
      sortable: false,
      accessor: (o) => o.id,
      render: (o) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDrill({ type: 'objective', id: o.id }); }}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
        >
          <Eye className="h-3 w-3" /> Drill Down
        </button>
      ),
    },
  ];

  const kpiVarianceColumns: TableColumn<(typeof varianceRows)[number]>[] = [
    {
      key: 'kpi',
      header: 'KPI',
      accessor: (row) => `${row.kpi.code} ${row.kpi.title}`,
      render: (row) => (
        <div className="max-w-[280px]">
          <p className="font-bold text-[#12324D]">{row.kpi.code} - {row.kpi.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {objectiveLabel(row.kpi.objectiveId)} /{' '}
            {(row.kpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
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
    { key: 'status', header: 'Status', accessor: (row) => row.kpi.status, render: (row) => <StatusBadge status={row.kpi.status} /> },
    {
      key: 'actions',
      header: 'Drill Down',
      sortable: false,
      accessor: (row) => row.kpi.id,
      render: (row) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDrill({ type: 'kpi', id: row.kpi.id }); }}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
        >
          <Eye className="h-3 w-3" /> Drill Down
        </button>
      ),
    },
  ];

  const gapRows = kpiAchievementGap
    .filter((row) => row.gap > 0)
    .sort((a, b) => b.gap - a.gap);
  const gapColumns: TableColumn<(typeof kpiAchievementGap)[number]>[] = [
    {
      key: 'kpi',
      header: 'Underperforming KPI',
      accessor: (row) => `${row.kpi.code} ${row.kpi.title}`,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.kpi.code} - {row.kpi.title}</p>
          <p className="text-[11px] text-[#64748B]">{objectiveLabel(row.kpi.objectiveId)}</p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (row) => Number(row.kpi.achievementPercent || 0),
      render: (row) => <ProgressBar value={Number(row.kpi.achievementPercent || 0)} />,
    },
    {
      key: 'gap',
      header: 'Gap to 100%',
      accessor: (row) => row.gap,
      align: 'right',
      render: (row) => <span className="text-[11px] font-bold text-[#DC4652]">{row.gap} pts</span>,
    },
    {
      key: 'actual',
      header: 'Actual / Target',
      accessor: (row) => `${row.kpi.currentActual} ${row.kpi.annualTarget}`,
      align: 'right',
      render: (row) => (
        <span className="text-[11px] text-[#12324D]">
          {row.kpi.currentActual} / {row.kpi.annualTarget} {row.kpi.unitLabel}
        </span>
      ),
    },
    {
      key: 'latest',
      header: 'Last Measured',
      accessor: (row) => row.kpi.lastMeasuredAt || '',
      render: (row) => <span className="text-[11px]">{formatDate(row.kpi.lastMeasuredAt)}</span>,
    },
    { key: 'status', header: 'Status', accessor: (row) => row.kpi.status, render: (row) => <StatusBadge status={row.kpi.status} /> },
  ];

  const planColumns: TableColumn<ActionPlan>[] = [
    {
      key: 'plan',
      header: 'Action Plan',
      accessor: (p) => `${p.title} ${p.orgUnitName} ${p.reportingPeriod}`,
      render: (p) => (
        <div className="max-w-[300px]">
          <p className="font-bold text-[#12324D]">{p.title}</p>
          <p className="text-[11px] text-[#64748B]">{objectiveLabel(p.objectiveId)}</p>
          <p className="text-[10px] text-[#94A3B8]">{statusLabel(p.periodType)} / {p.reportingPeriod}</p>
        </div>
      ),
    },
    { key: 'completion', header: 'Implementation', accessor: (p) => Number(p.completionPercent || 0), render: (p) => <ProgressBar value={Number(p.completionPercent || 0)} /> },
    {
      key: 'activities',
      header: 'Activities',
      accessor: (p) => scope.activities.filter((a) => a.actionPlanId === p.id).length,
      align: 'right',
      render: (p) => {
        const list = filtered.activities.filter((a) => a.actionPlanId === p.id);
        const done = list.filter((a) => a.status === 'completed').length;
        return <span className="text-[11px] text-[#12324D]">{done} / {list.length || scope.activities.filter((a) => a.actionPlanId === p.id).length} completed</span>;
      },
    },
    { key: 'dates', header: 'Start / End', accessor: (p) => `${p.startDate} ${p.endDate}`, render: (p) => <span className="text-[11px] text-[#64748B]">{formatDate(p.startDate)} - {formatDate(p.endDate)}</span> },
    { key: 'status', header: 'Status', accessor: (p) => p.status, render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'actions',
      header: 'Drill Down',
      sortable: false,
      accessor: (p) => p.id,
      render: (p) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDrill({ type: 'plan', id: p.id }); }}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
        >
          <Eye className="h-3 w-3" /> Drill Down
        </button>
      ),
    },
  ];

  const activityColumns: TableColumn<PlanActivity>[] = [
    {
      key: 'activity',
      header: 'Activity',
      accessor: (a) => `${a.title} ${a.milestone} ${a.ownerName}`,
      render: (a) => (
        <div className="max-w-[300px]">
          <p className="font-bold text-[#12324D]">{a.title}</p>
          <p className="text-[11px] text-[#64748B]">{a.milestone || a.deliverable || 'No milestone recorded'}</p>
          <p className="text-[10px] text-[#94A3B8]">Owner: {a.ownerName}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Action Plan',
      accessor: (a) => scope.plans.find((p) => p.id === a.actionPlanId)?.title || '',
      render: (a) => <span className="text-[11px] text-[#12324D]">{scope.plans.find((p) => p.id === a.actionPlanId)?.title || '-'}</span>,
    },
    {
      key: 'progress',
      header: 'Progress',
      accessor: (a) => Number(a.progressPercent ?? (a.status === 'completed' ? 100 : 0)),
      render: (a) => <ProgressBar value={Number(a.progressPercent ?? (a.status === 'completed' ? 100 : 0))} />,
    },
    { key: 'due', header: 'Due Date', accessor: (a) => a.dueDate, render: (a) => <span className="text-[11px]">{formatDate(a.dueDate)}</span> },
    {
      key: 'status',
      header: 'Status',
      accessor: (a) => effectiveActivityStatus(a),
      render: (a) => <StatusBadge status={effectiveActivityStatus(a)} />,
    },
  ];

  const reportColumns: TableColumn<PerformanceReport>[] = [
    {
      key: 'report',
      header: 'Report',
      accessor: (r) => `${r.code} ${r.title} ${r.reportingPeriod}`,
      render: (r) => (
        <div className="max-w-[300px]">
          <p className="font-bold text-[#12324D]">{r.code} - {r.title}</p>
          <p className="text-[11px] text-[#64748B]">{statusLabel(r.reportType)} / {r.reportingPeriod} / v{r.version || 1}</p>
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
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'submitted',
      header: 'Submitted / Reviewed',
      accessor: (r) => `${r.submittedBy} ${r.submittedAt} ${r.reviewedBy || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.submittedBy}</p>
          <p className="text-[#64748B]">{formatDate(r.submittedAt)}</p>
          {r.reviewedBy && <p className="text-[#64748B]">Reviewed by {r.reviewedBy} / {formatDate(r.reviewedAt)}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Drill Down',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDrill({ type: 'report', id: r.id }); }}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
        >
          <Eye className="h-3 w-3" /> Drill Down
        </button>
      ),
    },
  ];

  const planFilters: TableFilterConfig<ActionPlan>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(filtered.plans.map((p) => p.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (p, v) => p.status === v,
    },
  ];

  const reportFilters: TableFilterConfig<PerformanceReport>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(filtered.reports.map((r) => r.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'type',
      label: 'Report Type',
      options: Array.from(new Set(filtered.reports.map((r) => r.reportType))).map((t) => ({ value: t, label: statusLabel(t) })),
      predicate: (r, v) => r.reportType === v,
    },
  ];

  const activityFilters: TableFilterConfig<PlanActivity>[] = [
    {
      key: 'status',
      label: 'Effective Status',
      options: Array.from(new Set(filtered.activities.map((a) => effectiveActivityStatus(a)))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (a, v) => effectiveActivityStatus(a) === v,
    },
  ];

  const heading =
    mode === 'comparison'
      ? 'Performance Analytics - Period Comparison'
      : mode === 'trends'
        ? 'Performance Analytics - Trends & History'
        : mode === 'variance'
          ? 'Performance Analytics - Variance & Gap Analysis'
          : 'Performance Analytics - Department Overview';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading}</h2>
          <p className="text-xs text-[#64748B]">
            Interactive analytics for {scope.root.name} only: KPI achievement, objective performance, period comparison,
            annual trends, target vs actual variance, action-plan implementation, activity completion, gap analysis and
            reporting completion with drill-down to the underlying records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportAnalytics}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Analytics CSV
          </button>
          <button
            type="button"
            onClick={exportSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Summary CSV
          </button>
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </button>
        </div>
      </div>

      {/* Filter Bar */}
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
            <span className="text-[11px] text-[#64748B]">Showing all records assigned to {scope.root.name}.</span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div>
            <label htmlFor="dept-an-year" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Academic Year</label>
            <select
              id="dept-an-year"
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
            <label htmlFor="dept-an-sp" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Strategic Period</label>
            <select
              id="dept-an-sp"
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
            <label htmlFor="dept-an-period" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Period</label>
            <select
              id="dept-an-period"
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
            <label htmlFor="dept-an-objective" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective</label>
            <select
              id="dept-an-objective"
              value={filters.objectiveId}
              onChange={(e) => setFilter('objectiveId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All objectives</option>
              {scope.objectives.map((o) => (
                <option key={o.id} value={o.id}>{o.code} - {o.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-an-kpi" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">KPI</label>
            <select
              id="dept-an-kpi"
              value={filters.kpiId}
              onChange={(e) => setFilter('kpiId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All KPIs</option>
              {scope.kpis.map((k) => (
                <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-an-status" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Status</label>
            <select
              id="dept-an-status"
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-[#12324D]"
            >
              <option value="all">All statuses</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>{statusLabel(s)}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Metric Tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <MetricTile label="KPI Achievement" value={`${avgKpiAchievement}%`} hint={`${filtered.kpis.length} KPI(s)`} tone="blue" />
        <MetricTile label="Objective Performance" value={`${avgObjectiveAchievement}%`} hint={`${filtered.objectives.length} objective(s)`} tone="purple" />
        <MetricTile label="Plan Implementation" value={`${avgPlanCompletion}%`} hint={`${filtered.plans.length} plan(s)`} tone="emerald" />
        <MetricTile label="Activity Completion" value={`${activityCompletionRate}%`} hint={`${completedActivities.length} of ${filtered.activities.length} completed`} tone="amber" />
        <MetricTile label="Reports in Filter" value={filtered.reports.length} hint={`${submittedReports.length} submitted / avg ${avgReportAchievement}%`} tone="blue" />
        <MetricTile
          label="Reporting Completion"
          value={`${reportingCompletion[0].completion}%`}
          hint={activeCycle ? `${activeCycle.name}: ${cycleCompliant ? 'submitted' : 'not submitted'}` : 'No open cycle'}
          tone={reportingCompletion[0].completion >= 80 ? 'emerald' : 'rose'}
        />
      </div>

      {filtered.activities.length > 0 && (overdueActivities.length > 0 || delayedActivities.length > 0) && (
        <InfoNote tone="warning">
          {overdueActivities.length} overdue and {delayedActivities.length} delayed activity(ies) are lowering activity
          completion. Open Action Plans &amp; Activities to review challenges and corrective actions.
        </InfoNote>
      )}

      {/* KPI Achievement + Target vs Actual */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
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
        <div className="lg:col-span-5">
          <ChartCard title="Target vs Actual (Achievement %)" subtitle="Annual target achievement compared with current actual achievement" unit="%">
            <ComparisonBarChart
              data={filtered.kpis.map((k) => ({
                name: k.code,
                target: 100,
                actual: Number(
                  k.annualTarget > 0
                    ? Math.min(200, Number(((Number(k.currentActual || 0) / k.annualTarget) * 100).toFixed(1)))
                    : Number(k.achievementPercent || 0)
                ),
              }))}
              xKey="name"
              bars={[
                { key: 'target', name: 'Target (100%)', color: '#E99A21' },
                { key: 'actual', name: 'Actual (% of target)', color: '#1166A5' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      {/* Objective performance + Quarterly comparison */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <ChartCard title="Objective Performance" subtitle="Filtered strategic objectives against approved targets" unit="%">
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
        <div className="lg:col-span-6">
          <ChartCard title="Quarterly / Period Comparison" subtitle="Report and KPI measurement achievement by reporting period" unit="%">
            <ComparisonBarChart
              data={reportPeriods.map((p) => ({
                name: p.period,
                report: p.reportAchievement,
                measurement: p.measurementAchievement,
                target: p.target,
              }))}
              xKey="name"
              bars={[
                { key: 'report', name: 'Report Achievement (%)', color: '#1166A5' },
                { key: 'measurement', name: 'KPI Measurement Achievement (%)', color: '#7C3AED' },
                { key: 'target', name: 'Benchmark (85%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      {/* Annual trends + reporting completion */}
      {mode !== 'comparison' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Annual & Period Trends" subtitle="Achievement trend across reporting periods with cumulative average and benchmark" unit="%">
              <TrendLineChart
                data={measurementPeriods}
                xKey="period"
                lines={[
                  { key: 'achievement', name: 'Period Achievement (%)', color: '#1166A5' },
                  { key: 'cumulative', name: 'Cumulative Average (%)', color: '#7C3AED' },
                  { key: 'benchmark', name: 'Institutional Benchmark (%)', color: '#E99A21' },
                ]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Reporting Completion" subtitle="Submission, approval and active-cycle compliance rates" unit="%">
              <ComparisonBarChart
                data={reportingCompletion}
                xKey="name"
                bars={[
                  { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                  { key: 'target', name: 'Target (%)', color: '#16A36A' },
                ]}
              />
            </ChartCard>
          </div>
        </div>
      )}

      {/* Annual academic-year comparison + reporting status pie */}
      {mode !== 'comparison' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Annual Performance Comparison" subtitle="Average report and KPI measurement achievement by academic year in scope" unit="%">
              <ComparisonBarChart
                data={annualTrends.map((row) => ({
                  name: row.year,
                  report: row.reportAchievement,
                  measurement: row.measurementAchievement,
                  target: row.target,
                }))}
                xKey="name"
                bars={[
                  { key: 'report', name: 'Report Achievement (%)', color: '#1166A5' },
                  { key: 'measurement', name: 'KPI Measurement Achievement (%)', color: '#7C3AED' },
                  { key: 'target', name: 'Benchmark (85%)', color: '#16A36A' },
                ]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Reporting Status Mix" subtitle="Status distribution of filtered reports">
              <DistributionPieChart data={reportingStatusDistribution} height={260} />
            </ChartCard>
          </div>
        </div>
      )}

      {/* Action plan implementation + activity completion */}
      {mode !== 'trends' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Action Plan Implementation" subtitle="Completion percentage by filtered action plan" unit="%">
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

      {mode !== 'trends' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Activity Completion" subtitle="Number of filtered activities by effective status" unit="count">
              <ComparisonBarChart
                data={activityCompletionChart}
                xKey="name"
                bars={[{ key: 'count', name: 'Activities', color: '#1166A5' }]}
              />
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Activity Status Mix" subtitle={`${inProgressActivities.length} in progress / ${overdueActivities.length} overdue`}>
              <DistributionPieChart data={activityStatusDistribution} height={260} />
            </ChartCard>
          </div>
        </div>
      )}

      {/* Objective performance table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <Target className="h-4 w-4 text-[#1166A5]" /> Objective Performance ({filtered.objectives.length})
          </h3>
          <span className="text-[11px] text-[#64748B]">Click a row or &quot;Drill Down&quot; to inspect the objective and its linked KPIs, plans and reports.</span>
        </div>
        {filtered.objectives.length === 0 ? (
          <EmptyState title="No objectives match the filters" description="Adjust or reset the filters to view strategic objective performance." />
        ) : (
          <DataTable
            data={[...filtered.objectives].sort((a, b) => b.achievementPercent - a.achievementPercent)}
            columns={objectiveColumns}
            rowKey={(o) => o.id}
            searchPlaceholder="Search objectives by code, title or status..."
            exportFilename="department-analytics-objectives"
            onRowClick={(o) => setDrill({ type: 'objective', id: o.id })}
          />
        )}
      </div>

      {/* KPI variance table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <BarChart3 className="h-4 w-4 text-[#1166A5]" /> KPI Variance Analysis ({varianceRows.length})
          </h3>
          <span className="text-[11px] text-[#64748B]">Direction-aware variance: favourable when actual meets or beats the approved target.</span>
        </div>
        {varianceRows.length === 0 ? (
          <EmptyState title="No KPIs match the filters" description="Adjust the objective, KPI or status filters to view variance." />
        ) : (
          <DataTable
            data={varianceRows}
            columns={kpiVarianceColumns}
            rowKey={(row) => row.kpi.id}
            searchPlaceholder="Search KPI variance by code, title or objective..."
            exportFilename="department-analytics-kpi-variance"
            onRowClick={(row) => setDrill({ type: 'kpi', id: row.kpi.id })}
          />
        )}
      </div>

      {/* Gap analysis */}
      {mode !== 'trends' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Gauge className="h-4 w-4 text-[#1166A5]" /> Gap Analysis ({gapRows.length} KPI(s) below 100%)
            </h3>
            <span className="text-[11px] text-[#64748B]">Largest achievement gaps first. Open a KPI to review its measurements and corrective actions.</span>
          </div>
          {gapRows.length === 0 ? (
            <EmptyState title="No performance gaps" description="All KPIs in the current filter are meeting or exceeding 100% achievement." />
          ) : (
            <DataTable
              data={gapRows}
              columns={gapColumns}
              rowKey={(row) => row.kpi.id}
              searchPlaceholder="Search gap analysis by KPI or objective..."
              exportFilename="department-analytics-gap-analysis"
              onRowClick={(row) => setDrill({ type: 'kpi', id: row.kpi.id })}
            />
          )}
        </div>
      )}

      {/* Action plan implementation table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <Activity className="h-4 w-4 text-[#1166A5]" /> Action Plan Implementation ({filtered.plans.length})
          </h3>
          <span className="text-[11px] text-[#64748B]">Completion percentages and activity delivery for plans in scope.</span>
        </div>
        {filtered.plans.length === 0 ? (
          <EmptyState title="No action plans match the filters" description="Adjust or reset the filters to view action-plan implementation." />
        ) : (
          <DataTable
            data={[...filtered.plans].sort((a, b) => b.completionPercent - a.completionPercent)}
            columns={planColumns}
            rowKey={(p) => p.id}
            filters={planFilters}
            searchPlaceholder="Search action plans by title, objective or period..."
            exportFilename="department-analytics-action-plans"
            onRowClick={(p) => setDrill({ type: 'plan', id: p.id })}
          />
        )}
      </div>

      {/* Activity completion table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <Activity className="h-4 w-4 text-[#1166A5]" /> Activity Completion Details ({filtered.activities.length})
          </h3>
          <span className="text-[11px] text-[#64748B]">Overdue status is calculated from due date and completion state.</span>
        </div>
        {filtered.activities.length === 0 ? (
          <EmptyState title="No activities match the filters" description="Adjust or reset the filters to view activity completion." />
        ) : (
          <DataTable
            data={filtered.activities}
            columns={activityColumns}
            rowKey={(a) => a.id}
            filters={activityFilters}
            searchPlaceholder="Search activities by title, milestone or owner..."
            exportFilename="department-analytics-activities"
            emptyTitle="No matching activities"
            emptyDescription="Try clearing your search."
          />
        )}
      </div>

      {/* Reporting history table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <FileSpreadsheet className="h-4 w-4 text-[#1166A5]" /> Reporting Performance ({filtered.reports.length} report records)
          </h3>
          <span className="text-[11px] text-[#64748B]">Historical and current reports matching the active filters.</span>
        </div>
        {filtered.reports.length === 0 ? (
          <EmptyState title="No report records match the filters" description="Adjust or reset the filters to view reporting performance." />
        ) : (
          <DataTable
            data={[...filtered.reports].sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))}
            columns={reportColumns}
            rowKey={(r) => r.id}
            filters={reportFilters}
            searchPlaceholder="Search reports by code, title, period or submitter..."
            exportFilename="department-analytics-reports"
            onRowClick={(r) => setDrill({ type: 'report', id: r.id })}
          />
        )}
      </div>

      {/* ---------------- Objective Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillObjective)}
        onClose={() => setDrill(null)}
        title={drillObjective ? `${drillObjective.code} - ${drillObjective.title}` : ''}
        subtitle={drillObjective ? `${drillObjective.assignedUnitName} / ${drillObjective.achievementPercent}% of ${drillObjective.targetPercent}% target` : undefined}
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
                <p className="mt-1"><span className="text-[#64748B]">Expected outcome: </span><strong>{drillObjective.expectedOutcome || '-'}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Linked KPIs: </span><strong>{scope.kpis.filter((k) => k.objectiveId === drillObjective.id).map((k) => k.code).join(', ') || 'None'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Linked action plans: </span><strong>{scope.plans.filter((p) => p.objectiveId === drillObjective.id).length}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Linked reports: </span><strong>{scope.reports.filter((r) => r.objectiveId === drillObjective.id).length}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Management comment: </span><strong>{drillObjective.managementComment || 'None'}</strong></p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDrill(null)} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Close</button>
              <button
                type="button"
                onClick={() => { setDrill(null); navigate('/department/objectives/details'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                Open Objective Details
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- KPI Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillKpi)}
        onClose={() => setDrill(null)}
        title={drillKpi ? `${drillKpi.code} - ${drillKpi.title}` : ''}
        subtitle={drillKpi ? `${drillKpi.orgUnitName} / ${(drillKpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}` : undefined}
        size="lg"
      >
        {drillKpi && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={drillKpi.status} />
              <span className="text-xs font-semibold text-[#1166A5]">{drillKpi.achievementPercent}% achievement</span>
            </div>
            <ProgressBar value={Number(drillKpi.achievementPercent || 0)} />
            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Objective: </span><strong>{objectiveLabel(drillKpi.objectiveId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Baseline: </span><strong>{drillKpi.baselineValue} {drillKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Annual target: </span><strong>{drillKpi.annualTarget} {drillKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Current actual: </span><strong>{drillKpi.currentActual} {drillKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Last measured: </span><strong>{formatDate(drillKpi.lastMeasuredAt)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Quarterly targets: </span><strong>Q1 {drillKpi.q1Target} / Q2 {drillKpi.q2Target} / Q3 {drillKpi.q3Target} / Q4 {drillKpi.q4Target}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Measurement unit: </span><strong>{drillKpi.unitLabel} ({drillKpi.unitType})</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Method: </span><strong>{drillKpi.measurementMethod || statusLabel(drillKpi.unitType)}</strong></p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">
                Measurements ({scope.measurements.filter((m) => m.kpiId === drillKpi.id).length})
              </p>
              {scope.measurements.filter((m) => m.kpiId === drillKpi.id).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#64748B]">No actual measurements recorded for this KPI yet.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {scope.measurements
                    .filter((m) => m.kpiId === drillKpi.id)
                    .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))
                    .map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2">
                        <span className="text-[#12324D]">
                          <strong>{m.periodLabel}</strong> - {m.recordedValue} / {m.targetValue} {drillKpi.unitLabel} ({m.achievementPercent}%)
                        </span>
                        <span className="flex items-center gap-2">
                          {m.supersedesId && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-[#1166A5]">Correction</span>}
                          <StatusBadge status={m.verificationStatus || 'pending'} />
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDrill(null)} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Close</button>
              <button
                type="button"
                onClick={() => { setDrill(null); navigate('/department/kpis/history'); }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                KPI History
              </button>
              <button
                type="button"
                onClick={() => { setDrill(null); navigate('/department/kpis/actuals'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                Open Actual Measurements
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Plan Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillPlan)}
        onClose={() => setDrill(null)}
        title={drillPlan ? drillPlan.title : ''}
        subtitle={drillPlan ? `${objectiveLabel(drillPlan.objectiveId)} / ${drillPlan.reportingPeriod}` : undefined}
        size="lg"
      >
        {drillPlan && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Completion" value={`${drillPlan.completionPercent}%`} tone="blue" />
              <MetricTile label="Status" value={statusLabel(drillPlan.status)} tone="emerald" />
              <MetricTile label="Activities" value={scope.activities.filter((a) => a.actionPlanId === drillPlan.id).length} tone="purple" />
              <MetricTile label="Budget (ETB)" value={Number(drillPlan.budgetAllocatedEtb || 0).toLocaleString()} tone="amber" />
            </div>
            <ProgressBar value={Number(drillPlan.completionPercent || 0)} />
            <p className="text-[11px] text-[#64748B]">
              Implementation period: {formatDate(drillPlan.startDate)} to {formatDate(drillPlan.endDate)}
            </p>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">
                Activities ({scope.activities.filter((a) => a.actionPlanId === drillPlan.id).length})
              </p>
              <ul className="mt-2 space-y-1.5 text-[11px]">
                {scope.activities
                  .filter((a) => a.actionPlanId === drillPlan.id)
                  .map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2">
                      <span className="text-[#12324D]">
                        <strong>{a.title}</strong> / Due {formatDate(a.dueDate)} / {a.ownerName}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-[#1166A5]">{a.progressPercent ?? (a.status === 'completed' ? 100 : 0)}%</span>
                        <StatusBadge status={effectiveActivityStatus(a)} />
                      </span>
                    </li>
                  ))}
                {scope.activities.filter((a) => a.actionPlanId === drillPlan.id).length === 0 && (
                  <li className="text-[#64748B]">No activities registered under this plan.</li>
                )}
              </ul>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDrill(null)} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Close</button>
              <button
                type="button"
                onClick={() => { setDrill(null); navigate('/department/action-plans'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                Open Action Plan
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Report Drill-Down Modal ---------------- */}
      <Modal
        open={Boolean(drillReport)}
        onClose={() => setDrill(null)}
        title={drillReport ? `${drillReport.code} - ${drillReport.title}` : ''}
        subtitle={drillReport ? `${statusLabel(drillReport.reportType)} / ${drillReport.reportingPeriod} / v${drillReport.version || 1}` : undefined}
        size="lg"
      >
        {drillReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <StatusBadge status={drillReport.status} />
                {drillReport.finalized && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A36A]">Finalised</span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#1166A5]">{Number(drillReport.achievementPercent || 0).toFixed(2)}% achievement</span>
            </div>
            <ProgressBar value={Number(drillReport.achievementPercent || 0)} />
            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Objective: </span><strong>{objectiveLabel(drillReport.objectiveId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">KPI: </span><strong>{kpiLabel(drillReport.kpiId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Actual / Target: </span><strong>{drillReport.actualAchievement} / {drillReport.plannedTarget}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Performance status: </span><strong>{drillReport.performanceStatus ? statusLabel(drillReport.performanceStatus) : '-'}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Reporting officer: </span><strong>{drillReport.reportingOfficer || drillReport.submittedBy}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting date: </span><strong>{formatDate(drillReport.reportingDate || drillReport.submittedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Submitted: </span><strong>{drillReport.status === 'draft' ? 'Not yet submitted' : formatDate(drillReport.submittedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reviewed by: </span><strong>{drillReport.reviewedBy || 'Pending review'}</strong>{drillReport.reviewedAt ? ` / ${formatDate(drillReport.reviewedAt)}` : ''}</p>
              </div>
            </div>
            {drillReport.reviewerComment && (
              <InfoNote tone="warning">Reviewer comment: &quot;{drillReport.reviewerComment}&quot;</InfoNote>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDrill(null)} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Close</button>
              <button
                type="button"
                onClick={() => { setDrill(null); navigate('/department/reports/drafts'); }}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                Open Performance Reporting
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
