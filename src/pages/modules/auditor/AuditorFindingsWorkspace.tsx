import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Eye, Plus, Wrench } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { AuditFinding, AuditFindingStatus } from '@/types/domain';
import { isFindingClosedOrResolved, todayIso, useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorFindingsWorkspace: React.FC<{
  mode?: 'all' | 'create' | 'critical' | 'resolved';
}> = ({ mode = 'all' }) => {
  const { user, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  const [createOpen, setCreateOpen] = useState(mode === 'create');
  const [selectedFinding, setSelectedFinding] = useState<AuditFinding | null>(null);
  const [saving, setSaving] = useState(false);

  // Create / Edit Finding state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [orgUnitId, setOrgUnitId] = useState('');
  const [relatedType, setRelatedType] = useState('REPORT');
  const [relatedId, setRelatedId] = useState('');
  const [category, setCategory] = useState('COMPLIANCE');
  const [severity, setSeverity] = useState<AuditFinding['severity']>('high');
  const [status, setStatus] = useState<AuditFindingStatus>('issued');
  const [description, setDescription] = useState('');
  const [criteria, setCriteria] = useState('');
  const [condition, setCondition] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [riskImpact, setRiskImpact] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [assignedPersonName, setAssignedPersonName] = useState('');
  const [findingDate, setFindingDate] = useState(todayIso());
  const [responseDeadline, setResponseDeadline] = useState('2027-01-15');
  const [evidenceIds, setEvidenceIds] = useState<string[]>([]);

  // Corrective Action quick creation from finding modal
  const [caTitle, setCaTitle] = useState('');
  const [caAssignedTo, setCaAssignedTo] = useState('');
  const [caDueDate, setCaDueDate] = useState('2027-01-20');

  useEffect(() => {
    if (!scope) return;
    if (!orgUnitId && scope.orgUnits.length) setOrgUnitId(scope.orgUnits[0].id);
    if (!assignmentId && scope.assignments.length) setAssignmentId(scope.assignments[0].id);
  }, [scope, orgUnitId, assignmentId]);

  if (error) return <ErrorState message="Unable to load audit findings." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const findings = scope.findings.filter((f) => {
    if (mode === 'critical') return f.severity === 'critical' || f.severity === 'high';
    if (mode === 'resolved') return isFindingClosedOrResolved(f);
    return true;
  });

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setDescription('');
    setCriteria('');
    setCondition('');
    setRootCause('');
    setRiskImpact('');
    setRecommendation('');
    setAssignedPersonName('');
    setEvidenceIds([]);
    setStatus('issued');
    setSeverity('high');
  };

  const openEditDraft = (f: AuditFinding) => {
    setEditingId(f.id);
    setTitle(f.title);
    setAssignmentId(f.assignmentId || '');
    setOrgUnitId(f.orgUnitId);
    setRelatedType(f.relatedEntityType || 'REPORT');
    setRelatedId(f.relatedEntityId || f.reportId || '');
    setCategory(f.findingCategory || 'COMPLIANCE');
    setSeverity(f.severity);
    setStatus(f.status);
    setDescription(f.description);
    setCriteria(f.auditCriteria || '');
    setCondition(f.observedCondition || '');
    setRootCause(f.rootCause || '');
    setRiskImpact(f.riskImpact || '');
    setRecommendation(f.recommendation);
    setAssignedPersonName(f.assignedPersonName || '');
    setFindingDate(f.findingDate || todayIso());
    setResponseDeadline(f.responseDeadline || '2027-01-15');
    setEvidenceIds(f.supportingEvidenceIds || []);
    setCreateOpen(true);
  };

  const handleSaveFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const unit = store.orgUnits.find((u) => u.id === orgUnitId);
      if (editingId) {
        await spmsService.updateAuditFinding(editingId, {
          title,
          severity,
          status,
          description,
          auditCriteria: criteria,
          observedCondition: condition,
          supportingEvidenceIds: evidenceIds,
          rootCause,
          riskImpact,
          recommendation,
          responseDeadline,
          comment: 'Updated finding details',
        });
        notify({ type: 'success', title: 'Audit Finding Updated', message: title });
      } else {
        await spmsService.createAuditFinding({
          title,
          assignmentId: assignmentId || undefined,
          orgUnitId,
          orgUnitName: unit?.name || 'Haramaya University',
          responsibleUnitId: orgUnitId,
          responsibleUnitName: unit?.name || 'Haramaya University',
          relatedEntityType: relatedType,
          relatedEntityId: relatedId || undefined,
          reportId: relatedType === 'REPORT' ? relatedId || undefined : undefined,
          findingCategory: category,
          severity,
          status,
          findingType: category.toLowerCase() as AuditFinding['findingType'],
          description,
          auditCriteria: criteria,
          observedCondition: condition,
          supportingEvidenceIds: evidenceIds,
          rootCause,
          riskImpact,
          recommendation,
          assignedPersonName,
          findingDate,
          responseDeadline,
          auditorName: user?.fullName || 'Internal Auditor',
        });
        notify({ type: 'success', title: 'Audit Finding Created', message: title });
      }
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      resetForm();
      setCreateOpen(false);
    } catch (err) {
      notify({ type: 'error', title: 'Unable to Save Finding', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumn<AuditFinding>[] = [
    { key: 'code', header: 'Ref Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Finding Details',
      accessor: (r) => `${r.title} ${r.description}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.findingCategory || r.findingType.toUpperCase()} · Deadline: {r.responseDeadline || 'TBD'}
          </p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Responsible Unit', accessor: (r) => r.orgUnitName },
    { key: 'severity', header: 'Severity', accessor: (r) => r.severity, render: (r) => <StatusBadge status={r.severity} /> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedFinding(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            <Eye className="h-3 w-3" /> Inspect
          </button>
          {canUpdate('audit_findings') && r.status === 'draft' && (
            <button
              type="button"
              onClick={() => openEditDraft(r)}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D]"
            >
              Edit Draft
            </button>
          )}
        </div>
      ),
    },
  ];

  const titles: Record<NonNullable<typeof mode>, string> = {
    all: 'Audit Findings Register',
    create: 'Create Audit Finding',
    critical: 'Critical & High-Severity Audit Findings',
    resolved: 'Resolved & Formally Closed Findings',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Structured finding lifecycle with audit criteria, root cause, risk impact, evidence linkage, and independent closure gates.
          </p>
        </div>
        {canCreate('audit_findings') && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Create Finding
          </button>
        )}
      </div>

      <DataTable
        data={findings}
        columns={columns}
        rowKey={(r) => r.id}
        exportFilename={`hu-audit-findings-${mode}`}
      />

      {/* Create / Edit Finding Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editingId ? 'Edit Draft Audit Finding' : 'Create Structured Audit Finding'}
        size="xl"
      >
        <form onSubmit={handleSaveFinding} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">Audit Assignment</label>
              <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="">Unlinked</option>
                {scope.assignments.map((a) => (
                  <option key={a.id} value={a.id}>{a.code}: {a.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Organizational Unit *</label>
              <select value={orgUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                {scope.orgUnits.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Finding Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="COMPLIANCE">Compliance</option>
                <option value="EVIDENCE_GAP">Evidence Gap</option>
                <option value="DATA_VARIANCE">Data Variance</option>
                <option value="FINANCIAL">Financial Control</option>
                <option value="DELAY">Implementation Delay</option>
                <option value="GOVERNANCE">Governance</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-semibold">Severity *</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as AuditFinding['severity'])} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Initial / Target Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as AuditFindingStatus)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="draft">Draft</option>
                <option value="under_review">Under Review</option>
                <option value="issued">Issued</option>
                <option value="management_response_pending">Management Response Pending</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Finding Date</label>
              <input type="date" value={findingDate} onChange={(e) => setFindingDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Response Deadline</label>
              <input type="date" value={responseDeadline} onChange={(e) => setResponseDeadline(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">Related Record Type</label>
              <select value={relatedType} onChange={(e) => setRelatedType(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="REPORT">Performance Report</option>
                <option value="PROJECT">Donor Project</option>
                <option value="KPI">KPI</option>
                <option value="OBJECTIVE">Strategic Objective</option>
                <option value="PROCESS">Institutional Process</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Related Record ID / Code</label>
              <input value={relatedId} onChange={(e) => setRelatedId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" placeholder="e.g. rep-2 / proj-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Assigned Responsible Person</label>
              <input value={assignedPersonName} onChange={(e) => setAssignedPersonName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" placeholder="Unit Head / Focal Person" />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">Finding Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Finding Description *</label>
              <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Criteria</label>
              <textarea rows={2} value={criteria} onChange={(e) => setCriteria(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Observed Condition</label>
              <textarea rows={2} value={condition} onChange={(e) => setCondition(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Root Cause</label>
              <textarea rows={2} value={rootCause} onChange={(e) => setRootCause(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Risk or Impact</label>
              <textarea rows={2} value={riskImpact} onChange={(e) => setRiskImpact(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Recommended Corrective Action *</label>
              <textarea required rows={2} value={recommendation} onChange={(e) => setRecommendation(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">Attach Supporting Audit Evidence</label>
            <div className="grid max-h-28 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-2">
              {scope.evidence.map((doc) => (
                <label key={doc.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={evidenceIds.includes(doc.id)}
                    onChange={(e) =>
                      setEvidenceIds((prev) =>
                        e.target.checked ? [...prev, doc.id] : prev.filter((id) => id !== doc.id)
                      )
                    }
                  />
                  <span className="truncate">{doc.title} ({doc.verificationStatus})</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#DC4652] px-4 py-2 font-semibold text-white">
              {saving ? 'Saving...' : editingId ? 'Update Finding' : 'Save Finding'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Finding Inspection & Lifecycle Modal */}
      <Modal
        open={Boolean(selectedFinding)}
        onClose={() => setSelectedFinding(null)}
        title={selectedFinding ? `${selectedFinding.code}: ${selectedFinding.title}` : ''}
        subtitle={selectedFinding ? `${selectedFinding.orgUnitName} · Auditor: ${selectedFinding.auditorName}` : ''}
        size="xl"
      >
        {selectedFinding && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selectedFinding.severity} />
                <StatusBadge status={selectedFinding.status} />
                <span className="text-[#64748B]">Deadline: <strong>{selectedFinding.responseDeadline || 'TBD'}</strong></span>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedFinding.status === 'draft' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await spmsService.updateAuditFinding(selectedFinding.id, {
                        status: 'issued',
                        comment: 'Issued to responsible organizational unit',
                      });
                      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                      notify({ type: 'success', title: 'Finding Issued', message: selectedFinding.code });
                      setSelectedFinding(null);
                    }}
                    className="rounded-lg bg-[#1166A5] px-3 py-1 font-semibold text-white"
                  >
                    Issue Finding
                  </button>
                )}
                {!isFindingClosedOrResolved(selectedFinding) && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await spmsService.updateAuditFinding(selectedFinding.id, {
                          status: 'closed',
                          comment: 'Independently verified and closed by Internal Audit',
                        });
                        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                        notify({ type: 'success', title: 'Finding Verified & Closed', message: selectedFinding.code });
                        setSelectedFinding(null);
                      } catch (err) {
                        notify({ type: 'error', title: 'Closure Blocked', message: (err as Error).message });
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] px-3 py-1 font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify & Close Finding
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <p><strong>Condition:</strong> {selectedFinding.observedCondition || selectedFinding.description}</p>
                <p><strong>Criteria:</strong> {selectedFinding.auditCriteria || '—'}</p>
                <p><strong>Root Cause:</strong> {selectedFinding.rootCause || '—'}</p>
                <p><strong>Risk / Impact:</strong> {selectedFinding.riskImpact || '—'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <p><strong>Recommendation:</strong> {selectedFinding.recommendation}</p>
                <p>
                  <strong>Management Response:</strong>{' '}
                  {selectedFinding.managementResponse ? (
                    <span>{selectedFinding.managementResponse} ({selectedFinding.managementRespondedBy})</span>
                  ) : (
                    <span className="text-amber-700">Awaiting response from {selectedFinding.orgUnitName} (auditors cannot author auditee responses).</span>
                  )}
                </p>
              </div>
            </div>

            {/* Linked Corrective Actions */}
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 flex items-center gap-1.5 font-bold text-[#12324D]">
                <Wrench className="h-3.5 w-3.5 text-[#1166A5]" /> Linked Corrective Actions
              </p>
              <div className="space-y-1.5">
                {scope.correctiveActions
                  .filter((ca) => ca.findingId === selectedFinding.id)
                  .map((ca) => (
                    <div key={ca.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2">
                      <div>
                        <p className="font-semibold text-[#12324D]">{ca.title}</p>
                        <p className="text-[#64748B]">{ca.assignedTo} · Due {ca.dueDate}</p>
                      </div>
                      <StatusBadge status={ca.status} />
                    </div>
                  ))}
              </div>
              {!isFindingClosedOrResolved(selectedFinding) && (
                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-4">
                  <input value={caTitle} onChange={(e) => setCaTitle(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 sm:col-span-2" placeholder="New corrective action measure..." />
                  <input value={caAssignedTo} onChange={(e) => setCaAssignedTo(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5" placeholder="Responsible person" />
                  <div className="flex gap-1.5">
                    <input type="date" value={caDueDate} onChange={(e) => setCaDueDate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!caTitle.trim() || !caAssignedTo.trim()) return;
                        await spmsService.createCorrectiveAction({
                          findingId: selectedFinding.id,
                          orgUnitId: selectedFinding.orgUnitId,
                          orgUnitName: selectedFinding.orgUnitName,
                          title: caTitle.trim(),
                          assignedTo: caAssignedTo.trim(),
                          dueDate: caDueDate,
                          status: 'assigned',
                          evidenceSubmitted: false,
                        });
                        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                        setCaTitle('');
                        setCaAssignedTo('');
                        notify({ type: 'success', title: 'Corrective Action Linked' });
                      }}
                      className="rounded-lg bg-[#1166A5] px-3 py-1.5 font-semibold text-white"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {selectedFinding.history && selectedFinding.history.length > 0 && (
              <div>
                <p className="mb-1.5 font-bold text-[#12324D]">Finding Lifecycle History</p>
                <div className="space-y-1">
                  {selectedFinding.history.map((h, idx) => (
                    <div key={idx} className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                      <span><strong>{h.action}</strong> — {h.details} ({h.actorName})</span>
                      <span className="text-[#64748B]">{h.timestamp.slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
