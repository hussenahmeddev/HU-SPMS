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
import { DataTable, TableColumn } from '@/components/tables/DataTable';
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
  const { user, canCreate, canReview, canApprove, canSubmit } = useAuth();
  const { notify } = useToast();

  const [formOpen, setFormOpen] = useState(mode === 'create');
  const [editingReport, setEditingReport] = useState<PerformanceReport | null>(null);
  const [previewReport, setPreviewReport] = useState<PerformanceReport | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    report: PerformanceReport;
    decision: 'approved' | 'returned';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string>('');

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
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
    if (mode === 'submitted') return r.status === 'submitted';
    if (mode === 'pending') return r.status === 'submitted' || r.status === 'under_review';
    if (mode === 'returned') return r.status === 'returned';
    if (mode === 'approved' || mode === 'consolidated' || mode === 'historical') {
      return r.status === 'approved';
    }
    return true;
  });

  const openEditor = (report?: PerformanceReport) => {
    if (report) {
      setEditingReport(report);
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
    const pct = values.plannedTarget
      ? Number(((values.actualAchievement / values.plannedTarget) * 100).toFixed(1))
      : 0;
    await spmsService.saveReport({
      id: editingReport?.id,
      ...values,
      academicYear: store.settings.currentAcademicYear,
      orgUnitId: user?.orgUnitId || 'org-se',
      orgUnitName: user?.orgUnitName || 'Department of Software Engineering',
      achievementPercent: pct,
      status: submitStatus,
      submittedBy: user?.fullName || 'Focal Person',
      evidenceIds: selectedEvidenceId ? [selectedEvidenceId] : editingReport?.evidenceIds || [],
    });
    notify({
      type: 'success',
      title: submitStatus === 'draft' ? 'Report Saved as Draft' : editingReport ? 'Corrected Report Resubmitted' : 'Report Submitted for Review',
      message: values.title,
    });
    setFormOpen(false);
    setEditingReport(null);
  };

  const columns: TableColumn<PerformanceReport>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Report Title',
      accessor: (r) => `${r.title} ${r.orgUnitName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.orgUnitName} · {r.reportingPeriod}</p>
        </div>
      ),
    },
    { key: 'reportType', header: 'Type', accessor: (r) => r.reportType, render: (r) => <StatusBadge status={r.reportType} /> },
    {
      key: 'achievementPercent',
      header: 'Achievement',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => <span className="font-bold text-[#1166A5]">{r.achievementPercent}%</span>,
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
          {(r.status === 'submitted' || r.status === 'under_review') &&
            (canReview('reports') || canApprove('reports')) &&
            user?.role !== 'AUDITOR' && (
              <>
                <button
                  type="button"
                  onClick={() => setReviewTarget({ report: r, decision: 'approved' })}
                  className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setReviewTarget({ report: r, decision: 'returned' })}
                  className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                >
                  Return
                </button>
              </>
            )}
        </div>
      ),
    },
  ];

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

      <DataTable
        data={reports}
        columns={columns}
        rowKey={(r) => r.id}
        exportFilename={`hu-reports-${mode}`}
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
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Objective *</label>
              <select {...register('objectiveId')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned KPI *</label>
              <select {...register('kpiId')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.kpis.map((k) => <option key={k.id} value={k.id}>{k.code}: {k.title}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Planned Target *</label>
              <input type="number" step="0.1" {...register('plannedTarget')} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Actual Achievement *</label>
              <input type="number" step="0.1" {...register('actualAchievement')} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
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
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Reasons for Performance Gaps *</label>
              <textarea rows={2} {...register('gapReasons')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Corrective Measures *</label>
              <textarea rows={2} {...register('correctiveMeasures')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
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
              disabled={isSubmitting}
              onClick={handleSubmit((vals) => handleSave(vals, 'draft'))}
              className="rounded-xl border border-[#1166A5] px-4 py-2 text-xs font-semibold text-[#1166A5] hover:bg-sky-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmit((vals) => handleSave(vals, 'submitted'))}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              {editingReport?.status === 'returned' ? 'Resubmit Report' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Approve / Return Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget?.decision === 'approved' ? 'Approve Performance Report' : 'Return Report for Correction'}
        subtitle={reviewTarget?.report.title}
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#64748B]">
            {reviewTarget?.decision === 'approved'
              ? 'Approving consolidates these verified accomplishments into university-wide performance dashboards.'
              : 'Specify exact gaps or missing evidence so the submitting unit can revise and resubmit.'}
          </p>
          <textarea
            rows={3}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Enter review comment..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReviewTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!reviewTarget) return;
                await spmsService.reviewReport(
                  reviewTarget.report.id,
                  reviewTarget.decision,
                  user?.fullName || 'Reviewer',
                  reviewComment
                );
                notify({
                  type: reviewTarget.decision === 'approved' ? 'success' : 'warning',
                  title: reviewTarget.decision === 'approved' ? 'Report Approved' : 'Report Returned for Correction',
                });
                setReviewComment('');
                setReviewTarget(null);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                reviewTarget?.decision === 'approved' ? 'bg-[#16A36A]' : 'bg-[#DC4652]'
              }`}
            >
              Confirm {reviewTarget?.decision === 'approved' ? 'Approval' : 'Return'}
            </button>
          </div>
        </div>
      </Modal>

      <ReportPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} />
    </div>
  );
};

