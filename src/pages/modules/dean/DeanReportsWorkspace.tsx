import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  GitMerge,
  History,
  Layers,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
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
import { spmsService } from '@/services/spmsService';
import type {
  EvidenceDocument,
  PerformanceReport,
  ReportHistoryPayload,
} from '@/types/domain';
import {
  average,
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

type ReportMode = 'submissions' | 'pending' | 'returned' | 'consolidated' | 'approved';

const isPending = (report: PerformanceReport) =>
  report.status === 'submitted' || report.status === 'under_review';

export const DeanReportsWorkspace: React.FC<{ mode?: ReportMode }> = ({ mode = 'submissions' }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [detailReport, setDetailReport] = useState<PerformanceReport | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    report: PerformanceReport;
    decision: 'approved' | 'returned';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const [historyReport, setHistoryReport] = useState<PerformanceReport | null>(null);
  const [historyData, setHistoryData] = useState<ReportHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [consolidateOpen, setConsolidateOpen] = useState(false);
  const [sourceIds, setSourceIds] = useState<string[]>([]);
  const [consTitle, setConsTitle] = useState('');
  const [consType, setConsType] = useState<PerformanceReport['reportType']>('quarterly');
  const [consPeriod, setConsPeriod] = useState('');
  const [consObjectiveId, setConsObjectiveId] = useState('');
  const [consKpiId, setConsKpiId] = useState('');
  const [consSummary, setConsSummary] = useState('');
  const [consChallenges, setConsChallenges] = useState('');
  const [consCorrective, setConsCorrective] = useState('');
  const [consError, setConsError] = useState('');
  const [consSaving, setConsSaving] = useState(false);

  const scopedReports = scope?.reports || [];
  const scopedEvidence = scope?.evidence || [];
  const activeCycle = store ? findActiveReportingCycle(store) : null;

  const visibleReports = useMemo(() => {
    if (mode === 'pending') return scopedReports.filter(isPending);
    if (mode === 'returned') return scopedReports.filter((r) => r.status === 'returned');
    if (mode === 'approved') return scopedReports.filter((r) => r.status === 'approved');
    if (mode === 'consolidated') {
      return scopedReports.filter(
        (r) => (r.consolidatedFrom && r.consolidatedFrom.length > 0) || r.code.startsWith('RPT-CON-')
      );
    }
    return scopedReports.filter((r) => r.status !== 'draft');
  }, [mode, scopedReports]);

  const stats = useMemo(() => {
    const pending = scopedReports.filter(isPending);
    const approved = scopedReports.filter((r) => r.status === 'approved');
    const returned = scopedReports.filter((r) => r.status === 'returned');
    const drafts = scopedReports.filter((r) => r.status === 'draft');
    const consolidated = scopedReports.filter(
      (r) => (r.consolidatedFrom && r.consolidatedFrom.length > 0) || r.code.startsWith('RPT-CON-')
    );
    return { pending, approved, returned, drafts, consolidated };
  }, [scopedReports]);

  const consolidateCandidates = useMemo(
    () =>
      scopedReports.filter(
        (r) =>
          ['submitted', 'under_review', 'approved'].includes(r.status) &&
          !((r.consolidatedFrom && r.consolidatedFrom.length > 0) || r.code.startsWith('RPT-CON-'))
      ),
    [scopedReports]
  );

  useEffect(() => {
    if (!consolidateOpen) return;
    setConsTitle('');
    setConsType('quarterly');
    const period =
      (mode === 'consolidated' && visibleReports[0]?.reportingPeriod) ||
      activeCycle?.name ||
      scopedReports[0]?.reportingPeriod ||
      '';
    setConsPeriod(period);
    setConsObjectiveId(scope?.objectives[0]?.id || '');
    setConsKpiId(scope?.kpis[0]?.id || '');
    setConsSummary('');
    setConsChallenges('');
    setConsCorrective('');
    setConsError('');
    setSourceIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consolidateOpen]);

  const loadHistory = async (report: PerformanceReport) => {
    setHistoryReport(report);
    setHistoryData(null);
    setHistoryError('');
    setHistoryLoading(true);
    try {
      const payload = await spmsService.getReportHistory(report.id);
      setHistoryData(payload);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to load report history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load performance reports." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const reportEvidence = (report: PerformanceReport) =>
    scopedEvidence.filter(
      (doc) => doc.reportId === report.id || report.evidenceIds.includes(doc.id)
    );
  const objectiveLabel = (id: string) => {
    const obj = store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} · ${obj.title}` : '—';
  };
  const kpiLabel = (id: string) => {
    const kpi = store.kpis.find((k) => k.id === id);
    return kpi ? `${kpi.code} · ${kpi.title}` : '—';
  };

  const openReview = (report: PerformanceReport, decision: 'approved' | 'returned') => {
    if (report.status === 'approved' || report.finalized) {
      notify({
        type: 'warning',
        title: 'Finalized Report Locked',
        message: 'Approved reports are finalised and cannot be reviewed or edited again.',
      });
      return;
    }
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
        user?.fullName || 'College Dean',
        reviewComment.trim() || undefined
      );
      notify({
        type: reviewTarget.decision === 'approved' ? 'success' : 'warning',
        title:
          reviewTarget.decision === 'approved'
            ? 'Report Approved & Finalised'
            : 'Report Returned for Correction',
        message:
          reviewTarget.decision === 'approved'
            ? `${reviewTarget.report.code} was approved, locked and forwarded to the SPDO.`
            : `${reviewTarget.report.code} was returned to ${reviewTarget.report.orgUnitName} with review comments.`,
      });
      setReviewTarget(null);
      if (detailReport?.id === reviewTarget.report.id) setDetailReport(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to submit the review decision.';
      setReviewError(message);
      notify({ type: 'error', title: 'Review Failed', message });
    } finally {
      setReviewSaving(false);
    }
  };

  const download = async (
    report: PerformanceReport,
    format: 'pdf' | 'xlsx' | 'csv'
  ) => {
    setDownloadingId(`${report.id}-${format}`);
    try {
      await spmsService.downloadReportFile(report.id, format, report.code);
      notify({
        type: 'success',
        title: 'Report Exported',
        message: `${report.code} downloaded as ${format.toUpperCase()}.`,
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

  const selectedSources = consolidateCandidates.filter((r) => sourceIds.includes(r.id));
  const aggregateTarget = selectedSources.reduce((sum, r) => sum + Number(r.plannedTarget || 0), 0);
  const aggregateActual = selectedSources.reduce((sum, r) => sum + Number(r.actualAchievement || 0), 0);
  const aggregatePct = aggregateTarget
    ? Number(((aggregateActual / aggregateTarget) * 100).toFixed(1))
    : 0;

  const toggleSource = (id: string) => {
    setSourceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submitConsolidation = async () => {
    if (consSaving) return;
    if (sourceIds.length === 0) {
      setConsError('Select at least one department report to consolidate.');
      return;
    }
    if (consTitle.trim().length < 5) {
      setConsError('Consolidated report title must be at least 5 characters.');
      return;
    }
    if (!consPeriod.trim()) {
      setConsError('Reporting period is required.');
      return;
    }
    if (!consObjectiveId || !consKpiId) {
      setConsError('Select the strategic objective and KPI for the consolidated report.');
      return;
    }
    setConsSaving(true);
    setConsError('');
    try {
      const created = await spmsService.consolidateReports({
        sourceReportIds: sourceIds,
        title: consTitle.trim(),
        reportType: consType,
        reportingPeriod: consPeriod.trim(),
        objectiveId: consObjectiveId,
        kpiId: consKpiId,
        narrativeSummary: consSummary.trim() || undefined,
        challenges: consChallenges.trim() || undefined,
        correctiveMeasures: consCorrective.trim() || undefined,
      });
      notify({
        type: 'success',
        title: 'Consolidated Report Created',
        message: `${created.code} consolidates ${sourceIds.length} department report(s) and was forwarded to the SPDO for review.`,
      });
      setConsolidateOpen(false);
      if (mode !== 'consolidated') navigate('/dean/reports/consolidated');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to consolidate the selected reports.';
      setConsError(message);
      notify({ type: 'error', title: 'Consolidation Failed', message });
    } finally {
      setConsSaving(false);
    }
  };

  // ---------------- Table configuration ----------------
  const unitOptions = Array.from(new Set(visibleReports.map((r) => r.orgUnitId))).map((id) => ({
    value: id,
    label: store.orgUnits.find((u) => u.id === id)?.name || id,
  }));
  const periodOptions = Array.from(new Set(visibleReports.map((r) => r.reportingPeriod))).map((p) => ({
    value: p,
    label: p,
  }));
  const statusOptions = Array.from(new Set(visibleReports.map((r) => r.status))).map((s) => ({
    value: s,
    label: statusLabel(s),
  }));
  const typeOptions = Array.from(new Set(visibleReports.map((r) => r.reportType))).map((t) => ({
    value: t,
    label: statusLabel(t),
  }));

  const filters: TableFilterConfig<PerformanceReport>[] = [
    {
      key: 'unit',
      label: 'Department',
      options: unitOptions,
      predicate: (r, v) => r.orgUnitId === v,
    },
    {
      key: 'period',
      label: 'Reporting Period',
      options: periodOptions,
      predicate: (r, v) => r.reportingPeriod === v,
    },
    {
      key: 'status',
      label: 'Status',
      options: statusOptions,
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'type',
      label: 'Report Type',
      options: typeOptions,
      predicate: (r, v) => r.reportType === v,
    },
  ];

  const columns: TableColumn<PerformanceReport>[] = [
    {
      key: 'report',
      header: 'Report',
      accessor: (r) => `${r.code} ${r.title} ${r.orgUnitName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">
            {r.code} · {r.title}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {r.orgUnitName} · {statusLabel(r.reportType)} · {r.reportingPeriod}
          </p>
          <p className="text-[10px] text-[#94A3B8]">
            v{r.version || 1} · submitted by {r.submittedBy} · {formatDate(r.submittedAt)}
            {r.consolidatedFrom?.length ? ` · consolidates ${r.consolidatedFrom.length} report(s)` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (r) => Number(r.achievementPercent || 0),
      render: (r) => (
        <div className="min-w-[120px]">
          <ProgressBar value={Number(r.achievementPercent || 0)} label={`${Number(r.achievementPercent || 0).toFixed(1)}%`} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">
            {r.actualAchievement} / {r.plannedTarget} target
          </p>
        </div>
      ),
    },
    {
      key: 'evidence',
      header: 'Evidence',
      accessor: (r) => reportEvidence(r).length,
      align: 'right',
      render: (r) => {
        const docs = reportEvidence(r);
        const pending = docs.filter((d) => d.verificationStatus === 'pending').length;
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{docs.length} file(s)</p>
            <p className={pending ? 'text-amber-700' : 'text-[#64748B]'}>
              {pending ? `${pending} pending verification` : 'All verified / none pending'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => r.status,
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.status} />
          {r.finalized && (
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#16A36A]">
              <ShieldCheck className="h-3 w-3" /> Finalised / Locked
            </p>
          )}
          {r.reviewedBy && (
            <p className="text-[10px] text-[#64748B]">
              {r.reviewedBy} · {formatDate(r.reviewedAt)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex max-w-[260px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          {isPending(r) && (
            <>
              <button
                type="button"
                onClick={() => openReview(r, 'approved')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3 w-3" /> Approve
              </button>
              <button
                type="button"
                onClick={() => openReview(r, 'returned')}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
              >
                <RotateCcw className="h-3 w-3" /> Return
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => loadHistory(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <History className="h-3 w-3" /> History
          </button>
          <button
            type="button"
            disabled={downloadingId === `${r.id}-pdf`}
            onClick={() => download(r, 'pdf')}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200 disabled:opacity-60"
          >
            <Download className="h-3 w-3" /> PDF
          </button>
        </div>
      ),
    },
  ];

  // ---------------- Summary charts ----------------
  const deptRows = scope.reportingUnits.map((unit) => {
    const reports = scopedReports.filter((r) => r.orgUnitId === unit.id);
    const submitted = reports.filter((r) => r.status !== 'draft');
    const approved = reports.filter((r) => r.status === 'approved');
    const pending = reports.filter(isPending);
    const returned = reports.filter((r) => r.status === 'returned');
    const cycleReports = activeCycle
      ? reports.filter(
          (r) =>
            r.reportingPeriod.toLowerCase().includes(activeCycle.name.toLowerCase()) ||
            activeCycle.name.toLowerCase().includes(r.reportingPeriod.toLowerCase())
        )
      : [];
    const compliant = cycleReports.some((r) =>
      ['submitted', 'under_review', 'approved'].includes(r.status)
    );
    const avgAchievement = average(submitted.map((r) => Number(r.achievementPercent || 0)));
    return {
      unit,
      reports,
      submittedCount: submitted.length,
      approvedCount: approved.length,
      pendingCount: pending.length,
      returnedCount: returned.length,
      avgAchievement,
      compliant: activeCycle ? compliant : true,
    };
  });

  const statusDistribution = [
    { name: 'Pending Review', value: stats.pending.length },
    { name: 'Approved', value: stats.approved.length },
    { name: 'Returned', value: stats.returned.length },
    { name: 'Draft', value: stats.drafts.length },
  ];

  const periodSeries = Array.from(
    new Set(scopedReports.filter((r) => r.status !== 'draft').map((r) => r.reportingPeriod))
  )
    .sort()
    .map((period) => {
      const periodReports = scopedReports.filter(
        (r) => r.status !== 'draft' && r.reportingPeriod === period
      );
      return {
        period: period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
        achievement: average(periodReports.map((r) => Number(r.achievementPercent || 0))),
        submitted: periodReports.length,
      };
    });

  const complianceChart = deptRows.map((row) => ({
    name: row.unit.code.replace('DEP-', ''),
    achievement: row.avgAchievement,
    compliance: row.compliant ? 100 : 0,
  }));

  const exportSummary = () => {
    const rows = deptRows.map((row) => ({
      Department: row.unit.name,
      'Reports Submitted': row.submittedCount,
      Pending: row.pendingCount,
      Returned: row.returnedCount,
      Approved: row.approvedCount,
      'Average Achievement (%)': row.avgAchievement,
      'Active Cycle': activeCycle?.name || 'None',
      'Cycle Compliant': activeCycle ? (row.compliant ? 'Yes' : 'No') : 'N/A',
    }));
    exportToCsv('dean-reporting-summary', rows);
    notify({ type: 'success', title: 'Summary Exported', message: 'Department reporting summary exported as CSV.' });
  };

  const renderSummary = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard
            title="Department Reporting Compliance & Achievement"
            subtitle={`Active cycle: ${activeCycle ? activeCycle.name : 'none'} (100 = report submitted for cycle)`}
            unit="%"
          >
            <ComparisonBarChart
              data={complianceChart}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'Avg Achievement (%)', color: '#1166A5' },
                { key: 'compliance', name: 'Cycle Compliance (100/0)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <ChartCard title="Report Status Distribution" subtitle="All reports in your organizational scope">
            <DistributionPieChart data={statusDistribution} />
          </ChartCard>
        </div>
      </div>
      <ChartCard title="Reporting Achievement by Period" subtitle="Average achievement of submitted reports per period" unit="%">
        <TrendLineChart
          data={periodSeries}
          xKey="period"
          lines={[
            { key: 'achievement', name: 'Average Achievement (%)', color: '#1166A5' },
            { key: 'submitted', name: 'Reports Submitted', color: '#16A36A' },
          ]}
        />
      </ChartCard>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#12324D]">Consolidation Summary by Department</h3>
            <p className="text-[11px] text-[#64748B]">
              Department submissions available for consolidation into a college/directorate report.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportSummary}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Summary CSV
            </button>
            <button
              type="button"
              onClick={() => setConsolidateOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
            >
              <GitMerge className="h-3.5 w-3.5" /> Consolidate Reports
            </button>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[11px]">
            <thead>
              <tr className="text-[#64748B]">
                <th className="py-2">Department</th>
                <th className="py-2 text-right">Submitted</th>
                <th className="py-2 text-right">Pending</th>
                <th className="py-2 text-right">Returned</th>
                <th className="py-2 text-right">Approved</th>
                <th className="py-2 text-right">Avg Achievement</th>
                <th className="py-2 text-right">Cycle Status</th>
              </tr>
            </thead>
            <tbody>
              {deptRows.map((row) => (
                <tr key={row.unit.id} className="border-t border-slate-100">
                  <td className="py-2 font-semibold text-[#12324D]">{row.unit.name}</td>
                  <td className="py-2 text-right">{row.submittedCount}</td>
                  <td className="py-2 text-right">{row.pendingCount}</td>
                  <td className="py-2 text-right">{row.returnedCount}</td>
                  <td className="py-2 text-right">{row.approvedCount}</td>
                  <td className="py-2 text-right font-semibold text-[#1166A5]">{row.avgAchievement}%</td>
                  <td className="py-2 text-right">
                    {activeCycle ? (
                      <span className={row.compliant ? 'font-semibold text-[#16A36A]' : 'font-semibold text-[#DC4652]'}>
                        {row.compliant ? 'Compliant' : 'Overdue / Not submitted'}
                      </span>
                    ) : (
                      <span className="text-[#64748B]">No open cycle</span>
                    )}
                  </td>
                </tr>
              ))}
              {deptRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[#64748B]">
                    No departments in scope.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'submissions' && 'Performance Reports — Department Submissions'}
            {mode === 'pending' && 'Performance Reports — Pending Reviews'}
            {mode === 'returned' && 'Performance Reports — Returned Reports'}
            {mode === 'consolidated' && 'Performance Reports — Consolidated Reports'}
            {mode === 'approved' && 'Performance Reports — Approved & Finalised Reports'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Department reports submitted to {scope.root?.name || 'your unit'}. Validate achievements and evidence,
            return for correction, approve/finalise and consolidate into organizational reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setConsolidateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1166A5] bg-sky-50 px-3 py-2 text-xs font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <GitMerge className="h-3.5 w-3.5" /> Consolidate Department Reports
          </button>
          {mode !== 'pending' && (
            <button
              type="button"
              onClick={() => navigate('/dean/reports/pending')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <Clock className="h-3.5 w-3.5" /> Pending Reviews ({stats.pending.length})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Reports in Scope" value={scopedReports.length} hint={`${stats.drafts.length} draft(s)`} tone="blue" />
        <MetricTile label="Pending Reviews" value={stats.pending.length} hint="Awaiting validation" tone="amber" />
        <MetricTile label="Returned Reports" value={stats.returned.length} hint="Sent back for correction" tone="rose" />
        <MetricTile label="Approved / Finalised" value={stats.approved.length} hint="Locked and forwarded" tone="emerald" />
        <MetricTile label="Consolidated Reports" value={stats.consolidated.length} tone="purple" />
      </div>

      {activeCycle && (
        <InfoNote>
          <strong>Active reporting cycle:</strong> {activeCycle.name} · deadline{' '}
          {formatDate(activeCycle.submissionDeadline)} · status {statusLabel(activeCycle.status)}. Reports must be
          submitted with supporting evidence before the deadline; approved reports are finalised and locked.
        </InfoNote>
      )}

      {mode === 'consolidated' && renderSummary()}

      {visibleReports.length === 0 ? (
        <EmptyState
          title="No reports in this view"
          description={
            mode === 'pending'
              ? 'No department reports are awaiting your review.'
              : mode === 'returned'
                ? 'No reports have been returned for correction.'
                : mode === 'approved'
                  ? 'No approved reports yet.'
                  : mode === 'consolidated'
                    ? 'No consolidated organizational reports have been created yet. Use “Consolidate Department Reports” to build one.'
                    : 'No department reports have been submitted to your organizational unit.'
          }
        />
      ) : (
        <DataTable
          data={visibleReports}
          columns={columns}
          rowKey={(r) => r.id}
          filters={filters}
          searchPlaceholder="Search reports by code, title, department, period or submitter..."
          exportFilename={`dean-reports-${mode}`}
          pageSize={8}
          onRowClick={(r) => setDetailReport(r)}
          emptyTitle="No matching reports"
          emptyDescription="Try clearing the search or filter selections."
        />
      )}

      {/* ---------------- Report Detail Modal ---------------- */}
      <Modal
        open={Boolean(detailReport)}
        onClose={() => setDetailReport(null)}
        title={detailReport ? `${detailReport.code} · ${detailReport.title}` : ''}
        subtitle={
          detailReport
            ? `${detailReport.orgUnitName} · ${statusLabel(detailReport.reportType)} · ${detailReport.reportingPeriod}`
            : undefined
        }
        size="xl"
      >
        {detailReport && (
          <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={detailReport.status} />
                <span className="text-[11px] text-[#64748B]">Version {detailReport.version || 1}</span>
                {detailReport.finalized && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A36A]">
                    <ShieldCheck className="h-3 w-3" /> Finalised / Locked
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#1166A5]">
                {Number(detailReport.achievementPercent || 0).toFixed(1)}% achievement
              </span>
            </div>
            <ProgressBar value={Number(detailReport.achievementPercent || 0)} />

            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Reporting Unit</p>
                <p className="mt-1 font-bold text-[#12324D]">{detailReport.orgUnitName}</p>
                <p className="mt-1 text-[#64748B]">Submitted by {detailReport.submittedBy} on {formatDate(detailReport.submittedAt)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Planned vs Actual</p>
                <p className="mt-1 text-[#12324D]">Target: <strong>{detailReport.plannedTarget}</strong></p>
                <p className="text-[#12324D]">Achievement: <strong>{detailReport.actualAchievement}</strong> ({Number(detailReport.achievementPercent || 0).toFixed(1)}%)</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Review Record</p>
                {detailReport.reviewedBy ? (
                  <>
                    <p className="mt-1 text-[#12324D]">{detailReport.reviewedBy}</p>
                    <p className="text-[#64748B]">{formatDate(detailReport.reviewedAt)}</p>
                    {detailReport.reviewerComment && <p className="mt-1 italic text-[#12324D]">“{detailReport.reviewerComment}”</p>}
                  </>
                ) : (
                  <p className="mt-1 text-[#64748B]">Not yet reviewed.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Strategic Objective</p>
                <p className="mt-1 font-semibold text-[#12324D]">{objectiveLabel(detailReport.objectiveId)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">KPI</p>
                <p className="mt-1 font-semibold text-[#12324D]">{kpiLabel(detailReport.kpiId)}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                { label: 'Activities Completed', value: detailReport.activitiesCompleted },
                { label: 'Challenges', value: detailReport.challenges },
                { label: 'Gap Reasons', value: detailReport.gapReasons },
                { label: 'Corrective Measures', value: detailReport.correctiveMeasures },
                { label: 'Narrative Summary', value: detailReport.narrativeSummary },
              ].map((section) => (
                <div key={section.label} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-bold text-[#12324D]">{section.label}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] text-[#475569]">
                    {section.value || 'Not provided.'}
                  </p>
                </div>
              ))}
            </div>

            {detailReport.consolidatedFrom && detailReport.consolidatedFrom.length > 0 && (
              <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-purple-800">
                  <Layers className="h-3.5 w-3.5" /> Consolidated From ({detailReport.consolidatedFrom.length} source reports)
                </p>
                <ul className="mt-2 space-y-1 text-[11px] text-[#12324D]">
                  {detailReport.consolidatedFrom.map((sourceId) => {
                    const source = scopedReports.find((r) => r.id === sourceId);
                    return (
                      <li key={sourceId}>
                        • {source ? `${source.code} · ${source.title} (${source.orgUnitName}, ${source.reportingPeriod})` : sourceId}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">
                Supporting Evidence ({reportEvidence(detailReport).length})
              </p>
              {reportEvidence(detailReport).length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No evidence documents linked to this report.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {reportEvidence(detailReport).map((doc: EvidenceDocument) => (
                    <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-[#12324D]">
                        {doc.title} <span className="text-[#64748B]">({doc.fileName}, {doc.fileSizeKb} KB)</span>
                      </span>
                      <StatusBadge status={doc.verificationStatus} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => download(detailReport, 'pdf')}
                disabled={downloadingId === `${detailReport.id}-pdf`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> PDF
              </button>
              <button
                type="button"
                onClick={() => download(detailReport, 'xlsx')}
                disabled={downloadingId === `${detailReport.id}-xlsx`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={() => download(detailReport, 'csv')}
                disabled={downloadingId === `${detailReport.id}-csv`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold disabled:opacity-60"
              >
                <FileText className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => loadHistory(detailReport)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <History className="h-3.5 w-3.5" /> Version History
              </button>
              {isPending(detailReport) && (
                <>
                  <button
                    type="button"
                    onClick={() => { const r = detailReport; setDetailReport(null); openReview(r, 'returned'); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Return for Correction
                  </button>
                  <button
                    type="button"
                    onClick={() => { const r = detailReport; setDetailReport(null); openReview(r, 'approved'); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Finalise
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Review Modal ---------------- */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => {
          if (!reviewSaving) setReviewTarget(null);
        }}
        title={
          reviewTarget?.decision === 'approved'
            ? 'Approve & Finalise Report'
            : 'Return Report for Correction'
        }
        subtitle={
          reviewTarget
            ? `${reviewTarget.report.code} · ${reviewTarget.report.title} · ${reviewTarget.report.orgUnitName}`
            : undefined
        }
        size="md"
      >
        {reviewTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget({ ...reviewTarget, decision: 'approved' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  reviewTarget.decision === 'approved'
                    ? 'border-[#16A36A] bg-emerald-50 text-[#16A36A]'
                    : 'border-slate-200 text-[#64748B]'
                }`}
              >
                Approve & Finalise
              </button>
              <button
                type="button"
                onClick={() => setReviewTarget({ ...reviewTarget, decision: 'returned' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  reviewTarget.decision === 'returned'
                    ? 'border-[#DC4652] bg-rose-50 text-[#DC4652]'
                    : 'border-slate-200 text-[#64748B]'
                }`}
              >
                Return for Correction
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
              <p>
                <strong className="text-[#12324D]">Department:</strong> {reviewTarget.report.orgUnitName} ·{' '}
                {reviewTarget.report.reportingPeriod}
              </p>
              <p className="mt-1">
                <strong className="text-[#12324D]">Achievement:</strong>{' '}
                {Number(reviewTarget.report.achievementPercent || 0).toFixed(1)}% ({reviewTarget.report.actualAchievement} /{' '}
                {reviewTarget.report.plannedTarget}) ·{' '}
                <strong className="text-[#12324D]">Evidence:</strong> {reportEvidence(reviewTarget.report).length} file(s)
              </p>
            </div>
            <InfoNote tone={reviewTarget.decision === 'returned' ? 'warning' : 'info'}>
              {reviewTarget.decision === 'approved'
                ? 'Approving records you as reviewer with a timestamp, locks the report against further edits, notifies the department and forwards the finalised report to the SPDO.'
                : 'Returning notifies the department focal person with your comments so they can correct and resubmit the report.'}
            </InfoNote>
            <div>
              <label htmlFor="dean-report-review-comment" className="mb-1 block text-xs font-semibold">
                {reviewTarget.decision === 'returned' ? 'Correction Comment *' : 'Review Comment'}
              </label>
              <textarea
                id="dean-report-review-comment"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  reviewTarget.decision === 'returned'
                    ? 'Explain what must be corrected (minimum 5 characters)...'
                    : 'Optional validation remarks...'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {reviewError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
                {reviewError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reviewSaving}
                onClick={() => setReviewTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewSaving}
                onClick={submitReview}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  reviewTarget.decision === 'approved'
                    ? 'bg-[#16A36A] hover:bg-emerald-700'
                    : 'bg-[#DC4652] hover:bg-rose-700'
                }`}
              >
                {reviewSaving
                  ? 'Saving...'
                  : reviewTarget.decision === 'approved'
                    ? 'Approve & Finalise'
                    : 'Return Report'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- History Modal ---------------- */}
      <Modal
        open={Boolean(historyReport)}
        onClose={() => setHistoryReport(null)}
        title={historyReport ? `Version & Review History — ${historyReport.code}` : ''}
        subtitle={historyReport ? `${historyReport.title} · ${historyReport.orgUnitName}` : undefined}
        size="lg"
      >
        {historyLoading ? (
          <p className="py-6 text-center text-xs text-[#64748B]">Loading report history...</p>
        ) : historyError ? (
          <div className="space-y-3">
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {historyError}
            </p>
            <button
              type="button"
              onClick={() => historyReport && loadHistory(historyReport)}
              className="rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : historyData ? (
          <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Version History ({historyData.versions.length})
              </h4>
              {historyData.versions.length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No version snapshots have been recorded.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {historyData.versions.map((v) => (
                    <li key={v.id} className="rounded-xl border border-slate-200 p-3 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#12324D]">Version {v.versionNumber}</span>
                        <StatusBadge status={v.status.toLowerCase()} />
                      </div>
                      <p className="mt-1 text-[#64748B]">
                        Changed by {v.changedBy || 'System'} · {formatDate(v.changedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Review Decisions ({historyData.reviews.length})
              </h4>
              {historyData.reviews.length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No review decisions recorded yet.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {historyData.reviews.map((rev) => (
                    <li key={rev.id} className="rounded-xl border border-slate-200 p-3 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#12324D]">{statusLabel(rev.decision)}</span>
                        <span className="text-[#64748B]">{rev.reviewerName} · {formatDate(rev.reviewedAt)}</span>
                      </div>
                      {rev.comment && <p className="mt-1 italic text-[#475569]">“{rev.comment}”</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ---------------- Consolidation Modal ---------------- */}
      <Modal
        open={consolidateOpen}
        onClose={() => {
          if (!consSaving) setConsolidateOpen(false);
        }}
        title="Consolidate Department Reports"
        subtitle={`Build an organizational report for ${scope.root?.name || 'your unit'} from reviewed department submissions`}
        size="xl"
      >
        <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
          <InfoNote>
            Select two or more department reports (submitted, under review or approved). Their targets and actual
            achievements are aggregated into a new consolidated report that is submitted to the SPDO for review while
            the source reports remain unchanged for audit and history.
          </InfoNote>

          <div>
            <p className="mb-2 text-xs font-semibold text-[#12324D]">
              Source Department Reports ({consolidateCandidates.length} eligible)
            </p>
            {consolidateCandidates.length === 0 ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                No eligible department reports are available in your scope. Reports must be submitted, under review or
                approved before they can be consolidated.
              </p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                {consolidateCandidates.map((report) => {
                  const checked = sourceIds.includes(report.id);
                  return (
                    <label
                      key={report.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-[11px] ${
                        checked ? 'border-[#1166A5] bg-sky-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSource(report.id)}
                        className="mt-0.5 h-3.5 w-3.5"
                      />
                      <span className="flex-1">
                        <span className="block font-bold text-[#12324D]">
                          {report.code} · {report.title}
                        </span>
                        <span className="block text-[#64748B]">
                          {report.orgUnitName} · {report.reportingPeriod} · {Number(report.achievementPercent || 0).toFixed(1)}% achievement
                        </span>
                      </span>
                      <StatusBadge status={report.status} />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {selectedSources.length > 0 && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px] sm:grid-cols-4">
              <p>Selected: <strong className="text-[#12324D]">{selectedSources.length} report(s)</strong></p>
              <p>Total target: <strong className="text-[#12324D]">{aggregateTarget}</strong></p>
              <p>Total actual: <strong className="text-[#12324D]">{aggregateActual}</strong></p>
              <p>Aggregate achievement: <strong className="text-[#1166A5]">{aggregatePct}%</strong></p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="dean-cons-title" className="mb-1 block text-xs font-semibold">
                Consolidated Report Title *
              </label>
              <input
                id="dean-cons-title"
                value={consTitle}
                onChange={(e) => setConsTitle(e.target.value)}
                placeholder={`e.g. ${scope.root?.name || 'College'} Consolidated Quarterly Performance Report`}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dean-cons-type" className="mb-1 block text-xs font-semibold">Report Type *</label>
              <select
                id="dean-cons-type"
                value={consType}
                onChange={(e) => setConsType(e.target.value as PerformanceReport['reportType'])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="quarterly">Quarterly</option>
                <option value="midterm">Mid-term</option>
                <option value="annual">Annual</option>
              </select>
            </div>
            <div>
              <label htmlFor="dean-cons-period" className="mb-1 block text-xs font-semibold">Reporting Period *</label>
              <input
                id="dean-cons-period"
                value={consPeriod}
                onChange={(e) => setConsPeriod(e.target.value)}
                placeholder="e.g. FY 2026/27 Quarter 2"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dean-cons-objective" className="mb-1 block text-xs font-semibold">Strategic Objective *</label>
              <select
                id="dean-cons-objective"
                value={consObjectiveId}
                onChange={(e) => setConsObjectiveId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">Select objective...</option>
                {scope.objectives.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} · {o.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dean-cons-kpi" className="mb-1 block text-xs font-semibold">KPI *</label>
              <select
                id="dean-cons-kpi"
                value={consKpiId}
                onChange={(e) => setConsKpiId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">Select KPI...</option>
                {scope.kpis.map((k) => (
                  <option key={k.id} value={k.id}>{k.code} · {k.title}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="dean-cons-summary" className="mb-1 block text-xs font-semibold">Narrative Summary</label>
              <textarea
                id="dean-cons-summary"
                rows={2}
                value={consSummary}
                onChange={(e) => setConsSummary(e.target.value)}
                placeholder="Optional executive summary of the consolidated performance..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dean-cons-challenges" className="mb-1 block text-xs font-semibold">Key Challenges</label>
              <textarea
                id="dean-cons-challenges"
                rows={2}
                value={consChallenges}
                onChange={(e) => setConsChallenges(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dean-cons-corrective" className="mb-1 block text-xs font-semibold">Corrective Measures</label>
              <textarea
                id="dean-cons-corrective"
                rows={2}
                value={consCorrective}
                onChange={(e) => setConsCorrective(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {consError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {consError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={consSaving}
              onClick={() => setConsolidateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={consSaving || consolidateCandidates.length === 0}
              onClick={submitConsolidation}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              <GitMerge className="h-3.5 w-3.5" />
              {consSaving ? 'Consolidating...' : 'Create & Submit Consolidated Report'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
