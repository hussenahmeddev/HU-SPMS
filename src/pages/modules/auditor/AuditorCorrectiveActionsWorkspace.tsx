import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { CorrectiveAction } from '@/types/domain';
import { isActionOverdue, todayIso, useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorCorrectiveActionsWorkspace: React.FC<{
  mode?: 'required' | 'pending' | 'overdue' | 'completed';
}> = ({ mode = 'required' }) => {
  const { canCreate, canApprove } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  const [createOpen, setCreateOpen] = useState(false);
  const [findingId, setFindingId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [startDate, setStartDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState('2027-01-25');
  const [priority, setPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [saving, setSaving] = useState(false);

  const [selectedAction, setSelectedAction] = useState<CorrectiveAction | null>(null);
  const [verifyRemarks, setVerifyRemarks] = useState('');
  const [verifyDecision, setVerifyDecision] = useState<'VERIFIED' | 'CLOSED' | 'RETURNED_FOR_ACTION'>('VERIFIED');

  useEffect(() => {
    if (!scope) return;
    if (!findingId && scope.findings.length) setFindingId(scope.findings[0].id);
  }, [scope, findingId]);

  if (error) return <ErrorState message="Unable to load corrective actions." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const actions = scope.correctiveActions.filter((a) => {
    const overdue = isActionOverdue(a);
    if (mode === 'pending') {
      return !overdue && ['pending', 'assigned', 'in_progress', 'returned_for_action'].includes(a.status);
    }
    if (mode === 'overdue') return overdue;
    if (mode === 'completed') {
      return ['submitted_for_verification', 'completed', 'verified', 'closed'].includes(a.status);
    }
    return true;
  });

  const findingCode = (fId: string) =>
    scope.findings.find((f) => f.id === fId)?.code || fId;

  const columns: TableColumn<CorrectiveAction>[] = [
    {
      key: 'title',
      header: 'Corrective Measure',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">
            Finding {findingCode(r.findingId)} · Priority: {(r.priority || 'medium').toUpperCase()}
          </p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Responsible Unit', accessor: (r) => r.orgUnitName },
    { key: 'assignedTo', header: 'Assigned Person', accessor: (r) => r.assignedTo },
    { key: 'dueDate', header: 'Due Date', accessor: (r) => r.dueDate },
    {
      key: 'progress',
      header: 'Progress & Evidence',
      accessor: (r) => r.progressPercent ?? 0,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.progressPercent ?? 0}% complete</p>
          <p className={r.evidenceSubmitted || (r.evidenceIds?.length || 0) > 0 ? 'text-[#16A36A]' : 'text-amber-700'}>
            {r.evidenceSubmitted || (r.evidenceIds?.length || 0) > 0 ? 'Evidence attached' : 'Awaiting unit evidence'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => (isActionOverdue(r) ? 'overdue' : r.status),
      render: (r) => <StatusBadge status={isActionOverdue(r) ? 'overdue' : r.status} />,
    },
    {
      key: 'actions',
      header: 'Independent Verification',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={() => {
            setSelectedAction(r);
            setVerifyDecision('VERIFIED');
            setVerifyRemarks(r.auditorRemarks || '');
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white"
        >
          <Eye className="h-3 w-3" /> Follow-Up / Verify
        </button>
      ),
    },
  ];

  const titles: Record<NonNullable<typeof mode>, string> = {
    required: 'Required Corrective Actions',
    pending: 'Pending Corrective Actions',
    overdue: 'Overdue Corrective Actions',
    completed: 'Submitted & Verified Corrective Actions',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Responsible units implement corrective measures and submit completion evidence; Internal Auditors independently verify and close actions.
          </p>
        </div>
        {canCreate('corrective_actions') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Require Corrective Action
          </button>
        )}
      </div>

      <DataTable
        data={actions}
        columns={columns}
        rowKey={(r) => r.id}
        exportFilename={`hu-corrective-actions-${mode}`}
      />

      {/* Create Corrective Action Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Require Corrective Action" size="lg">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              const finding = scope.findings.find((f) => f.id === findingId);
              if (!finding) throw new Error('Select a valid audit finding.');
              await spmsService.createCorrectiveAction({
                findingId: finding.id,
                orgUnitId: finding.orgUnitId,
                orgUnitName: finding.orgUnitName,
                title,
                actionDescription: description,
                expectedOutcome,
                assignedTo,
                startDate,
                dueDate,
                priority,
                status: 'assigned',
                evidenceSubmitted: false,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Corrective Action Assigned', message: title });
              setTitle('');
              setDescription('');
              setExpectedOutcome('');
              setAssignedTo('');
              setCreateOpen(false);
            } catch (err) {
              notify({ type: 'error', title: 'Failed to Assign Action', message: (err as Error).message });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Related Audit Finding *</label>
              <select value={findingId} onChange={(e) => setFindingId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                {scope.findings.map((f) => (
                  <option key={f.id} value={f.id}>{f.code}: {f.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as CorrectiveAction['priority'] & string)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Required Corrective Measure *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Action Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Expected Outcome</label>
            <input value={expectedOutcome} onChange={(e) => setExpectedOutcome(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">Assigned Responsible Person *</label>
              <input required value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Due Date *</label>
              <input required type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
              {saving ? 'Assigning...' : 'Assign Action'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Independent Auditor Verification Modal */}
      <Modal
        open={Boolean(selectedAction)}
        onClose={() => setSelectedAction(null)}
        title={selectedAction?.title || ''}
        subtitle={selectedAction ? `${selectedAction.orgUnitName} · Assigned to ${selectedAction.assignedTo}` : ''}
        size="lg"
      >
        {selectedAction && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
              <div><span className="text-[#64748B]">Finding</span><p className="font-bold">{findingCode(selectedAction.findingId)}</p></div>
              <div><span className="text-[#64748B]">Due Date</span><p className="font-bold">{selectedAction.dueDate}</p></div>
              <div><span className="text-[#64748B]">Progress</span><p className="font-bold">{selectedAction.progressPercent ?? 0}%</p></div>
              <div><span className="text-[#64748B]">Status</span><div className="mt-0.5"><StatusBadge status={selectedAction.status} /></div></div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 space-y-1">
              <p><strong>Action Description:</strong> {selectedAction.actionDescription || '—'}</p>
              <p><strong>Expected Outcome:</strong> {selectedAction.expectedOutcome || '—'}</p>
              <p><strong>Unit Completion Notes:</strong> {selectedAction.completionNotes || 'Not yet submitted by responsible unit.'}</p>
              <p><strong>Completion Evidence:</strong> {(selectedAction.evidenceIds?.length || 0) > 0 ? `${selectedAction.evidenceIds?.length} document(s) attached` : selectedAction.evidenceSubmitted ? 'Submitted' : 'None attached yet'}</p>
            </div>

            {canApprove('corrective_actions') && selectedAction.status !== 'verified' && selectedAction.status !== 'closed' && (
              <div className="space-y-3 rounded-xl border border-[#1166A5]/30 bg-sky-50/30 p-4">
                <p className="flex items-center gap-1.5 font-bold text-[#12324D]">
                  <ShieldCheck className="h-4 w-4 text-[#1166A5]" /> Independent Auditor Verification
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Independence control: auditors cannot complete implementation on behalf of the unit; actions must be submitted with evidence by the responsible unit before closure verification.
                </p>
                <select
                  value={verifyDecision}
                  onChange={(e) => setVerifyDecision(e.target.value as 'VERIFIED' | 'CLOSED' | 'RETURNED_FOR_ACTION')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <option value="VERIFIED">Verify Completion Evidence</option>
                  <option value="CLOSED">Verify & Formally Close Action</option>
                  <option value="RETURNED_FOR_ACTION">Return for Further Corrective Action</option>
                </select>
                <textarea
                  rows={2}
                  value={verifyRemarks}
                  onChange={(e) => setVerifyRemarks(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                  placeholder="Auditor verification remarks (required when returning for further action)..."
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (saving) return;
                      setSaving(true);
                      try {
                        await spmsService.verifyCorrectiveAction(selectedAction.id, verifyDecision, verifyRemarks);
                        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                        notify({
                          type: verifyDecision === 'RETURNED_FOR_ACTION' ? 'warning' : 'success',
                          title: `Action ${verifyDecision.replace(/_/g, ' ')}`,
                          message: selectedAction.title,
                        });
                        setSelectedAction(null);
                      } catch (err) {
                        notify({ type: 'error', title: 'Verification Blocked', message: (err as Error).message });
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold text-white ${
                      verifyDecision === 'RETURNED_FOR_ACTION' ? 'bg-[#DC4652]' : 'bg-[#16A36A]'
                    }`}
                  >
                    {verifyDecision === 'RETURNED_FOR_ACTION' ? (
                      <RotateCcw className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {saving ? 'Processing...' : 'Submit Verification'}
                  </button>
                </div>
              </div>
            )}

            {selectedAction.history && selectedAction.history.length > 0 && (
              <div>
                <p className="mb-1.5 font-bold text-[#12324D]">Follow-Up History</p>
                <div className="space-y-1">
                  {selectedAction.history.map((h, i) => (
                    <div key={i} className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5">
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
