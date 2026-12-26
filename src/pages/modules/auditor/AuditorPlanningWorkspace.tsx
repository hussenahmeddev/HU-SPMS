import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CheckCircle2, ClipboardList, Eye, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { AuditAssignment, AuditSchedule } from '@/types/domain';
import { todayIso, useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorPlanningWorkspace: React.FC<{
  mode?: 'schedule' | 'assignments' | 'scope';
}> = ({ mode = 'schedule' }) => {
  const { user, canCreate, canUpdate, canApprove } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  // Schedule modal
  const [scheduleModal, setScheduleModal] = useState(false);
  const [sTitle, setSTitle] = useState('');
  const [sType, setSType] = useState('PERFORMANCE');
  const [sPeriodId, setSPeriodId] = useState('');
  const [sStart, setSStart] = useState(todayIso());
  const [sEnd, setSEnd] = useState('2027-02-28');
  const [sDesc, setSDesc] = useState('');
  const [busy, setBusy] = useState(false);

  // Assignment modal
  const [assignModal, setAssignModal] = useState(false);
  const [aScheduleId, setAScheduleId] = useState('');
  const [aTitle, setATitle] = useState('');
  const [aOrgUnitId, setAOrgUnitId] = useState('');
  const [aReviewerId, setAReviewerId] = useState('');
  const [aEntityType, setAEntityType] = useState<AuditAssignment['linkedEntityType']>('UNIT');
  const [aEntityId, setAEntityId] = useState('');
  const [aDueDate, setADueDate] = useState('2027-01-31');
  const [aConfidential, setAConfidential] = useState(false);
  const [aNotes, setANotes] = useState('');
  const [detailAssignment, setDetailAssignment] = useState<AuditAssignment | null>(null);
  const [progressDraft, setProgressDraft] = useState<number>(0);
  const [statusDraft, setStatusDraft] = useState<AuditAssignment['status']>('in_progress');
  const [noteDraft, setNoteDraft] = useState('');

  // Scope editor state
  const [scopeAssignmentId, setScopeAssignmentId] = useState('');
  const [scObjectives, setScObjectives] = useState('');
  const [scCoverage, setScCoverage] = useState<string[]>([]);
  const [scRecords, setScRecords] = useState('');
  const [scPeriodLabel, setScPeriodLabel] = useState('FY 2026/27 Quarter 2');
  const [scCriteria, setScCriteria] = useState('');
  const [scMethods, setScMethods] = useState('');
  const [scPolicies, setScPolicies] = useState('');
  const [scLimitations, setScLimitations] = useState('');
  const [scDeliverables, setScDeliverables] = useState('');

  useEffect(() => {
    if (!store || !scope) return;
    if (!sPeriodId && store.reportingCycles.length) setSPeriodId(store.reportingCycles[0].id);
    if (!aScheduleId && scope.schedules.length) setAScheduleId(scope.schedules[0].id);
    if (!aOrgUnitId && store.orgUnits.length) setAOrgUnitId(store.orgUnits[0].id);
    if (!scopeAssignmentId && scope.assignments.length) {
      setScopeAssignmentId(scope.assignments[0].id);
    }
  }, [store, scope, sPeriodId, aScheduleId, aOrgUnitId, scopeAssignmentId]);

  useEffect(() => {
    if (!scope || !scopeAssignmentId) return;
    const selected = scope.assignments.find((a) => a.id === scopeAssignmentId);
    const existing = selected?.scope;
    if (existing) {
      setScObjectives(existing.objectives);
      setScCoverage(existing.organizationalCoverage);
      setScRecords(existing.recordsCovered);
      setScPeriodLabel(existing.reportingPeriodLabel || 'FY 2026/27 Quarter 2');
      setScCriteria(existing.auditCriteria);
      setScMethods(existing.evaluationMethods);
      setScPolicies(existing.applicablePolicies);
      setScLimitations(existing.scopeLimitations || '');
      setScDeliverables(existing.expectedDeliverables);
    } else if (selected) {
      setScObjectives('');
      setScCoverage([selected.orgUnitId]);
      setScRecords('');
      setScCriteria('');
      setScMethods('');
      setScPolicies('');
      setScLimitations('');
      setScDeliverables('');
    }
  }, [scope, scopeAssignmentId]);

  if (error) return <ErrorState message="Unable to load audit planning workspace." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });

  if (mode === 'schedule') {
    const today = todayIso();
    const delayedCount = scope.schedules.filter(
      (s) => s.status !== 'completed' && s.status !== 'cancelled' && (s.status === 'delayed' || s.plannedEndDate < today)
    ).length;
    const upcomingCount = scope.schedules.filter((s) => s.status === 'planned').length;
    const completedCount = scope.schedules.filter((s) => s.status === 'completed').length;

    const scheduleCols: TableColumn<AuditSchedule>[] = [
      { key: 'code', header: 'Code', accessor: (r) => r.code },
      {
        key: 'title',
        header: 'Audit Schedule Title',
        accessor: (r) => r.title,
        render: (r) => (
          <div>
            <p className="font-bold text-[#12324D]">{r.title}</p>
            <p className="text-[11px] text-[#64748B]">{r.description || r.auditType}</p>
          </div>
        ),
      },
      { key: 'auditType', header: 'Audit Type', accessor: (r) => r.auditType },
      {
        key: 'dates',
        header: 'Planned Window',
        accessor: (r) => r.plannedStartDate,
        render: (r) => `${r.plannedStartDate} → ${r.plannedEndDate}`,
      },
      { key: 'lead', header: 'Lead Auditor', accessor: (r) => r.leadAuditorName },
      {
        key: 'status',
        header: 'Schedule Status',
        accessor: (r) => r.status,
        render: (r) => {
          const isDelayed =
            r.status !== 'completed' && r.status !== 'cancelled' && (r.status === 'delayed' || r.plannedEndDate < today);
          return <StatusBadge status={isDelayed ? 'delayed' : r.status} />;
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        sortable: false,
        accessor: (r) => r.id,
        render: (r) =>
          canUpdate('audit_planning') && r.status !== 'completed' ? (
            <div className="flex gap-1.5">
              {r.status === 'planned' && (
                <button
                  type="button"
                  onClick={async () => {
                    await spmsService.updateAuditSchedule(r.id, {
                      status: 'in_progress',
                      actualStartDate: todayIso(),
                    });
                    await invalidate();
                    notify({ type: 'info', title: 'Audit Schedule Started', message: r.code });
                  }}
                  className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
                >
                  Start
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await spmsService.updateAuditSchedule(r.id, {
                    status: 'completed',
                    actualEndDate: todayIso(),
                  });
                  await invalidate();
                  notify({ type: 'success', title: 'Audit Schedule Completed', message: r.code });
                }}
                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
              >
                Complete
              </button>
            </div>
          ) : null,
      },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Institutional Audit Schedule</h2>
            <p className="text-xs text-[#64748B]">
              Plan audit periods, track upcoming and completed audits, and flag delayed audit activities.
            </p>
          </div>
          {canCreate('audit_planning') && (
            <button
              type="button"
              onClick={() => setScheduleModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Create Audit Schedule
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">Upcoming Audits</p>
            <p className="mt-1 text-2xl font-bold text-[#1166A5]">{upcomingCount}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">Completed Audits</p>
            <p className="mt-1 text-2xl font-bold text-[#16A36A]">{completedCount}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase text-[#64748B]">Delayed Audit Activities</p>
            <p className="mt-1 text-2xl font-bold text-[#DC4652]">{delayedCount}</p>
          </div>
        </div>

        <DataTable data={scope.schedules} columns={scheduleCols} rowKey={(r) => r.id} exportFilename="hu-audit-schedules" />

        <Modal open={scheduleModal} onClose={() => setScheduleModal(false)} title="Create Audit Schedule">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              try {
                await spmsService.createAuditSchedule({
                  title: sTitle,
                  auditType: sType,
                  reportingPeriodId: sPeriodId || undefined,
                  plannedStartDate: sStart,
                  plannedEndDate: sEnd,
                  status: 'planned',
                  leadAuditorId: user?.id || 'usr-auditor',
                  description: sDesc,
                });
                await invalidate();
                notify({ type: 'success', title: 'Audit Schedule Created', message: sTitle });
                setSTitle('');
                setSDesc('');
                setScheduleModal(false);
              } catch (err) {
                notify({ type: 'error', title: 'Schedule Creation Failed', message: (err as Error).message });
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold">Audit Title *</label>
              <input required value={sTitle} onChange={(e) => setSTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="FY 2026/27 Q3 Academic & Grant Audit" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Audit Type</label>
                <select value={sType} onChange={(e) => setSType(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="PERFORMANCE">Performance Audit</option>
                  <option value="COMPLIANCE">Compliance Audit</option>
                  <option value="DONOR_PROJECT">Donor Project Audit</option>
                  <option value="FINANCIAL">Financial & Budget Review</option>
                  <option value="SPECIAL">Special Audit</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Audit / Reporting Period</label>
                <select value={sPeriodId} onChange={(e) => setSPeriodId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  {store.reportingCycles.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Planned Start Date *</label>
                <input required type="date" value={sStart} onChange={(e) => setSStart(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Planned Completion Date *</label>
                <input required type="date" value={sEnd} onChange={(e) => setSEnd(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Description & Coverage Notes</label>
              <textarea rows={2} value={sDesc} onChange={(e) => setSDesc(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setScheduleModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
                {busy ? 'Saving...' : 'Save Schedule'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (mode === 'assignments') {
    const assignmentCols: TableColumn<AuditAssignment>[] = [
      { key: 'code', header: 'Code', accessor: (r) => r.code },
      {
        key: 'title',
        header: 'Audit Assignment',
        accessor: (r) => r.title,
        render: (r) => (
          <div>
            <p className="font-bold text-[#12324D]">{r.title}</p>
            <p className="text-[11px] text-[#64748B]">Linked: {r.linkedEntityType} · Reviewer: {r.reviewerName || 'Unassigned'}</p>
          </div>
        ),
      },
      { key: 'orgUnitName', header: 'Organizational Unit', accessor: (r) => r.orgUnitName },
      { key: 'lead', header: 'Lead Auditor', accessor: (r) => r.leadAuditorName },
      {
        key: 'progress',
        header: 'Progress',
        accessor: (r) => r.progressPercent,
        render: (r) => (
          <div className="min-w-28">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>{r.progressPercent}%</span>
              <span className="text-[#64748B]">Due {r.dueDate}</span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-[#1166A5]" style={{ width: `${Math.min(100, r.progressPercent)}%` }} />
            </div>
          </div>
        ),
      },
      { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
      {
        key: 'actions',
        header: 'Actions',
        sortable: false,
        accessor: (r) => r.id,
        render: (r) => (
          <button
            type="button"
            onClick={() => {
              setDetailAssignment(r);
              setProgressDraft(r.progressPercent);
              setStatusDraft(r.status);
              setNoteDraft(r.notes || '');
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> Track / History
          </button>
        ),
      },
    ];

    const reviewers = store.users.filter((u) => u.id !== user?.id && ['PRESIDENT', 'SPDO', 'AUDITOR'].includes(u.role));

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Audit Assignments & Responsibilities</h2>
            <p className="text-xs text-[#64748B]">
              Authorized audit assignments linked to organizational units, reports, projects, KPIs, and objectives.
            </p>
          </div>
          {canCreate('audit_planning') && (
            <button
              type="button"
              onClick={() => setAssignModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Assign Audit Task
            </button>
          )}
        </div>

        <DataTable data={scope.assignments} columns={assignmentCols} rowKey={(r) => r.id} exportFilename="hu-audit-assignments" />

        <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Assign Audit Responsibility">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              try {
                await spmsService.createAuditAssignment({
                  scheduleId: aScheduleId,
                  title: aTitle,
                  orgUnitId: aOrgUnitId,
                  reviewerId: aReviewerId || undefined,
                  linkedEntityType: aEntityType,
                  linkedEntityId: aEntityId || undefined,
                  allowConfidential: aConfidential,
                  dueDate: aDueDate,
                  notes: aNotes,
                });
                await invalidate();
                notify({ type: 'success', title: 'Audit Assignment Created', message: aTitle });
                setATitle('');
                setANotes('');
                setAssignModal(false);
              } catch (err) {
                notify({ type: 'error', title: 'Assignment Failed', message: (err as Error).message });
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Audit Schedule *</label>
                <select value={aScheduleId} onChange={(e) => setAScheduleId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  {scope.schedules.map((s) => (
                    <option key={s.id} value={s.id}>{s.code}: {s.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Organizational Unit *</label>
                <select value={aOrgUnitId} onChange={(e) => setAOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  {store.orgUnits.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assignment Title *</label>
              <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Q3 Directorate KPI & Expenditure Verification" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Linked Record Type</label>
                <select value={aEntityType} onChange={(e) => setAEntityType(e.target.value as AuditAssignment['linkedEntityType'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="UNIT">Organizational Unit</option>
                  <option value="REPORT">Performance Report</option>
                  <option value="PROJECT">Donor Project</option>
                  <option value="KPI">KPI Definition</option>
                  <option value="OBJECTIVE">Strategic Objective</option>
                  <option value="PROCESS">Institutional Process</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Independent Reviewer</label>
                <select value={aReviewerId} onChange={(e) => setAReviewerId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="">Select Reviewer</option>
                  {reviewers.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Due Date *</label>
                <input required type="date" value={aDueDate} onChange={(e) => setADueDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Linked Record Reference (Optional)</label>
              <input value={aEntityId} onChange={(e) => setAEntityId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Report / Project / KPI ID" />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#12324D]">
              <input type="checkbox" checked={aConfidential} onChange={(e) => setAConfidential(e.target.checked)} />
              Authorize access to confidential financial & grant vouchers for this assignment
            </label>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assignment Instructions</label>
              <textarea rows={2} value={aNotes} onChange={(e) => setANotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
                {busy ? 'Assigning...' : 'Create Assignment'}
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(detailAssignment)}
          onClose={() => setDetailAssignment(null)}
          title={detailAssignment ? `${detailAssignment.code}: ${detailAssignment.title}` : ''}
          subtitle={detailAssignment?.orgUnitName || ''}
          size="lg"
        >
          {detailAssignment && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                <div><span className="text-[#64748B]">Lead Auditor</span><p className="font-semibold text-[#12324D]">{detailAssignment.leadAuditorName}</p></div>
                <div><span className="text-[#64748B]">Independent Reviewer</span><p className="font-semibold text-[#12324D]">{detailAssignment.reviewerName || 'Not assigned'}</p></div>
                <div><span className="text-[#64748B]">Due Date</span><p className="font-semibold text-[#12324D]">{detailAssignment.dueDate}</p></div>
                <div><span className="text-[#64748B]">Confidential Access</span><p className="font-semibold text-[#12324D]">{detailAssignment.allowConfidential ? 'Authorized' : 'Standard Only'}</p></div>
              </div>

              {canUpdate('audit_planning') && (
                <div className="space-y-3 rounded-xl border border-slate-200 p-3">
                  <p className="font-bold text-[#12324D]">Update Progress & Status</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-semibold text-[#64748B]">Status</label>
                      <select value={statusDraft} onChange={(e) => setStatusDraft(e.target.value as AuditAssignment['status'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                        <option value="assigned">Assigned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="under_review">Under Review</option>
                        <option value="completed">Completed</option>
                        <option value="on_hold">On Hold</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#64748B]">Progress (%)</label>
                      <input type="number" min={0} max={100} value={progressDraft} onChange={(e) => setProgressDraft(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                    </div>
                  </div>
                  <input value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Progress notes..." />
                  <button
                    type="button"
                    onClick={async () => {
                      await spmsService.updateAuditAssignment(detailAssignment.id, {
                        status: statusDraft,
                        progressPercent: progressDraft,
                        notes: noteDraft,
                      });
                      await invalidate();
                      notify({ type: 'success', title: 'Assignment Updated', message: detailAssignment.code });
                      setDetailAssignment(null);
                    }}
                    className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white"
                  >
                    Save Progress
                  </button>
                </div>
              )}

              <div>
                <p className="mb-2 font-bold text-[#12324D]">Assignment History</p>
                <div className="space-y-1.5">
                  {(detailAssignment.history || []).map((h, i) => (
                    <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                      <div className="flex justify-between font-semibold text-[#12324D]">
                        <span>{h.action}</span>
                        <span className="text-[#64748B]">{h.timestamp.slice(0, 10)}</span>
                      </div>
                      <p className="text-[#64748B]">{h.actorName}: {h.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // mode === 'scope'
  const selectedAssign = scope.assignments.find((a) => a.id === scopeAssignmentId);
  const currentScope = selectedAssign?.scope;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Audit Scope & Criteria Definition</h2>
          <p className="text-xs text-[#64748B]">
            Define audit objectives, organizational coverage, reporting periods, evaluation methods, institutional policies & deliverables.
          </p>
        </div>
        {currentScope?.approvedBy ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#16A36A]">
            <CheckCircle2 className="h-3.5 w-3.5" /> Approved by {currentScope.approvedBy} ({currentScope.approvedAt})
          </span>
        ) : currentScope && canApprove('audit_planning') && currentScope.createdBy !== user?.fullName ? (
          <button
            type="button"
            onClick={async () => {
              try {
                await spmsService.approveAuditScope(scopeAssignmentId);
                await invalidate();
                notify({ type: 'success', title: 'Audit Scope Approved' });
              } catch (err) {
                notify({ type: 'error', title: 'Approval Blocked', message: (err as Error).message });
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white"
          >
            <ShieldCheck className="h-4 w-4" /> Approve Scope
          </button>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
        <div className="mb-4">
          <label className="mb-1 block text-xs font-bold text-[#12324D]">Select Audit Assignment *</label>
          <select
            value={scopeAssignmentId}
            onChange={(e) => setScopeAssignmentId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            {scope.assignments.map((a) => (
              <option key={a.id} value={a.id}>{a.code}: {a.title} ({a.orgUnitName})</option>
            ))}
          </select>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!scopeAssignmentId || busy) return;
            setBusy(true);
            try {
              await spmsService.saveAuditScope(scopeAssignmentId, {
                objectives: scObjectives,
                organizationalCoverage: scCoverage,
                recordsCovered: scRecords,
                reportingPeriodLabel: scPeriodLabel,
                auditCriteria: scCriteria,
                evaluationMethods: scMethods,
                applicablePolicies: scPolicies,
                scopeLimitations: scLimitations,
                expectedDeliverables: scDeliverables,
              });
              await invalidate();
              notify({ type: 'success', title: 'Audit Scope Saved', message: selectedAssign?.code });
            } catch (err) {
              notify({ type: 'error', title: 'Failed to Save Scope', message: (err as Error).message });
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Audit Objectives *</label>
              <textarea required rows={3} value={scObjectives} onChange={(e) => setScObjectives(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Records & Systems Under Review *</label>
              <textarea required rows={3} value={scRecords} onChange={(e) => setScRecords(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Criteria *</label>
              <textarea required rows={2} value={scCriteria} onChange={(e) => setScCriteria(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Evaluation Methods *</label>
              <textarea required rows={2} value={scMethods} onChange={(e) => setScMethods(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Applicable Institutional Policies & Requirements *</label>
              <textarea required rows={2} value={scPolicies} onChange={(e) => setScPolicies(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Expected Audit Deliverables *</label>
              <textarea required rows={2} value={scDeliverables} onChange={(e) => setScDeliverables(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Reporting Period Covered</label>
              <input value={scPeriodLabel} onChange={(e) => setScPeriodLabel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Scope Limitations & Exclusions</label>
              <input value={scLimitations} onChange={(e) => setScLimitations(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
          </div>

          <div>
            <label className="mb-2 block font-semibold">Organizational Units Covered ({scCoverage.length} selected)</label>
            <div className="grid max-h-40 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {store.orgUnits.map((u) => {
                const checked = scCoverage.includes(u.id);
                return (
                  <label key={u.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setScCoverage((prev) =>
                          e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                        );
                      }}
                    />
                    <span>{u.code}: {u.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
              <CalendarCheck className="h-4 w-4" /> {busy ? 'Saving...' : 'Save Audit Scope'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
