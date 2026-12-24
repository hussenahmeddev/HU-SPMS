import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderCheck,
  Gauge,
  RotateCcw,
  Target,
  TrendingDown,
  TrendingUp,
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
import { DashboardFilterBar, DashboardFilters } from '@/pages/dashboards/DashboardFilterBar';
import {
  average,
  computeDeptMetrics,
  effectiveActivityStatus,
  findActiveReportingCycle,
  formatDate,
  progressTone,
  reportMatchesCycle,
  useDeanScope,
} from '@/pages/modules/dean/DeanShared';
import type { OrgUnit, PerformanceReport } from '@/types/domain';
import { exportToCsv } from '@/utils/export';

const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = {
  academicYear: 'all',
  periodType: 'all',
  orgUnitId: 'all',
};

const yearToken = (label: string): string => label.trim().split(/\s+/)[0] || label;
const matchesYear = (text: string | undefined, label: string): boolean => {
  if (label === 'all') return true;
  const token = yearToken(label);
  const hay = String(text || '').toLowerCase();
  return hay.includes(token.toLowerCase()) || hay.includes(token.split('/')[0]);
};
const daysUntil = (date: string): number => {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(`${today}T00:00:00Z`).getTime();
  const end = new Date(`${date}T00:00:00Z`).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86400000);
};

