import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  FolderCheck,
  ShieldCheck,
  Wrench,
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
  AuditorMetricTile,
  computeReportingCompliance,
  daysUntil,
  isActionOverdue,
  isFindingClosedOrResolved,
  todayIso,
  useAuditorScope,
} from '@/pages/modules/auditor/AuditorShared';

interface AuditorDashFilters {
  academicYear: string;
  strategicPeriodId: string;
  reportingPeriod: string;
  orgUnitId: string;
  assignmentId: string;
  severity: string;
  auditStatus: string;
}

const DEFAULT_FILTERS: AuditorDashFilters = {
  academicYear: 'all',
  strategicPeriodId: 'all',
  reportingPeriod: 'all',
  orgUnitId: 'all',
  assignmentId: 'all',
  severity: 'all',
  auditStatus: 'all',
};

export const AuditorDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();
  const [filters, setFilters] = useState<AuditorDashFilters>(DEFAULT_FILTERS);

  const setFilter = <K extends keyof AuditorDashFilters>(key: K, value: AuditorDashFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const derived = useMemo(() => {
    if (!store || !scope || !user) return null;

    const strategicPeriod =
      store.strategicPeriods.find((sp) => sp.id === filters.strategicPeriodId) || null;
    const matchingPeriods = store.reportingCycles.filter((c) => {
      if (filters.academicYear !== 'all' && c.academicYear !== filters.academicYear) return false;
      if (filters.reportingPeriod !== 'all' && c.name !== filters.reportingPeriod) return false;
      if (strategicPeriod) {
        const y = Number(c.startDate.slice(0, 4) || 0);
        if (y < strategicPeriod.startYear || y > strategicPeriod.endYear) return false;
      }
      return true;
    });
    const periodNames = new Set(matchingPeriods.map((c) => c.name));

    const assignments = scope.assignments.filter((a) => {
      if (filters.orgUnitId !== 'all' && a.orgUnitId !== filters.orgUnitId) return false;
      if (filters.assignmentId !== 'all' && a.id !== filters.assignmentId) return false;
      if (filters.auditStatus !== 'all' && a.status !== filters.auditStatus) return false;
      return true;
    });
    const selectedAssignment =
      filters.assignmentId !== 'all'
        ? scope.assignments.find((a) => a.id === filters.assignmentId) || null
        : null;
    const assignmentCoverage = selectedAssignment?.scope?.organizationalCoverage?.length
      ? new Set(selectedAssignment.scope.organizationalCoverage)
      : selectedAssignment
        ? new Set([selectedAssignment.orgUnitId])
        : null;

    const unitPass = (orgUnitId: string) => {
      if (filters.orgUnitId !== 'all' && orgUnitId !== filters.orgUnitId) return false;
      if (assignmentCoverage && !assignmentCoverage.has(orgUnitId)) return false;
      return true;
    };

    const reports = scope.reports.filter((r) => {
      if (!unitPass(r.orgUnitId)) return false;
      if (filters.academicYear !== 'all' && r.academicYear !== filters.academicYear) return false;
      if (filters.reportingPeriod !== 'all' && r.reportingPeriod !== filters.reportingPeriod) return false;
      if (strategicPeriod && periodNames.size && !periodNames.has(r.reportingPeriod)) return false;
      return true;
    });
    const reportIds = new Set(reports.map((r) => r.id));

    const inspections = scope.inspections.filter(
      (i) => unitPass(i.orgUnitId) && (reportIds.has(i.reportId) || filters.reportingPeriod === 'all')
    );
    const inspectedReportIds = new Set(inspections.map((i) => i.reportId));

    const findings = scope.findings.filter((f) => {
      if (!unitPass(f.orgUnitId)) return false;
      if (filters.assignmentId !== 'all' && f.assignmentId && f.assignmentId !== filters.assignmentId) {
        return false;
      }
      if (filters.severity !== 'all' && f.severity !== filters.severity) return false;
      if (filters.auditStatus !== 'all' && f.status !== filters.auditStatus) return false;
      return true;
    });
    const findingIds = new Set(findings.map((f) => f.id));

    const actions = scope.correctiveActions.filter((a) => {
      if (!unitPass(a.orgUnitId)) return false;
      if (filters.assignmentId !== 'all' && !findingIds.has(a.findingId)) return false;
      if (filters.auditStatus !== 'all' && a.status !== filters.auditStatus) return false;
      return true;
    });

    const evidence = scope.evidence.filter((e) => {
      if (!unitPass(e.orgUnitId)) return false;
      if (filters.reportingPeriod !== 'all' && e.periodLabel && e.periodLabel !== filters.reportingPeriod) {
        return false;
      }
      return true;
    });

    const evaluations = scope.evaluations.filter((ev) => {
      if (!unitPass(ev.orgUnitId)) return false;
      if (filters.assignmentId !== 'all' && ev.assignmentId && ev.assignmentId !== filters.assignmentId) {
        return false;
      }
      if (filters.reportingPeriod !== 'all' && ev.reportingPeriodLabel && ev.reportingPeriodLabel !== filters.reportingPeriod) {
        return false;
      }
      return true;
    });

    const scopedUnits = scope.orgUnits.filter((u) => unitPass(u.id));
    const compliance = computeReportingCompliance(
      scopedUnits,
      matchingPeriods.length ? matchingPeriods : store.reportingCycles,
      reports
    );

    // 14 KPI metrics
    const totalReportsReviewed = inspections.length;
    const pendingAuditReviews = reports.filter(
      (r) =>
        ['submitted', 'under_review', 'resubmitted'].includes(r.status) &&
        !inspectedReportIds.has(r.id)
    ).length;
    const verifiedReports = inspections.filter(
      (i) => i.inspectionOutcome === 'VERIFIED_COMPLETE'
    ).length;
    const reportsRequiringFurtherReview = inspections.filter(
      (i) => i.inspectionOutcome !== 'VERIFIED_COMPLETE' || i.flaggedForInvestigation
    ).length;

    const totalAuditFindings = findings.length;
    const criticalFindingsCount = findings.filter((f) => f.severity === 'critical').length;
    const majorFindingsCount = findings.filter((f) => f.severity === 'high').length;
    const minorFindingsCount = findings.filter(
      (f) => f.severity === 'medium' || f.severity === 'low'
    ).length;

    const overdueActions = actions.filter(isActionOverdue);
    const pendingActions = actions.filter(
      (a) => !isActionOverdue(a) && a.status !== 'verified' && a.status !== 'closed'
    );
    const verifiedActions = actions.filter(
      (a) => a.status === 'verified' || a.status === 'closed'
    );

    const evidencePendingCount = evidence.filter((e) =>
      ['pending', 'under_review', 'additional_evidence_required'].includes(e.verificationStatus)
    ).length;
    const verifiedEvidenceCount = evidence.filter((e) => e.verificationStatus === 'verified').length;
    const completedAssignments = assignments.filter((a) => a.status === 'completed');

    // 8 Chart Datasets
    const findingsBySeverityChart = [
      { severity: 'Critical', count: criticalFindingsCount },
      { severity: 'High (Major)', count: majorFindingsCount },
      { severity: 'Medium', count: findings.filter((f) => f.severity === 'medium').length },
      { severity: 'Low', count: findings.filter((f) => f.severity === 'low').length },
    ];

    const unitFindingMap = new Map<string, { unit: string; open: number; closed: number }>();
    findings.forEach((f) => {
      const unitCode =
        store.orgUnits.find((u) => u.id === f.orgUnitId)?.code || f.orgUnitName.slice(0, 12);
      const entry = unitFindingMap.get(unitCode) || { unit: unitCode, open: 0, closed: 0 };
      if (isFindingClosedOrResolved(f)) entry.closed += 1;
      else entry.open += 1;
      unitFindingMap.set(unitCode, entry);
    });
    const findingsByUnitChart = Array.from(unitFindingMap.values());

    const monthlyMap = new Map<string, { month: string; findings: number; inspections: number; verifications: number }>();
    const touchMonth = (dateStr: string) => {
      const m = (dateStr || todayIso()).slice(0, 7);
      const row = monthlyMap.get(m) || { month: m, findings: 0, inspections: 0, verifications: 0 };
      monthlyMap.set(m, row);
      return row;
    };
    findings.forEach((f) => {
      touchMonth(f.findingDate || f.createdAt).findings += 1;
    });
    inspections.forEach((i) => {
      touchMonth(i.inspectedAt).inspections += 1;
    });
    scope.evidenceVerifications.forEach((ev) => {
      touchMonth(ev.verifiedAt).verifications += 1;
    });
    const monthlyTrendsChart = Array.from(monthlyMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    const correctiveCompletionChart = [
      { name: 'Verified / Closed', value: verifiedActions.length },
      { name: 'Submitted for Check', value: actions.filter((a) => a.status === 'submitted_for_verification' || a.status === 'completed').length },
      { name: 'In Progress / Assigned', value: actions.filter((a) => ['pending', 'assigned', 'in_progress', 'returned_for_action'].includes(a.status)).length },
      { name: 'Overdue', value: overdueActions.length },
    ].filter((d) => d.value > 0);

    const evidenceVerificationChart = [
      { name: 'Verified', value: verifiedEvidenceCount },
      { name: 'Pending / Under Review', value: evidence.filter((e) => e.verificationStatus === 'pending' || e.verificationStatus === 'under_review').length },
      { name: 'Additional Req.', value: evidence.filter((e) => e.verificationStatus === 'additional_evidence_required').length },
      { name: 'Rejected / Missing', value: evidence.filter((e) => e.verificationStatus === 'rejected' || e.verificationStatus === 'missing').length },
    ].filter((d) => d.value > 0);

    const complianceByUnitChart = compliance.byUnit.map((u) => ({
      unit: u.code.replace(/^(COL|DIR|DEP)-/, ''),
      complianceRate: u.complianceRate,
      obligations: u.obligations,
    }));

    const evaluationResultsChart = [
      { rating: 'Exemplary', count: evaluations.filter((e) => e.rating === 'EXEMPLARY').length },
      { rating: 'Satisfactory', count: evaluations.filter((e) => e.rating === 'SATISFACTORY').length },
      { rating: 'Needs Impr.', count: evaluations.filter((e) => e.rating === 'NEEDS_IMPROVEMENT').length },
      { rating: 'Unsatisfactory', count: evaluations.filter((e) => e.rating === 'UNSATISFACTORY' || e.rating === 'INCONSISTENT').length },
    ];

    const assignmentCompletionChart = [
      { name: 'Completed', value: completedAssignments.length },
      { name: 'In Progress', value: assignments.filter((a) => a.status === 'in_progress' || a.status === 'under_review').length },
      { name: 'Assigned / On Hold', value: assignments.filter((a) => a.status === 'assigned' || a.status === 'on_hold').length },
    ].filter((d) => d.value > 0);

    // 10 Dashboard Panels
    const criticalAttentionFindings = findings.filter(
      (f) => f.severity === 'critical' && !isFindingClosedOrResolved(f)
    );
    const recentFindings = findings.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const approachingActions = pendingActions.filter((a) => {
      const d = daysUntil(a.dueDate);
      return d >= 0 && d <= 14;
    });
    const reportsAwaitingInspection = reports.filter(
      (r) =>
        ['submitted', 'under_review', 'resubmitted'].includes(r.status) &&
        !inspectedReportIds.has(r.id)
    );
    const evidenceAwaitingVerification = evidence.filter((e) =>
      ['pending', 'under_review', 'additional_evidence_required'].includes(e.verificationStatus)
    );
    const unitsWithComplianceIssues = compliance.byUnit.filter((u) => u.complianceRate < 100);
    const recommendationsRequiringFollowUp = findings.filter(
      (f) => !isFindingClosedOrResolved(f) && Boolean(f.recommendation)
    );
    const auditorNotifications = store.notifications.filter((n) => n.targetRoles.includes('AUDITOR'));

    return {
      totalReportsReviewed,
      pendingAuditReviews,
      verifiedReports,
      reportsRequiringFurtherReview,
      totalAuditFindings,
      criticalFindingsCount,
      majorFindingsCount,
      minorFindingsCount,
      pendingCorrectiveCount: pendingActions.length,
      overdueCorrectiveCount: overdueActions.length,
      evidencePendingCount,
      verifiedEvidenceCount,
      compliance,
      completedAssignmentsCount: completedAssignments.length,
      totalAssignmentsCount: assignments.length,
      findingsBySeverityChart,
      findingsByUnitChart,
      monthlyTrendsChart,
      correctiveCompletionChart,
      evidenceVerificationChart,
      complianceByUnitChart,
      evaluationResultsChart,
      assignmentCompletionChart,
      criticalAttentionFindings,
      recentFindings,
      approachingActions,
      overdueActions,
      reportsAwaitingInspection,
      evidenceAwaitingVerification,
      unitsWithComplianceIssues,
      completedAssignments,
      recommendationsRequiringFollowUp,
      auditorNotifications,
      recentAuditActivities: store.auditTrail.slice(0, 4),
    };
  }, [store, scope, user, filters]);

  if (error) return <ErrorState message="Failed to load internal auditor dashboard." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope || !derived) return <DashboardSkeleton />;

  const exportAuditDashboardCsv = () => {
    exportToCsv('hu-auditor-dashboard-summary', [
      {
        Academic_Year: filters.academicYear,
        Reporting_Period: filters.reportingPeriod,
        Total_Reports_Reviewed: derived.totalReportsReviewed,
        Pending_Audit_Reviews: derived.pendingAuditReviews,
        Verified_Reports: derived.verifiedReports,
        Reports_Requiring_Further_Review: derived.reportsRequiringFurtherReview,
        Total_Audit_Findings: derived.totalAuditFindings,
        Critical_Findings: derived.criticalFindingsCount,
        Major_Findings: derived.majorFindingsCount,
        Minor_Findings: derived.minorFindingsCount,
        Pending_Corrective_Actions: derived.pendingCorrectiveCount,
        Overdue_Corrective_Actions: derived.overdueCorrectiveCount,
        Evidence_Pending_Verification: derived.evidencePendingCount,
        Verified_Evidence: derived.verifiedEvidenceCount,
        Reporting_Compliance_Rate: `${derived.compliance.overallRate}%`,
        Completed_Audit_Assignments: derived.completedAssignmentsCount,
      },
    ]);
    notify({ type: 'success', title: 'Audit Summary Exported', message: 'CSV summary downloaded.' });
  };

  return (
    <div className="space-y-6">
      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Independent Institutional Performance Evaluation, Compliance Verification & Governance Assurance"
        periodBadge={`${store.settings.currentAcademicYear} · ${scope.assignments.length} Authorized Assignment(s)`}
        onRefresh={() => refetch()}
        onExport={exportAuditDashboardCsv}
        metrics={[
          {
            label: 'REPORTING COMPLIANCE RATE',
            value: `${derived.compliance.overallRate}%`,
            delta: `${derived.compliance.compliantObligations}/${derived.compliance.totalObligations} obligations met on time`,
            icon: ShieldCheck,
          },
          {
            label: 'PENDING AUDIT REVIEWS',
            value: derived.pendingAuditReviews,
            delta: `${derived.totalReportsReviewed} inspected · ${derived.reportsRequiringFurtherReview} flagged`,
            icon: FileSearch,
          },
          {
            label: 'OPEN CRITICAL / MAJOR FINDINGS',
            value: `${derived.criticalFindingsCount} / ${derived.majorFindingsCount}`,
            delta: `${derived.totalAuditFindings} total scoped findings`,
            icon: AlertTriangle,
          },
          {
            label: 'EVIDENCE & ACTIONS QUEUE',
            value: `${derived.evidencePendingCount} / ${derived.overdueCorrectiveCount}`,
            delta: `Pending evidence · Overdue corrective actions`,
            icon: FolderCheck,
          },
        ]}
      />

      {/* Multi-Dimensional Audit Filters */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#12324D]">
            Audit & Compliance Filters
          </p>
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="text-xs font-semibold text-[#1166A5] hover:underline"
          >
            Reset Filters
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Academic Year</label>
            <select
              aria-label="Academic Year"
              value={filters.academicYear}
              onChange={(e) => setFilter('academicYear', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Academic Years</option>
              {store.academicYears.map((ay) => (
                <option key={ay.id} value={ay.label}>{ay.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Strategic Period</label>
            <select
              aria-label="Strategic Period"
              value={filters.strategicPeriodId}
              onChange={(e) => setFilter('strategicPeriodId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Strategic Periods</option>
              {store.strategicPeriods.map((sp) => (
                <option key={sp.id} value={sp.id}>{sp.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Reporting Period</label>
            <select
              aria-label="Reporting Period"
              value={filters.reportingPeriod}
              onChange={(e) => setFilter('reportingPeriod', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Reporting Periods</option>
              {store.reportingCycles
                .filter((c) => c.periodType !== 'strategic')
                .map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Organizational Unit</label>
            <select
              aria-label="Organizational Unit"
              value={filters.orgUnitId}
              onChange={(e) => setFilter('orgUnitId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Authorized Units</option>
              {scope.orgUnits.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Audit Assignment</label>
            <select
              aria-label="Audit Assignment"
              value={filters.assignmentId}
              onChange={(e) => setFilter('assignmentId', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Assignments</option>
              {scope.assignments.map((a) => (
                <option key={a.id} value={a.id}>{a.code}: {a.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Finding Severity</label>
            <select
              aria-label="Finding Severity"
              value={filters.severity}
              onChange={(e) => setFilter('severity', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High (Major)</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Audit Status</label>
            <select
              aria-label="Audit Status"
              value={filters.auditStatus}
              onChange={(e) => setFilter('auditStatus', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="issued">Issued</option>
              <option value="in_progress">In Progress</option>
              <option value="overdue">Overdue</option>
              <option value="completed">Completed</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {/* 14 Dashboard KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-7">
        <AuditorMetricTile
          label="Total Reports Reviewed"
          value={derived.totalReportsReviewed}
          sublabel="Independent inspections recorded"
          tone="blue"
          onClick={() => navigate('/auditor/reports/submitted')}
        />
        <AuditorMetricTile
          label="Pending Audit Reviews"
          value={derived.pendingAuditReviews}
          sublabel="Submitted reports awaiting check"
          tone="amber"
          onClick={() => navigate('/auditor/reports/submitted')}
        />
        <AuditorMetricTile
          label="Verified Reports"
          value={derived.verifiedReports}
          sublabel="Verified complete & consistent"
          tone="emerald"
          onClick={() => navigate('/auditor/reports/approved')}
        />
        <AuditorMetricTile
          label="Reports Requiring Further Review"
          value={derived.reportsRequiringFurtherReview}
          sublabel="Flagged or inconsistent reports"
          tone="rose"
          onClick={() => navigate('/auditor/reports/submitted')}
        />
        <AuditorMetricTile
          label="Total Audit Findings"
          value={derived.totalAuditFindings}
          sublabel="Authorized scope findings"
          tone="blue"
          onClick={() => navigate('/auditor/findings')}
        />
        <AuditorMetricTile
          label="Critical Findings"
          value={derived.criticalFindingsCount}
          sublabel="Immediate executive attention"
          tone="rose"
          onClick={() => navigate('/auditor/findings/critical')}
        />
        <AuditorMetricTile
          label="Major Findings"
          value={derived.majorFindingsCount}
          sublabel="High-severity audit issues"
          tone="amber"
          onClick={() => navigate('/auditor/findings/critical')}
        />
        <AuditorMetricTile
          label="Minor Findings"
          value={derived.minorFindingsCount}
          sublabel="Medium & low severity findings"
          tone="slate"
          onClick={() => navigate('/auditor/findings')}
        />
        <AuditorMetricTile
          label="Pending Corrective Actions"
          value={derived.pendingCorrectiveCount}
          sublabel="Active remediation measures"
          tone="amber"
          onClick={() => navigate('/auditor/corrective/pending')}
        />
        <AuditorMetricTile
          label="Overdue Corrective Actions"
          value={derived.overdueCorrectiveCount}
          sublabel="Past agreed remediation deadline"
          tone="rose"
          onClick={() => navigate('/auditor/corrective/overdue')}
        />
        <AuditorMetricTile
          label="Evidence Pending Verification"
          value={derived.evidencePendingCount}
          sublabel="Awaiting auditor examination"
          tone="amber"
          onClick={() => navigate('/auditor/evidence/pending')}
        />
        <AuditorMetricTile
          label="Verified Evidence"
          value={derived.verifiedEvidenceCount}
          sublabel="Substantiated audit artifacts"
          tone="emerald"
          onClick={() => navigate('/auditor/evidence/verified')}
        />
        <AuditorMetricTile
          label="Reporting Compliance Rate"
          value={`${derived.compliance.overallRate}%`}
          sublabel={`${derived.compliance.compliantObligations}/${derived.compliance.totalObligations} obligations met`}
          tone={derived.compliance.overallRate >= 80 ? 'emerald' : 'amber'}
          onClick={() => navigate('/auditor/planning/scope')}
        />
        <AuditorMetricTile
          label="Completed Audit Assignments"
          value={`${derived.completedAssignmentsCount}/${derived.totalAssignmentsCount}`}
          sublabel="Completed vs total assigned"
          tone="purple"
          onClick={() => navigate('/auditor/planning/assignments')}
        />
      </div>

      {/* 8 Dashboard Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Audit Findings by Severity"
          subtitle="Distribution across Critical, High (Major), Medium & Low"
          unit="Findings"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/findings')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Open Register
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.findingsBySeverityChart}
            xKey="severity"
            bars={[{ key: 'count', name: 'Findings', color: '#DC4652' }]}
          />
        </ChartCard>

        <ChartCard
          title="Audit Findings by Organizational Unit"
          subtitle="Open vs resolved/closed findings across audited units"
          unit="Findings"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/findings')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Filter by Unit
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.findingsByUnitChart}
            xKey="unit"
            bars={[
              { key: 'open', name: 'Open / Active', color: '#E99A21' },
              { key: 'closed', name: 'Resolved / Closed', color: '#16A36A' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Monthly Audit Trends"
          subtitle="Findings logged, reports inspected & evidence verifications by month"
          unit="Records"
        >
          <TrendLineChart
            data={derived.monthlyTrendsChart}
            xKey="month"
            lines={[
              { key: 'findings', name: 'Findings Logged', color: '#DC4652' },
              { key: 'inspections', name: 'Reports Inspected', color: '#1166A5' },
              { key: 'verifications', name: 'Evidence Verified', color: '#16A36A' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Corrective Action Completion"
          subtitle="Independent closure verification vs pending & overdue actions"
          unit="Actions"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/corrective/required')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Track Actions
            </button>
          }
        >
          <DistributionPieChart data={derived.correctiveCompletionChart} />
        </ChartCard>

        <ChartCard
          title="Evidence Verification Results"
          subtitle="Verification decisions across authorized supporting documents"
          unit="Docs"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/evidence')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Verify Docs
            </button>
          }
        >
          <DistributionPieChart data={derived.evidenceVerificationChart} />
        </ChartCard>

        <ChartCard
          title="Reporting Compliance by Organizational Unit"
          subtitle="Timely submission rate (%) against applicable period obligations"
          unit="%"
        >
          <ComparisonBarChart
            data={derived.complianceByUnitChart}
            xKey="unit"
            bars={[{ key: 'complianceRate', name: 'Compliance Rate (%)', color: '#1166A5' }]}
          />
        </ChartCard>

        <ChartCard
          title="Performance Evaluation Results"
          subtitle="Independent ratings across plans, KPIs, objectives & action plans"
          unit="Evaluations"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/evaluation/kpis')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              Evaluations
            </button>
          }
        >
          <ComparisonBarChart
            data={derived.evaluationResultsChart}
            xKey="rating"
            bars={[{ key: 'count', name: 'Evaluations', color: '#7C3AED' }]}
          />
        </ChartCard>

        <ChartCard
          title="Audit Assignment Completion"
          subtitle="Progress across authorized institutional audit engagements"
          unit="Assignments"
          rightSlot={
            <button type="button" onClick={() => navigate('/auditor/planning/assignments')} className="text-xs font-semibold text-[#1166A5] hover:underline">
              View Assignments
            </button>
          }
        >
          <DistributionPieChart data={derived.assignmentCompletionChart} />
        </ChartCard>
      </div>

      {/* 10 Actionable Audit Monitoring Panels */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AuditPanel
          title="Critical Findings Requiring Immediate Attention"
          count={derived.criticalAttentionFindings.length}
          icon={AlertTriangle}
          tone="rose"
          actionLabel="Critical Findings"
          onAction={() => navigate('/auditor/findings/critical')}
          emptyText="No open critical findings in current filter."
        >
          {derived.criticalAttentionFindings.slice(0, 4).map((f) => (
            <AuditPanelRow
              key={f.id}
              title={`${f.code}: ${f.title}`}
              subtitle={`${f.orgUnitName} · Deadline ${f.responseDeadline || 'TBD'}`}
              badge={<StatusBadge status={f.severity} />}
              onClick={() => navigate('/auditor/findings/critical')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Recently Created Audit Findings"
          count={derived.recentFindings.length}
          icon={ClipboardCheck}
          tone="amber"
          actionLabel="All Findings"
          onAction={() => navigate('/auditor/findings')}
          emptyText="No audit findings recorded."
        >
          {derived.recentFindings.slice(0, 4).map((f) => (
            <AuditPanelRow
              key={f.id}
              title={`${f.code}: ${f.title}`}
              subtitle={`${f.orgUnitName} · ${f.createdAt}`}
              badge={<StatusBadge status={f.status} />}
              onClick={() => navigate('/auditor/findings')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Corrective Actions Approaching Deadlines"
          count={derived.approachingActions.length}
          icon={Clock}
          tone="amber"
          actionLabel="Pending Actions"
          onAction={() => navigate('/auditor/corrective/pending')}
          emptyText="No corrective actions due within 14 days."
        >
          {derived.approachingActions.slice(0, 4).map((a) => (
            <AuditPanelRow
              key={a.id}
              title={a.title}
              subtitle={`${a.orgUnitName} · Assigned to ${a.assignedTo} · Due ${a.dueDate}`}
              badge={<StatusBadge status={a.status} />}
              onClick={() => navigate('/auditor/corrective/pending')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Overdue Corrective Actions"
          count={derived.overdueActions.length}
          icon={Wrench}
          tone="rose"
          actionLabel="Overdue Queue"
          onAction={() => navigate('/auditor/corrective/overdue')}
          emptyText="No overdue corrective actions."
        >
          {derived.overdueActions.slice(0, 4).map((a) => (
            <AuditPanelRow
              key={a.id}
              title={a.title}
              subtitle={`${a.orgUnitName} · Due ${a.dueDate} · ${a.assignedTo}`}
              badge={<StatusBadge status="overdue" />}
              onClick={() => navigate('/auditor/corrective/overdue')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Reports Awaiting Inspection"
          count={derived.reportsAwaitingInspection.length}
          icon={FileSearch}
          tone="blue"
          actionLabel="Inspect Reports"
          onAction={() => navigate('/auditor/reports/submitted')}
          emptyText="All submitted reports in scope have been inspected."
        >
          {derived.reportsAwaitingInspection.slice(0, 4).map((r) => (
            <AuditPanelRow
              key={r.id}
              title={`${r.code}: ${r.title}`}
              subtitle={`${r.orgUnitName} · ${r.reportingPeriod}`}
              badge={<StatusBadge status={r.status} />}
              onClick={() => navigate('/auditor/reports/submitted')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Evidence Awaiting Verification"
          count={derived.evidenceAwaitingVerification.length}
          icon={FolderCheck}
          tone="amber"
          actionLabel="Verify Evidence"
          onAction={() => navigate('/auditor/evidence/pending')}
          emptyText="No supporting evidence awaiting verification."
        >
          {derived.evidenceAwaitingVerification.slice(0, 4).map((e) => (
            <AuditPanelRow
              key={e.id}
              title={e.title}
              subtitle={`${e.orgUnitName} · ${e.fileName} · ${e.uploadedAt}`}
              badge={<StatusBadge status={e.verificationStatus} />}
              onClick={() => navigate('/auditor/evidence/pending')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Organizational Units With Reporting Compliance Issues"
          count={derived.unitsWithComplianceIssues.length}
          icon={Building2}
          tone="rose"
          actionLabel="View Scope Coverage"
          onAction={() => navigate('/auditor/planning/scope')}
          emptyText="All monitored units met 100% of applicable reporting obligations."
        >
          {derived.unitsWithComplianceIssues.slice(0, 4).map((u) => (
            <AuditPanelRow
              key={u.orgUnitId}
              title={`${u.code}: ${u.orgUnitName}`}
              subtitle={`${u.met}/${u.obligations} reporting obligations met on time (${u.lateOrMissing} late/missing)`}
              badge={<StatusBadge status={u.complianceRate < 50 ? 'critical' : 'warning'} />}
              onClick={() => navigate('/auditor/planning/scope')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Recently Completed Audit Assignments"
          count={derived.completedAssignments.length}
          icon={CalendarCheck}
          tone="emerald"
          actionLabel="Audit Assignments"
          onAction={() => navigate('/auditor/planning/assignments')}
          emptyText="No completed audit assignments yet."
        >
          {derived.completedAssignments.slice(0, 4).map((a) => (
            <AuditPanelRow
              key={a.id}
              title={`${a.code}: ${a.title}`}
              subtitle={`${a.orgUnitName} · Completed ${a.completedAt || a.dueDate}`}
              badge={<StatusBadge status={a.status} />}
              onClick={() => navigate('/auditor/planning/assignments')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Audit Recommendations Requiring Follow-Up"
          count={derived.recommendationsRequiringFollowUp.length}
          icon={CheckCircle2}
          tone="blue"
          actionLabel="Follow-Up Register"
          onAction={() => navigate('/auditor/findings')}
          emptyText="All issued audit recommendations have been resolved."
        >
          {derived.recommendationsRequiringFollowUp.slice(0, 4).map((f) => (
            <AuditPanelRow
              key={f.id}
              title={`${f.code}: ${f.recommendation}`}
              subtitle={`${f.orgUnitName} · ${f.title}`}
              badge={<StatusBadge status={f.status} />}
              onClick={() => navigate('/auditor/findings')}
            />
          ))}
        </AuditPanel>

        <AuditPanel
          title="Recent Audit Activities and Notifications"
          count={derived.auditorNotifications.length + derived.recentAuditActivities.length}
          icon={Bell}
          tone="blue"
          actionLabel="Notifications & Trail"
          onAction={() => navigate('/auditor/notifications')}
          emptyText="No recent audit notifications or activity events."
        >
          {derived.auditorNotifications.slice(0, 2).map((n) => (
            <AuditPanelRow
              key={n.id}
              title={n.title}
              subtitle={n.message}
              badge={<StatusBadge status={n.type} />}
              onClick={() => navigate(n.linkPath || '/auditor/notifications')}
            />
          ))}
          {derived.recentAuditActivities.slice(0, 2).map((a) => (
            <AuditPanelRow
              key={a.id}
              title={`${a.action} · ${a.actorName}`}
              subtitle={a.summary}
              badge={<Activity className="h-3.5 w-3.5 text-[#1166A5]" />}
              onClick={() => navigate('/auditor/trail/activity')}
            />
          ))}
        </AuditPanel>
      </div>
    </div>
  );
};

const AuditPanel: React.FC<{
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

const AuditPanelRow: React.FC<{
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
