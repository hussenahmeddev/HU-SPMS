import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderCheck,
  Gauge,
  RotateCcw,
  Target,
  TrendingUp,
  Users,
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
import {
  average,
  daysUntil,
  effectiveActivityStatus,
  formatDate,
  findActiveReportingCycle,
  progressTone,
  statusLabel,
  todayIso,
  useDeptScope,
} from '@/pages/modules/dept/DeptShared';
import { exportToCsv } from '@/utils/export';

interface DeptDashboardFilters {
  academicYear: string;
  strategicPeriodId: string;
  reportingPeriod: string;
  objectiveId: string;
  kpiId: string;
}

const DEFAULT_FILTERS: DeptDashboardFilters = {
  academicYear: 'all',
  strategicPeriodId: 'all',
  reportingPeriod: 'all',
  objectiveId: 'all',
  kpiId: 'all',
};

const yearToken = (label: string): string => label.trim().split(/\s+/)[0] || label;

const matchesYear = (text: string | undefined, label: string): boolean => {
  if (!label || label === 'all') return true;
  const token = yearToken(label);
  const hay = String(text || '').toLowerCase();
  return hay.includes(token.toLowerCase()) || hay.includes(token.split('/')[0]);
};

const periodShort = (period: string): string =>
  String(period || '')
    .replace('FY 2026/27 ', '')
    .replace('FY 2025/26 ', '')
    .replace('FY 2026/27', '')
    .replace('FY 2025/26', '') || 'Period';

