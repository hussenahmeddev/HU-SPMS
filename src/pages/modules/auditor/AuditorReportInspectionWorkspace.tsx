import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, FileSearch, Flag, Lock } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { PerformanceReport, ReportHistoryPayload, ReportInspection } from '@/types/domain';
import { useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorReportInspectionWorkspace: React.FC<{
  mode?: 'submitted' | 'approved' | 'historical' | 'versions';
}> = ({ mode = 'submitted' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  const [inspectedReport, setInspectedReport] = useState<PerformanceReport | null>(null);
  const [reportHistory, setReportHistory] = useState<ReportHistoryPayload | null>(null);
  const [outcome, setOutcome] = useState<ReportInspection['inspectionOutcome']>('VERIFIED_COMPLETE');
  const [completenessOk, setCompletenessOk] = useState(true);
  const [periodOk, setPeriodOk] = useState(true);
  const [consistencyOk, setConsistencyOk] = useState(true);
  const [observations, setObservations] = useState('');
  const [inconsistencies, setInconsistencies] = useState('');
  const [flagged, setFlagged] = useState(false);
  const [saving, setSaving] = useState(false);

  if (error) return <ErrorState message="Unable to load reports for audit inspection." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const inspectionByReportId = new Map(scope.inspections.map((i) => [i.reportId, i]));

  const filteredReports = scope.reports.filter((r) => {
    if (mode === 'submitted') return ['submitted', 'under_review', 'resubmitted'].includes(r.status);
    if (mode === 'approved') return r.status === 'approved';
    if (mode === 'historical') return r.status === 'approved' || r.status === 'rejected' || r.status === 'returned';
    return true;
  });

  const openInspection = async (report: PerformanceReport) => {
    setInspectedReport(report);
    const existing = inspectionByReportId.get(report.id);
    setOutcome(existing?.inspectionOutcome || 'VERIFIED_COMPLETE');
    setCompletenessOk(existing?.completenessVerified ?? true);
    setPeriodOk(existing?.periodVerified ?? true);
    setConsistencyOk(existing?.sourceConsistencyVerified ?? true);
    setObservations(existing?.observations || '');
    setInconsistencies(existing?.inconsistenciesFound || '');
    setFlagged(existing?.flaggedForInvestigation ?? false);
    try {
      const hist = await spmsService.getReportHistory(report.id);
      setReportHistory(hist);
    } catch {
      setReportHistory(null);
    }
  };

  const handleSaveInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedReport || saving) return;
    setSaving(true);
    try {
      await spmsService.inspectReport(inspectedReport.id, {
        assignmentId: scope.assignments[0]?.id,
        inspectionOutcome: outcome,
        completenessVerified: completenessOk,
        periodVerified: periodOk,
        sourceConsistencyVerified: consistencyOk,
        observations,
        inconsistenciesFound: inconsistencies,
        flaggedForInvestigation: flagged,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: flagged || outcome !== 'VERIFIED_COMPLETE' ? 'warning' : 'success',
        title: 'Audit Inspection Recorded',
        message: `${inspectedReport.code} inspection saved separately from original report.`,
      });
      setInspectedReport(null);
    } catch (err) {
      notify({ type: 'error', title: 'Inspection Failed', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumn<PerformanceReport>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Report Title & Type',
      accessor: (r) => `${r.title} ${r.reportType}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.reportType.toUpperCase()} · {r.reportingPeriod} · v{r.version}
          </p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Organizational Unit', accessor: (r) => r.orgUnitName },
    { key: 'officer', header: 'Reporting Officer', accessor: (r) => r.reportingOfficer || r.submittedBy },
    {
      key: 'perf',
      header: 'Target vs Actual',
      accessor: (r) => r.achievementPercent,
      render: (r) => `${r.actualAchievement} / ${r.plannedTarget} (${r.achievementPercent}%)`,
    },
    { key: 'status', header: 'Report Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'auditObs',
      header: 'Audit Inspection',
      accessor: (r) => inspectionByReportId.get(r.id)?.inspectionOutcome || 'UNINSPECTED',
      render: (r) => {
        const insp = inspectionByReportId.get(r.id);
        return insp ? (
          <div className="space-y-1">
            <StatusBadge status={insp.inspectionOutcome.toLowerCase()} />
            {insp.flaggedForInvestigation && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#DC4652]">
                <Flag className="h-3 w-3" /> Flagged
              </span>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">Not yet inspected</span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Inspect',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={() => openInspection(r)}
          className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white"
        >
          <Eye className="h-3 w-3" /> Inspect
        </button>
      ),
    },
  ];

  const titles: Record<NonNullable<typeof mode>, string> = {
    submitted: 'Submitted Reports Awaiting Audit Inspection',
    approved: 'Approved Reports Compliance Inspection',
    historical: 'Historical Performance Reports Archive',
    versions: 'Report Versions & Audit Comparison',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Inspect report completeness, target-vs-actual variance, supporting evidence & version history. Audit observations are stored separately from original reports.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#12324D]">
          <Lock className="h-3.5 w-3.5 text-[#1166A5]" /> Original Reports Immutable
        </span>
      </div>

      <DataTable
        data={filteredReports}
        columns={columns}
        rowKey={(r) => r.id}
        exportFilename={`hu-audit-reports-${mode}`}
      />

      <Modal
        open={Boolean(inspectedReport)}
        onClose={() => setInspectedReport(null)}
        title={inspectedReport ? `${inspectedReport.code}: ${inspectedReport.title}` : ''}
        subtitle={inspectedReport ? `${inspectedReport.orgUnitName} · ${inspectedReport.reportingPeriod} · v${inspectedReport.version}` : ''}
        size="xl"
      >
        {inspectedReport && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
              <div><span className="text-[#64748B]">Reporting Officer</span><p className="font-bold text-[#12324D]">{inspectedReport.reportingOfficer || inspectedReport.submittedBy}</p></div>
              <div><span className="text-[#64748B]">Submission Date</span><p className="font-bold text-[#12324D]">{inspectedReport.submittedAt?.slice(0, 10) || '—'}</p></div>
              <div><span className="text-[#64748B]">Reviewer Info</span><p className="font-bold text-[#12324D]">{inspectedReport.reviewedBy || 'Pending'}</p></div>
              <div><span className="text-[#64748B]">Planned / Actual</span><p className="font-bold text-[#1166A5]">{inspectedReport.plannedTarget} / {inspectedReport.actualAchievement} ({inspectedReport.achievementPercent}%)</p></div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Activities & Narrative Summary</p>
                <p className="mt-1 text-[#64748B]">{inspectedReport.activitiesCompleted}</p>
                <p className="mt-2 text-[#12324D]">{inspectedReport.narrativeSummary}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Gap Explanations & Corrective Measures</p>
                <p className="mt-1 text-[#64748B]"><strong>Gap Reasons:</strong> {inspectedReport.gapReasons}</p>
                <p className="mt-1 text-[#64748B]"><strong>Challenges:</strong> {inspectedReport.challenges}</p>
                <p className="mt-1 text-[#64748B]"><strong>Corrective Measures:</strong> {inspectedReport.correctiveMeasures}</p>
              </div>
            </div>

            {/* Linked Evidence & Versions */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Supporting Evidence References</p>
                {(() => {
                  const linked = scope.evidence.filter(
                    (e) => e.reportId === inspectedReport.id || inspectedReport.evidenceIds.includes(e.id)
                  );
                  if (!linked.length) return <p className="mt-1 text-[#DC4652]">No attached supporting evidence found.</p>;
                  return (
                    <ul className="mt-1 space-y-1">
                      {linked.map((ev) => (
                        <li key={ev.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2">
                          <span>{ev.title} ({ev.fileName})</span>
                          <StatusBadge status={ev.verificationStatus} />
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-bold text-[#12324D]">Version & Review History</p>
                {reportHistory && (reportHistory.versions.length > 0 || reportHistory.reviews.length > 0) ? (
                  <div className="mt-1 max-h-32 space-y-1 overflow-y-auto">
                    {reportHistory.versions.map((v) => (
                      <div key={v.id} className="flex justify-between rounded bg-slate-50 p-1.5">
                        <span>v{v.versionNumber} ({v.status}) by {v.changedBy}</span>
                        <span className="text-[#64748B]">{v.changedAt?.slice(0, 10)}</span>
                      </div>
                    ))}
                    {reportHistory.reviews.map((rv) => (
                      <div key={rv.id} className="rounded bg-amber-50/70 p-1.5">
                        <strong>{rv.decision}</strong> by {rv.reviewerName}: {rv.comment || 'No comment'}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-[#64748B]">Version {inspectedReport.version} · {inspectedReport.reviewerComment || 'No prior review comments.'}</p>
                )}
              </div>
            </div>

            {/* Independent Audit Inspection Form */}
            <form onSubmit={handleSaveInspection} className="space-y-3 rounded-xl border border-[#1166A5]/30 bg-sky-50/30 p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-bold text-[#12324D]">
                  <FileSearch className="h-4 w-4 text-[#1166A5]" /> Independent Audit Observation Record
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInspectedReport(null);
                    navigate('/auditor/findings/create');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-[#DC4652]"
                >
                  <AlertTriangle className="h-3 w-3" /> Log Finding
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold">Inspection Outcome *</label>
                  <select value={outcome} onChange={(e) => setOutcome(e.target.value as ReportInspection['inspectionOutcome'])} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2">
                    <option value="VERIFIED_COMPLETE">Verified Complete & Consistent</option>
                    <option value="REQUIRES_FURTHER_REVIEW">Requires Further Investigation</option>
                    <option value="INCONSISTENT_DATA">Inconsistent With Source Records</option>
                    <option value="INSUFFICIENT_EVIDENCE">Insufficient Supporting Evidence</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-5">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={completenessOk} onChange={(e) => setCompletenessOk(e.target.checked)} />
                    Completeness Verified
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={periodOk} onChange={(e) => setPeriodOk(e.target.checked)} />
                    Period Verified
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={consistencyOk} onChange={(e) => setConsistencyOk(e.target.checked)} />
                    Source Consistent
                  </label>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Audit Observations *</label>
                <textarea required rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Inconsistencies Found (Optional)</label>
                <input value={inconsistencies} onChange={(e) => setInconsistencies(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2" />
              </div>
              <label className="flex items-center gap-2 font-semibold text-[#DC4652]">
                <input type="checkbox" checked={flagged} onChange={(e) => setFlagged(e.target.checked)} />
                Flag report for further audit investigation
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setInspectedReport(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold">Close</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
                  {saving ? 'Saving...' : 'Save Audit Observation'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
};