// ------------------------------------------------------------------
// ORGANIZATIONAL PERFORMANCE COMPARISON (Requirement 3 & 8)
// ------------------------------------------------------------------
export const OrganizationalPerformanceWorkspace: React.FC<{
  unitFilter?: OrgUnit['type'] | 'all';
}> = ({ unitFilter = 'all' }) => {
  const { data: store, isLoading } = useSpmsData();
  if (isLoading || !store) return <DashboardSkeleton />;

  const units = store.orgUnits.filter((u) =>
    unitFilter === 'all' ? u.type !== 'university' : u.type === unitFilter
  );

  const columns: TableColumn<OrgUnit>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    { key: 'name', header: 'Organizational Unit', accessor: (r) => r.name, render: (r) => <span className="font-bold text-[#12324D]">{r.name}</span> },
    { key: 'type', header: 'Category', accessor: (r) => r.type, render: (r) => <StatusBadge status={r.type} /> },
    { key: 'headName', header: 'Head / Focal', accessor: (r) => r.headName },
    { key: 'activePlansCount', header: 'Active Plans', accessor: (r) => r.activePlansCount, align: 'right' },
    {
      key: 'performanceScore',
      header: 'Actual Score',
      accessor: (r) => r.performanceScore,
      align: 'right',
      render: (r) => <span className="font-bold text-[#1166A5]">{r.performanceScore}%</span>,
    },
    {
      key: 'gap',
      header: 'Variance vs 85%',
      accessor: (r) => Number((r.performanceScore - 85).toFixed(1)),
      align: 'right',
      render: (r) => {
        const diff = Number((r.performanceScore - 85).toFixed(1));
        return (
          <span className={`font-semibold ${diff >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
            {diff >= 0 ? `+${diff}%` : `${diff}%`}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          Organizational Performance Monitoring ({unitFilter === 'all' ? 'University-Wide' : `${unitFilter.toUpperCase()}S`})
        </h2>
        <p className="text-xs text-[#64748B]">Compare planned benchmarks vs actual implementation scores across Haramaya University units.</p>
      </div>

      <ChartCard title="Planned Benchmark vs Actual Implementation Score" subtitle="Institutional comparison (%)" unit="%">
        <ComparisonBarChart
          data={units.map((u) => ({ name: u.code, actual: u.performanceScore, target: 85 }))}
          xKey="name"
          bars={[
            { key: 'actual', name: 'Actual Score (%)', color: '#1166A5' },
            { key: 'target', name: 'Target (%)', color: '#16A36A' },
          ]}
        />
      </ChartCard>

      <DataTable data={units} columns={columns} rowKey={(r) => r.id} exportFilename={`hu-org-performance-${unitFilter}`} />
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