export const DeptDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDeptScope();
  const [filters, setFilters] = useState<DeptDashboardFilters>(DEFAULT_FILTERS);

  const setFilter = <K extends keyof DeptDashboardFilters>(key: K, value: DeptDashboardFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const view = useMemo(() => {
    if (!store || !scope || !user) return null;

    const strategicPeriod = store.strategicPeriods.find((p) => p.id === filters.strategicPeriodId) || null;
    const academicYear = store.academicYears.find((a) => a.label === filters.academicYear) || null;
    const selectedKpi = scope.kpis.find((k) => k.id === filters.kpiId) || null;
    const effectiveObjectiveId = filters.objectiveId !== 'all' ? filters.objectiveId : selectedKpi?.objectiveId || 'all';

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
    const yearWithinStrategic = (text: string | undefined) => {
      if (!strategicPeriod) return true;
      const year = Number(String(text || '').match(/20\d{2}/)?.[0] || 0);
      if (!year) return true;
      return year >= strategicPeriod.startYear && year <= strategicPeriod.endYear;
    };

    const objectives = scope.objectives.filter((o) => {
      if (effectiveObjectiveId !== 'all' && o.id !== effectiveObjectiveId) return false;
      if (!strategicMatches(o.planId)) return false;
      if (filters.academicYear !== 'all') {
        const plan = store.strategicPlans.find((p) => p.id === o.planId);
        const y = Number(String(academicYear?.startDate || '').slice(0, 4) || 0);
        if (plan && y && (y < plan.startYear || y > plan.endYear)) return false;
      }
      return true;
    });

    const kpis = scope.kpis.filter((k) => {
      if (filters.kpiId !== 'all' && k.id !== filters.kpiId) return false;
      if (effectiveObjectiveId !== 'all' && k.objectiveId !== effectiveObjectiveId) return false;
      return true;
    });
    const kpiIds = new Set(kpis.map((k) => k.id));

    const measurements = scope.measurements.filter((m) => {
      if (!kpiIds.has(m.kpiId)) return false;
      if (filters.academicYear !== 'all' && !matchesYear(m.periodLabel, filters.academicYear)) return false;
      if (!periodMatches(m.periodLabel)) return false;
      if (!yearWithinStrategic(m.periodLabel)) return false;
      return true;
    });

    const reports = scope.reports.filter((r) => {
      if (effectiveObjectiveId !== 'all' && r.objectiveId !== effectiveObjectiveId) return false;
      if (filters.kpiId !== 'all' && r.kpiId !== filters.kpiId) return false;
      if (filters.academicYear !== 'all' && !matchesYear(r.academicYear, filters.academicYear)) return false;
      if (!periodMatches(r.reportingPeriod)) return false;
      if (!yearWithinStrategic(r.reportingPeriod)) return false;
      return true;
    });

    const plans = scope.plans.filter((p) => {
      if (effectiveObjectiveId !== 'all' && p.objectiveId !== effectiveObjectiveId) return false;
      if (filters.academicYear !== 'all' && !matchesYear(p.reportingPeriod, filters.academicYear)) return false;
      if (!periodMatches(p.reportingPeriod)) return false;
      if (strategicPeriod) {
        const obj = store.objectives.find((o) => o.id === p.objectiveId);
        if (obj && !strategicMatches(obj.planId)) return false;
      }
      return true;
    });
    const planIds = new Set(plans.map((p) => p.id));

    const activities = scope.activities.filter((a) => {
      if (effectiveObjectiveId !== 'all') {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        if (!parent || parent.objectiveId !== effectiveObjectiveId) return false;
      }
      if (filters.academicYear !== 'all') {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        if (parent && !matchesYear(parent.reportingPeriod, filters.academicYear)) return false;
        if (!parent && !matchesYear(a.dueDate, filters.academicYear)) return false;
      }
      if (filters.reportingPeriod !== 'all') {
        if (planIds.size > 0 && !planIds.has(a.actionPlanId)) return false;
      }
      if (strategicPeriod) {
        const parent = scope.plans.find((p) => p.id === a.actionPlanId);
        const obj = parent ? store.objectives.find((o) => o.id === parent.objectiveId) : null;
        if (obj && !strategicMatches(obj.planId)) return false;
      }
      return true;
    });
    const activityIds = new Set(activities.map((a) => a.id));

    const evidence = scope.evidence.filter((e) => {
      if (filters.academicYear !== 'all' && e.periodLabel && !matchesYear(e.periodLabel, filters.academicYear)) return false;
      if (filters.reportingPeriod !== 'all' && e.periodLabel && !periodMatches(e.periodLabel)) return false;
      if (filters.kpiId !== 'all' && e.kpiId && e.kpiId !== filters.kpiId) return false;
      if (effectiveObjectiveId !== 'all') {
        const linkedByKpi = e.kpiId && kpiIds.has(e.kpiId);
        const linkedByObjective = e.objectiveId === effectiveObjectiveId;
        const linkedByActivity = e.activityId && activityIds.has(e.activityId);
        const linkedByReport = e.reportId && reports.some((r) => r.id === e.reportId);
        if ((e.kpiId || e.objectiveId || e.activityId || e.reportId) && !(linkedByKpi || linkedByObjective || linkedByActivity || linkedByReport)) {
          return false;
        }
      }
      if (filters.kpiId !== 'all' && (e.objectiveId || e.activityId || e.reportId) && !e.kpiId) {
        const reportOk = e.reportId && reports.some((r) => r.id === e.reportId);
        const activityOk = e.activityId && activityIds.has(e.activityId);
        if (!reportOk && !activityOk) return false;
      }
      return true;
    });

    const today = todayIso();
    const cycles = store.reportingCycles.filter((cycle) => cycle.periodType !== 'strategic');
    const cyclesInScope = cycles.filter((cycle) => {
      if (filters.academicYear !== 'all' && !matchesYear(cycle.academicYear, filters.academicYear)) return false;
      if (filters.reportingPeriod !== 'all' && cycle.name !== filters.reportingPeriod && !cycle.name.toLowerCase().includes(filters.reportingPeriod.toLowerCase())) return false;
      return true;
    });
    const upcomingCycles = cyclesInScope
      .filter((cycle) => cycle.status !== 'closed' && cycle.submissionDeadline >= today)
      .sort((a, b) => a.submissionDeadline.localeCompare(b.submissionDeadline));
    const activeCycle =
      cyclesInScope.find((cycle) => cycle.status === 'open' && cycle.periodType === 'quarterly') ||
      cyclesInScope.find((cycle) => cycle.status === 'open') ||
      findActiveReportingCycle(store) ||
      null;

    const completedActivities = activities.filter((a) => a.status === 'completed');
    const inProgressActivities = activities.filter((a) => effectiveActivityStatus(a) === 'in_progress');
    const overdueActivities = activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
    const delayedActivities = activities.filter((a) => effectiveActivityStatus(a) === 'delayed');
    const pendingReviewReports = reports.filter((r) => ['submitted', 'resubmitted', 'under_review'].includes(r.status));
    const returnedReports = reports.filter((r) => r.status === 'returned');
    const draftReports = reports.filter((r) => r.status === 'draft');
    const approvedReports = reports.filter((r) => r.status === 'approved');
    const attentionReports = [...returnedReports, ...draftReports].sort((a, b) =>
      String(b.reviewedAt || b.submittedAt || '').localeCompare(String(a.reviewedAt || a.submittedAt || ''))
    );
    const activePlans = plans.filter((p) => p.status === 'active');
    const kpiAchievementRate = average(kpis.map((k) => Number(k.achievementPercent || 0)));
    const underperformingKpis = [...kpis]
      .filter((k) => Number(k.achievementPercent || 0) < 80)
      .sort((a, b) => Number(a.achievementPercent || 0) - Number(b.achievementPercent || 0));
    const pendingEvidence = evidence.filter((e) => e.verificationStatus === 'pending');
    const draftReportIds = new Set(draftReports.map((r) => r.id));
    const evidencePendingSubmission = evidence.filter((e) => e.reportId && draftReportIds.has(e.reportId));
    const upcomingDeadlinesCount = upcomingCycles.filter((c) => daysUntil(c.submissionDeadline) <= 45).length || upcomingCycles.length;

    // ---------------- Charts ----------------
    const kpiTargetActualChart = kpis.map((k) => ({
      name: k.code,
      actual: Number(k.currentActual || 0),
      target: Number(k.annualTarget || 0),
    }));

    const objectivePerformanceChart = objectives.map((o) => ({
      name: o.code,
      achievement: Number(o.achievementPercent || 0),
      target: Number(o.targetPercent || 0),
    }));

    const activityProgressChart = activities
      .slice()
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
      .slice(0, 8)
      .map((a) => ({
        name: a.title.length > 18 ? `${a.title.slice(0, 18)}...` : a.title,
        progress: Number(a.progressPercent ?? (a.status === 'completed' ? 100 : 0)),
        target: 100,
      }));

    const activityStatusDistribution = ['completed', 'in_progress', 'pending', 'delayed', 'overdue', 'cancelled']
      .map((status) => ({
        name: statusLabel(status),
        value: activities.filter((a) => effectiveActivityStatus(a) === status).length,
      }))
      .filter((entry) => entry.value > 0);

    const submittedReports = reports.filter((r) => r.status !== 'draft');
    const quarterlyPeriods = Array.from(
      new Set([
        ...submittedReports.map((r) => r.reportingPeriod),
        ...measurements.map((m) => m.periodLabel),
      ])
    )
      .sort()
      .map((period) => {
        const periodReports = submittedReports.filter((r) => r.reportingPeriod === period);
        const periodMeasurements = measurements.filter((m) => m.periodLabel === period);
        return {
          period: periodShort(period),
          reportAchievement: average(periodReports.map((r) => Number(r.achievementPercent || 0))),
          measurementAchievement: average(periodMeasurements.map((m) => Number(m.achievementPercent || 0))),
          target: 85,
        };
      });

    const kpiTrendPeriods = Array.from(new Set(measurements.map((m) => m.periodLabel)))
      .sort()
      .map((period) => {
        const periodMeasurements = measurements.filter((m) => m.periodLabel === period);
        return {
          period: periodShort(period),
          achievement: average(periodMeasurements.map((m) => Number(m.achievementPercent || 0))),
          target: 100,
        };
      });

    const reportStatusDistribution = [
      { name: 'Draft', value: draftReports.length },
      { name: 'Submitted / Under Review', value: pendingReviewReports.length },
      { name: 'Returned', value: returnedReports.length },
      { name: 'Approved', value: approvedReports.length },
    ].filter((entry) => entry.value > 0);

    const recentPlans = [...plans]
      .sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)) || b.completionPercent - a.completionPercent)
      .slice(0, 4);

    const recentEvidence = [...evidence]
      .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)))
      .slice(0, 4);

    // ---------------- Alerts ----------------
    const alerts: Array<{ tone: 'rose' | 'amber' | 'info'; title: string; detail: string; route: string }> = [];
    if (overdueActivities.length > 0) {
      alerts.push({
        tone: 'rose',
        title: `${overdueActivities.length} overdue activity(ies)`,
        detail: 'Past due and not completed. Review challenges and record corrective actions.',
        route: '/department/action-plans/overdue',
      });
    }
    if (returnedReports.length > 0) {
      alerts.push({
        tone: 'rose',
        title: `${returnedReports.length} returned report(s) need correction`,
        detail: 'Read the reviewer comments, correct the report and resubmit before the deadline.',
        route: '/department/reports/returned',
      });
    }
    if (underperformingKpis.length > 0) {
      alerts.push({
        tone: 'amber',
        title: `${underperformingKpis.length} KPI(s) below 80% achievement`,
        detail: 'Record updated actual measurements and explain variance in your next report.',
        route: '/department/kpis/achievement',
      });
    }
    if (pendingEvidence.length > 0) {
      alerts.push({
        tone: 'info',
        title: `${pendingEvidence.length} evidence document(s) pending verification`,
        detail: 'Verification is performed by the College Dean / SPDO / Auditor.',
        route: '/department/evidence/documents',
      });
    }
    if (activeCycle) {
      const days = daysUntil(activeCycle.submissionDeadline);
      if (days >= 0 && days <= 7 && !reports.some((r) => ['submitted', 'resubmitted', 'under_review', 'approved'].includes(r.status) && String(r.reportingPeriod).toLowerCase().includes(activeCycle.name.toLowerCase()))) {
        alerts.push({
          tone: 'amber',
          title: `${activeCycle.name} deadline in ${days} day(s)`,
          detail: `Submission due ${formatDate(activeCycle.submissionDeadline)}. No submitted report found for this cycle yet.`,
          route: '/department/reports/create',
        });
      }
    }
    if (alerts.length === 0) {
      alerts.push({
        tone: 'info',
        title: 'No urgent alerts',
        detail: 'No overdue activities, returned reports or underperforming KPIs in the current filter.',
        route: '/department/reports/create',
      });
    }

    // ---------------- Recent department activity ----------------
    const entityIds = new Set<string>([
      ...objectives.map((o) => o.id),
      ...kpis.map((k) => k.id),
      ...plans.map((p) => p.id),
      ...activities.map((a) => a.id),
      ...reports.map((r) => r.id),
      ...evidence.map((e) => e.id),
    ]);
    const staffNames = new Set(scope.staff.map((s) => s.fullName));
    const recentAudit = store.auditTrail
      .filter((entry) => entityIds.has(entry.entityId) || staffNames.has(entry.actorName))
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
      .slice(0, 6);

    const hasActiveCycleReport = activeCycle
      ? reports.some(
          (r) =>
            ['submitted', 'resubmitted', 'under_review', 'approved'].includes(r.status) &&
            (String(r.reportingPeriod).toLowerCase().includes(activeCycle.name.toLowerCase()) ||
              activeCycle.name.toLowerCase().includes(String(r.reportingPeriod).toLowerCase()))
        )
      : true;

    return {
      strategicPeriod,
      academicYear,
      activeCycle,
      objectives,
      kpis,
      measurements,
      reports,
      plans,
      activities,
      evidence,
      cyclesInScope,
      upcomingCycles,
      upcomingDeadlinesCount,
      completedActivities,
      inProgressActivities,
      overdueActivities,
      delayedActivities,
      pendingReviewReports,
      returnedReports,
      draftReports,
      approvedReports,
      attentionReports,
      activePlans,
      kpiAchievementRate,
      underperformingKpis,
      pendingEvidence,
      evidencePendingSubmission,
      kpiTargetActualChart,
      objectivePerformanceChart,
      activityProgressChart,
      activityStatusDistribution,
      quarterlyPeriods,
      kpiTrendPeriods,
      reportStatusDistribution,
      recentPlans,
      recentEvidence,
      alerts,
      recentAudit,
      submittedReportsCount: submittedReports.length,
      hasActiveCycleReport,
    };
  }, [filters, scope, store, user]);

  if (isLoading) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load department dashboard." onRetry={() => refetch()} />;
  if (!store || !scope || !view) return <DashboardSkeleton />;
  if (!scope.root) {
    return (
      <ErrorState
        message="Your account is not yet assigned to a department. Contact the system administrator to assign your organizational unit."
        onRetry={() => refetch()}
      />
    );
  }

  const hasActiveFilters = Object.values(filters).some((value) => value !== 'all');
  const resetFilters = () => setFilters(DEFAULT_FILTERS);

  const reportingPeriodOptions = Array.from(
    new Set([
      ...scope.reports.map((r) => r.reportingPeriod),
      ...scope.measurements.map((m) => m.periodLabel),
      ...scope.plans.map((p) => p.reportingPeriod),
    ])
  ).sort();

  const exportDashboard = () => {
    const rows = view.kpis.map((k) => {
      const obj = scope.objectives.find((o) => o.id === k.objectiveId);
      return {
        Department: scope.root?.name || '',
        KPI: `${k.code} - ${k.title}`,
        Objective: obj ? `${obj.code} - ${obj.title}` : k.objectiveId,
        Baseline: k.baselineValue,
        AnnualTarget: k.annualTarget,
        CurrentActual: k.currentActual,
        AchievementPercent: k.achievementPercent,
        Status: statusLabel(k.status),
        LastMeasured: formatDate(k.lastMeasuredAt),
        'Reports in Filter': view.reports.filter((r) => r.kpiId === k.id).length,
      };
    });
    if (rows.length === 0) {
      exportToCsv(`department-dashboard-${scope.root?.code || scope.unitId}`, [
        {
          Department: scope.root?.name || '',
          'Assigned Objectives': view.objectives.length,
          'Assigned KPIs': view.kpis.length,
          'Active Action Plans': view.activePlans.length,
          'Total Activities': view.activities.length,
          'Completed Activities': view.completedActivities.length,
          'In-Progress Activities': view.inProgressActivities.length,
          'Overdue Activities': view.overdueActivities.length,
          'KPI Achievement Rate (%)': view.kpiAchievementRate,
          'Pending Review Reports': view.pendingReviewReports.length,
          'Returned Reports': view.returnedReports.length,
          'Upcoming Deadlines': view.upcomingDeadlinesCount,
          'Evidence Pending Verification': view.pendingEvidence.length,
        },
      ]);
    } else {
      exportToCsv(`department-dashboard-${scope.root?.code || scope.unitId}-kpis`, rows);
    }
    notify({ type: 'success', title: 'Dashboard Exported', message: 'Department dashboard metrics exported as CSV.' });
  };

  const tiles: Array<{
    label: string;
    value: string | number;
    hint: string;
    route: string;
    tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple';
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { label: 'Assigned Objectives', value: view.objectives.length, hint: 'Strategic objectives assigned to your department', route: '/department/objectives', tone: 'blue', icon: Target },
    { label: 'Assigned KPIs', value: view.kpis.length, hint: `${view.underperformingKpis.length} below 80% achievement`, route: '/department/kpis', tone: 'purple', icon: Gauge },
    { label: 'Active Action Plans', value: view.activePlans.length, hint: `${view.plans.length} plan(s) in scope`, route: '/department/action-plans', tone: 'blue', icon: ClipboardList },
    { label: 'Total Activities', value: view.activities.length, hint: `${view.delayedActivities.length} delayed / ${view.activities.filter((a) => effectiveActivityStatus(a) === 'pending').length} not started`, route: '/department/action-plans/activities', tone: 'blue', icon: ClipboardList },
    { label: 'Completed Activities', value: view.completedActivities.length, hint: 'Completed with notes & evidence', route: '/department/action-plans/completed', tone: 'emerald', icon: CheckCircle2 },
    { label: 'In-Progress Activities', value: view.inProgressActivities.length, hint: 'Currently being implemented', route: '/department/action-plans/activities', tone: 'amber', icon: Clock },
    { label: 'Overdue Activities', value: view.overdueActivities.length, hint: 'Past due and incomplete', route: '/department/action-plans/overdue', tone: view.overdueActivities.length ? 'rose' : 'emerald', icon: AlertTriangle },
    { label: 'KPI Achievement Rate', value: `${view.kpiAchievementRate}%`, hint: 'Direction-aware average across assigned KPIs', route: '/department/kpis/achievement', tone: view.kpiAchievementRate >= 85 ? 'emerald' : view.kpiAchievementRate >= 70 ? 'amber' : 'rose', icon: TrendingUp },
    { label: 'Pending Reports', value: view.pendingReviewReports.length, hint: 'Submitted / under review', route: '/department/reports/submitted', tone: 'amber', icon: FileText },
    { label: 'Returned Reports', value: view.returnedReports.length, hint: 'Need correction and resubmission', route: '/department/reports/returned', tone: view.returnedReports.length ? 'rose' : 'emerald', icon: RotateCcw },
    { label: 'Upcoming Reporting Deadlines', value: view.upcomingDeadlinesCount, hint: view.upcomingCycles[0] ? `Next: ${view.upcomingCycles[0].name} (${formatDate(view.upcomingCycles[0].submissionDeadline)})` : 'No upcoming deadlines', route: '/department/reports/create', tone: view.upcomingDeadlinesCount ? 'amber' : 'emerald', icon: CalendarClock },
    { label: 'Evidence Pending Verification', value: view.pendingEvidence.length, hint: `${view.evidencePendingSubmission.length} linked to draft reports awaiting submission`, route: '/department/evidence/documents', tone: view.pendingEvidence.length ? 'amber' : 'emerald', icon: FolderCheck },
  ];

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

  const pendingReportsAll = view.draftReports.length + view.returnedReports.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-end gap-2">
          <div>
            <label htmlFor="dept-dash-year" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Academic Year</label>
            <select
              id="dept-dash-year"
              value={filters.academicYear}
              onChange={(e) => setFilter('academicYear', e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12324D] shadow-card"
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
            <label htmlFor="dept-dash-sp" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Strategic Period</label>
            <select
              id="dept-dash-sp"
              value={filters.strategicPeriodId}
              onChange={(e) => setFilter('strategicPeriodId', e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12324D] shadow-card"
            >
              <option value="all">All strategic periods</option>
              {store.strategicPeriods.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-dash-period" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Period</label>
            <select
              id="dept-dash-period"
              value={filters.reportingPeriod}
              onChange={(e) => setFilter('reportingPeriod', e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12324D] shadow-card"
            >
              <option value="all">All reporting periods</option>
              {reportingPeriodOptions.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-dash-objective" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective</label>
            <select
              id="dept-dash-objective"
              value={filters.objectiveId}
              onChange={(e) => setFilter('objectiveId', e.target.value)}
              className="max-w-[210px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12324D] shadow-card"
            >
              <option value="all">All objectives</option>
              {scope.objectives.map((o) => (
                <option key={o.id} value={o.id}>{o.code} - {o.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="dept-dash-kpi" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">KPI</label>
            <select
              id="dept-dash-kpi"
              value={filters.kpiId}
              onChange={(e) => setFilter('kpiId', e.target.value)}
              className="max-w-[210px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#12324D] shadow-card"
            >
              <option value="all">All KPIs</option>
              {scope.kpis.map((k) => (
                <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#12324D] shadow-card hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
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
        title={`Welcome back, ${user?.fullName || 'Department Head'}`}
        subtitle={`${scope.root.name} / Department Performance, Reporting & Evidence Workspace`}
        periodBadge={`${store.settings.currentAcademicYear} / ${store.settings.currentQuarter}`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'ASSIGNED OBJECTIVES', value: view.objectives.length, delta: 'Aligned to the HU strategic plan', icon: Target },
          { label: 'ACTIVE ACTION PLANS', value: view.activePlans.length, delta: `${view.activities.length} activitie(s) in scope`, icon: ClipboardList },
          { label: 'KPI ACHIEVEMENT RATE', value: `${view.kpiAchievementRate}%`, delta: `${view.underperformingKpis.length} below 80%`, icon: TrendingUp },
          { label: 'REPORTS REQUIRING ATTENTION', value: pendingReportsAll, delta: `${view.returnedReports.length} returned / ${view.draftReports.length} draft`, icon: FileText },
        ]}
      />

      {hasActiveFilters && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-[#12324D]">
          <strong>Filters active:</strong>{' '}
          {[
            filters.academicYear !== 'all' ? `Academic Year: ${filters.academicYear}` : '',
            filters.strategicPeriodId !== 'all' ? `Strategic Period: ${view.strategicPeriod?.name || filters.strategicPeriodId}` : '',
            filters.reportingPeriod !== 'all' ? `Reporting Period: ${filters.reportingPeriod}` : '',
            filters.objectiveId !== 'all' ? `Objective: ${view.objectives[0] ? `${view.objectives[0].code} - ${view.objectives[0].title}` : filters.objectiveId}` : '',
            filters.kpiId !== 'all' ? `KPI: ${view.kpis[0] ? `${view.kpis[0].code} - ${view.kpis[0].title}` : filters.kpiId}` : '',
          ]
            .filter(Boolean)
            .join(' / ')}
          . All 12 KPI cards, 6 charts and panels reflect the filtered records for {scope.root.name}.
        </div>
      )}

      {/* 12 required real metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.label}
              type="button"
              onClick={() => navigate(tile.route)}
              className={`group rounded-2xl border p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lg ${toneRing[tile.tone]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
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

      {/* 6 required charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard title="KPI Target vs Actual" subtitle="Approved annual target compared with the current actual value for each assigned KPI">
            <ComparisonBarChart
              data={view.kpiTargetActualChart}
              xKey="name"
              bars={[
                { key: 'target', name: 'Annual Target', color: '#16A36A' },
                { key: 'actual', name: 'Current Actual', color: '#1166A5' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <ChartCard title="Objective Performance" subtitle="Achievement against approved targets for assigned strategic objectives" unit="%">
            <ComparisonBarChart
              data={view.objectivePerformanceChart}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'Achievement (%)', color: '#7C3AED' },
                { key: 'target', name: 'Approved Target (%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard title="Activity Completion & Progress" subtitle="Progress percentage of activities in scope (first 8 by due date)" unit="%">
            <ComparisonBarChart
              data={view.activityProgressChart}
              xKey="name"
              bars={[
                { key: 'progress', name: 'Progress (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (100%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <ChartCard title="Reporting Submission Status" subtitle={`Reporting status mix / ${view.pendingReviewReports.length} awaiting review`}>
            <DistributionPieChart data={view.reportStatusDistribution} height={260} />
          </ChartCard>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <ChartCard title="Quarterly Progress" subtitle="Report achievement and KPI measurement achievement by reporting period" unit="%">
            <TrendLineChart
              data={view.quarterlyPeriods}
              xKey="period"
              lines={[
                { key: 'reportAchievement', name: 'Report Achievement (%)', color: '#1166A5' },
                { key: 'measurementAchievement', name: 'KPI Measurement Achievement (%)', color: '#7C3AED' },
                { key: 'target', name: 'Benchmark (85%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-6">
          <ChartCard title="KPI Achievement Trends" subtitle="Average achievement across recorded measurement periods" unit="%">
            <TrendLineChart
              data={view.kpiTrendPeriods}
              xKey="period"
              lines={[
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (100%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      {/* Panels */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Upcoming reporting deadlines */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <CalendarClock className="h-4 w-4 text-[#1166A5]" /> Upcoming Reporting Deadlines
            </h3>
            <button type="button" onClick={() => navigate('/department/reports/create')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Create Report
            </button>
          </div>
          {view.upcomingCycles.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No upcoming reporting deadlines in the current filter.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.upcomingCycles.slice(0, 4).map((cycle) => {
                const days = daysUntil(cycle.submissionDeadline);
                return (
                  <li key={cycle.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-[11px]">
                    <div>
                      <p className="font-bold text-[#12324D]">{cycle.name}</p>
                      <p className="text-[#64748B]">
                        {statusLabel(cycle.periodType)} / {formatDate(cycle.startDate)} - {formatDate(cycle.endDate)}
                      </p>
                      <p className="text-[#64748B]">Submission deadline {formatDate(cycle.submissionDeadline)}</p>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={cycle.status} />
                      <p className={`mt-1 font-bold ${days <= 7 ? 'text-[#DC4652]' : days <= 30 ? 'text-amber-700' : 'text-[#12324D]'}`}>
                        {days} day(s) left
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {view.activeCycle && (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-[#64748B]">
              Active cycle: <strong className="text-[#12324D]">{view.activeCycle.name}</strong> /{' '}
              {view.hasActiveCycleReport ? 'a report has been submitted for this cycle.' : 'no submitted report found for this cycle yet.'}
            </p>
          )}
        </div>

        {/* Underperforming KPIs */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Underperforming KPIs (&lt; 80%)
            </h3>
            <button type="button" onClick={() => navigate('/department/kpis/achievement')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              KPI Achievement
            </button>
          </div>
          {view.underperformingKpis.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">All assigned KPIs are on track or exceeding target.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.underperformingKpis.slice(0, 4).map((kpi) => (
                <li key={kpi.id} className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#12324D]">{kpi.code} - {kpi.title}</span>
                    <span className="font-bold text-[#DC4652]">{kpi.achievementPercent}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${progressTone(Number(kpi.achievementPercent || 0))}`} style={{ width: `${Math.min(100, Number(kpi.achievementPercent || 0))}%` }} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>Actual {kpi.currentActual} / Target {kpi.annualTarget} {kpi.unitLabel}</span>
                    <button type="button" onClick={() => navigate('/department/kpis/actuals')} className="font-semibold text-[#1166A5] hover:underline">
                      Record Actual
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Overdue activities & milestones */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Clock className="h-4 w-4 text-[#DC4652]" /> Overdue Activities &amp; Milestones ({view.overdueActivities.length})
            </h3>
            <button type="button" onClick={() => navigate('/department/action-plans/overdue')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              View All Overdue
            </button>
          </div>
          {view.overdueActivities.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No overdue activities or milestones in the current filter.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.overdueActivities.slice(0, 4).map((activity) => (
                <li key={activity.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="min-w-0">
                    <p className="font-bold text-[#12324D]">{activity.title}</p>
                    <p className="text-[#64748B]">Milestone: {activity.milestone || activity.deliverable || '-'}</p>
                    <p className="text-[10px] text-[#94A3B8]">Owner: {activity.ownerName} / Due {formatDate(activity.dueDate)}</p>
                  </div>
                  <StatusBadge status={effectiveActivityStatus(activity)} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recently updated plans */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <ClipboardList className="h-4 w-4 text-[#1166A5]" /> Recently Updated Action Plans
            </h3>
            <button type="button" onClick={() => navigate('/department/action-plans')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Assigned Plans
            </button>
          </div>
          {view.recentPlans.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No action plans in the current filter.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.recentPlans.map((plan) => (
                <li key={plan.id} className="rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#12324D]">{plan.title}</span>
                    <StatusBadge status={plan.status} />
                  </div>
                  <p className="mt-0.5 text-[#64748B]">{statusLabel(plan.periodType)} / {plan.reportingPeriod} / ends {formatDate(plan.endDate)}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${progressTone(Number(plan.completionPercent || 0))}`} style={{ width: `${Math.min(100, Number(plan.completionPercent || 0))}%` }} />
                    </div>
                    <span className="font-semibold text-[#1166A5]">{plan.completionPercent}%</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Reports requiring attention */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <FileText className="h-4 w-4 text-[#1166A5]" /> Reports Requiring Attention ({view.attentionReports.length})
            </h3>
            <button type="button" onClick={() => navigate('/department/reports/drafts')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Draft Reports
            </button>
          </div>
          {view.attentionReports.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No draft or returned reports require attention.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.attentionReports.slice(0, 4).map((report) => (
                <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="min-w-0">
                    <p className="font-bold text-[#12324D]">{report.code} - {report.title}</p>
                    <p className="text-[#64748B]">{statusLabel(report.reportType)} / {report.reportingPeriod} / {Number(report.achievementPercent || 0).toFixed(1)}%</p>
                    {report.reviewerComment && <p className="mt-0.5 italic text-[#DC4652]">"{report.reviewerComment}"</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={report.status} />
                    <button
                      type="button"
                      onClick={() => navigate(report.status === 'returned' ? '/department/reports/returned' : '/department/reports/drafts')}
                      className="rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#1166A5] hover:bg-sky-100"
                    >
                      {report.status === 'returned' ? 'Correct & Resubmit' : 'Edit Draft'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Returned reports */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <RotateCcw className="h-4 w-4 text-[#DC4652]" /> Returned Reports ({view.returnedReports.length})
            </h3>
            <button type="button" onClick={() => navigate('/department/reports/returned')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Returned Reports
            </button>
          </div>
          {view.returnedReports.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No reports have been returned for correction.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.returnedReports.slice(0, 4).map((report) => (
                <li key={report.id} className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#12324D]">{report.code} - {report.title}</span>
                    <StatusBadge status={report.status} />
                  </div>
                  <p className="mt-0.5 text-[#64748B]">{report.reportingPeriod} / returned {report.reviewedAt ? formatDate(report.reviewedAt) : ''} {report.reviewedBy ? `by ${report.reviewedBy}` : ''}</p>
                  {report.reviewerComment && <p className="mt-1 italic text-[#DC4652]">Reviewer: "{report.reviewerComment}"</p>}
                  <div className="mt-1.5 flex justify-end">
                    <button type="button" onClick={() => navigate('/department/reports/returned')} className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-[#DC4652] hover:bg-rose-100">
                      Correct Returned Report
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent evidence */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <FolderCheck className="h-4 w-4 text-[#1166A5]" /> Recent Evidence ({view.evidence.length} in scope)
            </h3>
            <button type="button" onClick={() => navigate('/department/evidence/documents')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              My Documents
            </button>
          </div>
          {view.recentEvidence.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No evidence documents in the current filter.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {view.recentEvidence.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="min-w-0">
                    <p className="font-bold text-[#12324D]">{doc.title}</p>
                    <p className="text-[#64748B]">{doc.fileName} / {doc.fileSizeKb} KB / v{doc.version || 1} / {formatDate(doc.uploadedAt)}</p>
                  </div>
                  <StatusBadge status={doc.verificationStatus} />
                </li>
              ))}
            </ul>
          )}
          {view.pendingEvidence.length > 0 && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              {view.pendingEvidence.length} document(s) pending verification; {view.evidencePendingSubmission.length} linked to draft reports awaiting submission.
            </p>
          )}
        </div>

        {/* Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-6">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <AlertTriangle className="h-4 w-4 text-[#E99A21]" /> Alerts &amp; Notices
          </h3>
          <ul className="mt-3 space-y-2">
            {view.alerts.map((alert) => (
              <li
                key={alert.title}
                className={`rounded-xl border p-3 text-[11px] ${
                  alert.tone === 'rose'
                    ? 'border-rose-200 bg-rose-50'
                    : alert.tone === 'amber'
                      ? 'border-amber-200 bg-amber-50'
                      : 'border-sky-200 bg-sky-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#12324D]">{alert.title}</span>
                  <button type="button" onClick={() => navigate(alert.route)} className="font-semibold text-[#1166A5] hover:underline">
                    Open
                  </button>
                </div>
                <p className="mt-0.5 text-[#475569]">{alert.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Recent department activity */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Users className="h-4 w-4 text-[#1166A5]" /> Recent Department Activity
            </h3>
            <button type="button" onClick={() => navigate('/department/history')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Reporting History
            </button>
          </div>
          {view.recentAudit.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No recent audit events recorded for your department records.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-[11px]">
              {view.recentAudit.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#12324D]">{statusLabel(entry.action)}</p>
                    <p className="text-[#64748B]">{entry.summary}</p>
                    <p className="text-[10px] text-[#94A3B8]">{entry.actorName} / {statusLabel(entry.actorRole || '')}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[#94A3B8]">
                    {entry.timestamp ? String(entry.timestamp).slice(0, 16).replace('T', ' ') : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Department staff */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Users className="h-4 w-4 text-[#1166A5]" /> Department Staff ({scope.staff.length})
            </h3>
            <button type="button" onClick={() => navigate('/department/info/staff')} className="text-[11px] font-semibold text-[#1166A5] hover:underline">
              Assigned Staff
            </button>
          </div>
          {scope.staff.length === 0 ? (
            <p className="mt-3 text-xs text-[#64748B]">No staff accounts are assigned to {scope.root.name} yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {scope.staff.slice(0, 5).map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#12324D]">{member.fullName}</p>
                    <p className="truncate text-[#64748B]">{member.title || statusLabel(member.role)} / {member.email}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                    {statusLabel(member.role)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
