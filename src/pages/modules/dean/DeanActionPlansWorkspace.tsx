import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardList, Eye, MessageSquare, Send, Target } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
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
  useDeanScope,
} from './DeanShared';

type ActionMode = 'plans' | 'activities' | 'milestones' | 'progress';

export const DeanActionPlansWorkspace: React.FC<{ mode?: ActionMode }> = ({ mode = 'plans' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [detailPlan, setDetailPlan] = useState<ActionPlan | null>(null);
  const [detailActivity, setDetailActivity] = useState<PlanActivity | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<PlanActivity | null>(null);
  const [feedbackType, setFeedbackType] = useState<'progress_update' | 'corrective_action'>('progress_update');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const plans = scope?.plans || [];
  const activities = scope?.activities || [];
  const stats = useMemo(() => {
    const overdue = activities.filter((a) => effectiveActivityStatus(a) === 'overdue');
    const completed = activities.filter((a) => a.status === 'completed');
    const inProgress = activities.filter((a) => a.status === 'in_progress');
    const planCompletion = average(plans.map((p) => Number(p.completionPercent || 0)));
    const planned = plans.reduce((sum, p) => sum + Number(p.budgetAllocatedEtb || 0), 0);
    return { overdue, completed, inProgress, planCompletion, planned };
  }, [activities, plans]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load action plans and activities." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const planTitle = (id: string) => plans.find((p) => p.id === id)?.title || '—';
  const objectiveCode = (id: string) => {
    const objective = store.objectives.find((o) => o.id === id);
    return objective ? `${objective.code} · ${objective.title}` : '—';
  };
  const activityEvidence = (activity: PlanActivity) =>
    scope.evidence.filter(
      (doc) => doc.activityId === activity.id || (activity.evidenceIds || []).includes(doc.id)
    );

  const openFeedback = (activity: PlanActivity, type: 'progress_update' | 'corrective_action') => {
    setFeedbackTarget(activity);
    setFeedbackType(type);
    setFeedbackComment(activity.managerComment || '');
    setFormError('');
  };

  const submitFeedback = async () => {
    if (!feedbackTarget || saving) return;
    if (feedbackComment.trim().length < 5) {
      setFormError('Feedback comment must be at least 5 characters.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await spmsService.sendActivityFeedback(feedbackTarget.id, feedbackType, feedbackComment.trim());
      notify({
        type: 'success',
        title: feedbackType === 'corrective_action' ? 'Corrective Action Issued' : 'Progress Update Requested',
        message: `Department focal person notified for "${feedbackTarget.title}".`,
      });
      setFeedbackTarget(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to send feedback.';
      setFormError(message);
      notify({ type: 'error', title: 'Action Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const planFilters: TableFilterConfig<ActionPlan>[] = [
    {
      key: 'unit',
      label: 'Organizational Unit',
      options: Array.from(new Set(plans.map((p) => p.orgUnitId))).map((id) => ({
        value: id,
        label: store.orgUnits.find((u) => u.id === id)?.name || id,
      })),
      predicate: (p, v) => p.orgUnitId === v,
    },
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
      accessor: (p) => `${p.title} ${p.orgUnitName} ${p.reportingPeriod}`,
      render: (p) => (
        <div>
          <p className="font-bold text-[#12324D]">{p.title}</p>
          <p className="text-[11px] text-[#64748B]">{p.orgUnitName} · {p.reportingPeriod}</p>
        </div>
      ),
    },
    { key: 'objective', header: 'Strategic Objective', accessor: (p) => objectiveCode(p.objectiveId), render: (p) => <span className="text-[11px] text-[#12324D]">{objectiveCode(p.objectiveId)}</span> },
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
      key: 'budget',
      header: 'Budget (ETB)',
      accessor: (p) => p.budgetAllocatedEtb,
      align: 'right',
      render: (p) => <span className="text-[11px] font-semibold text-[#12324D]">{Number(p.budgetAllocatedEtb || 0).toLocaleString()}</span>,
    },
    { key: 'completion', header: 'Completion', accessor: (p) => p.completionPercent, render: (p) => <ProgressBar value={Number(p.completionPercent || 0)} /> },
    { key: 'status', header: 'Status', accessor: (p) => p.status, render: (p) => <StatusBadge status={p.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (p) => p.id,
      render: (p) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setDetailPlan(p); }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          <Eye className="h-3 w-3" /> View
        </button>
      ),
    },
  ];

  const activityFilters: TableFilterConfig<PlanActivity>[] = [
    {
      key: 'unit',
      label: 'Organizational Unit',
      options: Array.from(new Set(activities.map((a) => a.orgUnitId))).map((id) => ({
        value: id,
        label: store.orgUnits.find((u) => u.id === id)?.name || id,
      })),
      predicate: (a, v) => a.orgUnitId === v,
    },
    {
      key: 'status',
      label: 'Effective Status',
      options: ['pending', 'in_progress', 'completed', 'overdue'].map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (a, v) => effectiveActivityStatus(a) === v,
    },
    {
      key: 'feedback',
      label: 'Manager Feedback',
      options: [
        { value: 'progress_update', label: 'Progress Update Requested' },
        { value: 'corrective_action', label: 'Corrective Action Issued' },
      ],
      predicate: (a, v) => a.feedbackType === v,
    },
  ];

  const activityColumns: TableColumn<PlanActivity>[] = [
    {
      key: 'activity',
      header: 'Department Activity',
      accessor: (a) => `${a.title} ${a.orgUnitName} ${planTitle(a.actionPlanId)}`,
      render: (a) => (
        <div>
          <p className="font-bold text-[#12324D]">{a.title}</p>
          <p className="text-[11px] text-[#64748B]">{a.orgUnitName} · {planTitle(a.actionPlanId)}</p>
        </div>
      ),
    },
    {
      key: 'responsibility',
      header: 'Responsibility',
      accessor: (a) => `${a.ownerName} ${a.deliverable}`,
      render: (a) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{a.ownerName}</p>
          <p className="text-[#64748B]">{a.deliverable}</p>
        </div>
      ),
    },
    {
      key: 'milestone',
      header: 'Milestone / Due',
      accessor: (a) => `${a.milestone} ${a.dueDate}`,
      render: (a) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{a.milestone || '—'}</p>
          <p className={effectiveActivityStatus(a) === 'overdue' ? 'font-semibold text-[#DC4652]' : 'text-[#64748B]'}>
            Due {formatDate(a.dueDate)}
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
      key: 'feedback',
      header: 'Feedback',
      accessor: (a) => a.managerComment || '',
      render: (a) =>
        a.managerComment ? (
          <div className="max-w-[180px] text-[11px]">
            <p className="truncate text-[#12324D]" title={a.managerComment}>{a.managerComment}</p>
            <p className="text-[10px] text-[#64748B]">{statusLabel(a.feedbackType || '')} · {a.feedbackBy || a.feedbackAt || ''}</p>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">No feedback</span>
        ),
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
            onClick={() => openFeedback(a, 'progress_update')}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <MessageSquare className="h-3 w-3" /> Request Update
          </button>
          <button
            type="button"
            onClick={() => openFeedback(a, 'corrective_action')}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
          >
            <AlertTriangle className="h-3 w-3" /> Corrective Action
          </button>
        </div>
      ),
    },
  ];

  const planChartData = plans.map((p) => ({
    name: p.orgUnitName.replace('Department of ', '').slice(0, 14),
    completion: Number(p.completionPercent || 0),
    target: 100,
  }));

  const upcomingMilestones = [...activities]
    .filter((a) => a.status !== 'completed')
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          {mode === 'plans' && 'Action Plans — Assigned Plans'}
          {mode === 'activities' && 'Action Plans — Department Activities'}
          {mode === 'milestones' && 'Action Plans — Milestones'}
          {mode === 'progress' && 'Action Plans — Activity Progress & Completion'}
        </h2>
        <p className="text-xs text-[#64748B]">
          {scope.root?.name || 'Your unit'} action plans, department activities, milestones, evidence and corrective follow-up.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Action Plans" value={plans.length} hint={`${stats.planCompletion.toFixed(1)}% average completion`} tone="blue" />
        <MetricTile label="Activities" value={activities.length} hint={`${stats.inProgress.length} in progress`} tone="purple" />
        <MetricTile label="Completed Activities" value={stats.completed.length} tone="emerald" />
        <MetricTile label="Overdue Activities" value={stats.overdue.length} hint="Require corrective follow-up" tone={stats.overdue.length ? 'rose' : 'emerald'} />
      </div>

      {plans.length === 0 && activities.length === 0 ? (
        <EmptyState title="No action plans in scope" description="No action plans or department activities are assigned to your organizational unit." />
      ) : mode === 'plans' ? (
        <DataTable
          data={plans}
          columns={planColumns}
          rowKey={(p) => p.id}
          filters={planFilters}
          searchPlaceholder="Search action plans by title, unit, objective or period..."
          exportFilename="dean-action-plans"
          onRowClick={(p) => setDetailPlan(p)}
        />
      ) : mode === 'activities' ? (
        <DataTable
          data={activities}
          columns={activityColumns}
          rowKey={(a) => a.id}
          filters={activityFilters}
          searchPlaceholder="Search activities by title, unit, plan, owner or milestone..."
          exportFilename="dean-department-activities"
          onRowClick={(a) => setDetailActivity(a)}
        />
      ) : mode === 'milestones' ? (
        <div className="space-y-4">
          <InfoNote>
            Milestones are tracked against department activities. Overdue activities are flagged automatically from
            their due dates and can receive a progress update request or corrective action.
          </InfoNote>
          {upcomingMilestones.length === 0 ? (
            <EmptyState title="No upcoming milestones" description="All department activities are completed." />
          ) : (
            <div className="space-y-3">
              {upcomingMilestones.map((activity) => {
                const eff = effectiveActivityStatus(activity);
                const overdue = eff === 'overdue';
                return (
                  <div key={activity.id} className={`rounded-2xl border bg-white p-4 shadow-card ${overdue ? 'border-rose-200' : 'border-slate-200'}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#1166A5]">{activity.orgUnitName} · {planTitle(activity.actionPlanId)}</p>
                        <h4 className="text-sm font-bold text-[#12324D]">{activity.title}</h4>
                        <p className="text-[11px] text-[#64748B]">
                          Milestone: {activity.milestone || '—'} · Deliverable: {activity.deliverable || '—'} · Owner: {activity.ownerName}
                        </p>
                      </div>
                      <StatusBadge status={eff} />
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-4">
                      <div><span className="text-[#64748B]">Due Date: </span><strong className={overdue ? 'text-[#DC4652]' : 'text-[#12324D]'}>{formatDate(activity.dueDate)}</strong></div>
                      <div><span className="text-[#64748B]">Planned Target: </span><strong className="text-[#12324D]">{activity.targetValue || '—'}</strong></div>
                      <div><span className="text-[#64748B]">Actual: </span><strong className="text-[#12324D]">{activity.actualValue || '0'}</strong></div>
                      <div><span className="text-[#64748B]">Evidence: </span><strong className="text-[#12324D]">{activityEvidence(activity).length} file(s)</strong></div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1"><ProgressBar value={Number(activity.progressPercent || (activity.status === 'completed' ? 100 : 0))} /></div>
                      <button type="button" onClick={() => setDetailActivity(activity)} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200">View</button>
                      <button type="button" onClick={() => openFeedback(activity, 'progress_update')} className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100">Request Update</button>
                      <button type="button" onClick={() => openFeedback(activity, 'corrective_action')} className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100">Corrective Action</button>
                    </div>
                    {activity.managerComment && (
                      <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-[#12324D]">
                        <strong>{activity.feedbackType === 'corrective_action' ? 'Corrective action' : 'Update requested'}:</strong> {activity.managerComment}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard title="Action Plan Completion" subtitle="Planned vs actual completion by plan" unit="%">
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
                  <div className="rounded-xl bg-amber-50 p-3"><p className="text-xl font-bold text-amber-700">{activities.length - stats.completed.length - stats.inProgress.length - stats.overdue.length}</p><p className="text-[11px] text-[#64748B]">Pending</p></div>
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
                            <p className="text-[#64748B]">{a.orgUnitName} · due {formatDate(a.dueDate)}</p>
                          </div>
                          <button type="button" onClick={() => openFeedback(a, 'corrective_action')} className="shrink-0 rounded-lg bg-[#DC4652] px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700">
                            Issue Action
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <button type="button" onClick={() => navigate('/dean/action-plans/activities')} className="mt-4 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
                  Open Activities Table <Send className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
          <DataTable
            data={[...activities].sort((a, b) => Number(a.progressPercent || 0) - Number(b.progressPercent || 0))}
            columns={[
              activityColumns[0],
              activityColumns[3],
              activityColumns[4],
              activityColumns[5],
              activityColumns[6],
            ]}
            rowKey={(a) => `${a.id}-progress`}
            filters={activityFilters}
            searchPlaceholder="Search activity progress..."
            exportFilename="dean-activity-progress"
            onRowClick={(a) => setDetailActivity(a)}
          />
        </div>
      )}

      {/* Plan Detail Modal */}
      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        title={detailPlan ? detailPlan.title : ''}
        subtitle={detailPlan ? `${detailPlan.orgUnitName} · ${statusLabel(detailPlan.periodType)} · ${detailPlan.reportingPeriod}` : undefined}
        size="lg"
      >
        {detailPlan && (() => {
          const planActivities = scope.activities.filter((a) => a.actionPlanId === detailPlan.id);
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
                <p className="text-xs font-bold text-[#12324D]">Plan Activities</p>
                {planActivities.length === 0 ? (
                  <p className="mt-2 text-[11px] text-[#64748B]">No activities registered for this action plan.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {planActivities.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                        <div>
                          <p className="font-semibold text-[#12324D]">{a.title}</p>
                          <p className="text-[#64748B]">{a.ownerName} · due {formatDate(a.dueDate)} · {effectiveActivityStatus(a) === 'overdue' ? 'OVERDUE' : statusLabel(effectiveActivityStatus(a))}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <ProgressBar value={Number(a.progressPercent || 0)} />
                          <button type="button" onClick={() => { setDetailPlan(null); openFeedback(a, 'progress_update'); }} className="rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#1166A5]">Request Update</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => { setDetailPlan(null); navigate('/dean/action-plans/activities'); }} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">Open All Activities</button>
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
        subtitle={detailActivity ? `${detailActivity.orgUnitName} · ${planTitle(detailActivity.actionPlanId)}` : undefined}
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
                <p className="mt-1"><span className="text-[#64748B]">Responsible: </span><strong>{detailActivity.ownerName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Due Date: </span><strong>{formatDate(detailActivity.dueDate)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Planned Target: </span><strong>{detailActivity.targetValue || '—'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Actual Achievement: </span><strong>{detailActivity.actualValue || '0'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified By: </span><strong>{detailActivity.verifiedBy || 'Pending verification'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified At: </span><strong>{formatDate(detailActivity.verifiedAt)}</strong></p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Challenges Reported</p>
                <p className="mt-1 text-[11px] text-[#64748B]">{detailActivity.challenges || 'No challenges recorded by the department.'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Department Corrective Measures</p>
                <p className="mt-1 text-[11px] text-[#64748B]">{detailActivity.correctiveActions || 'No corrective measures recorded yet.'}</p>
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
                <p className="mt-1 text-[11px] text-[#64748B]">No evidence documents linked to this activity.</p>
              )}
            </div>
            {detailActivity.managerComment && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-[#12324D]">
                <p className="font-semibold text-[#1166A5]">
                  {detailActivity.feedbackType === 'corrective_action' ? 'Corrective Action Issued' : 'Progress Update Requested'}
                </p>
                <p className="mt-1">{detailActivity.managerComment}</p>
                <p className="mt-1 text-[10px] text-[#64748B]">{detailActivity.feedbackBy || ''} {detailActivity.feedbackAt ? `· ${detailActivity.feedbackAt}` : ''}</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { const a = detailActivity; setDetailActivity(null); openFeedback(a, 'progress_update'); }} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100">
                Request Progress Update
              </button>
              <button type="button" onClick={() => { const a = detailActivity; setDetailActivity(null); openFeedback(a, 'corrective_action'); }} className="rounded-xl bg-[#DC4652] px-3 py-2 text-[11px] font-semibold text-white hover:bg-rose-700">
                Issue Corrective Action
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Feedback Modal */}
      <Modal
        open={Boolean(feedbackTarget)}
        onClose={() => {
          if (!saving) setFeedbackTarget(null);
        }}
        title={feedbackType === 'corrective_action' ? 'Issue Corrective Action' : 'Request Progress Update'}
        subtitle={feedbackTarget ? `${feedbackTarget.title} · ${feedbackTarget.orgUnitName}` : undefined}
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
                Request Progress Update
              </button>
              <button
                type="button"
                onClick={() => setFeedbackType('corrective_action')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${feedbackType === 'corrective_action' ? 'border-[#DC4652] bg-rose-50 text-[#DC4652]' : 'border-slate-200 text-[#64748B]'}`}
              >
                Issue Corrective Action
              </button>
            </div>
            <InfoNote tone={feedbackType === 'corrective_action' ? 'warning' : 'info'}>
              {feedbackType === 'corrective_action'
                ? 'The department focal person will receive an action-required notification and must record remedial measures.'
                : 'The department focal person will be notified to update activity progress and attach supporting evidence.'}
            </InfoNote>
            <div>
              <label htmlFor="dean-activity-feedback" className="mb-1 block text-xs font-semibold">Feedback / Instruction *</label>
              <textarea
                id="dean-activity-feedback"
                rows={3}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder={feedbackType === 'corrective_action'
                  ? 'Describe the required corrective action, responsible person and deadline...'
                  : 'Describe the progress information or evidence required...'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {formError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{formError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setFeedbackTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
              <button
                type="button"
                disabled={saving}
                onClick={submitFeedback}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${feedbackType === 'corrective_action' ? 'bg-[#DC4652] hover:bg-rose-700' : 'bg-[#1166A5] hover:bg-[#07518C]'}`}
              >
                {saving ? 'Sending...' : feedbackType === 'corrective_action' ? 'Issue Corrective Action' : 'Send Request'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
