import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Plus,
  Send,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { PerformanceReport, ReportHistoryPayload } from '@/types/domain';
import { computeProjectFinancials, formatExactMoney, useDonorScope } from './DonorShared';

type ReportCategory = 'quarterly' | 'midterm' | 'annual' | 'financial' | 'physical';

const CATEGORY_LABELS: Record<ReportCategory, string> = {
  quarterly: 'Quarterly Project Report',
  midterm: 'Midterm Implementation Report',
  annual: 'Annual Donor & Institutional Report',
  financial: 'Financial Accountability Report',
  physical: 'Physical Progress & Output Report',
};

export const DonorReportsWorkspace: React.FC<{ mode?: ReportCategory }> = ({
  mode = 'quarterly',
}) => {
  const { user, canCreate, canUpdate, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [projectFilter, setProjectFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editorModal, setEditorModal] = useState(false);
  const [previewReport, setPreviewReport] = useState<PerformanceReport | null>(null);
  const [historyData, setHistoryData] = useState<ReportHistoryPayload | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [editingReport, setEditingReport] = useState<PerformanceReport | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [reportingPeriod, setReportingPeriod] = useState('2026-Q2');
  const [academicYear, setAcademicYear] = useState('2025/2026');
  const [plannedTarget, setPlannedTarget] = useState('80');
  const [actualAchievement, setActualAchievement] = useState('76');
  const [activitiesCompleted, setActivitiesCompleted] = useState('');
  const [challenges, setChallenges] = useState('');
  const [gapReasons, setGapReasons] = useState('');
  const [correctiveMeasures, setCorrectiveMeasures] = useState('');
  const [narrativeSummary, setNarrativeSummary] = useState('');
  const [milestoneProgress, setMilestoneProgress] = useState('');
  const [deliverableStatus, setDeliverableStatus] = useState('');
  const [riskAssessment, setRiskAssessment] = useState('');
  const [expectedRemainingOutputs, setExpectedRemainingOutputs] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [donorTemplateRef, setDonorTemplateRef] = useState('');
  const [evidenceIds, setEvidenceIds] = useState<string[]>([]);

  useEffect(() => {
    if (scope?.projects.length && !scope.projects.some((p) => p.id === projectId)) {
      setProjectId(scope.projects[0].id);
    }
  }, [scope?.projects, projectId]);

  if (error) return <ErrorState message="Failed to load donor project reports." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const isCoordinator = user?.role === 'DONOR_COORDINATOR';
  const categoryReports = scope.reports.filter((r) => {
    const cat = (r.donorReportCategory || (r.reportType === 'donor' ? 'quarterly' : r.reportType)) as string;
    if (cat !== mode) return false;
    if (projectFilter !== 'all' && r.projectId !== projectFilter) return false;
    if (periodFilter !== 'all' && r.reportingPeriod !== periodFilter) return false;
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    return true;
  });

  const periodOptions = Array.from(
    new Set([
      ...store.reportingCycles.map((c) => c.name),
      ...scope.reports.map((r) => r.reportingPeriod),
      '2026-Q2',
    ])
  );

  const selectedProject = scope.projects.find((p) => p.id === projectId) || scope.projects[0];
  const selectedDonor = scope.donors.find((d) => d.id === selectedProject?.donorId);
  const projectFin = selectedProject
    ? computeProjectFinancials(selectedProject, scope.expenditures, scope.allocations)
    : null;
  const projectDocs = scope.documents.filter((d) => d.projectId === (selectedProject?.id || ''));

  const populateProjectDefaults = (pid: string) => {
    const proj = scope.projects.find((p) => p.id === pid);
    if (!proj) return;
    const fin = computeProjectFinancials(proj, scope.expenditures, scope.allocations);
    const msDone = scope.milestones.filter((m) => m.projectId === pid && m.status === 'achieved').length;
    const msTotal = scope.milestones.filter((m) => m.projectId === pid).length;
    const delDone = scope.deliverables.filter((d) => d.projectId === pid && d.submissionStatus === 'verified').length;
    const delTotal = scope.deliverables.filter((d) => d.projectId === pid).length;

    setPlannedTarget(String(proj.physicalTargetPercent || 100));
    setActualAchievement(String(proj.physicalActualPercent || 0));
    setTitle(`${proj.code} ${CATEGORY_LABELS[mode]} (${reportingPeriod})`);
    setDonorTemplateRef(
      scope.donors.find((d) => d.id === proj.donorId)?.reportingRequirements || proj.agreementReference || ''
    );
    setMilestoneProgress(
      `${msDone} of ${msTotal || proj.totalMilestones} milestones achieved; financial utilization at ${fin.utilizationPercent}% (${formatExactMoney(fin.verifiedExpenditure, fin.currency)}).`
    );
    setDeliverableStatus(
      `${delDone} of ${delTotal} deliverables verified (${proj.deliverablesSummary}).`
    );
  };

  const openCreateModal = () => {
    const initialPid = scope.projects[0]?.id || '';
    setEditingReport(null);
    setProjectId(initialPid);
    setReportingPeriod(store.reportingCycles[0]?.name || '2026-Q2');
    setAcademicYear(store.settings.currentAcademicYear || '2025/2026');
    setActivitiesCompleted('');
    setChallenges('');
    setGapReasons('');
    setCorrectiveMeasures('');
    setNarrativeSummary('');
    setRiskAssessment('');
    setExpectedRemainingOutputs('');
    setLessonsLearned('');
    setRecommendations('');
    setEvidenceIds([]);
    if (initialPid) populateProjectDefaults(initialPid);
    setEditorModal(true);
  };

  const openEditModal = (rep: PerformanceReport) => {
    setEditingReport(rep);
    setProjectId(rep.projectId || scope.projects[0]?.id || '');
    setTitle(rep.title);
    setReportingPeriod(rep.reportingPeriod);
    setAcademicYear(rep.academicYear);
    setPlannedTarget(String(rep.plannedTarget));
    setActualAchievement(String(rep.actualAchievement));
    setActivitiesCompleted(rep.activitiesCompleted || '');
    setChallenges(rep.challenges || '');
    setGapReasons(rep.gapReasons || '');
    setCorrectiveMeasures(rep.correctiveMeasures || '');
    setNarrativeSummary(rep.narrativeSummary || '');
    setMilestoneProgress(rep.milestoneProgress || '');
    setDeliverableStatus(rep.deliverableStatus || '');
    setRiskAssessment(rep.riskAssessment || '');
    setExpectedRemainingOutputs(rep.expectedRemainingOutputs || '');
    setLessonsLearned(rep.lessonsLearned || '');
    setRecommendations(rep.recommendations || '');
    setDonorTemplateRef(rep.donorTemplateRef || '');
    setEvidenceIds(rep.evidenceIds || []);
    setEditorModal(true);
  };

  const openPreview = async (rep: PerformanceReport) => {
    setPreviewReport(rep);
    setHistoryData(null);
    setLoadingHistory(true);
    try {
      const hist = await spmsService.getReportHistory(rep.id);
      setHistoryData(hist);
    } catch {
      setHistoryData(null);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSave = async (submitNow: boolean) => {
    if (!selectedProject) {
      notify({ type: 'error', title: 'Project Required', message: 'Select an authorized donor project.' });
      return;
    }
    const fin = computeProjectFinancials(selectedProject, scope.expenditures, scope.allocations);
    const categoryBreakdown = scope.expenditures
      .filter((e) => e.projectId === selectedProject.id && (!e.verificationStatus || e.verificationStatus === 'verified'))
      .reduce<Record<string, number>>((acc, e) => {
        acc[e.category] = (acc[e.category] || 0) + Number(e.originalAmount ?? e.amountEtb ?? 0);
        return acc;
      }, {});

    setSaving(true);
    try {
      await spmsService.saveReport({
        id: editingReport?.id,
        title: title.trim(),
        reportType: mode === 'financial' || mode === 'physical' ? 'donor' : mode,
        donorReportCategory: mode,
        projectId: selectedProject.id,
        reportingPeriod,
        academicYear,
        orgUnitId: selectedProject.orgUnitId,
        orgUnitName: selectedProject.orgUnitName,
        objectiveId: selectedProject.strategicObjectiveId || store.objectives[0]?.id || 'obj-1',
        kpiId: store.kpis.find((k) => k.objectiveId === selectedProject.strategicObjectiveId)?.id || store.kpis[0]?.id || 'kpi-1',
        plannedTarget: Number(plannedTarget),
        actualAchievement: Number(actualAchievement),
        achievementPercent: Number(((Number(actualAchievement) / Math.max(1, Number(plannedTarget))) * 100).toFixed(1)),
        activitiesCompleted: activitiesCompleted.trim(),
        challenges: challenges.trim(),
        gapReasons: gapReasons.trim(),
        correctiveMeasures: correctiveMeasures.trim(),
        narrativeSummary: narrativeSummary.trim(),
        milestoneProgress: milestoneProgress.trim() || undefined,
        deliverableStatus: deliverableStatus.trim() || undefined,
        riskAssessment: riskAssessment.trim() || undefined,
        expectedRemainingOutputs: expectedRemainingOutputs.trim() || undefined,
        lessonsLearned: lessonsLearned.trim() || undefined,
        recommendations: recommendations.trim() || undefined,
        donorTemplateRef: donorTemplateRef.trim() || undefined,
        financialSummary: {
          currency: fin.currency,
          approvedBudget: fin.approvedBudget,
          fundingReceived: fin.fundingReceived,
          allocatedBudget: fin.allocatedBudget,
          committedAmount: fin.committedAmount,
          verifiedExpenditure: fin.verifiedExpenditure,
          remainingApprovedBudget: fin.remainingApprovedBudget,
          utilizationPercent: fin.utilizationPercent,
          byCategory: categoryBreakdown,
        },
        physicalSummary: {
          physicalTargetPercent: selectedProject.physicalTargetPercent,
          physicalActualPercent: selectedProject.physicalActualPercent,
          completedActivities: scope.activities.filter((a) => a.projectId === selectedProject.id && a.status === 'completed').length,
          delayedActivities: scope.activities.filter((a) => a.projectId === selectedProject.id && a.status === 'delayed').length,
          achievedMilestones: scope.milestones.filter((m) => m.projectId === selectedProject.id && m.status === 'achieved').length,
        },
        status: submitNow ? 'submitted' : editingReport?.status === 'returned' ? 'returned' : 'draft',
        submittedBy: user?.fullName || selectedProject.coordinatorName,
        evidenceIds,
        reportingOfficer: user?.fullName || selectedProject.coordinatorName,
        reportingDate: new Date().toISOString().slice(0, 10),
        implementationProgress: selectedProject.physicalActualPercent,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: submitNow ? 'Report Submitted' : 'Draft Saved',
        message: submitNow
          ? editingReport?.status === 'returned'
            ? 'Returned report corrected and resubmitted for institutional review.'
            : 'Project report submitted for review.'
          : 'Project report saved as draft.',
      });
      setEditorModal(false);
    } catch (err) {
      notify({ type: 'error', title: 'Save Failed', message: (err as Error).message || 'Failed to save project report.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitExisting = async (rep: PerformanceReport) => {
    try {
      await spmsService.submitReport(rep.id);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({ type: 'success', title: 'Report Submitted', message: `${rep.code} submitted for review.` });
    } catch (err) {
      notify({ type: 'error', title: 'Submission Failed', message: (err as Error).message || 'Unable to submit report.' });
    }
  };

  const handleReviewExisting = async (
    rep: PerformanceReport,
    decision: 'under_review' | 'approved' | 'returned'
  ) => {
    try {
      await spmsService.reviewReport(
        rep.id,
        decision,
        decision === 'returned'
          ? 'Returned for donor financial/physical reconciliation before approval.'
          : decision === 'approved'
            ? 'Reviewed and approved for institutional reporting.'
            : 'Moved to active review.'
      );
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: 'Review Updated',
        message: `Report ${rep.code} marked ${decision.replace('_', ' ')}.`,
      });
    } catch (err) {
      notify({ type: 'error', title: 'Review Failed', message: (err as Error).message || 'Review update failed.' });
    }
  };

  const handleExport = async (rep: PerformanceReport, format: 'pdf' | 'xlsx') => {
    try {
      await spmsService.downloadReportFile(rep.id, format, `${rep.code}-${mode}`);
      notify({ type: 'success', title: 'Export Ready', message: `Exported ${rep.code} as ${format.toUpperCase()}.` });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Export Failed',
        message: (err as Error).message || `Failed to export ${format.toUpperCase()}.`,
      });
    }
  };

  const projectCode = (pid?: string) => scope.projects.find((p) => p.id === pid)?.code || pid || 'Project';

  const columns: TableColumn<PerformanceReport>[] = [
    {
      key: 'code',
      header: 'Code & Project',
      accessor: (r) => `${r.code} ${projectCode(r.projectId)}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.code}</p>
          <p className="text-[11px] text-[#64748B]">
            {projectCode(r.projectId)} · v{r.version}
          </p>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Report Title & Period',
      accessor: (r) => `${r.title} ${r.reportingPeriod}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.reportingPeriod} · {r.academicYear}
            {r.donorTemplateRef ? ` · Template: ${r.donorTemplateRef}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Target vs Actual',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <div className="text-xs">
          <span className="font-bold text-[#12324D]">{r.actualAchievement}%</span> / {r.plannedTarget}%
          <p className="text-[11px] text-[#64748B]">{r.achievementPercent}% attainment</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Workflow Status',
      accessor: (r) => r.status,
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.status} />
          {r.reviewerComment && (
            <p className="max-w-[200px] truncate text-[10px] text-amber-700" title={r.reviewerComment}>
              Note: {r.reviewerComment}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (r) => r.id,
      render: (r) => {
        const editable = ['draft', 'returned'].includes(r.status);
        return (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => openPreview(r)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <Eye className="h-3 w-3" /> Preview
            </button>
            {editable && canUpdate('reports') && (
              <button
                type="button"
                onClick={() => openEditModal(r)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-blue-50"
              >
                <Edit3 className="h-3 w-3" />
                {r.status === 'returned' ? 'Correct' : 'Edit'}
              </button>
            )}
            {editable && canCreate('reports') && (
              <button
                type="button"
                onClick={() => handleSubmitExisting(r)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#0D4D82]"
              >
                <Send className="h-3 w-3" />
                {r.status === 'returned' ? 'Resubmit' : 'Submit'}
              </button>
            )}
            {!isCoordinator && canReview('reports') && ['submitted', 'resubmitted', 'under_review'].includes(r.status) && (
              <>
                <button
                  type="button"
                  onClick={() => handleReviewExisting(r, 'approved')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3 w-3" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewExisting(r, 'returned')}
                  className="rounded-lg border border-amber-300 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-50"
                >
                  Return
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => handleExport(r, 'pdf')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3 w-3" /> PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport(r, 'xlsx')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3 w-3" /> Excel
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1166A5]">
            Project Reports · {CATEGORY_LABELS[mode]}
          </span>
          <h2 className="mt-1 text-xl font-bold text-[#12324D]">{CATEGORY_LABELS[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Draft, preview, submit, correct returned versions, inspect review history, and export PDF/Excel reports bound to authorized projects and reporting periods.
          </p>
        </div>
        {canCreate('reports') && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82]"
          >
            <Plus className="h-4 w-4" /> Create Report
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-3">
        <select
          aria-label="Filter reports by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Authorized Projects ({scope.projects.length})</option>
          {scope.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.title}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter reports by period"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Reporting Periods</option>
          {periodOptions.map((period) => (
            <option key={period} value={period}>
              {period}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter reports by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Workflow Statuses</option>
          {['draft', 'submitted', 'under_review', 'returned', 'resubmitted', 'approved'].map((st) => (
            <option key={st} value={st}>
              {st.replace(/_/g, ' ').toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        data={categoryReports}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Search report code, title, period, reviewer note..."
        exportFilename={`donor-${mode}-reports`}
        canExportData={canExport('reports')}
      />

      {/* Create / Edit / Correct Report Modal */}
      <Modal
        open={editorModal}
        onClose={() => setEditorModal(false)}
        title={
          editingReport
            ? editingReport.status === 'returned'
              ? `Correct & Resubmit ${editingReport.code}`
              : `Edit Draft ${editingReport.code}`
            : `New ${CATEGORY_LABELS[mode]}`
        }
        subtitle="Submitted and approved reports preserve version snapshots and audit trails."
        size="xl"
      >
        <div className="space-y-4">
          {editingReport?.reviewerComment && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>Reviewer Comment:</strong> {editingReport.reviewerComment}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Project *</label>
              <select
                value={projectId}
                disabled={Boolean(editingReport)}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  populateProjectDefaults(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
              >
                {scope.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Reporting Period *</label>
              <select
                value={reportingPeriod}
                onChange={(e) => setReportingPeriod(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {periodOptions.map((period) => (
                  <option key={period} value={period}>
                    {period}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Report Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Planned Target (%) *</label>
              <input
                type="number"
                min={1}
                max={100}
                value={plannedTarget}
                onChange={(e) => setPlannedTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Actual Accomplishment (%) *</label>
              <input
                type="number"
                min={0}
                max={200}
                value={actualAchievement}
                onChange={(e) => setActualAchievement(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Live Financial & Donor Template Context */}
          {selectedProject && projectFin && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#12324D]">
                  Live Database Financial Snapshot ({selectedProject.code} · {projectFin.currency})
                </span>
                <span className="text-[#64748B]">
                  Donor Template: {selectedDonor?.reportingRequirements || 'Standard HU-SPMS Donor Template'}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div>
                  <span className="text-[#64748B]">Approved:</span>{' '}
                  <strong>{formatExactMoney(projectFin.approvedBudget, projectFin.currency)}</strong>
                </div>
                <div>
                  <span className="text-[#64748B]">Received:</span>{' '}
                  <strong>{formatExactMoney(projectFin.fundingReceived, projectFin.currency)}</strong>
                </div>
                <div>
                  <span className="text-[#64748B]">Committed:</span>{' '}
                  <strong>{formatExactMoney(projectFin.committedAmount, projectFin.currency)}</strong>
                </div>
                <div>
                  <span className="text-[#64748B]">Verified Spend:</span>{' '}
                  <strong>{formatExactMoney(projectFin.verifiedExpenditure, projectFin.currency)}</strong>
                </div>
                <div>
                  <span className="text-[#64748B]">Remaining:</span>{' '}
                  <strong>{formatExactMoney(projectFin.remainingApprovedBudget, projectFin.currency)}</strong>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Activities Completed *</label>
              <textarea
                rows={2}
                value={activitiesCompleted}
                onChange={(e) => setActivitiesCompleted(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Challenges *</label>
              <textarea
                rows={2}
                value={challenges}
                onChange={(e) => setChallenges(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Variance / Gap Reasons *</label>
              <textarea
                rows={2}
                value={gapReasons}
                onChange={(e) => setGapReasons(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Corrective Measures *</label>
              <textarea
                rows={2}
                value={correctiveMeasures}
                onChange={(e) => setCorrectiveMeasures(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Executive / Narrative Summary *</label>
            <textarea
              rows={2}
              value={narrativeSummary}
              onChange={(e) => setNarrativeSummary(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(mode === 'quarterly' || mode === 'physical') && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Milestone Progress</label>
                  <input
                    value={milestoneProgress}
                    onChange={(e) => setMilestoneProgress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Deliverable Status</label>
                  <input
                    value={deliverableStatus}
                    onChange={(e) => setDeliverableStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </>
            )}
            {mode === 'midterm' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Risk Assessment</label>
                  <input
                    value={riskAssessment}
                    onChange={(e) => setRiskAssessment(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Expected Remaining Outputs</label>
                  <input
                    value={expectedRemainingOutputs}
                    onChange={(e) => setExpectedRemainingOutputs(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </>
            )}
            {mode === 'annual' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Lessons Learned</label>
                  <input
                    value={lessonsLearned}
                    onChange={(e) => setLessonsLearned(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#12324D]">Recommendations</label>
                  <input
                    value={recommendations}
                    onChange={(e) => setRecommendations(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Donor Reporting Template Reference</label>
              <input
                value={donorTemplateRef}
                onChange={(e) => setDonorTemplateRef(e.target.value)}
                placeholder="e.g., USAID SF-425 & PPR Template"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Attach Supporting Evidence */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">
              Supporting Evidence & Vouchers ({projectDocs.length} available)
            </label>
            <div className="grid max-h-28 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-2">
              {projectDocs.map((doc) => (
                <label key={doc.id} className="flex items-center gap-2 text-xs text-[#12324D]">
                  <input
                    type="checkbox"
                    checked={evidenceIds.includes(doc.id)}
                    onChange={(e) =>
                      setEvidenceIds((prev) =>
                        e.target.checked ? [...prev, doc.id] : prev.filter((id) => id !== doc.id)
                      )
                    }
                  />
                  <span className="truncate">{doc.title}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="rounded-xl border border-[#1166A5] px-4 py-2 text-xs font-semibold text-[#1166A5] hover:bg-blue-50 disabled:opacity-60"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {editingReport?.status === 'returned' ? 'Correct & Resubmit' : 'Submit Report'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Preview & Version History Modal */}
      <Modal
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        title={previewReport ? `${previewReport.code} — ${previewReport.title}` : ''}
        subtitle={previewReport ? `${previewReport.reportingPeriod} · Version v${previewReport.version}` : ''}
        size="xl"
      >
        {previewReport && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div>
                <span className="text-[#64748B]">Project:</span>{' '}
                <strong className="text-[#12324D]">{projectCode(previewReport.projectId)}</strong> ·{' '}
                <span className="text-[#64748B]">Period:</span>{' '}
                <strong className="text-[#12324D]">{previewReport.reportingPeriod}</strong>
              </div>
              <StatusBadge status={previewReport.status} />
            </div>

            {previewReport.reviewerComment && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <strong>Reviewer Comment:</strong> {previewReport.reviewerComment}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Activities Completed</p>
                <p className="mt-1 text-[#64748B]">{previewReport.activitiesCompleted}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Narrative Summary</p>
                <p className="mt-1 text-[#64748B]">{previewReport.narrativeSummary}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Challenges & Variance Analysis</p>
                <p className="mt-1 text-[#64748B]">
                  {previewReport.challenges} ({previewReport.gapReasons})
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Corrective Measures</p>
                <p className="mt-1 text-[#64748B]">{previewReport.correctiveMeasures}</p>
              </div>
            </div>

            {(previewReport.riskAssessment || previewReport.lessonsLearned || previewReport.milestoneProgress) && (
              <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                {previewReport.milestoneProgress && (
                  <p><strong>Milestone Progress:</strong> {previewReport.milestoneProgress}</p>
                )}
                {previewReport.deliverableStatus && (
                  <p><strong>Deliverable Status:</strong> {previewReport.deliverableStatus}</p>
                )}
                {previewReport.riskAssessment && (
                  <p><strong>Risk Assessment:</strong> {previewReport.riskAssessment}</p>
                )}
                {previewReport.expectedRemainingOutputs && (
                  <p><strong>Expected Remaining Outputs:</strong> {previewReport.expectedRemainingOutputs}</p>
                )}
                {previewReport.lessonsLearned && (
                  <p><strong>Lessons Learned:</strong> {previewReport.lessonsLearned}</p>
                )}
                {previewReport.recommendations && (
                  <p><strong>Recommendations:</strong> {previewReport.recommendations}</p>
                )}
              </div>
            )}

            {/* Version & Review History */}
            <div className="rounded-xl border border-slate-200 p-3">
              <h4 className="mb-2 flex items-center gap-1.5 font-bold text-[#12324D]">
                <History className="h-3.5 w-3.5 text-[#1166A5]" /> Version & Review History
              </h4>
              {loadingHistory ? (
                <p className="text-[#64748B]">Loading history...</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 font-semibold text-[#64748B]">Versions</p>
                    <div className="space-y-1">
                      {(historyData?.versions || []).length === 0 ? (
                        <p className="text-[#64748B]">Current version v{previewReport.version}</p>
                      ) : (
                        historyData?.versions.map((v) => (
                          <div key={v.id} className="flex justify-between rounded bg-slate-50 px-2 py-1">
                            <span>v{v.versionNumber} · {v.status}</span>
                            <span className="text-[#64748B]">{v.changedBy}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold text-[#64748B]">Reviewer Decisions</p>
                    <div className="space-y-1">
                      {(historyData?.reviews || []).length === 0 ? (
                        <p className="text-[#64748B]">No review actions recorded yet.</p>
                      ) : (
                        historyData?.reviews.map((rev) => (
                          <div key={rev.id} className="rounded bg-slate-50 px-2 py-1">
                            <span className="font-semibold text-[#12324D]">{rev.decision}</span> by {rev.reviewerName}
                            {rev.comment && <p className="text-[#64748B]">{rev.comment}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleExport(previewReport, 'pdf')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-[#12324D] hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport(previewReport, 'xlsx')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 font-semibold text-white hover:bg-[#0D4D82]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
