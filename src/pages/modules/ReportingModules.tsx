import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { ReportPreviewModal } from '@/components/reports/ReportPreviewModal';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import { EvidenceDocument, OrgUnit, PerformanceReport } from '@/types/domain';
import { exportToCsv, exportToExcel } from '@/utils/export';
import huLogo from '@/assets/hu-logo.jpg';

const reportSchema = z.object({
  title: z.string().min(5, 'Report title is required'),
  reportType: z.enum(['quarterly', 'midterm', 'annual', 'institutional', 'donor']),
  reportingPeriod: z.string().min(3, 'Reporting period is required'),
  objectiveId: z.string().min(1, 'Strategic objective is required'),
  kpiId: z.string().min(1, 'Assigned KPI is required'),
  plannedTarget: z.coerce.number().min(0.01, 'Planned target must be positive'),
  actualAchievement: z.coerce.number().min(0, 'Actual achievement cannot be negative'),
  activitiesCompleted: z.string().min(10, 'Describe completed activities'),
  challenges: z.string().min(3, 'Describe key challenges'),
  gapReasons: z.string().min(3, 'Explain any performance gaps'),
  correctiveMeasures: z.string().min(3, 'Provide corrective measures'),
  narrativeSummary: z.string().min(10, 'Provide narrative summary'),
});

type ReportFormValues = z.infer<typeof reportSchema>;

