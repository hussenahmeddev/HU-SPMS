import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, Flag, Layers, PackageCheck, Plus, Send } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type {
  ProjectActivity,
  ProjectDeliverable,
  ProjectMilestone,
  ProjectWorkPackage,
} from '@/types/domain';
import { useDonorScope } from './DonorShared';

type ActivitiesMode = 'activities' | 'work-packages' | 'milestones' | 'deliverables';

export const DonorActivitiesWorkspace: React.FC<{ mode?: ActivitiesMode }> = ({
  mode = 'activities',
}) => {
  const { user, canCreate, canUpdate, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [projectFilter, setProjectFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editActivity, setEditActivity] = useState<ProjectActivity | null>(null);
  const [milestoneTarget, setMilestoneTarget] = useState<ProjectMilestone | null>(null);
  const [deliverableTarget, setDeliverableTarget] = useState<ProjectDeliverable | null>(null);
  const [saving, setSaving] = useState(false);

  // Activity form
  const [aProjectId, setAProjectId] = useState('');
  const [aWpId, setAWpId] = useState('');
  const [aTitle, setATitle] = useState('');
  const [aPerson, setAPerson] = useState('');
  const [aStart, setAStart] = useState('2026-12-01');
  const [aDue, setADue] = useState('2027-01-31');
  const [aStatus, setAStatus] = useState<ProjectActivity['status']>('in_progress');
  const [aProgress, setAProgress] = useState('50');
  const [aChallenges, setAChallenges] = useState('');
  const [aCorrective, setACorrective] = useState('');
  const [aCompletionNotes, setACompletionNotes] = useState('');
  const [aEvidenceId, setAEvidenceId] = useState('');

  // Work Package form
  const [wpCode, setWpCode] = useState('');
  const [wpTitle, setWpTitle] = useState('');
  const [wpObj, setWpObj] = useState('');
  const [wpOutput, setWpOutput] = useState('');

  // Milestone form
  const [mTitle, setMTitle] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [mEvidenceId, setMEvidenceId] = useState('');
  const [mStatus, setMStatus] = useState<ProjectMilestone['status']>('achieved');

  // Deliverable form
  const [dTitle, setDTitle] = useState('');
  const [dDesc, setDDesc] = useState('');
  const [dDocId, setDDocId] = useState('');

  useEffect(() => {
    if (scope?.projects.length && !scope.projects.some((p) => p.id === aProjectId)) {
      setAProjectId(scope.projects[0].id);
    }
    if (user?.fullName && !aPerson) setAPerson(user.fullName);
  }, [scope?.projects, aProjectId, user?.fullName, aPerson]);

  if (error) return <ErrorState message="Failed to load project activities." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const projectName = (pid: string) => {
    const p = scope.projects.find((x) => x.id === pid);
    return p ? `${p.code} — ${p.title}` : pid;
  };

  const activities = scope.activities.filter(
    (a) => projectFilter === 'all' || a.projectId === projectFilter
  );
  const workPackages = scope.workPackages.filter(
    (w) => projectFilter === 'all' || w.projectId === projectFilter
  );
  const milestones = scope.milestones.filter(
    (m) => projectFilter === 'all' || m.projectId === projectFilter
  );
  const deliverables = scope.deliverables.filter(
    (d) => projectFilter === 'all' || d.projectId === projectFilter
  );

  const activityCols: TableColumn<ProjectActivity>[] = [
    {
      key: 'title',
      header: 'Activity & Project',
      accessor: (r) => `${r.title} ${projectName(r.projectId)}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{projectName(r.projectId)} · {r.responsiblePerson}</p>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Schedule',
      accessor: (r) => r.dueDate,
      render: (r) => <span className="text-xs">{r.startDate} → {r.dueDate}</span>,
    },
    {
      key: 'progress',
      header: 'Progress',
      accessor: (r) => r.progressPercent,
      render: (r) => (
        <div className="min-w-28 space-y-1 text-xs">
          <span className="font-semibold text-[#12324D]">{r.progressPercent}%</span>
          <div className="h-1.5 w-full rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-[#1166A5]" style={{ width: `${Math.min(100, r.progressPercent)}%` }} />
          </div>
        </div>
      ),
    },
    {
      key: 'evidence',
      header: 'Evidence',
      accessor: (r) => r.evidenceIds?.length || 0,
      render: (r) => (
        <span className="text-xs font-semibold text-[#64748B]">
          {r.evidenceIds?.length ? `${r.evidenceIds.length} attached` : 'None'}
        </span>
      ),
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canUpdate('donor_projects') ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditActivity(r);
              setAStatus(r.status);
              setAProgress(String(r.progressPercent));
              setAChallenges(r.challenges || '');
              setACorrective(r.correctiveActions || '');
              setACompletionNotes(r.completionNotes || '');
              setAEvidenceId(r.evidenceIds?.[0] || '');
            }}
            className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
          >
            Update Progress
          </button>
        ) : null,
    },
  ];

  const wpCols: TableColumn<ProjectWorkPackage>[] = [
    { key: 'code', header: 'WP Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Work Package & Objectives',
      accessor: (r) => `${r.title} ${r.objectives}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{projectName(r.projectId)} · {r.objectives}</p>
        </div>
      ),
    },
    { key: 'output', header: 'Linked Output', accessor: (r) => r.outputLink || '—' },
    { key: 'lead', header: 'Responsible', accessor: (r) => r.responsiblePerson },
    {
      key: 'progress',
      header: 'Completion',
      accessor: (r) => r.progressPercent,
      render: (r) => <span className="font-bold text-[#16A36A]">{r.progressPercent}%</span>,
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  const milestoneCols: TableColumn<ProjectMilestone>[] = [
    {
      key: 'title',
      header: 'Milestone & Project',
      accessor: (r) => `${r.title} ${projectName(r.projectId)}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{projectName(r.projectId)} · {r.responsiblePerson}</p>
        </div>
      ),
    },
    { key: 'dueDate', header: 'Due Date', accessor: (r) => r.dueDate },
    { key: 'achievedAt', header: 'Achieved Date', accessor: (r) => r.achievedAt || '—' },
    { key: 'notes', header: 'Achievement Notes', accessor: (r) => r.achievementNotes || r.description || '—' },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canUpdate('donor_projects') ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMilestoneTarget(r);
              setMStatus(r.status === 'achieved' ? 'achieved' : 'achieved');
              setMNotes(r.achievementNotes || '');
              setMEvidenceId(r.evidenceId || '');
            }}
            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
          >
            Update Milestone
          </button>
        ) : null,
    },
  ];

  const deliverableCols: TableColumn<ProjectDeliverable>[] = [
    {
      key: 'title',
      header: 'Deliverable & Description',
      accessor: (r) => `${r.title} ${r.description}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{projectName(r.projectId)} · {r.description}</p>
        </div>
      ),
    },
    { key: 'dueDate', header: 'Due Date', accessor: (r) => r.dueDate },
    { key: 'submittedAt', header: 'Submitted', accessor: (r) => r.submittedAt || 'Pending' },
    {
      key: 'status',
      header: 'Verification Status',
      accessor: (r) => r.submissionStatus,
      render: (r) => (
        <div className="space-y-1">
          <StatusBadge status={r.submissionStatus} />
          {r.reviewerComment && <p className="max-w-52 text-[10px] text-[#64748B]">{r.reviewerComment}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {canUpdate('donor_projects') && ['pending', 'returned'].includes(r.submissionStatus) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeliverableTarget(r);
                setDDocId(r.documentId || scope.documents[0]?.id || '');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
            >
              <Send className="h-3 w-3" /> Submit Deliverable
            </button>
          )}
          {canReview('donor_projects') && r.submissionStatus === 'submitted' && (
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                await spmsService.verifyProjectDeliverable(r.id, 'VERIFIED', 'Verified deliverable document');
                await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                notify({ type: 'success', title: 'Deliverable Verified' });
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
            >
              <CheckCircle2 className="h-3 w-3" /> Verify
            </button>
          )}
        </div>
      ),
    },
  ];

  const titles: Record<ActivitiesMode, { heading: string; sub: string; btn: string }> = {
    activities: {
      heading: 'Project Activities & Corrective Actions',
      sub: 'Track project implementation activities, staff assignments, challenges, and evidence-backed completion.',
      btn: 'Add Activity',
    },
    'work-packages': {
      heading: 'Project Work Packages',
      sub: 'Organize project activities into structured work packages aligned with expected outputs.',
      btn: 'Create Work Package',
    },
    milestones: {
      heading: 'Project Milestones & Schedule Tracking',
      sub: 'Define key milestone dates, responsible owners, and verified achievement records.',
      btn: 'Add Milestone',
    },
    deliverables: {
      heading: 'Project Deliverables & Verification',
      sub: 'Register project deliverables, attach submitted documents, and track reviewer verification history.',
      btn: 'Register Deliverable',
    },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode].heading}</h2>
          <p className="text-xs text-[#64748B]">{titles[mode].sub}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="all">All Assigned Projects</option>
            {scope.projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
            ))}
          </select>
          {canCreate('donor_projects') && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> {titles[mode].btn}
            </button>
          )}
        </div>
      </div>

      {mode === 'activities' && (
        <DataTable data={activities} columns={activityCols} rowKey={(r) => r.id} exportFilename="hu-donor-activities" canExportData={canExport('donor_projects')} />
      )}
      {mode === 'work-packages' && (
        <DataTable data={workPackages} columns={wpCols} rowKey={(r) => r.id} exportFilename="hu-donor-work-packages" canExportData={canExport('donor_projects')} />
      )}
      {mode === 'milestones' && (
        <DataTable data={milestones} columns={milestoneCols} rowKey={(r) => r.id} exportFilename="hu-donor-milestones" canExportData={canExport('donor_projects')} />
      )}
      {mode === 'deliverables' && (
        <DataTable data={deliverables} columns={deliverableCols} rowKey={(r) => r.id} exportFilename="hu-donor-deliverables" canExportData={canExport('donor_projects')} />
      )}

      {/* Create Modal (adapts to active submenu mode) */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={titles[mode].btn} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              const proj = scope.projects.find((p) => p.id === aProjectId);
              if (!proj) throw new Error('Select a project first.');
              if (mode === 'activities') {
                await spmsService.createProjectActivity({
                  projectId: proj.id,
                  workPackageId: aWpId || undefined,
                  orgUnitId: proj.orgUnitId,
                  responsiblePerson: aPerson.trim() || user?.fullName || 'Coordinator',
                  title: aTitle.trim(),
                  startDate: aStart,
                  dueDate: aDue,
                  status: aStatus,
                  progressPercent: Number(aProgress || 0),
                  challenges: aChallenges.trim() || undefined,
                  correctiveActions: aCorrective.trim() || undefined,
                  evidenceIds: aEvidenceId ? [aEvidenceId] : undefined,
                  completionNotes: aCompletionNotes.trim() || undefined,
                });
              } else if (mode === 'work-packages') {
                await spmsService.createWorkPackage({
                  projectId: proj.id,
                  code: wpCode.trim(),
                  title: wpTitle.trim(),
                  objectives: wpObj.trim(),
                  outputLink: wpOutput.trim() || undefined,
                  responsiblePerson: aPerson.trim() || user?.fullName || 'Coordinator',
                  orgUnitId: proj.orgUnitId,
                  startDate: aStart,
                  endDate: aDue,
                });
              } else if (mode === 'milestones') {
                await spmsService.createProjectMilestone({
                  projectId: proj.id,
                  workPackageId: aWpId || undefined,
                  title: mTitle.trim(),
                  dueDate: aDue,
                  responsiblePerson: aPerson.trim() || user?.fullName || 'Coordinator',
                });
              } else {
                await spmsService.createProjectDeliverable({
                  projectId: proj.id,
                  workPackageId: aWpId || undefined,
                  title: dTitle.trim(),
                  description: dDesc.trim(),
                  dueDate: aDue,
                  documentId: dDocId || undefined,
                });
              }
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Saved Successfully' });
              setModalOpen(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Validation Error',
                message: err instanceof Error ? err.message : 'Unable to save record.',
              });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={aProjectId} onChange={(e) => setAProjectId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
              ))}
            </select>
          </div>

          {mode === 'activities' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">Activity Title *</label>
                <input required value={aTitle} onChange={(e) => setATitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Work Package</label>
                  <select value={aWpId} onChange={(e) => setAWpId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <option value="">Optional...</option>
                    {scope.workPackages.filter((w) => w.projectId === aProjectId).map((w) => (
                      <option key={w.id} value={w.id}>{w.code}: {w.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Responsible Person *</label>
                  <input required value={aPerson} onChange={(e) => setAPerson(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Start Date *</label>
                  <input type="date" required value={aStart} onChange={(e) => setAStart(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Due Date *</label>
                  <input type="date" required value={aDue} onChange={(e) => setADue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
            </>
          )}

          {mode === 'work-packages' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Code *</label>
                  <input required value={wpCode} onChange={(e) => setWpCode(e.target.value)} placeholder="WP-1.3" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Responsible Person *</label>
                  <input required value={aPerson} onChange={(e) => setAPerson(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Title *</label>
                <input required value={wpTitle} onChange={(e) => setWpTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Objectives *</label>
                <textarea required rows={2} value={wpObj} onChange={(e) => setWpObj(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Linked Output / Objective</label>
                <input value={wpOutput} onChange={(e) => setWpOutput(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Start Date *</label>
                  <input type="date" required value={aStart} onChange={(e) => setAStart(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">End Date *</label>
                  <input type="date" required value={aDue} onChange={(e) => setADue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
            </>
          )}

          {mode === 'milestones' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">Milestone Title *</label>
                <input required value={mTitle} onChange={(e) => setMTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Due Date *</label>
                  <input type="date" required value={aDue} onChange={(e) => setADue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Responsible Person *</label>
                  <input required value={aPerson} onChange={(e) => setAPerson(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </div>
            </>
          )}

          {mode === 'deliverables' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold">Deliverable Title *</label>
                <input required value={dTitle} onChange={(e) => setDTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Description *</label>
                <textarea required rows={2} value={dDesc} onChange={(e) => setDDesc(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Due Date *</label>
                  <input type="date" required value={aDue} onChange={(e) => setADue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Attach Document (Optional)</label>
                  <select value={dDocId} onChange={(e) => setDDocId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <option value="">Attach later...</option>
                    {scope.documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>{doc.title}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Activity Modal */}
      <Modal open={Boolean(editActivity)} onClose={() => setEditActivity(null)} title={`Update Activity — ${editActivity?.title}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editActivity) return;
            try {
              await spmsService.updateProjectActivity(editActivity.id, {
                status: aStatus,
                progressPercent: Number(aProgress || 0),
                challenges: aChallenges.trim() || undefined,
                correctiveActions: aCorrective.trim() || undefined,
                completionNotes: aCompletionNotes.trim() || undefined,
                evidenceIds: aEvidenceId ? [aEvidenceId] : undefined,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Activity Updated' });
              setEditActivity(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Completion Blocked',
                message: err instanceof Error ? err.message : 'Unable to update activity.',
              });
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select value={aStatus} onChange={(e) => setAStatus(e.target.value as ProjectActivity['status'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="delayed">Delayed</option>
                <option value="completed">Completed (Requires Evidence)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Progress (%)</label>
              <input type="number" min={0} max={100} value={aProgress} onChange={(e) => setAProgress(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Challenges</label>
            <input value={aChallenges} onChange={(e) => setAChallenges(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Corrective Actions</label>
            <input value={aCorrective} onChange={(e) => setACorrective(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Supporting Evidence (Required for Completion)</label>
            <select value={aEvidenceId} onChange={(e) => setAEvidenceId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="">Select evidence document...</option>
              {scope.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>{doc.title} ({doc.fileName})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Completion Notes (Required for Completion)</label>
            <textarea rows={2} value={aCompletionNotes} onChange={(e) => setACompletionNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditActivity(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Activity</button>
          </div>
        </form>
      </Modal>

      {/* Update Milestone Modal */}
      <Modal open={Boolean(milestoneTarget)} onClose={() => setMilestoneTarget(null)} title={`Update Milestone — ${milestoneTarget?.title}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!milestoneTarget) return;
            try {
              await spmsService.updateProjectMilestone(milestoneTarget.id, {
                status: mStatus,
                achievementNotes: mNotes.trim() || undefined,
                evidenceId: mEvidenceId || undefined,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Milestone Updated' });
              setMilestoneTarget(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Milestone Update Blocked',
                message: err instanceof Error ? err.message : 'Provide notes or evidence.',
              });
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Milestone Status</label>
            <select value={mStatus} onChange={(e) => setMStatus(e.target.value as ProjectMilestone['status'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="achieved">Achieved</option>
              <option value="delayed">Delayed</option>
              <option value="missed">Missed</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Supporting Evidence</label>
            <select value={mEvidenceId} onChange={(e) => setMEvidenceId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="">Select evidence...</option>
              {scope.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>{doc.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Achievement Notes</label>
            <textarea rows={2} value={mNotes} onChange={(e) => setMNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMilestoneTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white">Save Milestone</button>
          </div>
        </form>
      </Modal>

      {/* Submit Deliverable Modal */}
      <Modal open={Boolean(deliverableTarget)} onClose={() => setDeliverableTarget(null)} title={`Submit Deliverable — ${deliverableTarget?.title}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!deliverableTarget) return;
            try {
              await spmsService.submitProjectDeliverable(deliverableTarget.id, dDocId);
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Deliverable Submitted for Verification' });
              setDeliverableTarget(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Submission Failed',
                message: err instanceof Error ? err.message : 'Attach a deliverable document.',
              });
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Select Submitted Deliverable Document *</label>
            <select required value={dDocId} onChange={(e) => setDDocId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="">Choose document from repository...</option>
              {scope.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>{doc.title} ({doc.fileName})</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeliverableTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Submit Deliverable</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
