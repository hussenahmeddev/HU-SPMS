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
}> = ({ unitFilter = 'all' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const [selectedUnit, setSelectedUnit] = useState<OrgUnit | null>(null);
  const [targetScore, setTargetScore] = useState(85);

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

  const metrics = units
    .map((unit) => {
      const scopeIds = scopeIdsFor(unit.id);
      const unitKpis = store.kpis.filter((k) => scopeIds.includes(k.orgUnitId));
      const unitPlans = store.actionPlans.filter((ap) => scopeIds.includes(ap.orgUnitId));
      const unitReports = store.reports.filter((r) => scopeIds.includes(r.orgUnitId));
      const approvedReports = unitReports
        .filter((r) => r.status === 'approved')
        .sort((a, b) => a.reportingPeriod.localeCompare(b.reportingPeriod));
      const kpiAchievement = unitKpis.length
        ? Number((unitKpis.reduce((sum, k) => sum + k.achievementPercent, 0) / unitKpis.length).toFixed(1))
        : 0;
      const actionPlanProgress = unitPlans.length
        ? Number((unitPlans.reduce((sum, ap) => sum + ap.completionPercent, 0) / unitPlans.length).toFixed(1))
        : 0;
      const trendDelta = approvedReports.length >= 2
        ? Number(
            (
              approvedReports[approvedReports.length - 1].achievementPercent -
              approvedReports[approvedReports.length - 2].achievementPercent
            ).toFixed(1)
          )
        : Number((unit.performanceScore - targetScore).toFixed(1));
      return {
        unit,
        scopeIds,
        unitKpis,
        unitPlans,
        unitReports,
        approvedReports,
        kpiAchievement,
        actionPlanProgress,
        trendDelta,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            Organizational Performance Monitoring ({unitFilter === 'all' ? 'University-Wide' : `${unitFilter.toUpperCase()}S`})
          </h2>
          <p className="text-xs text-[#64748B]">
            Ranked comparison of actual implementation scores, KPI achievement, action plan progress and trends across Haramaya University units.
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
        exportFilename={`hu-org-performance-${unitFilter}`}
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
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
export const ReportGenerationCenter: React.FC<{
  defaultCategory?: 'quarterly' | 'midterm' | 'annual' | 'institutional' | 'executive' | 'export';
}> = ({ defaultCategory = 'quarterly' }) => {
  const { data: store, isLoading } = useSpmsData();
  const { user } = useAuth();
  const { notify } = useToast();

  const [reportCategory, setReportCategory] = useState(defaultCategory);
  const [orgUnitId, setOrgUnitId] = useState('all');
  const [objectiveId, setObjectiveId] = useState('all');
  const [periodLabel, setPeriodLabel] = useState('FY 2026/27 Quarter 2');

  const compiledRows = useMemo(() => {
    if (!store) return [];
    return store.kpis
      .filter((k) => (orgUnitId === 'all' ? true : k.orgUnitId === orgUnitId))
      .filter((k) => (objectiveId === 'all' ? true : k.objectiveId === objectiveId))
      .map((k) => ({
        KPI_Code: k.code,
        Indicator: k.title,
        Unit: k.orgUnitName,
        Baseline: k.baselineValue,
        Planned_Target: k.q2Target,
        Actual_Result: k.currentActual,
        Achievement_Percent: `${k.achievementPercent}%`,
        Status: k.status,
      }));
  }, [objectiveId, orgUnitId, store]);

  if (isLoading || !store) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Centralized Report Generation Center</h2>
          <p className="text-xs text-[#64748B]">
            Compile university-branded Quarterly, Midterm, Annual, Institutional & Donor reports in PDF, Excel, or CSV.
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Printer className="h-4 w-4" /> Print / Export PDF
          </button>
          <button
            type="button"
            onClick={() => {
              exportToExcel(`HU-SPMS-${reportCategory}-report`, 'Performance', compiledRows);
              notify({ type: 'success', title: 'Excel Report Generated' });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#12324D]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A36A]" /> Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportToCsv(`HU-SPMS-${reportCategory}-report`, compiledRows);
              notify({ type: 'success', title: 'CSV Report Generated' });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#12324D]"
          >
            <Download className="h-4 w-4 text-[#1166A5]" /> Export CSV
          </button>
        </div>
      </div>

      {/* Report Configuration Filters */}
      <div className="no-print grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Report Template</label>
          <select
            value={reportCategory}
            onChange={(e) => setReportCategory(e.target.value as typeof reportCategory)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
          >
            <option value="quarterly">Quarterly Performance Report</option>
            <option value="midterm">Midterm Performance Report</option>
            <option value="annual">Annual Performance Report</option>
            <option value="institutional">Institutional Consolidated Report</option>
            <option value="executive">Executive Summary Report</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Reporting Period</label>
          <select
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            {store.reportingCycles.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Organizational Unit</label>
          <select
            value={orgUnitId}
            onChange={(e) => setOrgUnitId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All University Units</option>
            {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Strategic Objective</label>
          <select
            value={objectiveId}
            onChange={(e) => setObjectiveId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Objectives</option>
            {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
          </select>
        </div>
      </div>

      {/* University-Branded Printable Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#1166A5] pb-5">
          <div className="flex items-center gap-4">
            <img src={huLogo} alt="Haramaya University" className="h-16 w-16 rounded-full border border-slate-200 object-cover" />
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#1166A5]">Haramaya University</p>
              <h3 className="text-lg font-bold text-[#12324D]">
                {reportCategory.toUpperCase()} INSTITUTIONAL PERFORMANCE REPORT
              </h3>
              <p className="text-xs text-[#64748B]">
                Period: {periodLabel} · Compiled by {user?.fullName}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[#64748B]">
            <p>Generated: {new Date().toISOString().slice(0, 10)}</p>
            <p>System: HU-SPMS v1.0</p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-[#64748B]">
                <th className="px-3 py-2.5">Code</th>
                <th className="px-3 py-2.5">Indicator</th>
                <th className="px-3 py-2.5">Unit</th>
                <th className="px-3 py-2.5 text-right">Target</th>
                <th className="px-3 py-2.5 text-right">Actual</th>
                <th className="px-3 py-2.5 text-right">Achievement</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {compiledRows.map((row) => (
                <tr key={row.KPI_Code}>
                  <td className="px-3 py-2.5 font-semibold">{row.KPI_Code}</td>
                  <td className="px-3 py-2.5 font-medium text-[#12324D]">{row.Indicator}</td>
                  <td className="px-3 py-2.5 text-[#64748B]">{row.Unit}</td>
                  <td className="px-3 py-2.5 text-right">{row.Planned_Target}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{row.Actual_Result}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#1166A5]">{row.Achievement_Percent}</td>
                  <td className="px-3 py-2.5"><StatusBadge status={row.Status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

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