// ------------------------------------------------------------------
// PERFORMANCE REPORTING WORKSPACE (Requirement 1 & 3)
// ------------------------------------------------------------------
export const PerformanceReportsWorkspace: React.FC<{
  mode?:
    | 'all'
    | 'create'
    | 'drafts'
    | 'quarterly'
    | 'midterm'
    | 'annual'
    | 'submitted'
    | 'pending'
    | 'returned'
    | 'approved'
    | 'historical'
    | 'consolidated';
  scopeToUnit?: boolean;
}> = ({ mode = 'all', scopeToUnit = false }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canReview, canApprove, canSubmit, canExport } = useAuth();
  const { notify } = useToast();

  const [formOpen, setFormOpen] = useState(mode === 'create');
  const [editingReport, setEditingReport] = useState<PerformanceReport | null>(null);
  const [previewReport, setPreviewReport] = useState<PerformanceReport | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    report: PerformanceReport;
    decision: 'approved' | 'returned';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string>('');

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      reportType: mode === 'midterm' ? 'midterm' : mode === 'annual' ? 'annual' : 'quarterly',
      reportingPeriod: 'FY 2026/27 Quarter 2',
      objectiveId: '',
      kpiId: '',
      plannedTarget: 85,
      actualAchievement: 88,
    },
  });

  const watchedTarget = watch('plannedTarget');
  const watchedActual = watch('actualAchievement');
  const computedPct = watchedTarget
    ? Number(((Number(watchedActual || 0) / Number(watchedTarget)) * 100).toFixed(1))
    : 0;

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load performance reports." onRetry={() => refetch()} />;

  const reports = store.reports.filter((r) => {
    if (scopeToUnit && user?.role === 'DEPARTMENT_HEAD' && r.orgUnitId !== user.orgUnitId) {
      return false;
    }
    if (scopeToUnit && user?.role === 'DEAN') {
      const childIds = store.orgUnits
        .filter((o) => o.parentId === user.orgUnitId)
        .map((o) => o.id);
      if (![user.orgUnitId, ...childIds].includes(r.orgUnitId)) return false;
    }
    if (mode === 'drafts') return r.status === 'draft';
    if (mode === 'quarterly') return r.reportType === 'quarterly';
    if (mode === 'midterm') return r.reportType === 'midterm';
    if (mode === 'annual') return r.reportType === 'annual';
    if (mode === 'submitted') return r.status === 'submitted' || r.status === 'under_review';
    if (mode === 'pending') return r.status === 'submitted' || r.status === 'under_review';
    if (mode === 'returned') return r.status === 'returned';
    if (mode === 'approved' || mode === 'consolidated' || mode === 'historical') {
      return r.status === 'approved';
    }
    return true;
  });

  const evidenceForReport = (report: PerformanceReport) =>
    store.evidence.filter((ev) => report.evidenceIds.includes(ev.id) || ev.reportId === report.id);

  const orgUnitOptions = Array.from(
    new Map(reports.map((r) => [r.orgUnitId, r.orgUnitName])).entries()
  ).map(([value, label]) => ({ value, label }));
  const periodOptions = Array.from(new Set(reports.map((r) => r.reportingPeriod))).map((p) => ({
    value: p,
    label: p,
  }));
  const statusOptions = Array.from(new Set(reports.map((r) => r.status))).map((s) => ({
    value: s,
    label: s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  }));
  const typeOptions = Array.from(new Set(reports.map((r) => r.reportType))).map((t) => ({
    value: t,
    label: t.replace(/\b\w/g, (c) => c.toUpperCase()),
  }));

  const reportFilters: TableFilterConfig<PerformanceReport>[] = [
    { key: 'orgUnit', label: 'Organizational Unit', options: orgUnitOptions, predicate: (r, v) => r.orgUnitId === v },
    { key: 'period', label: 'Reporting Period', options: periodOptions, predicate: (r, v) => r.reportingPeriod === v },
    { key: 'status', label: 'Status', options: statusOptions, predicate: (r, v) => r.status === v },
    { key: 'type', label: 'Report Type', options: typeOptions, predicate: (r, v) => r.reportType === v },
  ];

  const pendingCount = reports.filter((r) => r.status === 'submitted' || r.status === 'under_review').length;
  const approvedCount = reports.filter((r) => r.status === 'approved').length;
  const returnedCount = reports.filter((r) => r.status === 'returned').length;
  const draftCount = reports.filter((r) => r.status === 'draft').length;

  const openEditor = (report?: PerformanceReport) => {
    if (report) {
      if (report.status === 'approved') {
        notify({
          type: 'warning',
          title: 'Finalized Report Locked',
          message: 'Approved reports cannot be edited. Create a new version through the correction workflow.',
        });
        return;
      }
      setEditingReport(report);
      setSelectedEvidenceId(report.evidenceIds[0] || '');
      reset({
        title: report.title,
        reportType: report.reportType,
        reportingPeriod: report.reportingPeriod,
        objectiveId: report.objectiveId,
        kpiId: report.kpiId,
        plannedTarget: report.plannedTarget,
        actualAchievement: report.actualAchievement,
        activitiesCompleted: report.activitiesCompleted,
        challenges: report.challenges,
        gapReasons: report.gapReasons,
        correctiveMeasures: report.correctiveMeasures,
        narrativeSummary: report.narrativeSummary,
      });
    } else {
      setEditingReport(null);
      setSelectedEvidenceId('');
      reset({
        title: '',
        reportType: mode === 'midterm' ? 'midterm' : mode === 'annual' ? 'annual' : 'quarterly',
        reportingPeriod: 'FY 2026/27 Quarter 2',
        objectiveId: store.objectives[0]?.id || 'obj-1',
        kpiId: store.kpis[0]?.id || 'kpi-1',
        plannedTarget: 85,
        actualAchievement: 82,
        activitiesCompleted: '',
        challenges: '',
        gapReasons: '',
        correctiveMeasures: '',
        narrativeSummary: '',
      });
    }
    setFormOpen(true);
  };

  const handleSave = async (values: ReportFormValues, submitStatus: 'draft' | 'submitted') => {
    if (saving) return;
    setSaving(true);
    try {
      const pct = values.plannedTarget
        ? Number(((values.actualAchievement / values.plannedTarget) * 100).toFixed(1))
        : 0;
      await spmsService.saveReport({
        id: editingReport?.id,
        ...values,
        academicYear: store.settings.currentAcademicYear,
        orgUnitId: editingReport?.orgUnitId || user?.orgUnitId || 'org-se',
        orgUnitName: editingReport?.orgUnitName || user?.orgUnitName || 'Department of Software Engineering',
        achievementPercent: pct,
        status: submitStatus,
        submittedBy: editingReport?.submittedBy || user?.fullName || 'Focal Person',
        evidenceIds: selectedEvidenceId
          ? [selectedEvidenceId]
          : editingReport?.evidenceIds || [],
      });
      notify({
        type: 'success',
        title: submitStatus === 'draft' ? 'Report Saved as Draft' : editingReport ? 'Corrected Report Resubmitted' : 'Report Submitted for Review',
        message: values.title,
      });
      setFormOpen(false);
      setEditingReport(null);
      setSelectedEvidenceId('');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Save Report',
        message: err instanceof Error ? err.message : 'Check the report details and try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (report: PerformanceReport, format: 'pdf' | 'xlsx' | 'csv' = 'pdf') => {
    setDownloadingId(report.id);
    try {
      await spmsService.downloadReportFile(report.id, format, report.code);
      notify({
        type: 'success',
        title: 'Report Downloaded',
        message: `${report.code} exported as ${format.toUpperCase()}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Unable to export this report.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const openReview = (report: PerformanceReport, decision: 'approved' | 'returned') => {
    setReviewTarget({ report, decision });
    setReviewComment('');
    setReviewError('');
  };

  const submitReview = async () => {
    if (!reviewTarget || reviewSaving) return;
    if (reviewTarget.decision === 'returned' && reviewComment.trim().length < 5) {
      setReviewError('A correction comment (at least 5 characters) is required when returning a report.');
      return;
    }
    setReviewSaving(true);
    setReviewError('');
    try {
      await spmsService.reviewReport(
        reviewTarget.report.id,
        reviewTarget.decision,
        user?.fullName || 'Reviewer',
        reviewComment.trim() || undefined
      );
      notify({
        type: reviewTarget.decision === 'approved' ? 'success' : 'warning',
        title: reviewTarget.decision === 'approved' ? 'Report Approved' : 'Report Returned for Correction',
        message: reviewTarget.decision === 'approved'
          ? `${reviewTarget.report.code} is now a finalized institutional record.`
          : `${reviewTarget.report.code} returned to ${reviewTarget.report.orgUnitName}.`,
      });
      setReviewComment('');
      setReviewTarget(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Review could not be recorded.';
      setReviewError(message);
      notify({ type: 'error', title: 'Review Action Failed', message });
    } finally {
      setReviewSaving(false);
    }
  };

  const columns: TableColumn<PerformanceReport>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Report Title',
      accessor: (r) => `${r.title} ${r.orgUnitName} ${r.reportingPeriod}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.orgUnitName} · {r.reportingPeriod} · v{r.version}
          </p>
        </div>
      ),
    },
    { key: 'reportType', header: 'Type', accessor: (r) => r.reportType, render: (r) => <StatusBadge status={r.reportType} /> },
    {
      key: 'achievementPercent',
      header: 'Achievement',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <span className="font-bold text-[#1166A5]">
          {r.achievementPercent}% <span className="text-[10px] font-normal text-[#64748B]">({r.actualAchievement}/{r.plannedTarget})</span>
        </span>
      ),
    },
    {
      key: 'reviewMeta',
      header: 'Review Metadata',
      accessor: (r) => `${r.reviewedBy || ''} ${r.reviewedAt || ''}`,
      render: (r) =>
        r.reviewedBy ? (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{r.reviewedBy}</p>
            <p className="text-[#64748B]">{r.reviewedAt ? new Date(r.reviewedAt).toLocaleString() : ''}</p>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">Awaiting review</span>
        ),
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Workflow Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setPreviewReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> Preview
          </button>
          {(r.status === 'draft' || r.status === 'returned') && canSubmit('reports') && (
            <button
              type="button"
              onClick={() => openEditor(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
            >
              <RotateCcw className="h-3 w-3" /> {r.status === 'returned' ? 'Resubmit' : 'Edit / Submit'}
            </button>
          )}
          {(r.status === 'submitted' || r.status === 'under_review') && user?.role !== 'AUDITOR' && (
            <>
              {canApprove('reports') && (
                <button
                  type="button"
                  onClick={() => openReview(r, 'approved')}
                  className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
                >
                  Approve
                </button>
              )}
              {(canReview('reports') || canApprove('reports')) && (
                <button
                  type="button"
                  onClick={() => openReview(r, 'returned')}
                  className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                >
                  Return
                </button>
              )}
            </>
          )}
          {r.status === 'approved' && canExport('reports') && (
            <button
              type="button"
              disabled={downloadingId === r.id}
              onClick={() => handleDownload(r, 'pdf')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              <Download className="h-3 w-3" /> {downloadingId === r.id ? 'Preparing...' : 'PDF'}
            </button>
          )}
        </div>
      ),
    },
  ];

  const previewEvidence = previewReport ? evidenceForReport(previewReport) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            Performance Reports ({mode.toUpperCase()})
          </h2>
          <p className="text-xs text-[#64748B]">
            Quarterly, Midterm & Annual accomplishment reporting, evidence verification, review & consolidation.
          </p>
        </div>
        {canCreate('reports') && (
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Plus className="h-4 w-4" />
            Create Accomplishment Report
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Reports</p>
          <p className="mt-1 text-2xl font-bold text-[#12324D]">{reports.length}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Pending Review</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{pendingCount}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Approved</p>
          <p className="mt-1 text-2xl font-bold text-[#16A36A]">{approvedCount}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Returned / Drafts</p>
          <p className="mt-1 text-2xl font-bold text-[#DC4652]">{returnedCount} / {draftCount}</p>
        </div>
      </div>

      <DataTable
        data={reports}
        columns={columns}
        rowKey={(r) => r.id}
        filters={reportFilters}
        searchPlaceholder="Search reports by code, title, unit, period..."
        exportFilename={`hu-reports-${mode}`}
        canExportData={canExport('reports')}
        onRowClick={(r) => setPreviewReport(r)}
      />

      {/* Report Creation / Resubmission Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingReport ? `Edit / Resubmit Report (${editingReport.code})` : 'Create Performance Accomplishment Report'}
        subtitle="Complete planned vs actual metrics, challenges, corrective actions & evidence"
        size="xl"
      >
        <form className="space-y-4">
          {editingReport?.status === 'returned' && editingReport.reviewerComment && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <p className="font-semibold">Returned for correction — reviewer remarks</p>
              <p className="mt-1">{editingReport.reviewerComment}</p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Report Title *</label>
              <input {...register('title')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Q2 Performance Accomplishment Report" />
              {errors.title && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.title.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Report Type</label>
              <select {...register('reportType')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="quarterly">Quarterly</option>
                <option value="midterm">Midterm</option>
                <option value="annual">Annual</option>
                <option value="institutional">Institutional</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Reporting Period *</label>
              <input {...register('reportingPeriod')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              {errors.reportingPeriod && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.reportingPeriod.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Objective *</label>
              <select {...register('objectiveId')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
              </select>
              {errors.objectiveId && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.objectiveId.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned KPI *</label>
              <select {...register('kpiId')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.kpis.map((k) => <option key={k.id} value={k.id}>{k.code}: {k.title}</option>)}
              </select>
              {errors.kpiId && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.kpiId.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Planned Target *</label>
              <input type="number" step="0.1" {...register('plannedTarget')} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              {errors.plannedTarget && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.plannedTarget.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Actual Achievement *</label>
              <input type="number" step="0.1" {...register('actualAchievement')} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              {errors.actualAchievement && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.actualAchievement.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Achievement % (Auto)</label>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#1166A5]">
                {computedPct}%
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Activities Completed *</label>
            <textarea rows={2} {...register('activitiesCompleted')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            {errors.activitiesCompleted && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.activitiesCompleted.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Challenges *</label>
              <textarea rows={2} {...register('challenges')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              {errors.challenges && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.challenges.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Reasons for Performance Gaps *</label>
              <textarea rows={2} {...register('gapReasons')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              {errors.gapReasons && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.gapReasons.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Corrective Measures *</label>
              <textarea rows={2} {...register('correctiveMeasures')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              {errors.correctiveMeasures && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.correctiveMeasures.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Attach Supporting Evidence</label>
              <select
                value={selectedEvidenceId}
                onChange={(e) => setSelectedEvidenceId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Select uploaded evidence document...</option>
                {store.evidence.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.fileName})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Evidence documents are attached to the report for reviewer verification.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Narrative Summary *</label>
            <textarea rows={2} {...register('narrativeSummary')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            {errors.narrativeSummary && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.narrativeSummary.message}</p>}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit((vals) => handleSave(vals, 'draft'))}
              className="rounded-xl border border-[#1166A5] px-4 py-2 text-xs font-semibold text-[#1166A5] hover:bg-sky-50 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit((vals) => handleSave(vals, 'submitted'))}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {saving ? 'Submitting...' : editingReport?.status === 'returned' ? 'Resubmit Report' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Approve / Return Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => {
          if (!reviewSaving) {
            setReviewTarget(null);
            setReviewError('');
          }
        }}
        title={reviewTarget?.decision === 'approved' ? 'Approve Performance Report' : 'Return Report for Correction'}
        subtitle={reviewTarget ? `${reviewTarget.report.code} · ${reviewTarget.report.orgUnitName} · ${reviewTarget.report.reportingPeriod}` : undefined}
        size="md"
      >
        <div className="space-y-4">
          {reviewTarget && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
              <p>Version: <strong className="text-[#12324D]">v{reviewTarget.report.version}</strong></p>
              <p>Submitted by: <strong className="text-[#12324D]">{reviewTarget.report.submittedBy}</strong></p>
              <p>Achievement: <strong className="text-[#12324D]">{reviewTarget.report.achievementPercent}%</strong></p>
              <p>Evidence attached: <strong className="text-[#12324D]">{evidenceForReport(reviewTarget.report).length}</strong></p>
            </div>
          )}
          <p className="text-xs text-[#64748B]">
            {reviewTarget?.decision === 'approved'
              ? 'Approving consolidates these verified accomplishments into university-wide performance dashboards and finalizes this report version.'
              : 'Specify exact gaps or missing evidence so the submitting unit can revise and resubmit.'}
          </p>
          <textarea
            rows={3}
            value={reviewComment}
            onChange={(e) => {
              setReviewComment(e.target.value);
              if (reviewError) setReviewError('');
            }}
            placeholder={
              reviewTarget?.decision === 'approved'
                ? 'Optional approval remarks...'
                : 'Required: describe corrections or missing evidence...'
            }
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          {reviewError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {reviewError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={reviewSaving}
              onClick={() => {
                setReviewTarget(null);
                setReviewError('');
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reviewSaving}
              onClick={submitReview}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                reviewTarget?.decision === 'approved' ? 'bg-[#16A36A]' : 'bg-[#DC4652]'
              }`}
            >
              {reviewSaving
                ? 'Recording Decision...'
                : `Confirm ${reviewTarget?.decision === 'approved' ? 'Approval' : 'Return'}`}
            </button>
          </div>
        </div>
      </Modal>

      <ReportPreviewModal
        report={previewReport}
        onClose={() => setPreviewReport(null)}
        evidence={previewEvidence}
        canDownloadPdf={Boolean(previewReport && canExport('reports'))}
        downloadingPdf={Boolean(previewReport && downloadingId === previewReport.id)}
        onDownloadPdf={() => {
          if (previewReport) void handleDownload(previewReport, 'pdf');
        }}
      />
    </div>
  );
};

// ------------------------------------------------------------------
// ORGANIZATIONAL PERFORMANCE COMPARISON (Requirement 3 & 8)
// ------------------------------------------------------------------
export const OrganizationalPerformanceWorkspace: React.FC<{
  unitFilter?: OrgUnit['type'] | 'all';
  viewMode?: 'monitoring' | 'trends' | 'comparison' | 'yoy';
}> = ({ unitFilter = 'all', viewMode = 'monitoring' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const [selectedUnit, setSelectedUnit] = useState<OrgUnit | null>(null);
  const [targetScore, setTargetScore] = useState(85);
  const [comparisonMetric, setComparisonMetric] = useState<
    'performanceScore' | 'kpiAchievement' | 'actionPlanProgress' | 'objectiveAchievement'
  >('performanceScore');
  const [comparisonCategory, setComparisonCategory] = useState<OrgUnit['type'] | 'all'>('all');

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load organizational performance." onRetry={() => refetch()} />;

  const units = store.orgUnits.filter((u) =>
    unitFilter === 'all' ? u.type !== 'university' : u.type === unitFilter
  );

  const childrenByParent = new Map<string, string[]>();
  store.orgUnits.forEach((unit) => {
    if (!unit.parentId) return;
    const list = childrenByParent.get(unit.parentId) || [];
    list.push(unit.id);
    childrenByParent.set(unit.parentId, list);
  });
  const scopeIdsFor = (unitId: string): string[] => {
    const ids = [unitId];
    const queue = [unitId];
    while (queue.length) {
      const current = queue.shift() as string;
      (childrenByParent.get(current) || []).forEach((childId) => {
        ids.push(childId);
        queue.push(childId);
      });
    }
    return ids;
  };

  const fiscalYearOf = (period: string): string => {
    const match = period.match(/FY\s*(\d{4}\/\d{2})/i);
    return match ? `FY ${match[1]}` : period;
  };

  const metrics = units
    .map((unit) => {
      const scopeIds = scopeIdsFor(unit.id);
      const unitKpis = store.kpis.filter((k) => scopeIds.includes(k.orgUnitId));
      const unitPlans = store.actionPlans.filter((ap) => scopeIds.includes(ap.orgUnitId));
      const unitReports = store.reports.filter((r) => scopeIds.includes(r.orgUnitId));
      const unitObjectives = store.objectives.filter((o) => scopeIds.includes(o.assignedUnitId));
      const approvedReports = unitReports
        .filter((r) => r.status === 'approved')
        .sort((a, b) => a.reportingPeriod.localeCompare(b.reportingPeriod));
      const kpiAchievement = unitKpis.length
        ? Number((unitKpis.reduce((sum, k) => sum + k.achievementPercent, 0) / unitKpis.length).toFixed(1))
        : 0;
      const actionPlanProgress = unitPlans.length
        ? Number((unitPlans.reduce((sum, ap) => sum + ap.completionPercent, 0) / unitPlans.length).toFixed(1))
        : 0;
      const objectiveAchievement = unitObjectives.length
        ? Number((unitObjectives.reduce((sum, o) => sum + o.achievementPercent, 0) / unitObjectives.length).toFixed(1))
        : 0;
      const trendDelta = approvedReports.length >= 2
        ? Number(
            (
              approvedReports[approvedReports.length - 1].achievementPercent -
              approvedReports[approvedReports.length - 2].achievementPercent
            ).toFixed(1)
          )
        : Number((unit.performanceScore - targetScore).toFixed(1));
      const reportsByYear = new Map<string, number[]>();
      unitReports.forEach((r) => {
        const year = fiscalYearOf(r.reportingPeriod);
        const list = reportsByYear.get(year) || [];
        list.push(r.achievementPercent);
        reportsByYear.set(year, list);
      });
      const yearAverages = Array.from(reportsByYear.entries())
        .map(([year, values]) => ({
          year,
          avg: Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(1)),
          count: values.length,
        }))
        .sort((a, b) => a.year.localeCompare(b.year));
      const latestYear = yearAverages[yearAverages.length - 1];
      const previousYear = yearAverages[yearAverages.length - 2];
      const yoyDelta = latestYear && previousYear ? Number((latestYear.avg - previousYear.avg).toFixed(1)) : null;
      return {
        unit,
        scopeIds,
        unitKpis,
        unitPlans,
        unitReports,
        unitObjectives,
        approvedReports,
        kpiAchievement,
        actionPlanProgress,
        objectiveAchievement,
        trendDelta,
        yearAverages,
        latestYear,
        previousYear,
        yoyDelta,
      };
    })
    .sort((a, b) => b.unit.performanceScore - a.unit.performanceScore)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  type UnitMetric = (typeof metrics)[number];

  const averageScore = metrics.length
    ? Number((metrics.reduce((sum, m) => sum + m.unit.performanceScore, 0) / metrics.length).toFixed(1))
    : 0;
  const aboveTarget = metrics.filter((m) => m.unit.performanceScore >= targetScore).length;
  const belowTarget = metrics.length - aboveTarget;

  const allReportPeriods = Array.from(new Set(store.reports.map((r) => r.reportingPeriod))).sort();
  const trendSeries = allReportPeriods
    .map((period) => {
      const periodReports = store.reports.filter((r) => r.reportingPeriod === period);
      const scoped = periodReports.filter((r) => metrics.some((m) => m.scopeIds.includes(r.orgUnitId)));
      const avg = scoped.length
        ? Number((scoped.reduce((sum, r) => sum + r.achievementPercent, 0) / scoped.length).toFixed(1))
        : 0;
      const approved = scoped.filter((r) => r.status === 'approved').length;
      return {
        period,
        reports: scoped.length,
        avg,
        approved,
        approvalRate: scoped.length ? Number(((approved / scoped.length) * 100).toFixed(1)) : 0,
      };
    })
    .filter((row) => row.reports > 0);

  const allYears = Array.from(new Set(store.reports.map((r) => fiscalYearOf(r.reportingPeriod)))).sort();
  const yoyOverall = allYears.map((year) => {
    const yearReports = store.reports.filter((r) => fiscalYearOf(r.reportingPeriod) === year);
    const scoped = yearReports.filter((r) => metrics.some((m) => m.scopeIds.includes(r.orgUnitId)));
    const avg = scoped.length
      ? Number((scoped.reduce((sum, r) => sum + r.achievementPercent, 0) / scoped.length).toFixed(1))
      : 0;
    const approved = scoped.filter((r) => r.status === 'approved').length;
    return {
      year,
      reports: scoped.length,
      avg,
      approved,
      approvalRate: scoped.length ? Number(((approved / scoped.length) * 100).toFixed(1)) : 0,
    };
  });
  const yoyOverallDeltas = yoyOverall.map((row, index) => ({
    ...row,
    delta: index > 0 ? Number((row.avg - yoyOverall[index - 1].avg).toFixed(1)) : null,
  }));

  const comparisonMetrics: Array<{ key: typeof comparisonMetric; label: string; color: string }> = [
    { key: 'performanceScore', label: 'Actual Implementation Score', color: '#1166A5' },
    { key: 'kpiAchievement', label: 'KPI Achievement', color: '#16A36A' },
    { key: 'actionPlanProgress', label: 'Action Plan Progress', color: '#E99A21' },
    { key: 'objectiveAchievement', label: 'Strategic Objective Achievement', color: '#7C3AED' },
  ];
  const activeComparisonMetric =
    comparisonMetrics.find((m) => m.key === comparisonMetric) || comparisonMetrics[0];
  const metricValue = (m: UnitMetric, key: typeof comparisonMetric): number =>
    key === 'performanceScore' ? m.unit.performanceScore : Number(m[key] || 0);
  const comparisonMetricsList = metrics
    .filter((m) => comparisonCategory === 'all' || m.unit.type === comparisonCategory)
    .sort((a, b) => metricValue(b, comparisonMetric) - metricValue(a, comparisonMetric));
  const comparisonAverage = comparisonMetricsList.length
    ? Number(
        (
          comparisonMetricsList.reduce((sum, m) => sum + metricValue(m, comparisonMetric), 0) /
          comparisonMetricsList.length
        ).toFixed(1)
      )
    : 0;
  const comparisonLeader = comparisonMetricsList[0];

  const columns: TableColumn<UnitMetric>[] = [
    {
      key: 'rank',
      header: 'Rank',
      accessor: (r) => r.rank,
      align: 'center',
      render: (r) => (
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
            r.rank === 1 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-[#12324D]'
          }`}
        >
          {r.rank}
        </span>
      ),
    },
    { key: 'code', header: 'Code', accessor: (r) => r.unit.code },
    {
      key: 'name',
      header: 'Organizational Unit',
      accessor: (r) => `${r.unit.name} ${r.unit.headName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.unit.name}</p>
          <p className="text-[11px] text-[#64748B]">Head / Focal: {r.unit.headName}</p>
        </div>
      ),
    },
    { key: 'type', header: 'Category', accessor: (r) => r.unit.type, render: (r) => <StatusBadge status={r.unit.type} /> },
    {
      key: 'kpiAchievement',
      header: 'KPI Achievement',
      accessor: (r) => r.kpiAchievement,
      align: 'right',
      render: (r) => <span className="font-semibold text-[#1166A5]">{r.kpiAchievement}%</span>,
    },
    {
      key: 'actionPlanProgress',
      header: 'Action Plan Progress',
      accessor: (r) => r.actionPlanProgress,
      align: 'right',
      render: (r) => <span className="font-semibold text-[#16A36A]">{r.actionPlanProgress}%</span>,
    },
    {
      key: 'performanceScore',
      header: 'Actual Score',
      accessor: (r) => r.unit.performanceScore,
      align: 'right',
      render: (r) => <span className="font-bold text-[#12324D]">{r.unit.performanceScore}%</span>,
    },
    {
      key: 'gap',
      header: `Variance vs ${targetScore}%`,
      accessor: (r) => Number((r.unit.performanceScore - targetScore).toFixed(1)),
      align: 'right',
      render: (r) => {
        const diff = Number((r.unit.performanceScore - targetScore).toFixed(1));
        return (
          <span className={`font-semibold ${diff >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
            {diff >= 0 ? `+${diff}%` : `${diff}%`}
          </span>
        );
      },
    },
    {
      key: 'trend',
      header: 'Trend',
      accessor: (r) => r.trendDelta,
      align: 'right',
      render: (r) => (
        <span className={`font-semibold ${r.trendDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
          {r.trendDelta >= 0 ? `▲ +${r.trendDelta}` : `▼ ${r.trendDelta}`}
          <span className="ml-1 text-[10px] font-normal text-[#64748B]">
            {r.approvedReports.length >= 2 ? 'vs prev period' : 'vs target'}
          </span>
        </span>
      ),
    },
    {
      key: 'activePlansCount',
      header: 'Plans / Reports',
      accessor: (r) => r.unit.activePlansCount,
      align: 'right',
      render: (r) => (
        <span className="text-[11px] text-[#64748B]">
          {r.unit.activePlansCount} plans · {r.unitReports.length} reports
        </span>
      ),
    },
  ];

  const selectedMetric = selectedUnit ? metrics.find((m) => m.unit.id === selectedUnit.id) || null : null;

  const heading =
    viewMode === 'trends'
      ? 'Performance Trends Across Reporting Periods'
      : viewMode === 'comparison'
        ? 'Institutional Performance Comparison'
        : viewMode === 'yoy'
          ? 'Year-over-Year Performance Analysis'
          : `Organizational Performance Monitoring (${unitFilter === 'all' ? 'University-Wide' : `${unitFilter.toUpperCase()}S`})`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading}</h2>
          <p className="text-xs text-[#64748B]">
            {viewMode === 'trends'
              ? 'Track performance movement across reporting periods and identify units improving or declining over time.'
              : viewMode === 'comparison'
                ? 'Compare organizational units side by side on implementation score, KPI achievement, action plan progress and strategic objectives.'
                : viewMode === 'yoy'
                  ? 'Compare performance across fiscal years and measure year-over-year change by organizational unit.'
                  : 'Ranked comparison of actual implementation scores, KPI achievement, action plan progress and trends across Haramaya University units.'}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <label htmlFor="org-perf-target" className="text-[11px] font-semibold text-[#64748B]">
            Institutional Target (%)
          </label>
          <input
            id="org-perf-target"
            type="number"
            min={0}
            max={150}
            value={targetScore}
            onChange={(e) => setTargetScore(Math.min(150, Math.max(0, Number(e.target.value) || 0)))}
            className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-[#12324D]"
          />
        </div>
      </div>

      {viewMode === 'monitoring' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Units Ranked</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{metrics.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Average Score</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{averageScore}%</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">At / Above Target</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">{aboveTarget}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Below Target</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">{belowTarget}</p>
            </div>
          </div>

          <ChartCard title="Planned Benchmark vs Actual Implementation Score" subtitle="Institutional comparison (%)" unit="%">
            <ComparisonBarChart
              data={metrics.map((m) => ({ name: m.unit.code, actual: m.unit.performanceScore, target: targetScore }))}
              xKey="name"
              bars={[
                { key: 'actual', name: 'Actual Score (%)', color: '#1166A5' },
                { key: 'target', name: `Target (${targetScore}%)`, color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </>
      )}

      {viewMode === 'comparison' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <label htmlFor="org-compare-metric" className="text-[11px] font-semibold text-[#64748B]">
                Comparison Metric
              </label>
              <select
                id="org-compare-metric"
                value={comparisonMetric}
                onChange={(e) => setComparisonMetric(e.target.value as typeof comparisonMetric)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-[#12324D]"
              >
                {comparisonMetrics.map((m) => (
                  <option key={m.key} value={m.key}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <label htmlFor="org-compare-category" className="text-[11px] font-semibold text-[#64748B]">
                Unit Category
              </label>
              <select
                id="org-compare-category"
                value={comparisonCategory}
                onChange={(e) => setComparisonCategory(e.target.value as OrgUnit['type'] | 'all')}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-[#12324D]"
              >
                <option value="all">All Units</option>
                <option value="college">Colleges</option>
                <option value="directorate">Directorates</option>
                <option value="department">Departments</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Units Compared</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{comparisonMetricsList.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Average</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{comparisonAverage}%</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Top Performer</p>
              <p className="mt-1 truncate text-sm font-bold text-[#16A36A]">
                {comparisonLeader ? comparisonLeader.unit.code : '—'}
              </p>
              <p className="truncate text-[10px] text-[#64748B]">
                {comparisonLeader ? `${comparisonLeader.unit.name} · ${metricValue(comparisonLeader, comparisonMetric)}%` : ''}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Lowest Performer</p>
              <p className="mt-1 truncate text-sm font-bold text-[#DC4652]">
                {comparisonMetricsList.length
                  ? comparisonMetricsList[comparisonMetricsList.length - 1].unit.code
                  : '—'}
              </p>
              <p className="truncate text-[10px] text-[#64748B]">
                {comparisonMetricsList.length
                  ? `${comparisonMetricsList[comparisonMetricsList.length - 1].unit.name} · ${metricValue(
                      comparisonMetricsList[comparisonMetricsList.length - 1],
                      comparisonMetric
                    )}%`
                  : ''}
              </p>
            </div>
          </div>
          <ChartCard
            title={`${activeComparisonMetric.label} by Organizational Unit`}
            subtitle="Ranked comparison across units (%)"
            unit="%"
          >
            <ComparisonBarChart
              data={comparisonMetricsList.map((m) => ({
                name: m.unit.code,
                actual: metricValue(m, comparisonMetric),
                target: targetScore,
              }))}
              xKey="name"
              bars={[
                { key: 'actual', name: activeComparisonMetric.label, color: activeComparisonMetric.color },
                { key: 'target', name: `Target (${targetScore}%)`, color: '#16A36A' },
              ]}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">
              Side-by-Side Unit Comparison — {activeComparisonMetric.label}
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Rank</th>
                    <th className="px-3 py-2">Organizational Unit</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Actual Score</th>
                    <th className="px-3 py-2 text-right">KPI Achievement</th>
                    <th className="px-3 py-2 text-right">Action Plan Progress</th>
                    <th className="px-3 py-2 text-right">Objective Achievement</th>
                    <th className="px-3 py-2 text-right">Variance vs Target</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonMetricsList.map((m, index) => {
                    const value = metricValue(m, comparisonMetric);
                    const diff = Number((value - targetScore).toFixed(1));
                    return (
                      <tr
                        key={m.unit.id}
                        className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                        onClick={() => setSelectedUnit(m.unit)}
                      >
                        <td className="px-3 py-2 font-bold text-[#12324D]">{index + 1}</td>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#12324D]">{m.unit.name}</p>
                          <p className="text-[10px] text-[#64748B]">{m.unit.code}</p>
                        </td>
                        <td className="px-3 py-2"><StatusBadge status={m.unit.type} /></td>
                        <td className={`px-3 py-2 text-right font-semibold ${comparisonMetric === 'performanceScore' ? 'text-[#1166A5]' : ''}`}>
                          {m.unit.performanceScore}%
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${comparisonMetric === 'kpiAchievement' ? 'text-[#1166A5]' : ''}`}>
                          {m.kpiAchievement}%
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${comparisonMetric === 'actionPlanProgress' ? 'text-[#1166A5]' : ''}`}>
                          {m.actionPlanProgress}%
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${comparisonMetric === 'objectiveAchievement' ? 'text-[#1166A5]' : ''}`}>
                          {m.objectiveAchievement}%
                        </td>
                        <td className={`px-3 py-2 text-right font-bold ${diff >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                          {diff >= 0 ? `+${diff}%` : `${diff}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {viewMode === 'trends' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Periods</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{trendSeries.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Reports Analysed</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">
                {trendSeries.reduce((sum, t) => sum + t.reports, 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Latest Period Avg</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">
                {trendSeries.length ? `${trendSeries[trendSeries.length - 1].avg}%` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Improving Units</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {metrics.filter((m) => m.trendDelta > 0).length}
              </p>
            </div>
          </div>
          <ChartCard title="Average Achievement by Reporting Period" subtitle="Trend across all reporting periods (%)" unit="%">
            <ComparisonBarChart
              data={trendSeries.map((t) => ({ name: t.period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''), avg: t.avg, approval: t.approvalRate }))}
              xKey="name"
              bars={[
                { key: 'avg', name: 'Average Achievement (%)', color: '#1166A5' },
                { key: 'approval', name: 'Approval Rate (%)', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Period Trend Detail</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Reporting Period</th>
                    <th className="px-3 py-2 text-right">Reports</th>
                    <th className="px-3 py-2 text-right">Approved</th>
                    <th className="px-3 py-2 text-right">Approval Rate</th>
                    <th className="px-3 py-2 text-right">Average Achievement</th>
                    <th className="px-3 py-2 text-right">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {trendSeries.map((t, index) => {
                    const prev = index > 0 ? trendSeries[index - 1].avg : null;
                    const delta = prev !== null ? Number((t.avg - prev).toFixed(1)) : null;
                    return (
                      <tr key={t.period} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{t.period}</td>
                        <td className="px-3 py-2 text-right">{t.reports}</td>
                        <td className="px-3 py-2 text-right text-[#16A36A]">{t.approved}</td>
                        <td className="px-3 py-2 text-right">{t.approvalRate}%</td>
                        <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{t.avg}%</td>
                        <td className={`px-3 py-2 text-right font-semibold ${delta === null ? 'text-[#64748B]' : delta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                          {delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta} pp`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Unit Performance Trend Summary</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Organizational Unit</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Reports</th>
                    <th className="px-3 py-2 text-right">Approved</th>
                    <th className="px-3 py-2 text-right">Average Achievement</th>
                    <th className="px-3 py-2 text-right">Trend</th>
                  </tr>
                </thead>
                <tbody>
                  {[...metrics]
                    .filter((m) => m.unitReports.length > 0)
                    .sort((a, b) => b.trendDelta - a.trendDelta)
                    .map((m) => (
                      <tr
                        key={m.unit.id}
                        className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                        onClick={() => setSelectedUnit(m.unit)}
                      >
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{m.unit.name}</td>
                        <td className="px-3 py-2"><StatusBadge status={m.unit.type} /></td>
                        <td className="px-3 py-2 text-right">{m.unitReports.length}</td>
                        <td className="px-3 py-2 text-right">{m.approvedReports.length}</td>
                        <td className="px-3 py-2 text-right font-bold text-[#1166A5]">
                          {m.unitReports.length
                            ? `${Number((m.unitReports.reduce((sum, r) => sum + r.achievementPercent, 0) / m.unitReports.length).toFixed(1))}%`
                            : '—'}
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${m.trendDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                          {m.trendDelta >= 0 ? `▲ +${m.trendDelta}` : `▼ ${m.trendDelta}`}
                          <span className="ml-1 text-[10px] font-normal text-[#64748B]">
                            {m.approvedReports.length >= 2 ? 'vs prev period' : 'vs target'}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {viewMode === 'yoy' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Fiscal Years</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{yoyOverall.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Latest Year Average</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">
                {yoyOverall.length ? `${yoyOverall[yoyOverall.length - 1].avg}%` : '—'}
              </p>
              <p className="text-[10px] text-[#64748B]">
                {yoyOverall.length ? yoyOverall[yoyOverall.length - 1].year : ''}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Improved YoY</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">
                {metrics.filter((m) => (m.yoyDelta ?? 0) > 0).length}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Declined YoY</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">
                {metrics.filter((m) => (m.yoyDelta ?? 0) < 0).length}
              </p>
            </div>
          </div>
          <ChartCard title="Year-over-Year Average Achievement" subtitle="Average report achievement and approval rate by fiscal year (%)" unit="%">
            <ComparisonBarChart
              data={yoyOverall.map((y) => ({ name: y.year, avg: y.avg, approval: y.approvalRate }))}
              xKey="name"
              bars={[
                { key: 'avg', name: 'Average Achievement (%)', color: '#1166A5' },
                { key: 'approval', name: 'Approval Rate (%)', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Fiscal Year Summary</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Fiscal Year</th>
                    <th className="px-3 py-2 text-right">Reports</th>
                    <th className="px-3 py-2 text-right">Approved</th>
                    <th className="px-3 py-2 text-right">Approval Rate</th>
                    <th className="px-3 py-2 text-right">Average Achievement</th>
                    <th className="px-3 py-2 text-right">YoY Change</th>
                  </tr>
                </thead>
                <tbody>
                  {yoyOverallDeltas.map((y) => (
                    <tr key={y.year} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold text-[#12324D]">{y.year}</td>
                      <td className="px-3 py-2 text-right">{y.reports}</td>
                      <td className="px-3 py-2 text-right text-[#16A36A]">{y.approved}</td>
                      <td className="px-3 py-2 text-right">{y.approvalRate}%</td>
                      <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{y.avg}%</td>
                      <td className={`px-3 py-2 text-right font-semibold ${y.delta === null ? 'text-[#64748B]' : y.delta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                        {y.delta === null ? 'Baseline year' : `${y.delta >= 0 ? '+' : ''}${y.delta} pp`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Year-over-Year Performance by Organizational Unit</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Organizational Unit</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Previous Year Avg</th>
                    <th className="px-3 py-2 text-right">Latest Year Avg</th>
                    <th className="px-3 py-2 text-right">YoY Change</th>
                    <th className="px-3 py-2">Years Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {[...metrics]
                    .filter((m) => m.yearAverages.length > 0)
                    .sort((a, b) => (b.yoyDelta ?? -999) - (a.yoyDelta ?? -999))
                    .map((m) => (
                      <tr
                        key={m.unit.id}
                        className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                        onClick={() => setSelectedUnit(m.unit)}
                      >
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{m.unit.name}</td>
                        <td className="px-3 py-2"><StatusBadge status={m.unit.type} /></td>
                        <td className="px-3 py-2 text-right">
                          {m.previousYear ? `${m.previousYear.avg}%` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-[#1166A5]">
                          {m.latestYear ? `${m.latestYear.avg}%` : '—'}
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${m.yoyDelta === null ? 'text-[#64748B]' : m.yoyDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                          {m.yoyDelta === null ? 'Single year' : `${m.yoyDelta >= 0 ? '+' : ''}${m.yoyDelta} pp`}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#64748B]">
                          {m.yearAverages.map((y) => `${y.year}: ${y.avg}%`).join(' · ')}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <DataTable
        data={metrics}
        columns={columns}
        rowKey={(r) => r.unit.id}
        searchPlaceholder="Search units by name, code, head..."
        filters={[
          {
            key: 'type',
            label: 'Unit Category',
            options: Array.from(new Set(metrics.map((m) => m.unit.type))).map((t) => ({
              value: t,
              label: t.replace(/\b\w/g, (c) => c.toUpperCase()),
            })),
            predicate: (r, v) => r.unit.type === v,
          },
          {
            key: 'standing',
            label: 'Target Standing',
            options: [
              { value: 'above', label: `At / Above ${targetScore}%` },
              { value: 'below', label: `Below ${targetScore}%` },
            ],
            predicate: (r, v) =>
              v === 'above' ? r.unit.performanceScore >= targetScore : r.unit.performanceScore < targetScore,
          },
        ]}
        exportFilename={`hu-org-performance-${unitFilter}-${viewMode}`}
        onRowClick={(r) => setSelectedUnit(r.unit)}
      />

      <Modal
        open={Boolean(selectedUnit)}
        onClose={() => setSelectedUnit(null)}
        title={selectedUnit ? `${selectedUnit.name}` : 'Organizational Unit'}
        subtitle={selectedMetric ? `Rank #${selectedMetric.rank} of ${metrics.length} · ${selectedUnit?.type.toUpperCase()} · Head: ${selectedUnit?.headName}` : undefined}
        size="xl"
      >
        {selectedMetric && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Actual Score</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedMetric.unit.performanceScore}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Variance vs {targetScore}%</p>
                <p className={`text-xl font-bold ${selectedMetric.unit.performanceScore >= targetScore ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                  {selectedMetric.unit.performanceScore >= targetScore ? '+' : ''}
                  {Number((selectedMetric.unit.performanceScore - targetScore).toFixed(1))}%
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">KPI Achievement</p>
                <p className="text-xl font-bold text-[#1166A5]">{selectedMetric.kpiAchievement}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Action Plan Progress</p>
                <p className="text-xl font-bold text-[#16A36A]">{selectedMetric.actionPlanProgress}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Objective Achievement</p>
                <p className="text-xl font-bold text-[#7C3AED]">{selectedMetric.objectiveAchievement}%</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Strategic Objectives ({selectedMetric.unitObjectives.length})
                </h4>
                {selectedMetric.unitObjectives.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                    No strategic objectives are assigned to this unit.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedMetric.unitObjectives.map((o) => (
                      <div key={o.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#12324D]">{o.code}: {o.title}</p>
                          <p className="text-[11px] text-[#64748B]">Target {o.targetPercent}% · Deadline {o.deadline || 'not set'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#1166A5]">{o.achievementPercent}%</span>
                          <StatusBadge status={o.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Year-over-Year Trend
                </h4>
                {selectedMetric.yearAverages.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                    No performance reports available for year-over-year analysis.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                        <tr>
                          <th className="px-3 py-2">Fiscal Year</th>
                          <th className="px-3 py-2 text-right">Reports</th>
                          <th className="px-3 py-2 text-right">Average</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedMetric.yearAverages.map((y) => (
                          <tr key={y.year} className="border-t border-slate-100">
                            <td className="px-3 py-2 font-semibold">{y.year}</td>
                            <td className="px-3 py-2 text-right">{y.count}</td>
                            <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{y.avg}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {selectedMetric.yoyDelta !== null && (
                  <p className={`mt-2 text-xs font-semibold ${selectedMetric.yoyDelta >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                    Year-over-year change: {selectedMetric.yoyDelta >= 0 ? '+' : ''}{selectedMetric.yoyDelta} pp
                  </p>
                )}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                KPIs ({selectedMetric.unitKpis.length})
              </h4>
              {selectedMetric.unitKpis.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No KPIs are mapped to this unit or its subordinate units.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">KPI</th>
                        <th className="px-3 py-2 text-right">Target</th>
                        <th className="px-3 py-2 text-right">Actual</th>
                        <th className="px-3 py-2 text-right">Achievement</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedMetric.unitKpis.map((k) => (
                        <tr key={k.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-semibold">{k.code}</td>
                          <td className="px-3 py-2">{k.title}</td>
                          <td className="px-3 py-2 text-right">{k.q2Target} {k.unitLabel}</td>
                          <td className="px-3 py-2 text-right">{k.currentActual} {k.unitLabel}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{k.achievementPercent}%</td>
                          <td className="px-3 py-2"><StatusBadge status={k.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Action Plans ({selectedMetric.unitPlans.length})
              </h4>
              {selectedMetric.unitPlans.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No action plans recorded for this unit.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedMetric.unitPlans.map((ap) => (
                    <div key={ap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#12324D]">{ap.title}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {ap.periodType.toUpperCase()} · {ap.reportingPeriod} · {ap.orgUnitName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#16A36A]">{ap.completionPercent}%</span>
                        <StatusBadge status={ap.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Reports & Performance Trend ({selectedMetric.unitReports.length})
              </h4>
              {selectedMetric.unitReports.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No performance reports submitted by this unit.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedMetric.unitReports.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#12324D]">{r.title}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {r.code} · {r.reportingPeriod} · {r.orgUnitName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1166A5]">{r.achievementPercent}%</span>
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// CENTRALIZED REPORT GENERATION CENTER (Requirement 9)
// ------------------------------------------------------------------
const EXPORT_HISTORY_KEY = 'hu_spms_export_history_v1';

interface ExportHistoryEntry {
  id: string;
  template: string;
  format: 'PDF' | 'Excel' | 'CSV';
  rows: number;
  period: string;
  compiledBy: string;
  generatedAt: string;
}

const readExportHistory = (): ExportHistoryEntry[] => {
  try {
    const raw = window.localStorage.getItem(EXPORT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExportHistoryEntry[]) : [];
  } catch {
    return [];
  }
};

const normalizePeriodKey = (value: string): string =>
  value
    .toLowerCase()
    .replace(/quarter/g, 'q')
    .replace(/[\s_-]+/g, '')
    .trim();

const reportMatchesPeriod = (reportPeriod: string, selectedPeriod: string): boolean => {
  const a = normalizePeriodKey(reportPeriod);
  const b = normalizePeriodKey(selectedPeriod);
  if (!a || !b) return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const yearA = reportPeriod.match(/FY\s*(\d{4}\/\d{2})/i)?.[1];
  const yearB = selectedPeriod.match(/FY\s*(\d{4}\/\d{2})/i)?.[1];
  const quarterA = a.match(/q([1-4])/)?.[1];
  const quarterB = b.match(/q([1-4])/)?.[1];
  return Boolean(yearA && yearB && yearA === yearB && quarterA && quarterB && quarterA === quarterB);
};

const ReportGenerationCenterInner: React.FC<{
  defaultCategory?: 'quarterly' | 'midterm' | 'annual' | 'institutional' | 'executive' | 'export';
}> = ({ defaultCategory = 'quarterly' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user } = useAuth();
  const { notify } = useToast();

  const [reportCategory, setReportCategory] = useState<
    'quarterly' | 'midterm' | 'annual' | 'institutional' | 'executive' | 'export'
  >(defaultCategory);
  const [orgUnitId, setOrgUnitId] = useState('all');
  const [objectiveId, setObjectiveId] = useState('all');
  const [periodLabel, setPeriodLabel] = useState('');
  const [exportHistory, setExportHistory] = useState<ExportHistoryEntry[]>(() => readExportHistory());

  const persistHistory = (entries: ExportHistoryEntry[]) => {
    setExportHistory(entries);
    try {
      window.localStorage.setItem(EXPORT_HISTORY_KEY, JSON.stringify(entries.slice(0, 50)));
    } catch {
      // Storage may be unavailable in private browsing; history remains in memory.
    }
  };

  const recordExport = (template: string, format: ExportHistoryEntry['format'], rows: number) => {
    const entry: ExportHistoryEntry = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      template,
      format,
      rows,
      period: activePeriod,
      compiledBy: user?.fullName || 'SPDO Analyst',
      generatedAt: new Date().toISOString(),
    };
    persistHistory([entry, ...exportHistory]);
  };

  const scopedUnitIds = useMemo(() => {
    if (!store || orgUnitId === 'all') return null;
    const ids = new Set<string>([orgUnitId]);
    const queue = [orgUnitId];
    while (queue.length) {
      const current = queue.pop() as string;
      store.orgUnits
        .filter((unit) => unit.parentId === current)
        .forEach((child) => {
          if (!ids.has(child.id)) {
            ids.add(child.id);
            queue.push(child.id);
          }
        });
    }
    return ids;
  }, [orgUnitId, store]);

  const inScope = (unitId: string): boolean => !scopedUnitIds || scopedUnitIds.has(unitId);

  const activePeriod = useMemo(() => {
    if (periodLabel) return periodLabel;
    if (!store) return 'FY 2026/27 Quarter 2';
    const preferredType =
      defaultCategory === 'quarterly'
        ? 'quarterly'
        : defaultCategory === 'midterm'
          ? 'midterm'
          : defaultCategory === 'annual'
            ? 'annual'
            : undefined;
    const preferred = preferredType
      ? store.reportingCycles.find((cycle) => cycle.periodType === preferredType && cycle.status === 'open') ||
        store.reportingCycles.find((cycle) => cycle.periodType === preferredType)
      : undefined;
    return (
      preferred?.name ||
      store.reportingCycles.find((cycle) => cycle.status === 'open')?.name ||
      store.reportingCycles[0]?.name ||
      'FY 2026/27 Quarter 2'
    );
  }, [defaultCategory, periodLabel, store]);

  const targetForPeriod = (kpi: NonNullable<typeof store>['kpis'][number], period: string): number => {
    const key = normalizePeriodKey(period);
    const quarter = key.match(/q([1-4])/)?.[1];
    if (quarter === '1') return kpi.q1Target;
    if (quarter === '2') return kpi.q2Target;
    if (quarter === '3') return kpi.q3Target;
    if (quarter === '4') return kpi.q4Target;
    if (key.includes('midterm')) return kpi.q2Target;
    return kpi.annualTarget;
  };

  const compiled = useMemo(() => {
    if (!store) {
      return {
        objectives: [],
        kpis: [],
        reports: [],
        units: [],
        pillars: [],
        activities: [],
        findings: [] as { severity: 'high' | 'medium' | 'low'; area: string; finding: string; recommendation: string }[],
      };
    }
    const scopedObjectives = store.objectives
      .filter((objective) => inScope(objective.assignedUnitId))
      .filter((objective) => objectiveId === 'all' || objective.id === objectiveId);
    const objectiveIds = new Set(scopedObjectives.map((objective) => objective.id));
    const scopedKpis = store.kpis
      .filter((kpi) => inScope(kpi.orgUnitId))
      .filter((kpi) => objectiveId === 'all' || kpi.objectiveId === objectiveId);
    const scopedReports = store.reports
      .filter((report) => inScope(report.orgUnitId))
      .filter((report) => objectiveId === 'all' || report.objectiveId === objectiveId)
      .filter((report) => reportMatchesPeriod(report.reportingPeriod, activePeriod));
    const scopedUnits = store.orgUnits
      .filter((unit) => unit.type !== 'university' && inScope(unit.id))
      .filter((unit) =>
        orgUnitId === 'all' ? true : unit.id === orgUnitId || Boolean(scopedUnitIds?.has(unit.id))
      );
    const scopedPillars = store.pillars.filter(
      (pillar) =>
        objectiveId === 'all' ? true : scopedObjectives.some((objective) => objective.pillarId === pillar.id)
    );
    const scopedActivities = store.activities.filter((activity) => inScope(activity.orgUnitId));
    const todayIso = new Date().toISOString().slice(0, 10);

    const unitRows = scopedUnits.map((unit) => {
      const unitKpis = store.kpis.filter((kpi) => kpi.orgUnitId === unit.id);
      const unitReports = scopedReports.filter((report) => report.orgUnitId === unit.id);
      const approved = unitReports.filter((report) => report.status === 'approved').length;
      const kpiAvg = unitKpis.length
        ? Number((unitKpis.reduce((sum, kpi) => sum + kpi.achievementPercent, 0) / unitKpis.length).toFixed(1))
        : 0;
      const reportAvg = unitReports.length
        ? Number(
            (
              unitReports.reduce((sum, report) => sum + report.achievementPercent, 0) / unitReports.length
            ).toFixed(1)
          )
        : 0;
      return {
        unit,
        kpiCount: unitKpis.length,
        kpiAvg,
        reportCount: unitReports.length,
        approved,
        reportAvg,
      };
    });

    const findings: { severity: 'high' | 'medium' | 'low'; area: string; finding: string; recommendation: string }[] =
      [];
    scopedKpis
      .filter((kpi) => kpi.achievementPercent < 80)
      .sort((a, b) => a.achievementPercent - b.achievementPercent)
      .forEach((kpi) => {
        findings.push({
          severity: kpi.achievementPercent < 60 ? 'high' : 'medium',
          area: `KPI ${kpi.code}`,
          finding: `${kpi.title} (${kpi.orgUnitName}) achieved ${kpi.achievementPercent}% against the planned target of ${targetForPeriod(kpi, activePeriod)} ${kpi.unitLabel}.`,
          recommendation:
            kpi.achievementPercent < 60
              ? `Convene an immediate corrective-action review with ${kpi.orgUnitName} and require a costed recovery plan within 14 days.`
              : `Request a quarterly improvement plan from ${kpi.orgUnitName} and monitor the indicator monthly.`,
        });
      });
    scopedObjectives
      .filter((objective) => objective.status === 'at_risk' || objective.status === 'delayed')
      .forEach((objective) => {
        findings.push({
          severity: objective.status === 'delayed' ? 'high' : 'medium',
          area: `Objective ${objective.code}`,
          finding: `${objective.title} is ${objective.status.replace(/_/g, ' ')} at ${objective.achievementPercent}% against a ${objective.targetPercent}% target${objective.deadline ? ` (deadline ${objective.deadline})` : ''}.`,
          recommendation: `Escalate ${objective.code} to the SPDO performance review meeting and agree mitigating actions with the assigned unit.`,
        });
      });
    scopedReports
      .filter((report) => report.status === 'returned')
      .forEach((report) => {
        findings.push({
          severity: 'medium',
          area: `Report ${report.code}`,
          finding: `${report.orgUnitName} report "${report.title}" was returned for correction${report.reviewerComment ? `: ${report.reviewerComment}` : '.'}`,
          recommendation: `Follow up with ${report.orgUnitName} to resubmit corrected evidence before the reporting deadline.`,
        });
      });
    store.donorProjects
      .filter((project) => inScope(project.orgUnitId) && project.status === 'delayed')
      .forEach((project) => {
        findings.push({
          severity: 'high',
          area: `Donor Project ${project.code}`,
          finding: `${project.title} (${project.donorName}) is delayed with ${project.physicalActualPercent}% physical accomplishment against ${project.physicalTargetPercent}% planned.`,
          recommendation: `Require ${project.orgUnitName} to submit a revised implementation schedule and budget absorption plan for ${project.code}.`,
        });
      });
    scopedActivities
      .filter((activity) => activity.status !== 'completed' && activity.dueDate && activity.dueDate < todayIso)
      .slice(0, 5)
      .forEach((activity) => {
        findings.push({
          severity: 'medium',
          area: `Activity ${activity.id}`,
          finding: `Activity "${activity.title}" under ${activity.orgUnitName} was due ${activity.dueDate} and is ${activity.progressPercent ?? 0}% complete.`,
          recommendation: `Follow up with ${activity.ownerName} on the overdue milestone "${activity.milestone}" and update the implementation status.`,
        });
      });
    if (findings.length === 0) {
      findings.push({
        severity: 'low',
        area: 'Institutional Performance',
        finding: 'No critical KPI deviations, overdue activities, delayed donor projects or returned reports were detected for the selected scope and period.',
        recommendation: 'Maintain the current performance monitoring cadence and continue consolidating verified evidence.',
      });
    }

    return {
      objectives: scopedObjectives,
      kpis: scopedKpis,
      reports: scopedReports,
      units: unitRows,
      pillars: scopedPillars,
      activities: scopedActivities,
      findings,
    };
  }, [activePeriod, objectiveId, orgUnitId, scopedUnitIds, store]);

  if (error) return <ErrorState message="Failed to compile report data." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  const average = (values: number[]): number =>
    values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : 0;

  const compiledRows = compiled.kpis.map((kpi) => {
    const target = targetForPeriod(kpi, activePeriod);
    const objective = store.objectives.find((item) => item.id === kpi.objectiveId);
    return {
      KPI_Code: kpi.code,
      Indicator: kpi.title,
      Strategic_Objective: objective ? `${objective.code}: ${objective.title}` : '—',
      Unit: kpi.orgUnitName,
      Baseline: kpi.baselineValue,
      Planned_Target: target,
      Actual_Result: kpi.currentActual,
      Measurement_Unit: kpi.unitLabel,
      Achievement_Percent: `${kpi.achievementPercent}%`,
      Direction: (kpi.direction || 'higher_is_better').replace(/_/g, ' '),
      Status: kpi.status,
    };
  });

  const objectiveRows = compiled.objectives.map((objective) => {
    const pillar = store.pillars.find((item) => item.id === objective.pillarId);
    return {
      Objective_Code: objective.code,
      Strategic_Objective: objective.title,
      Pillar: pillar ? `${pillar.code}: ${pillar.title}` : '—',
      Assigned_Unit: objective.assignedUnitName,
      Baseline_Percent: objective.baselinePercent ?? 0,
      Target_Percent: objective.targetPercent,
      Achievement_Percent: objective.achievementPercent,
      Deadline: objective.deadline || '—',
      Status: objective.status,
    };
  });

  const unitRowsForExport = compiled.units.map((row) => ({
    Unit_Code: row.unit.code,
    Organizational_Unit: row.unit.name,
    Category: row.unit.type,
    Head: row.unit.headName,
    KPIs: row.kpiCount,
    KPI_Achievement_Percent: row.kpiAvg,
    Actual_Implementation_Score: row.unit.performanceScore,
    Reports_In_Period: row.reportCount,
    Approved_Reports: row.approved,
    Report_Achievement_Percent: row.reportAvg,
  }));

  const findingRowsForExport = compiled.findings.map((finding, index) => ({
    No: index + 1,
    Severity: finding.severity,
    Area: finding.area,
    Finding: finding.finding,
    Recommendation: finding.recommendation,
  }));

  const workbookRows = [
    ...objectiveRows.map((row) => ({ Record_Type: 'Strategic Objective', ...row })),
    ...compiledRows.map((row) => ({ Record_Type: 'KPI Performance', ...row })),
    ...unitRowsForExport.map((row) => ({ Record_Type: 'Organizational Performance', ...row })),
    ...findingRowsForExport.map((row) => ({ Record_Type: 'Finding & Recommendation', ...row })),
  ];

  const avgKpiAchievement = average(compiled.kpis.map((kpi) => kpi.achievementPercent));
  const avgObjectiveAchievement = average(compiled.objectives.map((objective) => objective.achievementPercent));
  const objectivesOnTrack = compiled.objectives.filter(
    (objective) => objective.status === 'on_track' || objective.status === 'completed'
  ).length;
  const approvedReports = compiled.reports.filter((report) => report.status === 'approved').length;
  const avgUnitScore = average(compiled.units.map((row) => row.unit.performanceScore));
  const highFindings = compiled.findings.filter((finding) => finding.severity === 'high').length;

  const categoryLabel: Record<typeof reportCategory, string> = {
    quarterly: 'Quarterly Performance Report',
    midterm: 'Midterm Performance Report',
    annual: 'Annual Performance Report',
    institutional: 'Institutional Consolidated Report',
    executive: 'Executive Summary Report',
    export: 'Export Center',
  };

  const runExport = (
    format: 'Excel' | 'CSV',
    templateLabel: string,
    rows: Record<string, unknown>[],
    filename: string
  ) => {
    if (!rows.length) {
      notify({
        type: 'warning',
        title: 'Nothing to Export',
        message: 'No records match the selected template, period and filters.',
      });
      return;
    }
    if (format === 'Excel') {
      exportToExcel(filename, 'Report', rows);
    } else {
      exportToCsv(filename, rows);
    }
    recordExport(templateLabel, format, rows.length);
    notify({
      type: 'success',
      title: `${format} Report Generated`,
      message: `${rows.length} record(s) exported for ${activePeriod}.`,
    });
  };

  const exportPackages: Array<{
    key: string;
    title: string;
    description: string;
    category?: typeof reportCategory;
    rows: () => Record<string, unknown>[];
  }> = [
    {
      key: 'performance',
      title: 'Performance Report Package',
      description: 'Objectives, KPI actuals vs targets, organizational scores, findings and recommendations for the selected period.',
      category: 'institutional',
      rows: () => workbookRows,
    },
    {
      key: 'kpi-register',
      title: 'KPI Register & Achievement',
      description: 'Complete KPI library with baselines, targets, actuals and direction-aware achievement.',
      category: 'quarterly',
      rows: () => compiledRows,
    },
    {
      key: 'objectives',
      title: 'Strategic Objectives Register',
      description: 'Objectives with pillar alignment, assigned units, targets, deadlines and status.',
      category: 'executive',
      rows: () => objectiveRows,
    },
    {
      key: 'org-performance',
      title: 'Organizational Performance Matrix',
      description: 'College, directorate and department scores with KPI and report achievement.',
      category: 'institutional',
      rows: () => unitRowsForExport,
    },
    {
      key: 'findings',
      title: 'Findings, Gaps & Recommendations',
      description: 'Automatically detected performance gaps with recommended corrective actions.',
      category: 'annual',
      rows: () => findingRowsForExport,
    },
    {
      key: 'reports',
      title: 'Submitted Performance Reports',
      description: 'Unit reports in the selected period with planned vs actual and review status.',
      category: 'quarterly',
      rows: () =>
        compiled.reports.map((report) => ({
          Code: report.code,
          Title: report.title,
          Unit: report.orgUnitName,
          Type: report.reportType,
          Period: report.reportingPeriod,
          Planned_Target: report.plannedTarget,
          Actual_Achievement: report.actualAchievement,
          Achievement_Percent: `${report.achievementPercent}%`,
          Status: report.status,
          Version: report.version,
          Submitted_By: report.submittedBy,
          Reviewed_By: report.reviewedBy || '',
        })),
    },
    {
      key: 'donor',
      title: 'Donor Funded Projects Portfolio',
      description: 'Physical accomplishment, budget utilization and risk status of donor projects.',
      category: 'annual',
      rows: () =>
        store.donorProjects.map((project) => ({
          Code: project.code,
          Project: project.title,
          Donor: project.donorName,
          Unit: project.orgUnitName,
          Status: project.status,
          Approved_Budget_ETB: project.approvedBudgetEtb,
          Expenditure_ETB: project.expenditureEtb,
          Budget_Utilization_Percent: Number(
            ((project.expenditureEtb / Math.max(1, project.approvedBudgetEtb)) * 100).toFixed(1)
          ),
          Physical_Target_Percent: project.physicalTargetPercent,
          Physical_Actual_Percent: project.physicalActualPercent,
          Milestones: `${project.milestonesCompleted}/${project.totalMilestones}`,
        })),
    },
    {
      key: 'surveys',
      title: 'Student Engagement Summary',
      description: 'Survey participation, suggestions and institutional responses (anonymised).',
      category: 'executive',
      rows: () => [
        ...store.surveys.map((survey) => ({
          Record_Type: 'Survey',
          Reference: survey.id,
          Title: survey.title,
          Period: survey.reportingPeriod,
          Status: survey.status,
          Responses: survey.totalResponses,
          Deadline: survey.deadline,
        })),
        ...store.suggestions.map((suggestion) => ({
          Record_Type: 'Suggestion',
          Reference: suggestion.id,
          Title: suggestion.title,
          Period: suggestion.submittedAt,
          Status: suggestion.status,
          Responses: '',
          Deadline: '',
        })),
      ],
    },
  ];

  const categoryPeriodHint: Record<string, string> = {
    quarterly: 'Quarterly report consolidates unit accomplishments for the selected quarter.',
    midterm: 'Midterm report reviews progress against strategic objectives at mid-year.',
    annual: 'Annual report presents full-year institutional performance and strategic outcomes.',
    institutional: 'Institutional consolidated report combines objectives, KPIs, units and findings.',
    executive: 'Executive summary highlights strategic achievements, gaps and recommendations for leadership.',
    export: 'Export Center packages institutional data into Excel, CSV and print-ready PDF documents.',
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Report Generation & Export Center</h2>
          <p className="text-xs text-[#64748B]">
            Compile university-branded Quarterly, Midterm, Annual, Institutional & Executive reports with charts, findings, gaps and recommendations in PDF, Excel or CSV.
          </p>
        </div>
        {reportCategory !== 'export' && (
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                window.print();
                recordExport(categoryLabel[reportCategory], 'PDF', compiledRows.length);
                notify({ type: 'success', title: 'Print / PDF Ready', message: 'Use your browser print dialog to save the branded report as PDF.' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Printer className="h-4 w-4" /> Print / Export PDF
            </button>
            <button
              type="button"
              onClick={() =>
                runExport(
                  'Excel',
                  categoryLabel[reportCategory],
                  workbookRows,
                  `HU-SPMS-${reportCategory}-report-${activePeriod.replace(/[^a-z0-9]+/gi, '-')}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#12324D]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#16A36A]" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() =>
                runExport(
                  'CSV',
                  categoryLabel[reportCategory],
                  workbookRows,
                  `HU-SPMS-${reportCategory}-report-${activePeriod.replace(/[^a-z0-9]+/gi, '-')}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#12324D]"
            >
              <Download className="h-4 w-4 text-[#1166A5]" /> Export CSV
            </button>
          </div>
        )}
      </div>

      {/* Report Configuration Filters */}
      <div className="no-print grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="report-template" className="mb-1 block text-[11px] font-semibold text-[#64748B]">Report Template</label>
          <select
            id="report-template"
            value={reportCategory}
            onChange={(e) => setReportCategory(e.target.value as typeof reportCategory)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
          >
            <option value="quarterly">Quarterly Performance Report</option>
            <option value="midterm">Midterm Performance Report</option>
            <option value="annual">Annual Performance Report</option>
            <option value="institutional">Institutional Consolidated Report</option>
            <option value="executive">Executive Summary Report</option>
            <option value="export">Export Center</option>
          </select>
        </div>
        <div>
          <label htmlFor="report-period" className="mb-1 block text-[11px] font-semibold text-[#64748B]">Reporting Period</label>
          <select
            id="report-period"
            value={activePeriod}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            {store.reportingCycles.map((cycle) => (
              <option key={cycle.id} value={cycle.name}>{cycle.name}</option>
            ))}
            {!store.reportingCycles.some((cycle) => cycle.name === activePeriod) && (
              <option value={activePeriod}>{activePeriod}</option>
            )}
          </select>
        </div>
        <div>
          <label htmlFor="report-org-unit" className="mb-1 block text-[11px] font-semibold text-[#64748B]">Organizational Unit</label>
          <select
            id="report-org-unit"
            value={orgUnitId}
            onChange={(e) => setOrgUnitId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All University Units</option>
            {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="report-objective" className="mb-1 block text-[11px] font-semibold text-[#64748B]">Strategic Objective</label>
          <select
            id="report-objective"
            value={objectiveId}
            onChange={(e) => setObjectiveId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Objectives</option>
            {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
          </select>
        </div>
        <p className="text-[11px] text-[#64748B] sm:col-span-2 lg:col-span-4">{categoryPeriodHint[reportCategory]}</p>
      </div>

      {reportCategory === 'export' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {exportPackages.map((pack) => {
              const rowCount = pack.rows().length;
              return (
                <div key={pack.key} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#12324D]">{pack.title}</h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        {rowCount} rows
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{pack.description}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {pack.category && (
                      <button
                        type="button"
                        onClick={() => setReportCategory(pack.category as typeof reportCategory)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                      >
                        <FileText className="h-3.5 w-3.5" /> Open Template
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={rowCount === 0}
                      onClick={() =>
                        runExport(
                          'Excel',
                          pack.title,
                          pack.rows(),
                          `HU-SPMS-${pack.key}-${activePeriod.replace(/[^a-z0-9]+/gi, '-')}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A36A]" /> Excel
                    </button>
                    <button
                      type="button"
                      disabled={rowCount === 0}
                      onClick={() =>
                        runExport(
                          'CSV',
                          pack.title,
                          pack.rows(),
                          `HU-SPMS-${pack.key}-${activePeriod.replace(/[^a-z0-9]+/gi, '-')}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5 text-[#1166A5]" /> CSV
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#12324D]">Export History</h3>
                <p className="text-xs text-[#64748B]">Documents generated from this workstation (stored on this device).</p>
              </div>
              {exportHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    persistHistory([]);
                    notify({ type: 'success', title: 'Export History Cleared' });
                  }}
                  className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Clear History
                </button>
              )}
            </div>
            {exportHistory.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                No exports generated yet. Use any export package above to create an Excel or CSV document.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Generated</th>
                      <th className="px-3 py-2">Template</th>
                      <th className="px-3 py-2">Format</th>
                      <th className="px-3 py-2 text-right">Rows</th>
                      <th className="px-3 py-2">Period</th>
                      <th className="px-3 py-2">Compiled By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exportHistory.slice(0, 20).map((entry) => (
                      <tr key={entry.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-[#64748B]">{new Date(entry.generatedAt).toLocaleString()}</td>
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{entry.template}</td>
                        <td className="px-3 py-2">
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#1166A5]">{entry.format}</span>
                        </td>
                        <td className="px-3 py-2 text-right">{entry.rows}</td>
                        <td className="px-3 py-2">{entry.period}</td>
                        <td className="px-3 py-2">{entry.compiledBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* University-Branded Printable Preview */
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#1166A5] pb-5">
            <div className="flex items-center gap-4">
              <img src={huLogo} alt="Haramaya University" className="h-16 w-16 rounded-full border border-slate-200 object-cover" />
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#1166A5]">Haramaya University</p>
                <h3 className="text-lg font-bold text-[#12324D]">
                  {categoryLabel[reportCategory].toUpperCase()}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Period: {activePeriod} · Compiled by {user?.fullName || 'SPDO Analyst'}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-[#64748B]">
              <p>Generated: {new Date().toISOString().slice(0, 10)}</p>
              <p>System: HU-SPMS v1.0</p>
              <p>
                Scope: {orgUnitId === 'all' ? 'University-wide' : store.orgUnits.find((u) => u.id === orgUnitId)?.name || 'Selected unit'}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Avg KPI Achievement</p>
              <p className="mt-1 text-xl font-bold text-[#1166A5]">{avgKpiAchievement}%</p>
              <p className="text-[10px] text-[#64748B]">{compiled.kpis.length} KPIs in scope</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective Achievement</p>
              <p className="mt-1 text-xl font-bold text-[#7C3AED]">{avgObjectiveAchievement}%</p>
              <p className="text-[10px] text-[#64748B]">
                {objectivesOnTrack}/{compiled.objectives.length} on track
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Avg Unit Score</p>
              <p className="mt-1 text-xl font-bold text-[#16A36A]">{avgUnitScore}%</p>
              <p className="text-[10px] text-[#64748B]">{compiled.units.length} units covered</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Reports Approved</p>
              <p className="mt-1 text-xl font-bold text-[#12324D]">
                {approvedReports}/{compiled.reports.length}
              </p>
              <p className="text-[10px] text-[#64748B]">Reports in period</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">High-Priority Findings</p>
              <p className={`mt-1 text-xl font-bold ${highFindings ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>
                {highFindings}
              </p>
              <p className="text-[10px] text-[#64748B]">{compiled.findings.length} total findings</p>
            </div>
          </div>

          <section className="mt-7">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#12324D]">1. Executive Summary</h4>
            <p className="mt-2 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-[#12324D]">
              For {activePeriod}, Haramaya University recorded an average KPI achievement of {avgKpiAchievement}% across{' '}
              {compiled.kpis.length} monitored indicators and an average strategic objective achievement of{' '}
              {avgObjectiveAchievement}%, with {objectivesOnTrack} of {compiled.objectives.length} objectives on track.
              Organizational units in scope achieved an average implementation score of {avgUnitScore}% and{' '}
              {approvedReports} of {compiled.reports.length} performance reports submitted for the period have been approved.
              The analysis identified {compiled.findings.length} performance finding(s), of which {highFindings} require immediate
              executive attention. Detailed indicator performance, organizational comparisons, gaps and recommended corrective
              actions are presented in the sections below.
            </p>
          </section>

          <section className="mt-7">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#12324D]">2. Strategic Objectives Performance</h4>
            {compiled.objectives.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                No strategic objectives match the selected filters.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-[#64748B]">
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Strategic Objective</th>
                      <th className="px-3 py-2">Assigned Unit</th>
                      <th className="px-3 py-2 text-right">Baseline</th>
                      <th className="px-3 py-2 text-right">Target</th>
                      <th className="px-3 py-2 text-right">Achievement</th>
                      <th className="px-3 py-2">Deadline</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {compiled.objectives.map((objective) => (
                      <tr key={objective.id}>
                        <td className="px-3 py-2 font-semibold">{objective.code}</td>
                        <td className="px-3 py-2 font-medium text-[#12324D]">{objective.title}</td>
                        <td className="px-3 py-2 text-[#64748B]">{objective.assignedUnitName}</td>
                        <td className="px-3 py-2 text-right">{objective.baselinePercent ?? 0}%</td>
                        <td className="px-3 py-2 text-right">{objective.targetPercent}%</td>
                        <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{objective.achievementPercent}%</td>
                        <td className="px-3 py-2">{objective.deadline || '—'}</td>
                        <td className="px-3 py-2"><StatusBadge status={objective.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-7">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#12324D]">3. KPI Actual vs Target</h4>
            {compiledRows.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                No KPIs match the selected filters.
              </p>
            ) : (
              <>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-[#64748B]">
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">Indicator</th>
                        <th className="px-3 py-2">Unit</th>
                        <th className="px-3 py-2 text-right">Baseline</th>
                        <th className="px-3 py-2 text-right">Target</th>
                        <th className="px-3 py-2 text-right">Actual</th>
                        <th className="px-3 py-2 text-right">Achievement</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {compiledRows.map((row) => (
                        <tr key={row.KPI_Code}>
                          <td className="px-3 py-2 font-semibold">{row.KPI_Code}</td>
                          <td className="px-3 py-2 font-medium text-[#12324D]">{row.Indicator}</td>
                          <td className="px-3 py-2 text-[#64748B]">{row.Unit}</td>
                          <td className="px-3 py-2 text-right">{row.Baseline}</td>
                          <td className="px-3 py-2 text-right">
                            {row.Planned_Target} {row.Measurement_Unit}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {row.Actual_Result} {row.Measurement_Unit}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{row.Achievement_Percent}</td>
                          <td className="px-3 py-2"><StatusBadge status={row.Status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 rounded-xl border border-slate-200 p-4">
                  <p className="mb-2 text-xs font-bold text-[#12324D]">KPI Achievement against 100% Target (%)</p>
                  <ComparisonBarChart
                    data={compiled.kpis.slice(0, 12).map((kpi) => ({
                      name: kpi.code,
                      achievement: kpi.achievementPercent,
                      target: 100,
                    }))}
                    xKey="name"
                    bars={[
                      { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                      { key: 'target', name: 'Target (100%)', color: '#16A36A' },
                    ]}
                    height={220}
                  />
                </div>
              </>
            )}
          </section>

          <section className="mt-7">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#12324D]">4. Organizational Performance</h4>
            {unitRowsForExport.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                No organizational units match the selected filters.
              </p>
            ) : (
              <>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-[#64748B]">
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">Organizational Unit</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">KPI Achievement</th>
                        <th className="px-3 py-2 text-right">Actual Score</th>
                        <th className="px-3 py-2 text-right">Reports</th>
                        <th className="px-3 py-2 text-right">Approved</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...compiled.units]
                        .sort((a, b) => b.unit.performanceScore - a.unit.performanceScore)
                        .map((row) => (
                          <tr key={row.unit.id}>
                            <td className="px-3 py-2 font-semibold">{row.unit.code}</td>
                            <td className="px-3 py-2 font-medium text-[#12324D]">{row.unit.name}</td>
                            <td className="px-3 py-2"><StatusBadge status={row.unit.type} /></td>
                            <td className="px-3 py-2 text-right">{row.kpiAvg}%</td>
                            <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{row.unit.performanceScore}%</td>
                            <td className="px-3 py-2 text-right">{row.reportCount}</td>
                            <td className="px-3 py-2 text-right text-[#16A36A]">{row.approved}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="mb-2 text-xs font-bold text-[#12324D]">Strategic Pillar Achievement (%)</p>
                    <ComparisonBarChart
                      data={compiled.pillars.map((pillar) => ({
                        name: pillar.code,
                        achievement: pillar.achievementPercent,
                        target: 100,
                      }))}
                      xKey="name"
                      bars={[
                        { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                        { key: 'target', name: 'Target (%)', color: '#16A36A' },
                      ]}
                      height={220}
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="mb-2 text-xs font-bold text-[#12324D]">Actual Implementation Score by Unit (%)</p>
                    <ComparisonBarChart
                      data={[...compiled.units]
                        .sort((a, b) => b.unit.performanceScore - a.unit.performanceScore)
                        .map((row) => ({
                          name: row.unit.code.replace(/^(COL|DIR|DEP)-/, ''),
                          score: row.unit.performanceScore,
                          benchmark: 85,
                        }))}
                      xKey="name"
                      bars={[
                        { key: 'score', name: 'Actual Score (%)', color: '#1166A5' },
                        { key: 'benchmark', name: 'Benchmark (85%)', color: '#16A36A' },
                      ]}
                      height={220}
                    />
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="mt-7">
            <h4 className="text-sm font-bold uppercase tracking-wider text-[#12324D]">5. Findings, Performance Gaps & Recommendations</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-[#64748B]">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Severity</th>
                    <th className="px-3 py-2">Area</th>
                    <th className="px-3 py-2">Finding / Gap</th>
                    <th className="px-3 py-2">Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {compiled.findings.map((finding, index) => (
                    <tr key={`${finding.area}-${index}`}>
                      <td className="px-3 py-2 font-semibold">{index + 1}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            finding.severity === 'high'
                              ? 'bg-rose-100 text-rose-700'
                              : finding.severity === 'medium'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {finding.severity}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#12324D]">{finding.area}</td>
                      <td className="px-3 py-2 text-[#12324D]">{finding.finding}</td>
                      <td className="px-3 py-2 text-[#64748B]">{finding.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-[11px] text-[#64748B]">
            <div>
              <p>Prepared by: <strong className="text-[#12324D]">{user?.fullName || 'SPDO Analyst'}</strong> — Strategic Planning & Development Office</p>
              <p>Haramaya University · Strategic Planning, Performance Monitoring & Evaluation System</p>
            </div>
            <div className="text-right">
              <p>Document: {categoryLabel[reportCategory]}</p>
              <p>Generated on {new Date().toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ReportGenerationCenter: React.FC<{
  defaultCategory?: 'quarterly' | 'midterm' | 'annual' | 'institutional' | 'executive' | 'export';
}> = ({ defaultCategory = 'quarterly' }) => (
  <ReportGenerationCenterInner key={defaultCategory} defaultCategory={defaultCategory} />
);

// ------------------------------------------------------------------
// EVIDENCE & DOCUMENT MANAGEMENT WORKSPACE
// ------------------------------------------------------------------
export const EvidenceWorkspace: React.FC<{
  mode?: 'all' | 'upload' | 'pending' | 'verified' | 'missing';
}> = ({ mode = 'all' }) => {
  const { data: store, isLoading } = useSpmsData();
  const { user, canCreate, canReview } = useAuth();
  const { notify } = useToast();
  const [uploadOpen, setUploadOpen] = useState(mode === 'upload');
  const [title, setTitle] = useState('');
  const [fileName, setFileName] = useState('');
  const [reportId, setReportId] = useState('');

  if (isLoading || !store) return <DashboardSkeleton />;

  const docs = store.evidence.filter((d) => {
    if (mode === 'pending') return d.verificationStatus === 'pending';
    if (mode === 'verified') return d.verificationStatus === 'verified';
    if (mode === 'missing') return d.verificationStatus === 'missing';
    return true;
  });

  const columns: TableColumn<EvidenceDocument>[] = [
    { key: 'title', header: 'Document Title', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
    { key: 'fileName', header: 'File', accessor: (r) => r.fileName },
    { key: 'orgUnitName', header: 'Unit', accessor: (r) => r.orgUnitName },
    { key: 'uploadedBy', header: 'Uploaded By', accessor: (r) => r.uploadedBy },
    { key: 'uploadedAt', header: 'Date', accessor: (r) => r.uploadedAt },
    { key: 'status', header: 'Verification', accessor: (r) => r.verificationStatus, render: (r) => <StatusBadge status={r.verificationStatus} /> },
    {
      key: 'actions',
      header: 'Audit Verify',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canReview('evidence') && r.verificationStatus !== 'verified' ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={async () => {
                await spmsService.verifyEvidence(r.id, 'verified', user?.fullName || 'Auditor');
                notify({ type: 'success', title: 'Evidence Verified' });
              }}
              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
            >
              Verify
            </button>
            <button
              type="button"
              onClick={async () => {
                await spmsService.verifyEvidence(r.id, 'rejected', user?.fullName || 'Auditor');
                notify({ type: 'warning', title: 'Evidence Rejected' });
              }}
              className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-[#DC4652]"
            >
              Reject
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Supporting Evidence & Documents ({mode.toUpperCase()})</h2>
          <p className="text-xs text-[#64748B]">Manage verifiable artifacts attached to departmental reports and donor projects.</p>
        </div>
        {canCreate('evidence') && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <UploadCloud className="h-4 w-4" /> Upload Evidence
          </button>
        )}
      </div>

      <DataTable data={docs} columns={columns} rowKey={(r) => r.id} exportFilename={`hu-evidence-${mode}`} />

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Supporting Evidence">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await spmsService.uploadEvidence({
              title,
              fileName: fileName || 'Supporting_Document.pdf',
              fileType: 'application/pdf',
              fileSizeKb: 512,
              orgUnitId: user?.orgUnitId || 'org-se',
              orgUnitName: user?.orgUnitName || 'Department of Software Engineering',
              reportId: reportId || undefined,
              uploadedBy: user?.fullName || 'Focal Person',
            });
            notify({ type: 'success', title: 'Evidence Uploaded', message: title });
            setTitle('');
            setFileName('');
            setUploadOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Evidence Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Signed Attendance Sheet / Store GRV" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Select File *</label>
            <input
              type="file"
              onChange={(e) => setFileName(e.target.files?.[0]?.name || '')}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Link to Performance Report (Optional)</label>
            <select value={reportId} onChange={(e) => setReportId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="">None</option>
              {store.reports.map((r) => <option key={r.id} value={r.id}>{r.code}: {r.title}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Upload Evidence</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
