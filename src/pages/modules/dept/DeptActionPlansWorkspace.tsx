import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  History,
  Pencil,
  Plus,
  Send,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import { ACTOR_ROLES } from '@/constants/roles';
import type { ActionPlan, PlanActivity } from '@/types/domain';
import {
  average,
  effectiveActivityStatus,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  todayIso,
  useDeptScope,
} from './DeptShared';

type ActionMode = 'plans' | 'activities' | 'milestones' | 'completed' | 'overdue';

interface ActivityHistoryEntry {
  id: string;
  action: string;
  actorName: string;
  createdAt: string;
  summary: string;
}

const ACTIVITY_STATUS_OPTIONS: Array<{ value: PlanActivity['status']; label: string }> = [
  { value: 'pending', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'delayed', label: 'Delayed' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
];

const EMPTY_FORM = {
  actionPlanId: '',
  title: '',
  milestone: '',
  deliverable: '',
  targetValue: '',
  actualValue: '0',
  startDate: '',
  dueDate: '',
  status: 'pending' as PlanActivity['status'],
  progressPercent: 0,
  responsibleUserId: '',
  evidenceIds: [] as string[],
  challenges: '',
  correctiveActions: '',
  completionNotes: '',
};

export const DeptActionPlansWorkspace: React.FC<{ mode?: ActionMode }> = ({ mode = 'plans' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

  const [detailPlan, setDetailPlan] = useState<ActionPlan | null>(null);
  const [detailActivity, setDetailActivity] = useState<PlanActivity | null>(null);
  const [history, setHistory] = useState<ActivityHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [feedbackTarget, setFeedbackTarget] = useState<PlanActivity | null>(null);
  const [feedbackType, setFeedbackType] = useState<'progress_update' | 'corrective_action'>('progress_update');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackSaving, setFeedbackSaving] = useState(false);

  const plans = scope?.plans || [];
  const activities = scope?.activities || [];
  const evidenceDocs = scope?.evidence || [];
  const assignableStaff = (scope?.users || []).filter((account) => account.status !== 'suspended');

  const stats = useMemo(() => {
    const overdue = activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
    const completed = activities.filter((a) => a.status === 'completed');
    const inProgress = activities.filter((a) => a.status === 'in_progress');
    const planCompletion = average(plans.map((p) => Number(p.completionPercent || 0)));
    return { overdue, completed, inProgress, planCompletion };
  }, [activities, plans]);

  useEffect(() => {
    if (!detailActivity) {
      setHistory([]);
      setHistoryError('');
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError('');
    spmsService
      .getActivityHistory(detailActivity.id)
      .then((entries) => {
        if (!cancelled) setHistory(entries || []);
      })
      .catch((err) => {
        if (!cancelled) setHistoryError(err instanceof Error ? err.message : 'Unable to load activity history.');
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailActivity]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load action plans and activities." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return <ScopeEmpty message="Your account is not linked to a department, so action plans cannot be shown." />;
  }

  const planTitle = (id: string) => plans.find((p) => p.id === id)?.title || '—';
  const objectiveCode = (id: string) => {
    const objective = store.objectives.find((o) => o.id === id);
    return objective ? `${objective.code} · ${objective.title}` : '—';
  };
  const staffName = (id?: string) => {
    if (!id) return '';
    const account = scope.users.find((u) => u.id === id);
    return account ? account.fullName : '';
  };
  const activityEvidence = (activity: PlanActivity) =>
    evidenceDocs.filter(
      (doc) => doc.activityId === activity.id || (activity.evidenceIds || []).includes(doc.id)
    );
  const selectableEvidence = evidenceDocs.filter((doc) => doc.verificationStatus !== 'rejected' && !doc.reportId);

  const linkedActivities = (planId: string) => activities.filter((a) => a.actionPlanId === planId);

  const setField = <K extends keyof typeof EMPTY_FORM>(key: K, value: (typeof EMPTY_FORM)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = (planId?: string) => {
    const chosenPlan = planId || (detailPlan?.id ?? plans[0]?.id ?? '');
    const plan = plans.find((p) => p.id === chosenPlan);
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      actionPlanId: chosenPlan,
      startDate: plan?.startDate || todayIso(),
      dueDate: plan?.endDate || '',
      evidenceIds: [],
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (activity: PlanActivity) => {
    setEditingId(activity.id);
    setForm({
      actionPlanId: activity.actionPlanId,
      title: activity.title,
      milestone: activity.milestone || '',
      deliverable: activity.deliverable || '',
      targetValue: activity.targetValue || '',
      actualValue: activity.actualValue || '0',
      startDate: activity.startDate?.slice(0, 10) || '',
      dueDate: activity.dueDate?.slice(0, 10) || '',
      status: activity.status,
      progressPercent: Number(activity.progressPercent || 0),
      responsibleUserId: activity.responsibleUserId || '',
      evidenceIds: [...(activity.evidenceIds || [])],
      challenges: activity.challenges || '',
      correctiveActions: activity.correctiveActions || '',
      completionNotes: activity.completionNotes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const toggleEvidence = (evidenceId: string) => {
    setForm((prev) => ({
      ...prev,
      evidenceIds: prev.evidenceIds.includes(evidenceId)
        ? prev.evidenceIds.filter((id) => id !== evidenceId)
        : [...prev.evidenceIds, evidenceId],
    }));
  };

  const validateForm = (): string => {
    if (!form.actionPlanId) return 'Select the action plan this activity belongs to.';
    if (!plans.some((p) => p.id === form.actionPlanId)) return 'Select an action plan assigned to your department.';
    if (form.title.trim().length < 3) return 'Activity title must be at least 3 characters.';
    if (!form.milestone.trim()) return 'Milestone is required.';
    if (!form.deliverable.trim()) return 'Deliverable is required.';
    if (!form.targetValue.trim()) return 'Planned target value is required.';
    if (!form.dueDate) return 'Due date is required.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.dueDate) || Number.isNaN(new Date(`${form.dueDate}T00:00:00Z`).getTime())) {
      return 'Due date must be a valid date (YYYY-MM-DD).';
    }
    if (form.startDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate) || Number.isNaN(new Date(`${form.startDate}T00:00:00Z`).getTime())) {
        return 'Start date must be a valid date (YYYY-MM-DD).';
      }
      if (form.startDate > form.dueDate) return 'Start date cannot be after the due date.';
    }
    if (!Number.isFinite(Number(form.progressPercent)) || Number(form.progressPercent) < 0 || Number(form.progressPercent) > 100) {
      return 'Progress must be between 0 and 100 percent.';
    }
    if (form.status === 'completed') {
      if (form.completionNotes.trim().length < 5) {
        return 'Completion notes (at least 5 characters) are required before marking an activity as completed.';
      }
      if (form.evidenceIds.length === 0) {
        return 'Link at least one supporting evidence document before marking an activity as completed.';
      }
      const actual = form.actualValue.trim();
      if (!actual || actual === '0') {
        return 'Enter the actual achievement value before marking an activity as completed.';
      }
    }
    for (const evidenceId of form.evidenceIds) {
      const doc = evidenceDocs.find((d) => d.id === evidenceId);
      if (!doc) return 'One of the selected evidence documents no longer exists.';
      if (doc.orgUnitId !== scope.unitId) return 'Evidence documents must belong to your own department.';
      if (doc.verificationStatus === 'rejected') return `Evidence "${doc.title}" was rejected and cannot be linked.`;
    }
    if (form.responsibleUserId) {
      const account = scope.users.find((u) => u.id === form.responsibleUserId);
      if (!account) return 'Responsible staff member must belong to your department.';
      if (account.status === 'suspended') return 'A suspended account cannot be assigned as responsible staff.';
    }
    return '';
  };

  const submitForm = async () => {
    if (saving) return;
    const validation = validateForm();
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const responsible = form.responsibleUserId
        ? scope.users.find((u) => u.id === form.responsibleUserId)
        : undefined;
      const extra = {
        title: form.title.trim(),
        milestone: form.milestone.trim(),
        deliverable: form.deliverable.trim(),
        targetValue: form.targetValue.trim(),
        startDate: form.startDate || undefined,
        dueDate: form.dueDate,
        responsibleUserId: form.responsibleUserId || undefined,
        ownerName: responsible?.fullName,
        progressPercent: Number(form.progressPercent),
        evidenceIds: form.evidenceIds,
        challenges: form.challenges.trim(),
        correctiveActions: form.correctiveActions.trim(),
        completionNotes: form.completionNotes.trim(),
      };
      if (editingId) {
        await spmsService.updateActivityStatus(editingId, form.status, form.actualValue.trim(), extra);
        notify({
          type: 'success',
          title: 'Activity Updated',
          message: `"${form.title.trim()}" saved with status ${statusLabel(form.status)}.`,
        });
      } else {
        const plan = plans.find((p) => p.id === form.actionPlanId)!;
        await spmsService.createActivity({
          actionPlanId: form.actionPlanId,
          orgUnitId: scope.unitId,
          orgUnitName: scope.root!.name,
          title: form.title.trim(),
          milestone: form.milestone.trim(),
          deliverable: form.deliverable.trim(),
          targetValue: form.targetValue.trim(),
          actualValue: form.actualValue.trim() || '0',
          startDate: form.startDate || plan.startDate,
          dueDate: form.dueDate,
          status: form.status,
          ownerName: responsible?.fullName || '',
          responsibleUserId: form.responsibleUserId || undefined,
          progressPercent: Number(form.progressPercent),
          evidenceIds: form.evidenceIds.length ? form.evidenceIds : undefined,
          challenges: form.challenges.trim() || undefined,
          correctiveActions: form.correctiveActions.trim() || undefined,
          completionNotes: form.completionNotes.trim() || undefined,
        });
        notify({
          type: 'success',
          title: 'Activity Created',
          message: `"${form.title.trim()}" was added under ${plan.title}.`,
        });
      }
      setFormOpen(false);
      setEditingId(null);
      refetch();
      if (detailActivity) {
        const refreshed = (await spmsService.getActivityHistory(detailActivity.id).catch(() => null)) as ActivityHistoryEntry[] | null;
        if (refreshed) setHistory(refreshed);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save the activity.';
      setFormError(message);
      notify({ type: 'error', title: 'Save Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const quickStatusUpdate = async (activity: PlanActivity, status: PlanActivity['status']) => {
    if (saving) return;
    if (status === 'completed') {
      openEdit({ ...activity, status: 'completed', progressPercent: 100 });
      return;
    }
    setSaving(true);
    try {
      await spmsService.updateActivityStatus(activity.id, status, activity.actualValue, {
        progressPercent: status === 'cancelled' ? activity.progressPercent : activity.progressPercent,
      });
      notify({
        type: 'success',
        title: 'Activity Status Updated',
        message: `"${activity.title}" is now ${statusLabel(status)}.`,
      });
      refetch();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update activity status.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openFeedback = (activity: PlanActivity, type: 'progress_update' | 'corrective_action') => {
    setFeedbackTarget(activity);
    setFeedbackType(type);
    setFeedbackComment(activity.managerComment || '');
    setFeedbackError('');
  };

  const submitFeedback = async () => {
    if (!feedbackTarget || feedbackSaving) return;
    if (feedbackComment.trim().length < 5) {
      setFeedbackError('Feedback comment must be at least 5 characters.');
      return;
    }
    setFeedbackSaving(true);
    setFeedbackError('');
    try {
      await spmsService.sendActivityFeedback(feedbackTarget.id, feedbackType, feedbackComment.trim());
      notify({
        type: 'success',
        title: feedbackType === 'corrective_action' ? 'Corrective Action Recorded' : 'Progress Update Note Recorded',
        message: `Follow-up recorded for "${feedbackTarget.title}".`,
      });
      setFeedbackTarget(null);
      refetch();
      if (detailActivity?.id === feedbackTarget.id) setDetailActivity(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save feedback.';
      setFeedbackError(message);
      notify({ type: 'error', title: 'Action Failed', message });
    } finally {
      setFeedbackSaving(false);
    }
  };

  const planFilters: TableFilterConfig<ActionPlan>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(plans.map((p) => p.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (p, v) => p.status === v,
    },
    {
      key: 'period',
      label: 'Period Type',
      options: Array.from(new Set(plans.map((p) => p.periodType))).map((p) => ({ value: p, label: statusLabel(p) })),
      predicate: (p, v) => p.periodType === v,
    },
  ];

  const planColumns: TableColumn<ActionPlan>[] = [
    {
      key: 'title',
      header: 'Action Plan',
      accessor: (p) => `${p.title} ${p.reportingPeriod}`,
      render: (p) => (
        <div>
          <p className="font-bold text-[#12324D]">{p.title}</p>
          <p className="text-[11px] text-[#64748B]">{p.reportingPeriod}</p>
        </div>
      ),
    },
    {
      key: 'objective',
      header: 'Strategic Objective',
      accessor: (p) => objectiveCode(p.objectiveId),
      render: (p) => <span className="text-[11px] text-[#12324D]">{objectiveCode(p.objectiveId)}</span>,
    },
    {
      key: 'period',
      header: 'Planned Period',
      accessor: (p) => `${p.startDate} ${p.endDate}`,
      render: (p) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{statusLabel(p.periodType)}</p>
          <p className="text-[#64748B]">{formatDate(p.startDate)} → {formatDate(p.endDate)}</p>
        </div>
      ),
    },
    {
      key: 'activities',
      header: 'Activities',
      accessor: (p) => linkedActivities(p.id).length,
      align: 'right',
      render: (p) => (
        <span className="text-[11px] font-semibold text-[#12324D]">
          {linkedActivities(p.id).length} ({linkedActivities(p.id).filter((a) => a.status === 'completed').length} completed)
        </span>
      ),
    },
    {
      key: 'budget',
      header: 'Budget (ETB)',
      accessor: (p) => p.budgetAllocatedEtb,
      align: 'right',
      render: (p) => <span className="text-[11px] font-semibold text-[#12324D]">{Number(p.budgetAllocatedEtb || 0).toLocaleString()}</span>,
    },
    {
      key: 'completion',
      header: 'Completion',
      accessor: (p) => p.completionPercent,
      render: (p) => <ProgressBar value={Number(p.completionPercent || 0)} />,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (p) => p.status,
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (p) => p.id,
      render: (p) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailPlan(p)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() => openCreate(p.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <Plus className="h-3 w-3" /> Activity
          </button>
        </div>
      ),
    },
  ];

  const activityFilters: TableFilterConfig<PlanActivity>[] = [
    {
      key: 'status',
      label: 'Status',
      options: ['pending', 'in_progress', 'completed', 'delayed', 'overdue', 'cancelled'].map((s) => ({
        value: s,
        label: statusLabel(s),
      })),
      predicate: (a, v) => effectiveActivityStatus(a) === v,
    },
    {
      key: 'plan',
      label: 'Action Plan',
      options: plans.map((p) => ({ value: p.id, label: p.title.slice(0, 40) })),
      predicate: (a, v) => a.actionPlanId === v,
    },
    {
      key: 'owner',
      label: 'Responsible Staff',
      options: Array.from(new Set(activities.map((a) => a.ownerName).filter(Boolean))).map((name) => ({
        value: name,
        label: name,
      })),
      predicate: (a, v) => a.ownerName === v,
    },
  ];

  const activityColumns: TableColumn<PlanActivity>[] = [
    {
      key: 'activity',
      header: 'Department Activity',
      accessor: (a) => `${a.title} ${planTitle(a.actionPlanId)} ${a.ownerName}`,
      render: (a) => (
        <div>
          <p className="font-bold text-[#12324D]">{a.title}</p>
          <p className="text-[11px] text-[#64748B]">{planTitle(a.actionPlanId)}</p>
        </div>
      ),
    },
    {
      key: 'responsibility',
      header: 'Responsible / Deliverable',
      accessor: (a) => `${a.ownerName} ${staffName(a.responsibleUserId)} ${a.deliverable}`,
      render: (a) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{staffName(a.responsibleUserId) || a.ownerName || 'Unassigned'}</p>
          <p className="text-[#64748B]">{a.deliverable}</p>
        </div>
      ),
    },
    {
      key: 'milestone',
      header: 'Milestone / Dates',
      accessor: (a) => `${a.milestone} ${a.startDate || ''} ${a.dueDate}`,
      render: (a) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{a.milestone || '—'}</p>
          <p className={effectiveActivityStatus(a) === 'overdue' ? 'font-semibold text-[#DC4652]' : 'text-[#64748B]'}>
            {a.startDate ? `${formatDate(a.startDate)} → ` : 'Due '}
            {formatDate(a.dueDate)}
          </p>
        </div>
      ),
    },
    {
      key: 'plannedActual',
      header: 'Planned vs Actual',
      accessor: (a) => `${a.targetValue} ${a.actualValue}`,
      render: (a) => (
        <div className="text-[11px]">
          <p className="text-[#64748B]">Target: <strong className="text-[#12324D]">{a.targetValue || '—'}</strong></p>
          <p className="text-[#64748B]">Actual: <strong className="text-[#12324D]">{a.actualValue || '0'}</strong></p>
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      accessor: (a) => Number(a.progressPercent || 0),
      render: (a) => <ProgressBar value={Number(a.progressPercent || (a.status === 'completed' ? 100 : 0))} />,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (a) => effectiveActivityStatus(a),
      render: (a) => <StatusBadge status={effectiveActivityStatus(a)} />,
    },
    {
      key: 'evidence',
      header: 'Evidence',
      accessor: (a) => activityEvidence(a).length,
      align: 'right',
      render: (a) => <span className="text-[11px] font-semibold text-[#12324D]">{activityEvidence(a).length} file(s)</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (a) => a.id,
      render: (a) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailActivity(a)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() => openEdit(a)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <Pencil className="h-3 w-3" /> Edit
          </button>
          {a.status !== 'completed' && (
            <button
              type="button"
              onClick={() => openEdit({ ...a, status: 'completed', progressPercent: 100 })}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-3 w-3" /> Complete
            </button>
          )}
        </div>
      ),
    },
  ];

  const planChartData = plans.map((p) => ({
    name: p.title.replace(' Plan', '').slice(0, 16),
    completion: Number(p.completionPercent || 0),
    target: 100,
  }));

  const overdueActivities = stats.overdue;
  const completedActivities = stats.completed;
  const upcomingMilestones = [...activities]
    .filter((a) => a.status !== 'completed' && a.status !== 'cancelled')
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));

  const tableForMode = () => {
    if (mode === 'completed') {
      return (
        <DataTable
          data={completedActivities}
          columns={activityColumns.filter((c) => c.key !== 'actions')}
          rowKey={(a) => a.id}
          filters={activityFilters}
          searchPlaceholder="Search completed activities by title, plan, owner or milestone..."
          exportFilename="department-completed-activities"
          onRowClick={(a) => setDetailActivity(a)}
          emptyTitle="No completed activities"
          emptyDescription="Activities appear here once they are marked completed with notes, actual value and evidence."
        />
      );
    }
    if (mode === 'overdue') {
      return (
        <DataTable
          data={overdueActivities}
          columns={activityColumns}
          rowKey={(a) => a.id}
          filters={activityFilters}
          searchPlaceholder="Search overdue activities by title, plan, owner or milestone..."
          exportFilename="department-overdue-activities"
          onRowClick={(a) => setDetailActivity(a)}
          emptyTitle="No overdue activities"
          emptyDescription="All open departmental activities are within their due dates."
        />
      );
    }
    return (
      <DataTable
        data={activities}
        columns={activityColumns}
        rowKey={(a) => a.id}
        filters={activityFilters}
        searchPlaceholder="Search activities by title, plan, owner, milestone or deliverable..."
        exportFilename="department-activities"
        onRowClick={(a) => setDetailActivity(a)}
        emptyTitle="No activities yet"
        emptyDescription="Create the first departmental activity under an assigned action plan."
        toolbarExtra={
          <button
            type="button"
            onClick={() => openCreate()}
            disabled={plans.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> New Activity
          </button>
        }
      />
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'plans' && 'Action Plans & Activities — Assigned Plans'}
            {mode === 'activities' && 'Action Plans & Activities — My Activities'}
            {mode === 'milestones' && 'Action Plans & Activities — Milestones'}
            {mode === 'completed' && 'Action Plans & Activities — Completed Activities'}
            {mode === 'overdue' && 'Action Plans & Activities — Overdue Activities'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {scope.root.name} action plans, departmental activities, responsible staff, milestones, evidence and history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          disabled={plans.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white shadow-card hover:bg-[#07518C] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> New Activity
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Action Plans" value={plans.length} hint={`${stats.planCompletion.toFixed(1)}% average completion`} tone="blue" />
        <MetricTile label="Total Activities" value={activities.length} hint={`${stats.inProgress.length} in progress`} tone="purple" />
        <MetricTile label="Completed Activities" value={stats.completed.length} tone="emerald" />
        <MetricTile label="Overdue Activities" value={stats.overdue.length} hint="Past due and incomplete" tone={stats.overdue.length ? 'rose' : 'emerald'} />
      </div>

      {mode === 'plans' && (
        <InfoNote>
          Action plans are assigned to your department by the SPDO. You can create and update departmental activities
          under these plans; plan targets, budgets and ownership remain centrally controlled.
        </InfoNote>
      )}

      {plans.length === 0 && activities.length === 0 ? (
        <EmptyState
          title="No action plans assigned"
          description="No action plans or activities are currently assigned to your department. Contact the SPDO for plan assignment."
        />
      ) : mode === 'plans' ? (
        <DataTable
          data={plans}
          columns={planColumns}
          rowKey={(p) => p.id}
          filters={planFilters}
          searchPlaceholder="Search action plans by title, objective, period or status..."
          exportFilename="department-action-plans"
          onRowClick={(p) => setDetailPlan(p)}
        />
      ) : mode === 'activities' ? (
        <div className="space-y-4">
          {stats.overdue.length > 0 && (
            <InfoNote tone="warning">
              {stats.overdue.length} activity(ies) are past their due date. Update progress, record challenges and
              corrective measures, or complete the activity with evidence.
            </InfoNote>
          )}
          {tableForMode()}
        </div>
      ) : mode === 'milestones' ? (
        <div className="space-y-4">
          <InfoNote>
            Milestones are tracked against departmental activities. Overdue activities are flagged automatically from
            their due dates. Completion requires completion notes, an actual value and eligible supporting evidence.
          </InfoNote>
          {upcomingMilestones.length === 0 ? (
            <EmptyState title="No upcoming milestones" description="All departmental activities are completed or cancelled." />
          ) : (
            <div className="space-y-3">
              {upcomingMilestones.map((activity) => {
                const eff = effectiveActivityStatus(activity);
                const overdue = eff === 'overdue';
                return (
                  <div key={activity.id} className={`rounded-2xl border bg-white p-4 shadow-card ${overdue ? 'border-rose-200' : 'border-slate-200'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#1166A5]">{planTitle(activity.actionPlanId)}</p>
                        <h4 className="text-sm font-bold text-[#12324D]">{activity.title}</h4>
                        <p className="text-[11px] text-[#64748B]">
                          Milestone: {activity.milestone || '—'} · Deliverable: {activity.deliverable || '—'} · Responsible: {staffName(activity.responsibleUserId) || activity.ownerName || 'Unassigned'}
                        </p>
                      </div>
                      <StatusBadge status={eff} />
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-4">
                      <div><span className="text-[#64748B]">Start: </span><strong className="text-[#12324D]">{formatDate(activity.startDate)}</strong></div>
                      <div><span className="text-[#64748B]">Due Date: </span><strong className={overdue ? 'text-[#DC4652]' : 'text-[#12324D]'}>{formatDate(activity.dueDate)}</strong></div>
                      <div><span className="text-[#64748B]">Planned Target: </span><strong className="text-[#12324D]">{activity.targetValue || '—'}</strong></div>
                      <div><span className="text-[#64748B]">Actual: </span><strong className="text-[#12324D]">{activity.actualValue || '0'}</strong></div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="min-w-[140px] flex-1"><ProgressBar value={Number(activity.progressPercent || (activity.status === 'completed' ? 100 : 0))} /></div>
                      <button type="button" onClick={() => setDetailActivity(activity)} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200">View</button>
                      <button type="button" onClick={() => openEdit(activity)} className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100">Update Progress</button>
                      <button type="button" onClick={() => openEdit({ ...activity, status: 'completed', progressPercent: 100 })} className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100">Complete</button>
                    </div>
                    {activity.managerComment && (
                      <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-[#12324D]">
                        <strong>{activity.feedbackType === 'corrective_action' ? 'Corrective action' : 'Review note'}:</strong> {activity.managerComment}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : mode === 'completed' ? (
        <div className="space-y-4">
          <InfoNote>
            Completed activities remain visible with their completion notes, actual value and supporting evidence for
            audit and reporting history. Re-open an activity only if corrective follow-up is required.
          </InfoNote>
          {tableForMode()}
        </div>
      ) : mode === 'overdue' ? (
        <div className="space-y-4">
          {overdueActivities.length === 0 ? (
            <InfoNote>
              <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-[#16A36A]" />
              No departmental activities are overdue. Use the activities table to monitor upcoming due dates.
            </InfoNote>
          ) : (
            <InfoNote tone="warning">
              These activities are past their due date. Update the status (Delayed, In Progress or Completed with
              evidence and completion notes), or record the challenges and corrective measures.
            </InfoNote>
          )}
          {tableForMode()}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard title="Action Plan Completion" subtitle="Planned vs actual completion by assigned plan" unit="%">
                <ComparisonBarChart
                  data={planChartData}
                  xKey="name"
                  bars={[
                    { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                    { key: 'target', name: 'Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
            </div>
            <div className="lg:col-span-5">
              <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <ClipboardList className="h-4 w-4 text-[#1166A5]" /> Activity Completion Summary
                </h3>
                <div className="mt-4 grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xl font-bold text-[#16A36A]">{stats.completed.length}</p><p className="text-[11px] text-[#64748B]">Completed</p></div>
                  <div className="rounded-xl bg-sky-50 p-3"><p className="text-xl font-bold text-[#1166A5]">{stats.inProgress.length}</p><p className="text-[11px] text-[#64748B]">In Progress</p></div>
                  <div className="rounded-xl bg-amber-50 p-3"><p className="text-xl font-bold text-amber-700">{activities.filter((a) => a.status === 'pending' || a.status === 'delayed').length}</p><p className="text-[11px] text-[#64748B]">Not Started / Delayed</p></div>
                  <div className="rounded-xl bg-rose-50 p-3"><p className="text-xl font-bold text-[#DC4652]">{stats.overdue.length}</p><p className="text-[11px] text-[#64748B]">Overdue</p></div>
                </div>
                {stats.overdue.length > 0 && (
                  <div className="mt-4 flex-1">
                    <p className="text-xs font-bold text-[#12324D]">Overdue Department Activities</p>
                    <ul className="mt-2 space-y-2">
                      {stats.overdue.slice(0, 4).map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50/50 p-2.5 text-[11px]">
                          <div>
                            <p className="font-semibold text-[#12324D]">{a.title}</p>
                            <p className="text-[#64748B]">due {formatDate(a.dueDate)}</p>
                          </div>
                          <button type="button" onClick={() => openEdit(a)} className="shrink-0 rounded-lg bg-[#DC4652] px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700">
                            Update
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <button type="button" onClick={() => navigate('/department/action-plans/activities')} className="mt-4 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
                  Open Activities Table <Send className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
          <DataTable
            data={[...activities].sort((a, b) => Number(a.progressPercent || 0) - Number(b.progressPercent || 0))}
            columns={[activityColumns[0], activityColumns[2], activityColumns[3], activityColumns[4], activityColumns[5], activityColumns[6]]}
            rowKey={(a) => `${a.id}-progress`}
            filters={activityFilters}
            searchPlaceholder="Search activity progress..."
            exportFilename="department-activity-progress"
            onRowClick={(a) => setDetailActivity(a)}
          />
        </div>
      )}

      {/* Plan Detail Modal */}
      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        title={detailPlan ? detailPlan.title : ''}
        subtitle={detailPlan ? `${statusLabel(detailPlan.periodType)} · ${detailPlan.reportingPeriod}` : undefined}
        size="lg"
      >
        {detailPlan && (() => {
          const planActivities = linkedActivities(detailPlan.id);
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={detailPlan.status} />
                <span className="text-xs font-semibold text-[#1166A5]">{detailPlan.completionPercent}% complete</span>
              </div>
              <ProgressBar value={Number(detailPlan.completionPercent || 0)} />
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-[#64748B]">Strategic Objective</p><p className="mt-1 font-semibold text-[#12324D]">{objectiveCode(detailPlan.objectiveId)}</p></div>
                <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-[#64748B]">Planned Period</p><p className="mt-1 font-semibold text-[#12324D]">{formatDate(detailPlan.startDate)} → {formatDate(detailPlan.endDate)}</p></div>
                <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-[#64748B]">Budget Allocated</p><p className="mt-1 font-semibold text-[#12324D]">{Number(detailPlan.budgetAllocatedEtb || 0).toLocaleString()} ETB</p></div>
                <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-[#64748B]">Activities</p><p className="mt-1 font-semibold text-[#12324D]">{planActivities.length} activity(ies)</p></div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#12324D]">Plan Activities</p>
                  <button type="button" onClick={() => { setDetailPlan(null); openCreate(detailPlan.id); }} className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-[#07518C]">
                    <Plus className="h-3 w-3" /> Add Activity
                  </button>
                </div>
                {planActivities.length === 0 ? (
                  <p className="mt-2 text-[11px] text-[#64748B]">No activities registered for this action plan.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {planActivities.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                        <div>
                          <p className="font-semibold text-[#12324D]">{a.title}</p>
                          <p className="text-[#64748B]">
                            {staffName(a.responsibleUserId) || a.ownerName || 'Unassigned'} · due {formatDate(a.dueDate)} · {statusLabel(effectiveActivityStatus(a))}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <ProgressBar value={Number(a.progressPercent || 0)} />
                          <button type="button" onClick={() => { setDetailPlan(null); setDetailActivity(a); }} className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-[#12324D] hover:bg-slate-200">View</button>
                          <button type="button" onClick={() => { setDetailPlan(null); openEdit(a); }} className="rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#1166A5]">Update</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => { setDetailPlan(null); navigate('/department/action-plans/activities'); }} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Open All Activities</button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Activity Detail Modal */}
      <Modal
        open={Boolean(detailActivity)}
        onClose={() => setDetailActivity(null)}
        title={detailActivity ? detailActivity.title : ''}
        subtitle={detailActivity ? `${planTitle(detailActivity.actionPlanId)} · ${statusLabel(effectiveActivityStatus(detailActivity))}` : undefined}
        size="lg"
      >
        {detailActivity && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={effectiveActivityStatus(detailActivity)} />
              <span className="text-xs font-semibold text-[#1166A5]">
                {detailActivity.progressPercent ?? (detailActivity.status === 'completed' ? 100 : 0)}% complete
              </span>
            </div>
            <ProgressBar value={Number(detailActivity.progressPercent || 0)} />
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Milestone: </span><strong>{detailActivity.milestone || '—'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Deliverable: </span><strong>{detailActivity.deliverable || '—'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Responsible Staff: </span><strong>{staffName(detailActivity.responsibleUserId) || detailActivity.ownerName || 'Unassigned'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Start Date: </span><strong>{formatDate(detailActivity.startDate)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Due Date: </span><strong>{formatDate(detailActivity.dueDate)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Planned Target: </span><strong>{detailActivity.targetValue || '—'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Actual Achievement: </span><strong>{detailActivity.actualValue || '0'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Completed At: </span><strong>{formatDate(detailActivity.completedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified By: </span><strong>{detailActivity.verifiedBy || 'Pending verification'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified At: </span><strong>{formatDate(detailActivity.verifiedAt)}</strong></p>
              </div>
            </div>
            {detailActivity.completionNotes && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <p className="text-xs font-bold text-[#12324D]">Completion Notes</p>
                <p className="mt-1 text-[11px] text-[#12324D]">{detailActivity.completionNotes}</p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Challenges Reported</p>
                <p className="mt-1 text-[11px] text-[#64748B]">{detailActivity.challenges || 'No challenges recorded.'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Corrective Measures</p>
                <p className="mt-1 text-[11px] text-[#64748B]">{detailActivity.correctiveActions || 'No corrective measures recorded.'}</p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Supporting Evidence ({activityEvidence(detailActivity).length})</p>
              {activityEvidence(detailActivity).length ? (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {activityEvidence(detailActivity).map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{doc.title} ({doc.fileName})</span>
                      <StatusBadge status={doc.verificationStatus} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[11px] text-[#64748B]">
                  No evidence documents linked to this activity.{' '}
                  <button type="button" onClick={() => { setDetailActivity(null); navigate('/department/evidence/upload'); }} className="font-semibold text-[#1166A5] hover:underline">
                    Upload evidence
                  </button>
                </p>
              )}
            </div>
            {detailActivity.managerComment && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-[#12324D]">
                <p className="font-semibold text-[#1166A5]">
                  {detailActivity.feedbackType === 'corrective_action' ? 'Review Note — Corrective Action' : 'Review Note — Progress Update'}
                </p>
                <p className="mt-1">{detailActivity.managerComment}</p>
                <p className="mt-1 text-[10px] text-[#64748B]">{detailActivity.feedbackBy || ''} {detailActivity.feedbackAt ? `· ${detailActivity.feedbackAt}` : ''}</p>
              </div>
            )}
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]"><History className="h-3.5 w-3.5 text-[#1166A5]" /> Activity History & Accountability</p>
              {historyLoading ? (
                <p className="mt-2 text-[11px] text-[#64748B]">Loading activity history...</p>
              ) : historyError ? (
                <p className="mt-2 text-[11px] font-semibold text-[#DC4652]">{historyError}</p>
              ) : history.length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No audit-tracked changes recorded for this activity yet.</p>
              ) : (
                <ul className="mt-2 max-h-52 space-y-2 overflow-y-auto pr-1">
                  {history.map((entry) => (
                    <li key={entry.id} className="rounded-lg bg-slate-50 p-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#12324D]">{entry.action.replace(/_/g, ' ')}</span>
                        <span className="text-[10px] text-[#64748B]">{formatDate(entry.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[#64748B]">{entry.summary}</p>
                      <p className="mt-0.5 text-[10px] font-semibold text-[#1166A5]">{entry.actorName}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { const a = detailActivity; setDetailActivity(null); openFeedback(a, 'progress_update'); }} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100">
                Add Review Note
              </button>
              <button type="button" onClick={() => { const a = detailActivity; setDetailActivity(null); openEdit(a); }} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
                <Pencil className="h-3.5 w-3.5" /> Edit Activity
              </button>
              <button type="button" onClick={() => { const a = detailActivity; setDetailActivity(null); openEdit({ ...a, status: 'completed', progressPercent: 100 }); }} className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Completed
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Activity Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          if (!saving) {
            setFormOpen(false);
            setEditingId(null);
          }
        }}
        title={editingId ? 'Update Department Activity' : 'Create Department Activity'}
        subtitle={scope.root.name}
        size="xl"
      >
        <div className="space-y-4">
          <InfoNote tone="warning">
            Activities are created under action plans assigned to your department. Marking an activity as Completed
            requires completion notes (min. 5 characters), an actual achievement value, and at least one linked
            supporting evidence document.
          </InfoNote>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="dept-act-plan" className="mb-1 block text-xs font-semibold">Action Plan *</label>
              <select
                id="dept-act-plan"
                value={form.actionPlanId}
                onChange={(e) => {
                  const plan = plans.find((p) => p.id === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    actionPlanId: e.target.value,
                    startDate: prev.startDate || plan?.startDate || '',
                    dueDate: prev.dueDate || plan?.endDate || '',
                  }));
                }}
                disabled={Boolean(editingId)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
              >
                <option value="">Select an action plan</option>
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.title} ({plan.reportingPeriod})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dept-act-title" className="mb-1 block text-xs font-semibold">Activity Title *</label>
              <input id="dept-act-title" value={form.title} onChange={(e) => setField('title', e.target.value)} placeholder="e.g. Conduct industry capstone review panel" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-milestone" className="mb-1 block text-xs font-semibold">Milestone *</label>
              <input id="dept-act-milestone" value={form.milestone} onChange={(e) => setField('milestone', e.target.value)} placeholder="e.g. 28 capstone teams evaluated" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-deliverable" className="mb-1 block text-xs font-semibold">Deliverable *</label>
              <input id="dept-act-deliverable" value={form.deliverable} onChange={(e) => setField('deliverable', e.target.value)} placeholder="e.g. Signed evaluation rubrics" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-target" className="mb-1 block text-xs font-semibold">Planned Target Value *</label>
              <input id="dept-act-target" value={form.targetValue} onChange={(e) => setField('targetValue', e.target.value)} placeholder="e.g. 28 teams" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-actual" className="mb-1 block text-xs font-semibold">Actual Achievement</label>
              <input id="dept-act-actual" value={form.actualValue} onChange={(e) => setField('actualValue', e.target.value)} placeholder="e.g. 25 teams" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-start" className="mb-1 block text-xs font-semibold">Start Date</label>
              <input id="dept-act-start" type="date" value={form.startDate} onChange={(e) => setField('startDate', e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-due" className="mb-1 block text-xs font-semibold">Due Date *</label>
              <input id="dept-act-due" type="date" value={form.dueDate} onChange={(e) => setField('dueDate', e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-owner" className="mb-1 block text-xs font-semibold">Responsible Staff</label>
              <select id="dept-act-owner" value={form.responsibleUserId} onChange={(e) => setField('responsibleUserId', e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="">Unassigned (department head)</option>
                {assignableStaff.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.fullName} — {ACTOR_ROLES[account.role]?.label || statusLabel(account.role)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-[#64748B]">Only staff registered to your department can be assigned.</p>
            </div>
            <div>
              <label htmlFor="dept-act-status" className="mb-1 block text-xs font-semibold">Status *</label>
              <select
                id="dept-act-status"
                value={form.status}
                onChange={(e) => {
                  const next = e.target.value as PlanActivity['status'];
                  setForm((prev) => ({
                    ...prev,
                    status: next,
                    progressPercent: next === 'completed' ? 100 : next === 'pending' ? 0 : prev.progressPercent,
                  }));
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {ACTIVITY_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dept-act-progress" className="mb-1 block text-xs font-semibold">Progress (%)</label>
              <input id="dept-act-progress" type="number" min={0} max={100} step="1" value={form.progressPercent} onChange={(e) => setField('progressPercent', Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold text-[#12324D]">Supporting Evidence ({form.evidenceIds.length} selected)</p>
            <p className="mt-0.5 text-[10px] text-[#64748B]">
              Select uploaded documents that belong to your department. Rejected documents cannot be linked. Evidence
              attached to submitted reports is reserved for reporting.
            </p>
            {selectableEvidence.length === 0 ? (
              <p className="mt-2 text-[11px] text-[#64748B]">
                No eligible evidence documents in your department yet.{' '}
                <button type="button" onClick={() => { setFormOpen(false); navigate('/department/evidence/upload'); }} className="font-semibold text-[#1166A5] hover:underline">
                  Upload evidence
                </button>
              </p>
            ) : (
              <div className="mt-2 grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {selectableEvidence.map((doc) => (
                  <label key={doc.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] hover:bg-slate-50">
                    <input type="checkbox" checked={form.evidenceIds.includes(doc.id)} onChange={() => toggleEvidence(doc.id)} className="h-3.5 w-3.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-[#12324D]">{doc.title}</span>
                      <span className="block truncate text-[10px] text-[#64748B]">{doc.fileName} · v{doc.version || 1} · {statusLabel(doc.verificationStatus)}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="dept-act-challenges" className="mb-1 block text-xs font-semibold">Challenges</label>
              <textarea id="dept-act-challenges" rows={2} value={form.challenges} onChange={(e) => setField('challenges', e.target.value)} placeholder="Record implementation challenges..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label htmlFor="dept-act-corrective" className="mb-1 block text-xs font-semibold">Corrective Actions</label>
              <textarea id="dept-act-corrective" rows={2} value={form.correctiveActions} onChange={(e) => setField('correctiveActions', e.target.value)} placeholder="Record corrective measures and remediation..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label htmlFor="dept-act-notes" className="mb-1 block text-xs font-semibold">
              Completion Notes {form.status === 'completed' ? '*' : '(required before completion)'}
            </label>
            <textarea id="dept-act-notes" rows={2} value={form.completionNotes} onChange={(e) => setField('completionNotes', e.target.value)} placeholder="Summarise what was delivered, verified and achieved (min. 5 characters)..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>

          {form.status === 'completed' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-900">
              <p className="flex items-center gap-1.5 font-bold"><CheckCircle2 className="h-3.5 w-3.5" /> Completion checklist</p>
              <ul className="mt-1 space-y-0.5">
                <li>{form.completionNotes.trim().length >= 5 ? '✓' : '•'} Completion notes (min. 5 characters)</li>
                <li>{form.actualValue.trim() && form.actualValue.trim() !== '0' ? '✓' : '•'} Actual achievement value recorded</li>
                <li>{form.evidenceIds.length > 0 ? '✓' : '•'} At least one supporting evidence document linked ({form.evidenceIds.length} selected)</li>
              </ul>
            </div>
          )}

          {formError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{formError}</p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={saving} onClick={() => { setFormOpen(false); setEditingId(null); }} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
            <button type="button" disabled={saving} onClick={submitForm} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60">
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Activity'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Review Note / Corrective Follow-up Modal */}
      <Modal
        open={Boolean(feedbackTarget)}
        onClose={() => {
          if (!feedbackSaving) setFeedbackTarget(null);
        }}
        title="Record Activity Review Note"
        subtitle={feedbackTarget ? `${feedbackTarget.title} · ${formatDate(feedbackTarget.dueDate)}` : undefined}
        size="md"
      >
        {feedbackTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFeedbackType('progress_update')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${feedbackType === 'progress_update' ? 'border-[#1166A5] bg-sky-50 text-[#1166A5]' : 'border-slate-200 text-[#64748B]'}`}
              >
                Progress Update Note
              </button>
              <button
                type="button"
                onClick={() => setFeedbackType('corrective_action')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${feedbackType === 'corrective_action' ? 'border-[#DC4652] bg-rose-50 text-[#DC4652]' : 'border-slate-200 text-[#64748B]'}`}
              >
                Corrective Action
              </button>
            </div>
            <InfoNote tone={feedbackType === 'corrective_action' ? 'warning' : 'info'}>
              {feedbackType === 'corrective_action'
                ? 'Record the remedial measures required, responsible officer and follow-up deadline in the activity record.'
                : 'Record the progress clarification requested or noted during departmental performance review.'}
            </InfoNote>
            <div>
              <label htmlFor="dept-activity-note" className="mb-1 block text-xs font-semibold">Note / Instruction *</label>
              <textarea
                id="dept-activity-note"
                rows={3}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder={feedbackType === 'corrective_action'
                  ? 'Describe the required corrective action, responsible person and deadline...'
                  : 'Describe the progress information or evidence required...'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {feedbackError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{feedbackError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={feedbackSaving} onClick={() => setFeedbackTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
              <button
                type="button"
                disabled={feedbackSaving}
                onClick={submitFeedback}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${feedbackType === 'corrective_action' ? 'bg-[#DC4652] hover:bg-rose-700' : 'bg-[#1166A5] hover:bg-[#07518C]'}`}
              >
                {feedbackSaving ? 'Saving...' : 'Save Review Note'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