export const DeanDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDeanScope();
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_DASHBOARD_FILTERS);

  const view = useMemo(() => {
    if (!store || !scope || !user) return null;

    // Authoritative scope: own unit + all descendants, further narrowed by the dashboard unit filter.
    const childrenByParent = new Map<string, string[]>();
    store.orgUnits.forEach((unit) => {
      if (!unit.parentId) return;
      childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
    });
    const activeIds = new Set<string>();
    if (filters.orgUnitId !== 'all') {
      const queue = [filters.orgUnitId];
      while (queue.length) {
        const current = queue.pop() as string;
        if (!scope.ids.has(current) || activeIds.has(current)) continue;
        activeIds.add(current);
        for (const child of childrenByParent.get(current) || []) queue.push(child);
      }
    } else {
      scope.ids.forEach((id) => activeIds.add(id));
    }
    const inScope = (unitId: string) => activeIds.has(unitId);

    const periodOk = (periodType: string | undefined) =>
      filters.periodType === 'all' || periodType === filters.periodType;

    const scopedDepartments = scope.reportingUnits.filter((unit) => inScope(unit.id));
    const scopedReportsAll = scope.reports.filter(
      (r) =>
        inScope(r.orgUnitId) &&
        (filters.academicYear === 'all' || r.academicYear === filters.academicYear) &&
        periodOk(r.reportType)
    );
    const scopedPlansAll = scope.plans.filter((p) => {
      if (!inScope(p.orgUnitId)) return false;
      if (!periodOk(p.periodType)) return false;
      if (filters.academicYear !== 'all' && !matchesYear(p.reportingPeriod, filters.academicYear)) return false;
      return true;
    });
    const planById = new Map(scopedPlansAll.map((p) => [p.id, p]));
    const scopedActivitiesAll = scope.activities.filter((a) => {
      if (!inScope(a.orgUnitId)) return false;
      const parent = scope.plans.find((p) => p.id === a.actionPlanId);
      if (filters.periodType !== 'all' && parent && parent.periodType !== filters.periodType) return false;
      if (filters.academicYear !== 'all') {
        if (parent && !matchesYear(parent.reportingPeriod, filters.academicYear)) return false;
        if (!parent && !matchesYear(a.dueDate, filters.academicYear)) return false;
      }
      return true;
    });
    const scopedKpisAll = scope.kpis.filter((k) => inScope(k.orgUnitId));
    const scopedObjectivesAll = scope.objectives.filter((o) => {
      if (!inScope(o.assignedUnitId)) return false;
      if (filters.academicYear !== 'all') {
        const plan = store.strategicPlans.find((p) => p.id === o.planId);
        const year = Number(String(store.academicYears.find((a) => a.label === filters.academicYear)?.startDate || '').slice(0, 4));
        if (plan && year && (year < plan.startYear || year > plan.endYear)) return false;
      }
      return true;
    });
    const scopedEvidenceAll = scope.evidence.filter((e) => inScope(e.orgUnitId));
    const scopedCycles = store.reportingCycles.filter(
      (c) => c.periodType !== 'strategic' && periodOk(c.periodType)
    );

    const activeCycle = findActiveReportingCycle(store) || scopedCycles.find((c) => c.status === 'open') || null;

    const deptRows = scopedDepartments.map((unit) => {
      const allMetrics = computeDeptMetrics(unit, store);
      const kpis = scopedKpisAll.filter((k) => k.orgUnitId === unit.id);
      const reports = scopedReportsAll.filter((r) => r.orgUnitId === unit.id);
      const plans = scopedPlansAll.filter((p) => p.orgUnitId === unit.id);
      const activities = scopedActivitiesAll.filter((a) => a.orgUnitId === unit.id);
      const kpiAvg = average(kpis.map((k) => Number(k.achievementPercent || 0)));
      const reportAvg = average(
        reports.filter((r) => r.status !== 'draft').map((r) => Number(r.achievementPercent || 0))
      );
      const planAvg = average(plans.map((p) => Number(p.completionPercent || 0)));
      const performance = kpiAvg || reportAvg || planAvg || unit.performanceScore || 0;
      const overdue = activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
      const cycleReports = activeCycle
        ? reports.filter((r) => reportMatchesCycle(r, activeCycle.name))
        : [];
      const cycleCompliant = activeCycle
        ? cycleReports.some((r) => ['submitted', 'under_review', 'approved'].includes(r.status))
        : true;
      return {
        unit,
        kpis,
        reports,
        plans,
        activities,
        kpiAvg,
        reportAvg,
        planAvg,
        performance,
        overdue,
        pendingReview: reports.filter((r) => r.status === 'submitted' || r.status === 'under_review'),
        returned: reports.filter((r) => r.status === 'returned'),
        approved: reports.filter((r) => r.status === 'approved'),
        cycleReports,
        cycleCompliant,
        allMetrics,
      };
    });

    const assignedObjectives = scopedObjectivesAll;
    const activePlans = scopedPlansAll.filter((p) => p.status === 'active');
    const totalDepartments = scopedDepartments.length;
    const deptKpiAchievement = average(scopedKpisAll.map((k) => Number(k.achievementPercent || 0)));
    const submittedReports = scopedReportsAll.filter((r) => r.status !== 'draft');
    const pendingReview = scopedReportsAll.filter((r) => r.status === 'submitted' || r.status === 'under_review');
    const returnedReports = scopedReportsAll.filter((r) => r.status === 'returned');
    const approvedReports = scopedReportsAll.filter((r) => r.status === 'approved');
    const draftReports = scopedReportsAll.filter((r) => r.status === 'draft');
    const overdueActivities = scopedActivitiesAll.filter((a) => effectiveActivityStatus(a) === 'overdue');
    const overallUnitPerformance = deptRows.length
      ? average(deptRows.map((row) => row.performance))
      : Number(scope.root?.performanceScore || 0);

    const UNDERPERFORMING_THRESHOLD = 85;
    const underperformingDepts = deptRows
      .filter((row) => row.performance < UNDERPERFORMING_THRESHOLD)
      .sort((a, b) => a.performance - b.performance);
    const criticalKpis = scopedKpisAll
      .filter((k) => Number(k.achievementPercent || 0) < 60)
      .sort((a, b) => Number(a.achievementPercent || 0) - Number(b.achievementPercent || 0));
    const warningKpis = scopedKpisAll.filter(
      (k) => Number(k.achievementPercent || 0) >= 60 && Number(k.achievementPercent || 0) < 80
    );

    // Pending submissions: departments without a valid submission for the active cycle.
    const pendingSubmissions = activeCycle
      ? deptRows
          .filter((row) => !row.cycleCompliant)
          .map((row) => ({
            unit: row.unit,
            draftCount: row.reports.filter((r) => r.status === 'draft').length,
            returnedCount: row.returned.length,
            cycleName: activeCycle.name,
            deadline: activeCycle.submissionDeadline,
          }))
      : [];

    const upcomingDeadlines = [...scopedCycles]
      .filter((c) => c.status !== 'closed')
      .sort((a, b) => a.submissionDeadline.localeCompare(b.submissionDeadline))
      .map((cycle) => {
        const expected = deptRows.length || 1;
        const cycleReports = scopedReportsAll.filter((r) => reportMatchesCycle(r, cycle.name));
        const submittedUnits = new Set(
          cycleReports
            .filter((r) => ['submitted', 'under_review', 'approved'].includes(r.status))
            .map((r) => r.orgUnitId)
        ).size;
        return {
          cycle,
          submittedUnits,
          expected,
          completion: Math.min(100, Math.round((submittedUnits / expected) * 100)),
          countdownDays: daysUntil(cycle.submissionDeadline),
        };
      });

    const departmentPerformanceChart = deptRows.map((row) => ({
      name: row.unit.code.replace('DEP-', ''),
      performance: row.performance,
      target: 85,
    }));
    const kpiByDeptChart = deptRows.map((row) => ({
      name: row.unit.code.replace('DEP-', ''),
      achievement: row.kpiAvg,
      target: 100,
    }));
    const quarterlyPerformanceData = Array.from(new Set(scopedReportsAll.map((r) => r.reportingPeriod)))
      .sort()
      .map((period) => {
        const items = scopedReportsAll.filter((r) => r.reportingPeriod === period);
        const submitted = items.filter((r) => r.status !== 'draft');
        return {
          period: period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
          achievement: average(submitted.map((r) => Number(r.achievementPercent || 0))),
          target: 85,
        };
      });
    const actionPlanCompletionChart = scopedPlansAll.map((plan) => ({
      name: `${plan.orgUnitName.replace('Department of ', '').slice(0, 12)} · ${plan.periodType}`,
      completion: Number(plan.completionPercent || 0),
      target: 100,
    }));
    const reportingCompletionChart = scopedCycles.map((cycle) => {
      const cycleReports = scopedReportsAll.filter((r) => reportMatchesCycle(r, cycle.name));
      const submittedUnits = new Set(
        cycleReports
          .filter((r) => ['submitted', 'under_review', 'approved'].includes(r.status))
          .map((r) => r.orgUnitId)
      ).size;
      const expected = deptRows.length || 1;
      return {
        name: cycle.name.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
        completion: Math.min(100, Math.round((submittedUnits / expected) * 100)),
        target: 100,
      };
    });

    const reportStatusData = [
      { name: 'Draft', value: draftReports.length },
      { name: 'Pending Review', value: pendingReview.length },
      { name: 'Returned', value: returnedReports.length },
      { name: 'Approved', value: approvedReports.length },
    ].filter((d) => d.value > 0);

    // Recent activity feed: scoped audit entries plus report submission/review events.
    const scopedEntityIds = new Set<string>([
      ...scopedReportsAll.map((r) => r.id),
      ...scopedActivitiesAll.map((a) => a.id),
      ...scopedObjectivesAll.map((o) => o.id),
      ...scopedKpisAll.map((k) => k.id),
      ...scopedEvidenceAll.map((e) => e.id),
      ...scopedPlansAll.map((p) => p.id),
    ]);
    const auditEvents = store.auditTrail
      .filter((entry) => scopedEntityIds.has(entry.entityId))
      .map((entry) => ({
        id: entry.id,
        timestamp: entry.timestamp,
        title: entry.action.replace(/_/g, ' '),
        detail: entry.summary,
        actor: entry.actorName,
        tone: entry.severity === 'warning' ? ('amber' as const) : entry.severity === 'security' ? ('rose' as const) : ('blue' as const),
      }));
    const reportEvents = scopedReportsAll
      .filter((r) => r.status !== 'draft')
      .map((r) => ({
        id: `rep-${r.id}`,
        timestamp: r.reviewedAt || r.submittedAt,
        title: r.status === 'approved' ? 'Report Approved' : r.status === 'returned' ? 'Report Returned' : 'Report Submitted',
        detail: `${r.code} · ${r.title} (${r.orgUnitName}, ${r.reportingPeriod})`,
        actor: r.reviewedBy || r.submittedBy,
        tone: r.status === 'approved' ? ('emerald' as const) : r.status === 'returned' ? ('rose' as const) : ('blue' as const),
      }));
    const recentActivities = [...auditEvents, ...reportEvents]
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
      .slice(0, 6);

    // Organizational performance alerts generated from real data conditions.
    const alerts: Array<{
      id: string;
      severity: 'critical' | 'high' | 'medium';
      title: string;
      detail: string;
      route: string;
    }> = [];
    criticalKpis.slice(0, 3).forEach((kpi) => {
      alerts.push({
        id: `alert-kpi-${kpi.id}`,
        severity: 'critical',
        title: `${kpi.code} critical deviation (${kpi.achievementPercent}%)`,
        detail: `${kpi.title} in ${kpi.orgUnitName} is below the 60% critical threshold.`,
        route: '/dean/kpis/actuals',
      });
    });
    underperformingDepts.slice(0, 3).forEach((row) => {
      alerts.push({
        id: `alert-dept-${row.unit.id}`,
        severity: 'high',
        title: `${row.unit.name} underperforming (${row.performance.toFixed(1)}%)`,
        detail: `Below the ${UNDERPERFORMING_THRESHOLD}% institutional benchmark across KPI, plan and reporting results.`,
        route: '/dean/departments/performance',
      });
    });
    if (overdueActivities.length > 0) {
      alerts.push({
        id: 'alert-overdue',
        severity: 'high',
        title: `${overdueActivities.length} overdue department activit${overdueActivities.length === 1 ? 'y' : 'ies'}`,
        detail: `${overdueActivities[0].title} (${overdueActivities[0].orgUnitName}) is past its due date.`,
        route: '/dean/action-plans/activities',
      });
    }
    if (pendingReview.length > 0) {
      alerts.push({
        id: 'alert-pending-reviews',
        severity: 'medium',
        title: `${pendingReview.length} report(s) awaiting review`,
        detail: `${pendingReview.map((r) => r.code).slice(0, 3).join(', ')}${pendingReview.length > 3 ? '…' : ''}`,
        route: '/dean/reports/pending',
      });
    }
    if (pendingSubmissions.length > 0 && activeCycle) {
      alerts.push({
        id: 'alert-pending-submissions',
        severity: 'medium',
        title: `${pendingSubmissions.length} department(s) pending ${activeCycle.name} submission`,
        detail: pendingSubmissions.map((p) => p.unit.name.replace('Department of ', '')).join(', '),
        route: '/dean/reports/submissions',
      });
    }
    if (returnedReports.length > 0) {
      alerts.push({
        id: 'alert-returned',
        severity: 'medium',
        title: `${returnedReports.length} returned report(s) awaiting correction`,
        detail: returnedReports.map((r) => `${r.code} (${r.orgUnitName})`).join(', '),
        route: '/dean/reports/returned',
      });
    }
    if (alerts.length === 0) {
      alerts.push({
        id: 'alert-ok',
        severity: 'medium',
        title: 'No active organizational performance alerts',
        detail: 'All KPIs, activities, reports and submissions are within acceptable thresholds for this scope.',
        route: '/dean/analytics',
      });
    }

    return {
      activeCycle,
      scopedDepartments,
      deptRows,
      assignedObjectives,
      activePlans,
      totalDepartments,
      deptKpiAchievement,
      submittedReports,
      pendingReview,
      returnedReports,
      approvedReports,
      draftReports,
      overdueActivities,
      overallUnitPerformance,
      underperformingDepts,
      criticalKpis,
      warningKpis,
      pendingSubmissions,
      upcomingDeadlines,
      departmentPerformanceChart,
      kpiByDeptChart,
      quarterlyPerformanceData,
      actionPlanCompletionChart,
      reportingCompletionChart,
      reportStatusData,
      recentActivities,
      alerts,
      scopedKpisAll,
      scopedReportsAll,
      scopedPlansAll,
      scopedActivitiesAll,
      scopedEvidenceAll,
      scopedObjectivesAll,
      UNDERPERFORMING_THRESHOLD,
    };
  }, [filters, scope, store, user]);

  if (isLoading) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load college/directorate dashboard." onRetry={() => refetch()} />;
  if (!store || !scope || !view) return <DashboardSkeleton />;
  if (!scope.root) {
    return (
      <ErrorState
        message="Your account is not yet assigned to an organizational unit. Contact the system administrator to assign your college or directorate."
        onRetry={() => refetch()}
      />
    );
  }

  const exportDashboard = () => {
    const rows = view.deptRows.map((row) => ({
      Department: row.unit.name,
      Code: row.unit.code,
      Head: row.unit.headName,
      'Performance (%)': row.performance,
      'KPI Achievement (%)': row.kpiAvg,
      'Action Plan Completion (%)': row.planAvg,
      'Reports Submitted': row.reports.filter((r) => r.status !== 'draft').length,
      'Pending Reviews': row.pendingReview.length,
      'Returned Reports': row.returned.length,
      'Overdue Activities': row.overdue.length,
      'Active Cycle Compliant': view.activeCycle ? (row.cycleCompliant ? 'Yes' : 'No') : 'N/A',
    }));
    if (rows.length === 0) {
      exportToCsv('dean-dashboard-summary', [
        {
          Unit: scope.root?.name || '',
          'Assigned Objectives': view.assignedObjectives.length,
          'Active Action Plans': view.activePlans.length,
          'Overall Performance (%)': view.overallUnitPerformance,
          'Reports Submitted': view.submittedReports.length,
        },
      ]);
    } else {
      exportToCsv('dean-dashboard-departments', rows);
    }
    notify({ type: 'success', title: 'Dashboard Exported', message: 'Dashboard metrics exported as CSV.' });
  };

  const tiles: Array<{
    label: string;
    value: string | number;
    hint: string;
    route: string;
    tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple';
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { label: 'Assigned Objectives', value: view.assignedObjectives.length, hint: 'Aligned to the strategic plan', route: '/dean/objectives', tone: 'blue', icon: Target },
    { label: 'Active Action Plans', value: view.activePlans.length, hint: `${view.scopedPlansAll.length} plan(s) in scope`, route: '/dean/action-plans', tone: 'blue', icon: ClipboardList },
    { label: 'Total Departments', value: view.totalDepartments, hint: 'Authorised subordinate units', route: '/dean/departments', tone: 'purple', icon: Building2 },
    { label: 'Department KPI Achievement', value: `${view.deptKpiAchievement}%`, hint: `${view.scopedKpisAll.length} KPI(s) monitored`, route: '/dean/kpis', tone: 'emerald', icon: Gauge },
    { label: 'Reports Submitted', value: view.submittedReports.length, hint: `${view.approvedReports.length} approved · ${view.draftReports.length} draft(s)`, route: '/dean/reports/submissions', tone: 'blue', icon: FileText },
    { label: 'Pending Reviews', value: view.pendingReview.length, hint: 'Awaiting validation & decision', route: '/dean/reports/pending', tone: 'amber', icon: ClipboardCheck },
    { label: 'Returned Reports', value: view.returnedReports.length, hint: 'Sent back for correction', route: '/dean/reports/returned', tone: 'amber', icon: RotateCcw },
    { label: 'Overdue Activities', value: view.overdueActivities.length, hint: 'Past due and incomplete', route: '/dean/action-plans/activities', tone: view.overdueActivities.length ? 'rose' : 'emerald', icon: AlertTriangle },
    { label: 'Overall Unit Performance', value: `${view.overallUnitPerformance.toFixed(1)}%`, hint: `${scope.root.code} · ${underperformingLabel(view.UNDERPERFORMING_THRESHOLD)}% benchmark`, route: '/dean/analytics', tone: view.overallUnitPerformance >= 85 ? 'emerald' : view.overallUnitPerformance >= 70 ? 'amber' : 'rose', icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <DashboardFilterBar
            filters={filters}
            onChange={setFilters}
            orgUnits={scope.units.filter((u) => u.id !== scope.rootId)}
          />
        </div>
        <button
          type="button"
          onClick={exportDashboard}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] shadow-card hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#1166A5]" /> Export Dashboard CSV
        </button>
      </div>

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName || 'College Dean'}`}
        subtitle={`${scope.root.name} · Department Coordination, Report Review & Unit Performance`}
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'ASSIGNED OBJECTIVES', value: view.assignedObjectives.length, delta: 'Aligned to HU strategic plan', icon: Target },
          { label: 'TOTAL DEPARTMENTS', value: view.totalDepartments, delta: 'Authorised subordinate units', icon: Building2 },
          { label: 'OVERALL UNIT PERFORMANCE', value: `${view.overallUnitPerformance.toFixed(1)}%`, delta: `${view.underperformingDepts.length} below benchmark`, icon: TrendingUp },
          { label: 'PENDING REVIEWS', value: view.pendingReview.length, delta: `${view.returnedReports.length} returned for correction`, icon: ClipboardCheck },
        ]}
      />

      {/* 9 required real metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          const toneRing: Record<string, string> = {
            blue: 'border-slate-200 bg-white',
            emerald: 'border-emerald-200 bg-emerald-50/50',
            amber: 'border-amber-200 bg-amber-50/50',
            rose: 'border-rose-200 bg-rose-50/50',
            purple: 'border-purple-200 bg-purple-50/50',
          };
          const toneText: Record<string, string> = {
            blue: 'text-[#1166A5]',
            emerald: 'text-[#16A36A]',
            amber: 'text-amber-700',
            rose: 'text-[#DC4652]',
            purple: 'text-purple-700',
          };
          return (
            <button
              key={tile.label}
              type="button"
              onClick={() => navigate(tile.route)}
              className={`group rounded-2xl border p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lg ${toneRing[tile.tone]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{tile.label}</p>
                  <p className="mt-1 text-2xl font-bold text-[#12324D]">{tile.value}</p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">{tile.hint}</p>
                </div>
                <span className={`rounded-xl bg-white/80 p-2 ${toneText[tile.tone]}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-[#64748B] group-hover:text-[#1166A5]">
                Open drill-down <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Department Performance"
            subtitle="Overall performance vs 85% institutional benchmark by department"
            unit="%"
          >
            <ComparisonBarChart
              data={view.departmentPerformanceChart}
              xKey="name"
              bars={[
                { key: 'performance', name: 'Performance (%)', color: '#1166A5' },
                { key: 'target', name: 'Benchmark (85%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <ChartCard
            title="KPI Achievement by Department"
            subtitle="Average KPI achievement across each department"
            unit="%"
          >
            <ComparisonBarChart
              data={view.kpiByDeptChart}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'KPI Achievement (%)', color: '#7C3AED' },
                { key: 'target', name: 'Target (100%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <ChartCard title="Quarterly Performance" subtitle="Average report achievement across reporting periods" unit="%">
            <TrendLineChart
              data={view.quarterlyPerformanceData}
              xKey="period"
              lines={[
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                { key: 'target', name: 'Benchmark (85%)', color: '#E99A21' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-6">
          <ChartCard title="Action Plan Completion" subtitle="Completion percentage for action plans in scope" unit="%">
            <ComparisonBarChart
              data={view.actionPlanCompletionChart}
              xKey="name"
              bars={[
                { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Reporting Completion"
            subtitle={`Department submission rate per reporting cycle toward ${view.totalDepartments || 1} departments`}
            unit="%"
          >
            <ComparisonBarChart
              data={view.reportingCompletionChart}
              xKey="name"
              bars={[
                { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (100%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <ChartCard title="Report Status Mix" subtitle="Review workflow status of reports in the selected scope">
            <DistributionPieChart data={view.reportStatusData} height={240} />
          </ChartCard>
        </div>
      </div>

      {/* Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Upcoming deadlines */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                    <CalendarClock className="h-4 w-4 text-[#1166A5]" /> Upcoming Deadlines
                  </h3>
                  <p className="text-[11px] text-[#64748B]">Open and upcoming reporting cycle submission deadlines</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dean/reports/submissions')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5] hover:underline"
                >
                  Reports <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              {view.upcomingDeadlines.length === 0 ? (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                  No open or upcoming reporting cycles for the current period filter.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {view.upcomingDeadlines.map((row) => (
                    <li key={row.cycle.id} className="rounded-xl border border-slate-200 p-3 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#12324D]">{row.cycle.name}</span>
                        <StatusBadge status={row.cycle.status} />
                      </div>
                      <p className="mt-1 text-[#64748B]">
                        Deadline {formatDate(row.cycle.submissionDeadline)} ·{' '}
                        <span className={row.countdownDays < 0 ? 'font-semibold text-[#DC4652]' : row.countdownDays <= 14 ? 'font-semibold text-amber-700' : 'font-semibold text-[#12324D]'}>
                          {row.countdownDays < 0
                            ? `${Math.abs(row.countdownDays)} day(s) overdue`
                            : row.countdownDays === 0
                              ? 'Due today'
                              : `${row.countdownDays} day(s) remaining`}
                        </span>
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${progressTone(row.completion)}`} style={{ width: `${row.completion}%` }} />
                        </div>
                        <span className="text-[10px] font-semibold text-[#12324D]">
                          {row.submittedUnits}/{row.expected} depts ({row.completion}%)
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Underperforming departments */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                    <TrendingDown className="h-4 w-4 text-[#DC4652]" /> Underperforming Departments
                  </h3>
                  <p className="text-[11px] text-[#64748B]">Below the {view.UNDERPERFORMING_THRESHOLD}% institutional benchmark</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dean/departments/performance')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5] hover:underline"
                >
                  Compare <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              {view.underperformingDepts.length === 0 ? (
                <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                  All departments are performing at or above the {view.UNDERPERFORMING_THRESHOLD}% benchmark.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {view.underperformingDepts.map((row) => (
                    <li key={row.unit.id}>
                      <button
                        type="button"
                        onClick={() => navigate('/dean/departments/details')}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/40 p-2.5 text-left text-[11px] hover:bg-rose-50"
                      >
                        <span>
                          <span className="block font-bold text-[#12324D]">{row.unit.name}</span>
                          <span className="text-[#64748B]">
                            KPI {row.kpiAvg.toFixed(1)}% · Plan {row.planAvg.toFixed(1)}% ·{' '}
                            {row.overdue.length} overdue · {row.pendingReview.length} pending review
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-bold text-[#DC4652]">{row.performance.toFixed(1)}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Critical KPI deviations */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                    <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Critical KPI Deviations
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Below the 60% critical threshold · {view.warningKpis.length} warning KPI(s) at 60–79%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dean/kpis/actuals')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5] hover:underline"
                >
                  Monitor <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              {view.criticalKpis.length === 0 ? (
                <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                  No KPI is currently below the 60% critical threshold.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {view.criticalKpis.map((kpi) => (
                    <li key={kpi.id}>
                      <button
                        type="button"
                        onClick={() => navigate('/dean/kpis')}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/40 p-2.5 text-left text-[11px] hover:bg-rose-50"
                      >
                        <span>
                          <span className="block font-bold text-[#12324D]">{kpi.code} · {kpi.title}</span>
                          <span className="text-[#64748B]">
                            {kpi.orgUnitName} · actual {kpi.currentActual} / target {kpi.annualTarget} {kpi.unitLabel}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-bold text-[#DC4652]">{Number(kpi.achievementPercent || 0).toFixed(1)}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Overdue department activities */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                    <Clock className="h-4 w-4 text-[#DC4652]" /> Overdue Department Activities
                  </h3>
                  <p className="text-[11px] text-[#64748B]">Incomplete activities past their due date</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/dean/action-plans/activities')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5] hover:underline"
                >
                  Follow up <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              {view.overdueActivities.length === 0 ? (
                <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800">
                  <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                  No overdue department activities in this scope.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {view.overdueActivities.map((activity) => (
                    <li key={activity.id}>
                      <button
                        type="button"
                        onClick={() => navigate('/dean/action-plans/activities')}
                        className="flex w-full items-start justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/40 p-2.5 text-left text-[11px] hover:bg-amber-50"
                      >
                        <span>
                          <span className="block font-bold text-[#12324D]">{activity.title}</span>
                          <span className="text-[#64748B]">
                            {activity.orgUnitName} · Owner {activity.ownerName} · Due {formatDate(activity.dueDate)} ·{' '}
                            {activity.progressPercent ?? 0}% complete
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-[#DC4652]">OVERDUE</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Pending submissions */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <FileCheck2 className="h-4 w-4 text-[#1166A5]" /> Pending Submissions
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  {view.activeCycle
                    ? `Departments without a valid submission for ${view.activeCycle.name} (deadline ${formatDate(view.activeCycle.submissionDeadline)})`
                    : 'No open reporting cycle is currently configured.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/dean/departments/reporting')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5] hover:underline"
              >
                Compliance view <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {view.pendingSubmissions.length === 0 ? (
              <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-800">
                <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                {view.activeCycle
                  ? 'All departments in scope have submitted a valid report for the active cycle.'
                  : 'No pending submissions to track.'}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {view.pendingSubmissions.map((row) => (
                  <div key={row.unit.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/40 p-2.5 text-[11px]">
                    <div>
                      <p className="font-bold text-[#12324D]">{row.unit.name}</p>
                      <p className="text-[#64748B]">
                        Head: {row.unit.headName || 'Not assigned'} · {row.draftCount} draft(s) · {row.returnedCount} returned
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-[#DC4652]">Pending</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          {/* Org performance alerts */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Org Performance Alerts
                </h3>
                <p className="text-[11px] text-[#64748B]">Live alerts generated from organizational data</p>
              </div>
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#DC4652]">
                {view.alerts.filter((a) => a.severity !== 'medium' || a.id !== 'alert-ok').length} active
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {view.alerts.map((alert) => (
                <li key={alert.id}>
                  <button
                    type="button"
                    onClick={() => navigate(alert.route)}
                    className={`w-full rounded-xl border p-2.5 text-left text-[11px] transition hover:brightness-[0.98] ${
                      alert.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50'
                        : alert.severity === 'high'
                          ? 'border-amber-200 bg-amber-50'
                          : 'border-sky-200 bg-sky-50'
                    }`}
                  >
                    <p className="font-bold text-[#12324D]">{alert.title}</p>
                    <p className="mt-0.5 text-[#475569]">{alert.detail}</p>
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#1166A5]">
                      Resolve <ArrowRight className="h-3 w-3" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Recent activities */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <BarChart3 className="h-4 w-4 text-[#1166A5]" /> Recent Activities
                </h3>
                <p className="text-[11px] text-[#64748B]">Latest report, review and audit events in scope</p>
              </div>
            </div>
            {view.recentActivities.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                No recent activity has been recorded for this scope yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {view.recentActivities.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5 text-[11px]">
                    <span
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        item.tone === 'emerald'
                          ? 'bg-[#16A36A]'
                          : item.tone === 'rose'
                            ? 'bg-[#DC4652]'
                            : item.tone === 'amber'
                              ? 'bg-amber-500'
                              : 'bg-[#1166A5]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[#12324D]">{item.title}</p>
                      <p className="text-[#475569]">{item.detail}</p>
                      <p className="text-[10px] text-[#94A3B8]">
                        {item.actor} · {formatDate(item.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Evidence snapshot */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <FolderCheck className="h-4 w-4 text-[#1166A5]" /> Evidence & Documents
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <p className="text-lg font-bold text-[#12324D]">{view.scopedEvidenceAll.length}</p>
                <p className="text-[10px] text-[#64748B]">Total</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-2.5">
                <p className="text-lg font-bold text-amber-700">
                  {view.scopedEvidenceAll.filter((e) => e.verificationStatus === 'pending').length}
                </p>
                <p className="text-[10px] text-[#64748B]">Pending</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <p className="text-lg font-bold text-[#16A36A]">
                  {view.scopedEvidenceAll.filter((e) => e.verificationStatus === 'verified').length}
                </p>
                <p className="text-[10px] text-[#64748B]">Verified</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dean/evidence')}
              className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
            >
              Open Evidence Repository <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const underperformingLabel = (threshold: number): string => `${threshold}`;
