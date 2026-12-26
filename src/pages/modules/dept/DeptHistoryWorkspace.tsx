import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { PerformanceReport, ReportHistoryPayload } from '@/types/domain';
import { exportToCsv } from '@/utils/export';
import {
  average,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeptScope,
} from './DeptShared';

const TYPE_ORDER = ['quarterly', 'midterm', 'annual'];

export const DeptHistoryWorkspace: React.FC = () => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

  const [detailReport, setDetailReport] = useState<PerformanceReport | null>(null);
  const [historyReport, setHistoryReport] = useState<PerformanceReport | null>(null);
  const [historyData, setHistoryData] = useState<ReportHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);

  const reports = useMemo(
    () =>
      [...(scope?.reports || [])].sort((a, b) =>
        String(b.submittedAt || b.reportingDate || '').localeCompare(String(a.submittedAt || a.reportingDate || ''))
      ),
    [scope]
  );

  const stats = useMemo(() => {
    const total = reports.length;
    const approved = reports.filter((r) => r.status === 'approved');
    const submitted = reports.filter((r) => ['submitted', 'resubmitted', 'under_review'].includes(r.status));
    const returned = reports.filter((r) => r.status === 'returned');
    const drafts = reports.filter((r) => r.status === 'draft');
    const avg = average(
      reports.filter((r) => r.status !== 'draft').map((r) => Number(r.achievementPercent || 0))
    );
    return { total, approved, submitted, returned, drafts, avg };
  }, [reports]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load reporting history." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so reporting history cannot be shown. Contact the system administrator." />
    );
  }

  const objectiveLabel = (id: string) => {
    const obj = scope.objectives.find((o) => o.id === id) || store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} - ${obj.title}` : '-';
  };
  const kpiLabel = (id: string) => {
    const kpi = scope.kpis.find((k) => k.id === id);
    return kpi ? `${kpi.code} - ${kpi.title}` : '-';
  };
  const reportEvidence = (report: PerformanceReport) =>
    scope.evidence.filter((doc) => doc.reportId === report.id || (report.evidenceIds || []).includes(doc.id));

  const openHistory = async (report: PerformanceReport) => {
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

  const closeHistory = () => {
    setHistoryReport(null);
    setHistoryData(null);
    setHistoryError('');
  };

  const exportReport = async (report: PerformanceReport, format: 'pdf' | 'xlsx') => {
    if (downloading) return;
    setDownloading(`${report.id}-${format}`);
    try {
      await spmsService.downloadReportFile(report.id, format, `${report.code}-v${report.version || 1}`);
      notify({
        type: 'success',
        title: 'Export Generated',
        message: `${report.code} exported as ${format.toUpperCase()}. Export activity is audit-logged.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export the report.',
      });
    } finally {
      setDownloading(null);
    }
  };

  const exportHistoryList = () => {
    if (reports.length === 0) {
      notify({ type: 'warning', title: 'Nothing to Export', message: 'No reporting history records exist for your department yet.' });
      return;
    }
    const rows = reports.map((r) => ({
      Code: r.code,
      Title: r.title,
      ReportType: statusLabel(r.reportType),
      ReportingPeriod: r.reportingPeriod,
      AcademicYear: r.academicYear,
      StrategicObjective: objectiveLabel(r.objectiveId),
      KPI: kpiLabel(r.kpiId),
      PlannedTarget: r.plannedTarget,
      ActualAchievement: r.actualAchievement,
      AchievementPercent: Number(r.achievementPercent || 0).toFixed(2),
      Status: statusLabel(r.status),
      Version: r.version || 1,
      ReportingOfficer: r.reportingOfficer || r.submittedBy,
      ReportingDate: formatDate(r.reportingDate || r.submittedAt),
      SubmittedBy: r.submittedBy,
      SubmittedAt: formatDate(r.submittedAt),
      ReviewedBy: r.reviewedBy || '',
      ReviewedAt: formatDate(r.reviewedAt),
      ReviewerComment: r.reviewerComment || '',
      Finalised: r.finalized || r.status === 'approved' ? 'Yes' : 'No',
    }));
    exportToCsv(`department-reporting-history-${scope.root?.code || scope.unitId}`, rows);
    notify({
      type: 'success',
      title: 'Reporting History Exported',
      message: `${rows.length} reporting record(s) exported as CSV. Approved records are included as read-only history.`,
    });
  };

  const typeOptions = Array.from(new Set(reports.map((r) => r.reportType)))
    .sort((a, b) => {
      const ai = TYPE_ORDER.indexOf(a);
      const bi = TYPE_ORDER.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    })
    .map((t) => ({ value: t, label: statusLabel(t) }));

  const filters: TableFilterConfig<PerformanceReport>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(reports.map((r) => r.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'type',
      label: 'Report Type',
      options: typeOptions,
      predicate: (r, v) => r.reportType === v,
    },
    {
      key: 'period',
      label: 'Reporting Period',
      options: Array.from(new Set(reports.map((r) => r.reportingPeriod))).map((p) => ({ value: p, label: p })),
      predicate: (r, v) => r.reportingPeriod === v,
    },
    {
      key: 'objective',
      label: 'Strategic Objective',
      options: scope.objectives
        .filter((o) => reports.some((r) => r.objectiveId === o.id))
        .map((o) => ({ value: o.id, label: `${o.code} - ${o.title}` })),
      predicate: (r, v) => r.objectiveId === v,
    },
    {
      key: 'kpi',
      label: 'KPI',
      options: scope.kpis
        .filter((k) => reports.some((r) => r.kpiId === k.id))
        .map((k) => ({ value: k.id, label: `${k.code} - ${k.title}` })),
      predicate: (r, v) => r.kpiId === v,
    },
    {
      key: 'version',
      label: 'Version',
      options: Array.from(new Set(reports.map((r) => String(r.version || 1)))).map((v) => ({
        value: v,
        label: `v${v}`,
      })),
      predicate: (r, v) => String(r.version || 1) === v,
    },
  ];

  const columns: TableColumn<PerformanceReport>[] = [
    {
      key: 'report',
      header: 'Report',
      accessor: (r) => `${r.code} ${r.title} ${r.reportingPeriod} ${r.reportType}`,
      render: (r) => (
        <div className="max-w-[280px]">
          <p className="font-bold text-[#12324D]">{r.code} - {r.title}</p>
          <p className="text-[11px] text-[#64748B]">{statusLabel(r.reportType)} / {r.reportingPeriod}</p>
          <p className="text-[10px] text-[#94A3B8]">{r.academicYear}</p>
        </div>
      ),
    },
    {
      key: 'alignment',
      header: 'Objective & KPI',
      accessor: (r) => `${objectiveLabel(r.objectiveId)} ${kpiLabel(r.kpiId)}`,
      render: (r) => (
        <div className="max-w-[220px] text-[11px]">
          <p className="font-semibold text-[#12324D]">{objectiveLabel(r.objectiveId)}</p>
          <p className="text-[#64748B]">{kpiLabel(r.kpiId)}</p>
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
      header: 'Status & Version',
      accessor: (r) => `${r.status} ${r.version || 1}`,
      render: (r) => (
        <div className="text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <StatusBadge status={r.status} />
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{r.version || 1}</span>
            {(r.status === 'approved' || r.finalized) && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A36A]">
                <Lock className="h-2.5 w-2.5" /> Read-only
              </span>
            )}
          </div>
          {r.reviewerComment && (
            <p className="mt-1 max-w-[190px] truncate italic text-[#DC4652]" title={r.reviewerComment}>"{r.reviewerComment}"</p>
          )}
        </div>
      ),
    },
    {
      key: 'timeline',
      header: 'Submitted / Reviewed',
      accessor: (r) => `${r.reportingOfficer || r.submittedBy} ${r.submittedAt} ${r.reviewedBy || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.reportingOfficer || r.submittedBy}</p>
          <p className="text-[#64748B]">
            {r.status === 'draft' ? `Draft / ${formatDate(r.reportingDate || r.submittedAt)}` : `Submitted ${formatDate(r.submittedAt)}`}
          </p>
          {r.reviewedBy && (
            <p className="text-[#64748B]">Reviewed by {r.reviewedBy} / {formatDate(r.reviewedAt)}</p>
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
        <div className="flex max-w-[280px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() => openHistory(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <History className="h-3 w-3" /> Version History
          </button>
          <button
            type="button"
            disabled={downloading === `${r.id}-pdf`}
            onClick={() => exportReport(r, 'pdf')}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100 disabled:opacity-60"
          >
            <Download className="h-3 w-3" /> PDF
          </button>
          <button
            type="button"
            disabled={downloading === `${r.id}-xlsx`}
            onClick={() => exportReport(r, 'xlsx')}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3 w-3" /> Excel
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Reporting History</h2>
          <p className="text-xs text-[#64748B]">
            Searchable, filterable and exportable reporting record for {scope.root.name}. Every version and reviewer
            decision is traceable; approved and submitted records are never overwritten or editable.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportHistoryList}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#12324D] shadow-card hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#1166A5]" /> Export History CSV
          </button>
          <button
            type="button"
            onClick={() => navigate('/department/reports/approved')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#16A36A] shadow-card hover:bg-emerald-50"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Approved Reports
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Total Report Records" value={stats.total} hint="All versions in sequence" tone="blue" />
        <MetricTile label="Approved & Finalised" value={stats.approved.length} hint="Locked, read-only records" tone="emerald" />
        <MetricTile label="Submitted / Under Review" value={stats.submitted.length} hint="Read-only until returned" tone="amber" />
        <MetricTile label="Returned for Correction" value={stats.returned.length} hint={`${stats.drafts.length} draft(s) in progress`} tone={stats.returned.length ? 'rose' : 'purple'} />
        <MetricTile label="Average Achievement" value={`${stats.avg}%`} hint="All non-draft reports" tone="blue" />
      </div>

      <InfoNote>
        Reporting history is retained per version: whenever a draft is edited, returned for correction or resubmitted a
        new version snapshot is stored while earlier versions and reviewer comments remain unchanged. Approved records
        cannot be edited, overwritten or deleted; corrections require a new reporting cycle.
      </InfoNote>

      <DataTable
        data={reports}
        columns={columns}
        rowKey={(r) => r.id}
        filters={filters}
        searchPlaceholder="Search reporting history by code, title, period, objective, KPI, officer or reviewer..."
        exportFilename={`department-reporting-history-${scope.root.code || 'records'}`}
        emptyTitle="No reporting history yet"
        emptyDescription="Performance reports created for your department will be listed here with their versions and review decisions."
        pageSize={8}
        onRowClick={(r) => setDetailReport(r)}
        toolbarExtra={null}
      />

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailReport)}
        onClose={() => setDetailReport(null)}
        title={detailReport ? `${detailReport.code} - ${detailReport.title}` : ''}
        subtitle={detailReport ? `${statusLabel(detailReport.reportType)} / ${detailReport.reportingPeriod} / ${detailReport.orgUnitName}` : undefined}
        size="lg"
      >
        {detailReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={detailReport.status} />
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{detailReport.version || 1}</span>
                {(detailReport.status === 'approved' || detailReport.finalized) && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A36A]">
                    <Lock className="h-2.5 w-2.5" /> Read-only approved record
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#1166A5]">{Number(detailReport.achievementPercent || 0).toFixed(2)}% achievement</span>
            </div>
            <ProgressBar value={Number(detailReport.achievementPercent || 0)} />

            {(detailReport.status === 'approved' || detailReport.status === 'submitted' || detailReport.status === 'under_review' || detailReport.status === 'resubmitted') && (
              <InfoNote>
                This record is read-only in Reporting History. Approved records are never overwritten; submitted records
                can only be edited if returned by the reviewer from Performance Reporting.
              </InfoNote>
            )}

            {detailReport.reviewerComment && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs">
                <p className="font-bold text-[#DC4652]">Reviewer Comments</p>
                <p className="mt-1 italic text-[#12324D]">"{detailReport.reviewerComment}"</p>
                <p className="mt-1 text-[10px] text-[#64748B]">
                  {detailReport.reviewedBy || 'Reviewer'}
                  {detailReport.reviewedAt ? ` / ${formatDate(detailReport.reviewedAt)}` : ''}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Report Type: </span><strong>{statusLabel(detailReport.reportType)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Period: </span><strong>{detailReport.reportingPeriod}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Academic Year: </span><strong>{detailReport.academicYear}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Department: </span><strong>{detailReport.orgUnitName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Officer: </span><strong>{detailReport.reportingOfficer || detailReport.submittedBy}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Date: </span><strong>{formatDate(detailReport.reportingDate || detailReport.submittedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Submission Date: </span><strong>{detailReport.status === 'draft' ? 'Not yet submitted' : formatDate(detailReport.submittedAt)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Strategic Objective: </span><strong>{objectiveLabel(detailReport.objectiveId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">KPI: </span><strong>{kpiLabel(detailReport.kpiId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Planned Target: </span><strong>{detailReport.plannedTarget}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Actual Achievement: </span><strong>{detailReport.actualAchievement}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Achievement: </span><strong className="text-[#1166A5]">{Number(detailReport.achievementPercent || 0).toFixed(2)}%</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Baseline: </span><strong>{detailReport.baselineValue ?? '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Previous-Period Achievement: </span><strong>{detailReport.previousAchievement !== undefined ? `${detailReport.previousAchievement}%` : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Performance Status: </span><strong>{detailReport.performanceStatus ? statusLabel(detailReport.performanceStatus) : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Implementation Progress: </span><strong>{detailReport.implementationProgress !== undefined ? `${detailReport.implementationProgress}%` : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Submitted By: </span><strong>{detailReport.submittedBy || '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reviewed By: </span><strong>{detailReport.reviewedBy || 'Pending review'}</strong></p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Activities Completed</p><p className="mt-1 text-[#475569]">{detailReport.activitiesCompleted || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Challenges</p><p className="mt-1 text-[#475569]">{detailReport.challenges || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Reasons for Performance Gaps</p><p className="mt-1 text-[#475569]">{detailReport.gapReasons || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Corrective Measures</p><p className="mt-1 text-[#475569]">{detailReport.correctiveMeasures || '-'}</p></div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
              <p className="font-bold text-[#12324D]">Narrative Summary</p>
              <p className="mt-1 text-[#475569]">{detailReport.narrativeSummary || '-'}</p>
              {detailReport.remarks && (
                <>
                  <p className="mt-2 font-bold text-[#12324D]">Remarks</p>
                  <p className="mt-1 whitespace-pre-line text-[#475569]">{detailReport.remarks}</p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Supporting Evidence ({reportEvidence(detailReport).length})</p>
              {reportEvidence(detailReport).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#64748B]">
                  No linked evidence documents.
                  {(detailReport.evidenceRefs || []).length > 0
                    ? ` Evidence references: ${(detailReport.evidenceRefs || []).join('; ')}.`
                    : ''}
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {reportEvidence(detailReport).map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{doc.title} ({doc.fileName}) - v{doc.version || 1}</span>
                      <StatusBadge status={doc.verificationStatus} />
                    </li>
                  ))}
                </ul>
              )}
              {(detailReport.evidenceRefs || []).length > 0 && reportEvidence(detailReport).length > 0 && (
                <p className="mt-2 text-[10px] text-[#64748B]">Evidence references: {(detailReport.evidenceRefs || []).join('; ')}</p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { const r = detailReport; setDetailReport(null); openHistory(r); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <Layers className="h-3.5 w-3.5" /> Version & Review History
              </button>
              <button
                type="button"
                disabled={downloading === `${detailReport.id}-pdf`}
                onClick={() => exportReport(detailReport, 'pdf')}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                disabled={downloading === `${detailReport.id}-xlsx`}
                onClick={() => exportReport(detailReport, 'xlsx')}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-[#16A36A] disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
              </button>
              {detailReport.status === 'draft' || detailReport.status === 'returned' ? (
                <button
                  type="button"
                  onClick={() => { setDetailReport(null); navigate(detailReport.status === 'returned' ? '/department/reports/returned' : '/department/reports/drafts'); }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {detailReport.status === 'returned' ? 'Open Returned Reports' : 'Open Draft Reports'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDetailReport(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-[11px] font-semibold"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Version & Review History Modal */}
      <Modal
        open={Boolean(historyReport)}
        onClose={closeHistory}
        title={historyReport ? `Version & Review History - ${historyReport.code}` : ''}
        subtitle={historyReport ? `${historyReport.title} / current v${historyReport.version || 1} / ${statusLabel(historyReport.status)}` : undefined}
        size="lg"
      >
        {historyReport && (
          <div className="space-y-4">
            {historyLoading ? (
              <p className="text-xs text-[#64748B]">Loading report version and review history...</p>
            ) : historyError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{historyError}</p>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                    <Layers className="h-3.5 w-3.5 text-[#1166A5]" /> Version History ({historyData?.versions.length || 0})
                  </p>
                  {!historyData || historyData.versions.length === 0 ? (
                    <p className="mt-1 text-[11px] text-[#64748B]">No version snapshots recorded yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-[11px]">
                      {historyData.versions.map((v) => (
                        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5">
                          <div>
                            <p className="font-bold text-[#12324D]">Version {v.versionNumber} - {statusLabel(v.status || 'draft')}</p>
                            <p className="text-[#64748B]">{v.changedBy || 'System'} / {formatDate(v.changedAt)}</p>
                          </div>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{v.versionNumber}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1166A5]" /> Reviewer Decisions & Comments ({historyData?.reviews.length || 0})
                  </p>
                  {!historyData || historyData.reviews.length === 0 ? (
                    <p className="mt-1 text-[11px] text-[#64748B]">No reviewer decisions recorded for this report yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-[11px]">
                      {historyData.reviews.map((review) => (
                        <li key={review.id} className="rounded-lg bg-slate-50 p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#12324D]">{statusLabel(review.decision)}</span>
                            <span className="text-[10px] text-[#64748B]">{formatDate(review.reviewedAt)}</span>
                          </div>
                          {review.comment && <p className="mt-1 italic text-[#475569]">"{review.comment}"</p>}
                          <p className="mt-1 text-[10px] font-semibold text-[#1166A5]">{review.reviewerName || 'Reviewer'}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {historyReport.reviewerComment && (
                  <InfoNote tone="warning">Latest reviewer comment: "{historyReport.reviewerComment}"</InfoNote>
                )}
              </>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={downloading === `${historyReport.id}-pdf`}
                onClick={() => exportReport(historyReport, 'pdf')}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                disabled={downloading === `${historyReport.id}-xlsx`}
                onClick={() => exportReport(historyReport, 'xlsx')}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-[#16A36A] disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
              </button>
              <button type="button" onClick={closeHistory} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
