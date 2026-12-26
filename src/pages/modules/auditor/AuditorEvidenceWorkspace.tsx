import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FolderCheck, Lock } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { EvidenceDocument } from '@/types/domain';
import { useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorEvidenceWorkspace: React.FC<{
  mode?: 'all' | 'pending' | 'verified' | 'missing';
}> = ({ mode = 'all' }) => {
  const { canReview } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { scope, isLoading, error, refetch } = useAuditorScope();

  const [selectedDoc, setSelectedDoc] = useState<EvidenceDocument | null>(null);
  const [decision, setDecision] = useState<EvidenceDocument['verificationStatus']>('verified');
  const [comments, setComments] = useState('');
  const [supportingObs, setSupportingObs] = useState('');
  const [saving, setSaving] = useState(false);

  if (error) return <ErrorState message="Unable to load supporting evidence." onRetry={() => refetch()} />;
  if (isLoading || !scope) return <DashboardSkeleton />;

  const docs = scope.evidence.filter((d) => {
    if (mode === 'pending') {
      return ['pending', 'under_review', 'additional_evidence_required'].includes(d.verificationStatus);
    }
    if (mode === 'verified') return d.verificationStatus === 'verified';
    if (mode === 'missing') return d.verificationStatus === 'missing' || d.verificationStatus === 'rejected';
    return true;
  });

  const linkedLabel = (doc: EvidenceDocument) => {
    if (doc.reportId) return `Report (${doc.reportId})`;
    if (doc.projectId) return `Project (${doc.projectId})`;
    if (doc.kpiId) return `KPI (${doc.kpiId})`;
    if (doc.activityId) return `Activity (${doc.activityId})`;
    return doc.milestone || doc.category || 'Institutional Record';
  };

  const openInspect = (doc: EvidenceDocument) => {
    setSelectedDoc(doc);
    setDecision(doc.verificationStatus === 'pending' ? 'verified' : doc.verificationStatus);
    setComments(doc.reviewComment || '');
    setSupportingObs('');
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || saving) return;
    setSaving(true);
    try {
      await spmsService.verifyEvidenceExtended(selectedDoc.id, {
        status: decision,
        comments,
        supportingObservations: supportingObs,
        linkedRecordType: selectedDoc.reportId ? 'REPORT' : selectedDoc.projectId ? 'PROJECT' : 'UNIT',
        linkedRecordId: selectedDoc.reportId || selectedDoc.projectId || selectedDoc.orgUnitId,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: decision === 'verified' ? 'success' : 'warning',
        title: 'Evidence Verification Recorded',
        message: `${selectedDoc.title} marked ${decision.replace(/_/g, ' ')}.`,
      });
      setSelectedDoc(null);
    } catch (err) {
      notify({ type: 'error', title: 'Verification Failed', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumn<EvidenceDocument>[] = [
    {
      key: 'title',
      header: 'Evidence Reference',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.fileName} · v{r.version || 1} · {linkedLabel(r)}
          </p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Unit', accessor: (r) => r.orgUnitName },
    { key: 'uploadedBy', header: 'Uploaded By', accessor: (r) => r.uploadedBy },
    { key: 'uploadedAt', header: 'Date', accessor: (r) => r.uploadedAt },
    {
      key: 'status',
      header: 'Verification Status',
      accessor: (r) => r.verificationStatus,
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
    {
      key: 'actions',
      header: 'Verify / Inspect',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => openInspect(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <Eye className="h-3 w-3" /> Verify
          </button>
          <button
            type="button"
            onClick={() => spmsService.downloadEvidenceFile(r.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D]"
          >
            <Download className="h-3 w-3" />
          </button>
        </div>
      ),
    },
  ];

  const titles: Record<NonNullable<typeof mode>, string> = {
    all: 'All Supporting Evidence & Documents',
    pending: 'Evidence Pending Audit Verification',
    verified: 'Verified Institutional Evidence',
    missing: 'Missing or Rejected Supporting Evidence',
  };

  const docHistory = selectedDoc
    ? scope.evidenceVerifications.filter((v) => v.documentId === selectedDoc.id)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Verify supporting documents, inspect version history, request additional evidence, and preserve immutable verification decisions.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#12324D]">
          <Lock className="h-3.5 w-3.5 text-[#1166A5]" /> Original Evidence Preserved
        </span>
      </div>

      <DataTable data={docs} columns={columns} rowKey={(r) => r.id} exportFilename={`hu-audit-evidence-${mode}`} />

      <Modal
        open={Boolean(selectedDoc)}
        onClose={() => setSelectedDoc(null)}
        title={selectedDoc?.title || ''}
        subtitle={selectedDoc ? `${selectedDoc.fileName} · ${selectedDoc.orgUnitName} · v${selectedDoc.version || 1}` : ''}
        size="lg"
      >
        {selectedDoc && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
              <div><span className="text-[#64748B]">Linked Record</span><p className="font-bold text-[#12324D]">{linkedLabel(selectedDoc)}</p></div>
              <div><span className="text-[#64748B]">Current Status</span><div className="mt-0.5"><StatusBadge status={selectedDoc.verificationStatus} /></div></div>
              <div><span className="text-[#64748B]">Uploaded By</span><p className="font-semibold">{selectedDoc.uploadedBy} ({selectedDoc.uploadedAt})</p></div>
              <div><span className="text-[#64748B]">Last Verified By</span><p className="font-semibold">{selectedDoc.verifiedBy || 'Pending'}</p></div>
            </div>

            {selectedDoc.notes && (
              <div className="rounded-xl border border-slate-200 p-3">
                <span className="font-semibold text-[#64748B]">Uploader / Prior Notes:</span>
                <p className="mt-1 text-[#12324D]">{selectedDoc.notes}</p>
              </div>
            )}

            {canReview('evidence') && (
              <form onSubmit={handleVerify} className="space-y-3 rounded-xl border border-[#1166A5]/30 bg-sky-50/30 p-4">
                <p className="flex items-center gap-1.5 font-bold text-[#12324D]">
                  <FolderCheck className="h-4 w-4 text-[#1166A5]" /> Record Verification Decision
                </p>
                <div>
                  <label className="mb-1 block font-semibold">Verification Status *</label>
                  <select
                    value={decision}
                    onChange={(e) => setDecision(e.target.value as EvidenceDocument['verificationStatus'])}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <option value="under_review">Under Review</option>
                    <option value="verified">Verified</option>
                    <option value="additional_evidence_required">Additional Evidence Required</option>
                    <option value="rejected">Rejected</option>
                    <option value="missing">Missing</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Verification Comments</label>
                  <textarea
                    rows={2}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                    placeholder="Document completeness, relevance & substantiation comments (required for rejection / additional request)..."
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Supporting Observations (Optional)</label>
                  <input value={supportingObs} onChange={(e) => setSupportingObs(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2" />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSelectedDoc(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
                    {saving ? 'Saving...' : 'Save Decision'}
                  </button>
                </div>
              </form>
            )}

            <div>
              <p className="mb-2 font-bold text-[#12324D]">Previous Verification History ({docHistory.length})</p>
              {docHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-[#64748B]">No prior verification entries recorded.</p>
              ) : (
                <div className="space-y-1.5">
                  {docHistory.map((h) => (
                    <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#12324D]">{h.auditorName}</span>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={h.decision} />
                          <span className="text-[#64748B]">{h.verifiedAt.slice(0, 10)}</span>
                        </div>
                      </div>
                      {h.comments && <p className="mt-1 text-[#64748B]">{h.comments}</p>}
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
