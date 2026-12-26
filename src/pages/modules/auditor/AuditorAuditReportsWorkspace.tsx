import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FileSpreadsheet, FileText, Plus, Send } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { AuditReport } from '@/types/domain';
import { useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

const AUDIT_REPORT_TYPES: Array<{ value: AuditReport['auditType']; label: string }> = [
  { value: 'AUDIT_PLANNING', label: 'Audit Planning Report' },
  { value: 'STRATEGIC_PLAN_EVALUATION', label: 'Strategic Plan Evaluation Report' },
  { value: 'KPI_EVALUATION', label: 'KPI Evaluation Report' },
  { value: 'ORGANIZATIONAL_PERFORMANCE', label: 'Organizational Performance Audit Report' },
  { value: 'DEPARTMENTAL_AUDIT', label: 'Departmental Audit Report' },
  { value: 'DONOR_PROJECT_AUDIT', label: 'Donor Project Audit Report' },
  { value: 'FINANCIAL_BUDGET_REVIEW', label: 'Financial and Budget Review Report' },
  { value: 'EVIDENCE_VERIFICATION', label: 'Evidence Verification Report' },
  { value: 'CORRECTIVE_ACTION_FOLLOWUP', label: 'Corrective Action Follow-up Report' },
  { value: 'ANNUAL_INTERNAL_AUDIT', label: 'Annual Internal Audit Report' },
  { value: 'SPECIAL_AUDIT', label: 'Special Audit Report' },
];

export const AuditorAuditReportsWorkspace: React.FC = () => {
  const { canCreate, canSubmit, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [previewReport, setPreviewReport] = useState<AuditReport | null>(null);
  const [saving, setSaving] = useState(false);

  // 19 structured sections
  const [title, setTitle] = useState('');
  const [auditType, setAuditType] = useState<AuditReport['auditType']>('ORGANIZATIONAL_PERFORMANCE');
  const [assignmentId, setAssignmentId] = useState('');
  const [auditPeriod, setAuditPeriod] = useState('FY 2026/27 Quarter 2');
  const [auditObjectives, setAuditObjectives] = useState('');
  const [auditScope, setAuditScope] = useState('');
  const [coveredOrgUnitIds, setCoveredOrgUnitIds] = useState<string[]>([]);
  const [methodology, setMethodology] = useState('');
  const [evaluationCriteria, setEvaluationCriteria] = useState('');
  const [inspectedRecordsSummary, setInspectedRecordsSummary] = useState('');
  const [executiveSummary, setExecutiveSummary] = useState('');
  const [keyObservations, setKeyObservations] = useState('');
  const [findingIds, setFindingIds] = useState<string[]>([]);
  const [riskImpactAnalysis, setRiskImpactAnalysis] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [managementResponsesSummary, setManagementResponsesSummary] = useState('');
  const [correctiveActionSummary, setCorrectiveActionSummary] = useState('');
  const [conclusion, setConclusion] = useState('');
  const [supportingEvidenceIds, setSupportingEvidenceIds] = useState<string[]>([]);

  useEffect(() => {
    if (!scope) return;
    if (!coveredOrgUnitIds.length && scope.orgUnits.length) {
      setCoveredOrgUnitIds([scope.orgUnits[0].id]);
    }
    if (!assignmentId && scope.assignments.length) {
      setAssignmentId(scope.assignments[0].id);
    }
  }, [scope, coveredOrgUnitIds.length, assignmentId]);

  if (error) return <ErrorState message="Unable to load audit reports." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setAuditType('ORGANIZATIONAL_PERFORMANCE');
    setAuditPeriod('FY 2026/27 Quarter 2');
    setAuditObjectives('');
    setAuditScope('');
    setCoveredOrgUnitIds(scope.orgUnits.slice(0, 1).map((u) => u.id));
    setMethodology('');
    setEvaluationCriteria('');
    setInspectedRecordsSummary('');
    setExecutiveSummary('');
    setKeyObservations('');
    setFindingIds([]);
    setRiskImpactAnalysis('');
    setRecommendations('');
    setManagementResponsesSummary('');
    setCorrectiveActionSummary('');
    setConclusion('');
    setSupportingEvidenceIds([]);
  };

  const openEdit = (r: AuditReport) => {
    setEditingId(r.id);
    setTitle(r.title);
    setAuditType(r.auditType);
    setAssignmentId(r.assignmentId || '');
    setAuditPeriod(r.auditPeriod);
    setAuditObjectives(r.auditObjectives);
    setAuditScope(r.auditScope);
    setCoveredOrgUnitIds(r.coveredOrgUnitIds);
    setMethodology(r.methodology);
    setEvaluationCriteria(r.evaluationCriteria);
    setInspectedRecordsSummary(r.inspectedRecordsSummary);
    setExecutiveSummary(r.executiveSummary);
    setKeyObservations(r.keyObservations);
    setFindingIds(r.findingIds);
    setRiskImpactAnalysis(r.riskImpactAnalysis);
    setRecommendations(r.recommendations);
    setManagementResponsesSummary(r.managementResponsesSummary || '');
    setCorrectiveActionSummary(r.correctiveActionSummary || '');
    setConclusion(r.conclusion);
    setSupportingEvidenceIds(r.supportingEvidenceIds);
    setEditorOpen(true);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await spmsService.saveAuditReport({
        id: editingId,
        title,
        auditType,
        assignmentId: assignmentId || undefined,
        auditPeriod,
        auditObjectives,
        auditScope,
        coveredOrgUnitIds,
        methodology,
        evaluationCriteria,
        inspectedRecordsSummary,
        executiveSummary,
        keyObservations,
        findingIds,
        riskImpactAnalysis,
        recommendations,
        managementResponsesSummary,
        correctiveActionSummary,
        conclusion,
        supportingEvidenceIds,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({ type: 'success', title: editingId ? 'Audit Report Draft Updated' : 'Audit Report Draft Created', message: title });
      setEditorOpen(false);
    } catch (err) {
      notify({ type: 'error', title: 'Save Failed', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumn<AuditReport>[] = [
    { key: 'code', header: 'Ref', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Audit Report Title & Type',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.auditType.replace(/_/g, ' ')} · {r.auditPeriod} · v{r.versionNumber}
          </p>
        </div>
      ),
    },
    { key: 'findings', header: 'Findings', accessor: (r) => r.findingIds.length, render: (r) => `${r.findingIds.length} linked` },
    { key: 'preparedBy', header: 'Prepared By', accessor: (r) => r.preparedBy },
    { key: 'status', header: 'Review Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPreviewReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D]"
          >
            <Eye className="h-3 w-3" /> Preview
          </button>
          {(r.status === 'draft' || r.status === 'returned_for_correction') && (
            <>
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
              >
                Edit
              </button>
              {canSubmit('audit_reports') && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await spmsService.submitAuditReport(r.id);
                      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                      notify({ type: 'success', title: 'Submitted for Authorized Review', message: r.code });
                    } catch (err) {
                      notify({ type: 'error', title: 'Submission Failed', message: (err as Error).message });
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-2 py-1 text-[11px] font-semibold text-white"
                >
                  <Send className="h-3 w-3" /> Submit
                </button>
              )}
            </>
          )}
          {canExport('audit_reports') && (
            <button
              type="button"
              onClick={() => spmsService.downloadAuditReportFile(r.id, 'pdf', r.code)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A]"
            >
              <Download className="h-3 w-3" /> PDF
            </button>
          )}
        </div>
      ),
    },
  ];

  const previewVersions = previewReport
    ? store.auditReportVersions.filter((v) => v.auditReportId === previewReport.id)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Internal Audit Reports & Governance Review</h2>
          <p className="text-xs text-[#64748B]">
            Draft, submit for authorized institutional review (President / SPDO), track versions & export PDF/Excel. Audit reports are never auto-approved upon creation.
          </p>
        </div>
        {canCreate('audit_reports') && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Create Audit Report Draft
          </button>
        )}
      </div>

      <DataTable data={scope.auditReports} columns={columns} rowKey={(r) => r.id} exportFilename="hu-internal-audit-reports" />

      {/* Audit Report Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Audit Report Draft' : 'Create Formal Internal Audit Report'}
        size="xl"
      >
        <form onSubmit={handleSaveDraft} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">Audit Report Type *</label>
              <select value={auditType} onChange={(e) => setAuditType(e.target.value as AuditReport['auditType'])} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                {AUDIT_REPORT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Period *</label>
              <input required value={auditPeriod} onChange={(e) => setAuditPeriod(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Assignment</label>
              <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="">General / Multi-Assignment</option>
                {scope.assignments.map((a) => (
                  <option key={a.id} value={a.id}>{a.code}: {a.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">Audit Report Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Audit Objectives *</label>
              <textarea required rows={2} value={auditObjectives} onChange={(e) => setAuditObjectives(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Scope *</label>
              <textarea required rows={2} value={auditScope} onChange={(e) => setAuditScope(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Methodology *</label>
              <textarea required rows={2} value={methodology} onChange={(e) => setMethodology(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Evaluation Criteria *</label>
              <textarea required rows={2} value={evaluationCriteria} onChange={(e) => setEvaluationCriteria(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">Organizational Units Covered *</label>
            <div className="grid max-h-24 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-3">
              {scope.orgUnits.map((u) => (
                <label key={u.id} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={coveredOrgUnitIds.includes(u.id)}
                    onChange={(e) =>
                      setCoveredOrgUnitIds((prev) =>
                        e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                      )
                    }
                  />
                  <span className="truncate">{u.code}: {u.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Records & Documents Inspected *</label>
              <textarea required rows={2} value={inspectedRecordsSummary} onChange={(e) => setInspectedRecordsSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Executive Summary *</label>
              <textarea required rows={2} value={executiveSummary} onChange={(e) => setExecutiveSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Key Observations *</label>
              <textarea required rows={2} value={keyObservations} onChange={(e) => setKeyObservations(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Risk & Impact Analysis *</label>
              <textarea required rows={2} value={riskImpactAnalysis} onChange={(e) => setRiskImpactAnalysis(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Recommendations *</label>
              <textarea required rows={2} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Conclusion *</label>
              <textarea required rows={2} value={conclusion} onChange={(e) => setConclusion(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Management Responses Summary</label>
              <input value={managementResponsesSummary} onChange={(e) => setManagementResponsesSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Corrective Action Status Summary</label>
              <input value={correctiveActionSummary} onChange={(e) => setCorrectiveActionSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Include Audit Findings</label>
              <div className="max-h-24 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                {scope.findings.map((f) => (
                  <label key={f.id} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={findingIds.includes(f.id)}
                      onChange={(e) =>
                        setFindingIds((prev) =>
                          e.target.checked ? [...prev, f.id] : prev.filter((id) => id !== f.id)
                        )
                      }
                    />
                    <span className="truncate">{f.code}: {f.title} ({f.severity})</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Attach Supporting Evidence</label>
              <div className="max-h-24 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                {scope.evidence.map((ev) => (
                  <label key={ev.id} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={supportingEvidenceIds.includes(ev.id)}
                      onChange={(e) =>
                        setSupportingEvidenceIds((prev) =>
                          e.target.checked ? [...prev, ev.id] : prev.filter((id) => id !== ev.id)
                        )
                      }
                    />
                    <span className="truncate">{ev.title}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditorOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview & Export Modal */}
      <Modal
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        title={previewReport ? `${previewReport.code}: ${previewReport.title}` : ''}
        subtitle={previewReport ? `${previewReport.auditType.replace(/_/g, ' ')} · ${previewReport.auditPeriod} · v${previewReport.versionNumber}` : ''}
        size="xl"
      >
        {previewReport && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <StatusBadge status={previewReport.status} />
                <span className="text-[#64748B]">Prepared by <strong>{previewReport.preparedBy}</strong></span>
                {previewReport.approvedBy && (
                  <span className="text-[#16A36A]">Approved by <strong>{previewReport.approvedBy}</strong></span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => spmsService.downloadAuditReportFile(previewReport.id, 'pdf', previewReport.code)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-3 py-1.5 font-semibold text-white"
                >
                  <FileText className="h-3.5 w-3.5" /> Export PDF
                </button>
                <button
                  type="button"
                  onClick={() => spmsService.downloadAuditReportFile(previewReport.id, 'xlsx', previewReport.code)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-[#12324D]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A36A]" /> Export Excel
                </button>
              </div>
            </div>

            {previewReport.reviewComment && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <strong>Review Decision Note ({previewReport.reviewedBy || 'Reviewer'}):</strong> {previewReport.reviewComment}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3"><strong>Objectives:</strong> {previewReport.auditObjectives}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Scope:</strong> {previewReport.auditScope}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Methodology:</strong> {previewReport.methodology}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Evaluation Criteria:</strong> {previewReport.evaluationCriteria}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Records Inspected:</strong> {previewReport.inspectedRecordsSummary}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Executive Summary:</strong> {previewReport.executiveSummary}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Key Observations:</strong> {previewReport.keyObservations}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Risk & Impact Analysis:</strong> {previewReport.riskImpactAnalysis}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Recommendations:</strong> {previewReport.recommendations}</div>
              <div className="rounded-xl border border-slate-200 p-3"><strong>Conclusion:</strong> {previewReport.conclusion}</div>
            </div>

            <div>
              <p className="mb-1.5 font-bold text-[#12324D]">Report Version & Approval History ({previewVersions.length})</p>
              <div className="space-y-1">
                {previewVersions.map((v) => (
                  <div key={v.id} className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                    <span>v{v.versionNumber} · <strong>{v.status.toUpperCase()}</strong> by {v.changedBy} — {v.comment || ''}</span>
                    <span className="text-[#64748B]">{v.createdAt}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
