import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, FolderCheck, Pencil, Target } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { StrategicObjective } from '@/types/domain';
import {
  average,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  useDeanScope,
} from './DeanShared';

type ObjectiveMode = 'assigned' | 'details' | 'progress';

export const DeanObjectivesWorkspace: React.FC<{ mode?: ObjectiveMode }> = ({ mode = 'assigned' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [detail, setDetail] = useState<StrategicObjective | null>(null);
  const [updateTarget, setUpdateTarget] = useState<StrategicObjective | null>(null);
  const [progressValue, setProgressValue] = useState('');
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const objectives = scope?.objectives || [];
  const stats = useMemo(() => {
    const avg = average(objectives.map((o) => Number(o.achievementPercent || 0)));
    const completed = objectives.filter((o) => o.status === 'completed').length;
    const onTrack = objectives.filter((o) => o.status === 'on_track').length;
    const underperforming = objectives.filter(
      (o) => Number(o.achievementPercent || 0) < 75 || o.status === 'at_risk' || o.status === 'delayed'
    );
    return { avg, completed, onTrack, underperforming };
  }, [objectives]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic objectives." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const pillarName = (pillarId: string) =>
    store.pillars.find((pillar) => pillar.id === pillarId)?.title || '—';
  const planTitle = (planId: string) => store.strategicPlans.find((plan) => plan.id === planId)?.title || '—';
  const linkedKpis = (objectiveId: string) => scope.kpis.filter((kpi) => kpi.objectiveId === objectiveId);
  const linkedPlans = (objectiveId: string) => scope.plans.filter((plan) => plan.objectiveId === objectiveId);
  const linkedEvidence = (objective: StrategicObjective) =>
    scope.evidence.filter(
      (doc) =>
        doc.objectiveId === objective.id ||
        scope.reports.some((r) => r.objectiveId === objective.id && (r.id === doc.reportId || r.evidenceIds.includes(doc.id)))
    );

  const openUpdate = (objective: StrategicObjective) => {
    setUpdateTarget(objective);
    setProgressValue(String(objective.achievementPercent ?? 0));
    setComment(objective.managementComment || '');
    setFormError('');
  };

  const submitUpdate = async () => {
    if (!updateTarget || saving) return;
    const value = Number(progressValue);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      setFormError('Progress must be a number between 0 and 100.');
      return;
    }
    if (comment.trim() && comment.trim().length < 3) {
      setFormError('Management comment must be at least 3 characters when provided.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await spmsService.updateObjectiveProgress(
        updateTarget.id,
        value,
        comment.trim() || undefined
      );
      notify({
        type: 'success',
        title: 'Objective Progress Recorded',
        message: `${updateTarget.code} updated to ${value}%.${comment.trim() ? ' Management comment saved.' : ''}`,
      });
      setUpdateTarget(null);
      if (detail?.id === updateTarget.id) {
        setDetail({ ...detail, achievementPercent: value, managementComment: comment.trim() || detail.managementComment });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update objective progress.';
      setFormError(message);
      notify({ type: 'error', title: 'Update Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const unitOptions = Array.from(new Set(objectives.map((o) => o.assignedUnitId))).map((id) => ({
    value: id,
    label: store.orgUnits.find((u) => u.id === id)?.name || id,
  }));
  const statusOptions = Array.from(new Set(objectives.map((o) => o.status))).map((status) => ({
    value: status,
    label: status.replace(/_/g, ' '),
  }));
  const filters: TableFilterConfig<StrategicObjective>[] = [
    { key: 'unit', label: 'Responsible Unit', options: unitOptions, predicate: (o, v) => o.assignedUnitId === v },
    { key: 'status', label: 'Progress Status', options: statusOptions, predicate: (o, v) => o.status === v },
  ];

  const columns: TableColumn<StrategicObjective>[] = [
    {
      key: 'objective',
      header: 'Strategic Objective',
      accessor: (o) => `${o.code} ${o.title} ${o.assignedUnitName}`,
      render: (o) => (
        <div>
          <p className="font-bold text-[#12324D]">{o.code} · {o.title}</p>
          <p className="text-[11px] text-[#64748B]">{o.assignedUnitName} · Pillar: {pillarName(o.pillarId)}</p>
        </div>
      ),
    },
    {
      key: 'alignment',
      header: 'Alignment',
      accessor: (o) => `${planTitle(o.planId)} ${pillarName(o.pillarId)}`,
      render: (o) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{pillarName(o.pillarId)}</p>
          <p className="text-[#64748B]">{planTitle(o.planId)}</p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Target / Deadline',
      accessor: (o) => `${o.targetPercent} ${o.deadline || ''}`,
      render: (o) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">Target {o.targetPercent}%</p>
          <p className="text-[#64748B]">Due {formatDate(o.deadline)}</p>
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      accessor: (o) => Number(o.achievementPercent || 0),
      render: (o) => <ProgressBar value={Number(o.achievementPercent || 0)} />,
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (o) => o.status,
      render: (o) => <StatusBadge status={o.status} />,
    },
    {
      key: 'comment',
      header: 'Management Comment',
      accessor: (o) => o.managementComment || '',
      render: (o) =>
        o.managementComment ? (
          <div className="max-w-[200px] text-[11px]">
            <p className="truncate text-[#12324D]" title={o.managementComment}>{o.managementComment}</p>
            <p className="text-[10px] text-[#64748B]">{o.progressUpdatedBy || ''}</p>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">—</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (o) => o.id,
      render: (o) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetail(o)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> Details
          </button>
          <button
            type="button"
            onClick={() => openUpdate(o)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <Pencil className="h-3 w-3" /> Update Progress
          </button>
        </div>
      ),
    },
  ];

  const chartData = objectives.map((o) => ({
    name: o.code,
    actual: Number(o.achievementPercent || 0),
    target: o.targetPercent,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          {mode === 'assigned' && 'Strategic Objectives — Assigned to My Unit'}
          {mode === 'details' && 'Strategic Objectives — Objective Details'}
          {mode === 'progress' && 'Strategic Objectives — Progress Monitoring'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Objectives assigned to {scope.root?.name || 'your unit'} and its departments. Centrally approved objectives
          cannot be modified; authorised progress updates and management comments are recorded here.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Assigned Objectives" value={objectives.length} tone="blue" />
        <MetricTile label="Average Achievement" value={`${stats.avg}%`} tone="emerald" />
        <MetricTile label="On Track / Completed" value={`${stats.onTrack} / ${stats.completed}`} tone="purple" />
        <MetricTile label="Underperforming" value={stats.underperforming.length} hint="Below 75% or delayed" tone="rose" />
      </div>

      <InfoNote>
        Objectives are centrally approved by the SPDO and university leadership. You may view all assigned objectives
        and record authorised progress updates with management comments; title, target, deadline, alignment and
        ownership remain read-only.
      </InfoNote>

      {objectives.length === 0 ? (
        <EmptyState title="No objectives assigned" description="No strategic objectives are currently assigned to your college or subordinate units." />
      ) : mode === 'details' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {objectives.map((o) => (
            <div key={o.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#1166A5]">{o.code} · {o.assignedUnitName}</p>
                  <h3 className="text-sm font-bold text-[#12324D]">{o.title}</h3>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-2 text-xs text-[#64748B]">{o.description}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div><span className="text-[#64748B]">Expected outcome: </span><span className="font-semibold text-[#12324D]">{o.expectedOutcome}</span></div>
                <div><span className="text-[#64748B]">Deadline: </span><span className="font-semibold text-[#12324D]">{formatDate(o.deadline)}</span></div>
                <div><span className="text-[#64748B]">Alignment: </span><span className="font-semibold text-[#12324D]">{pillarName(o.pillarId)}</span></div>
                <div><span className="text-[#64748B]">Target: </span><span className="font-semibold text-[#12324D]">{o.targetPercent}%</span></div>
              </div>
              <div className="mt-3"><ProgressBar value={Number(o.achievementPercent || 0)} /></div>
              {o.managementComment && (
                <p className="mt-3 rounded-lg bg-slate-50 p-2 text-[11px] text-[#12324D]">
                  <strong>Management comment:</strong> {o.managementComment}
                </p>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setDetail(o)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200">
                  <Eye className="h-3 w-3" /> Full Details
                </button>
                <button type="button" onClick={() => openUpdate(o)} className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#07518C]">
                  <Pencil className="h-3 w-3" /> Update Progress
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {mode === 'progress' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <ChartCard title="Objective Progress vs Target" subtitle="Authorised progress against approved targets" unit="%">
                  <ComparisonBarChart
                    data={chartData}
                    xKey="name"
                    bars={[
                      { key: 'actual', name: 'Achievement (%)', color: '#1166A5' },
                      { key: 'target', name: 'Target (%)', color: '#16A36A' },
                    ]}
                  />
                </ChartCard>
              </div>
              <div className="lg:col-span-4">
                <div className="h-full rounded-2xl border border-rose-200 bg-rose-50/50 p-5 shadow-card">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                    <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Underperforming Objectives
                  </h3>
                  {stats.underperforming.length === 0 ? (
                    <p className="mt-3 text-xs text-[#64748B]">All assigned objectives are on track or completed.</p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {stats.underperforming.map((o) => (
                        <li key={o.id} className="rounded-xl border border-rose-200 bg-white p-3 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#12324D]">{o.code}</span>
                            <span className="font-bold text-[#DC4652]">{o.achievementPercent}%</span>
                          </div>
                          <p className="mt-0.5 text-[#64748B]">{o.title}</p>
                          <div className="mt-2 flex justify-end">
                            <button type="button" onClick={() => openUpdate(o)} className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-[#DC4652] hover:bg-rose-100">
                              Record Progress
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
          <DataTable
            data={objectives}
            columns={columns}
            rowKey={(o) => o.id}
            filters={filters}
            searchPlaceholder="Search objectives by code, title, unit or pillar..."
            exportFilename={`dean-objectives-${mode}`}
            onRowClick={(o) => setDetail(o)}
          />
        </>
      )}

      {/* Objective Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.code} · ${detail.title}` : ''}
        subtitle={detail ? `${detail.assignedUnitName} · ${pillarName(detail.pillarId)}` : undefined}
        size="lg"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detail.status} />
              <span className="text-xs font-semibold text-[#1166A5]">{detail.achievementPercent}% achieved of {detail.targetPercent}% target</span>
            </div>
            <ProgressBar value={Number(detail.achievementPercent || 0)} />
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] font-semibold text-[#64748B]">Description</p>
                <p className="mt-1 text-[#12324D]">{detail.description}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] font-semibold text-[#64748B]">Expected Outcome</p>
                <p className="mt-1 text-[#12324D]">{detail.expectedOutcome}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Strategic Plan: </span><strong>{planTitle(detail.planId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Pillar: </span><strong>{pillarName(detail.pillarId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Baseline: </span><strong>{detail.baselinePercent ?? 0}%</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Responsible Unit: </span><strong>{detail.assignedUnitName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Deadline: </span><strong>{formatDate(detail.deadline)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Last progress update: </span><strong>{formatDate(detail.progressUpdatedAt)} {detail.progressUpdatedBy ? `by ${detail.progressUpdatedBy}` : ''}</strong></p>
              </div>
            </div>
            {detail.managementComment && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-[#12324D]">
                <p className="text-[11px] font-semibold text-[#1166A5]">Management Comment</p>
                <p className="mt-1">{detail.managementComment}</p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Linked KPIs ({linkedKpis(detail.id).length})</p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {linkedKpis(detail.id).map((kpi) => (
                    <li key={kpi.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{kpi.code} · {kpi.title}</span>
                      <span className="font-semibold text-[#1166A5]">{kpi.achievementPercent}%</span>
                    </li>
                  ))}
                  {linkedKpis(detail.id).length === 0 && <li className="text-[#64748B]">No KPIs linked.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Action Plans & Evidence</p>
                <p className="mt-2 text-[11px] text-[#64748B]">
                  {linkedPlans(detail.id).length} action plan(s) · {linkedEvidence(detail).length} evidence document(s)
                </p>
                {linkedPlans(detail.id).map((plan) => (
                  <p key={plan.id} className="mt-1 text-[11px] text-[#12324D]">• {plan.title} ({plan.completionPercent}%)</p>
                ))}
                {linkedEvidence(detail).map((doc) => (
                  <p key={doc.id} className="mt-1 text-[11px] text-[#64748B]">• {doc.title} [{doc.verificationStatus}]</p>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDetail(null); navigate('/dean/evidence'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <FolderCheck className="h-3.5 w-3.5" /> View Evidence Repository
              </button>
              <button
                type="button"
                onClick={() => { const target = detail; setDetail(null); openUpdate(target); }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                <Pencil className="h-3.5 w-3.5" /> Update Progress
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Progress Update Modal */}
      <Modal
        open={Boolean(updateTarget)}
        onClose={() => {
          if (!saving) setUpdateTarget(null);
        }}
        title={updateTarget ? `Record Progress Update — ${updateTarget.code}` : ''}
        subtitle={updateTarget ? `${updateTarget.title} · ${updateTarget.assignedUnitName}` : undefined}
        size="md"
      >
        {updateTarget && (
          <div className="space-y-4">
            <InfoNote tone="warning">
              This action only records authorised progress and a management comment. It does not modify the centrally
              approved objective definition, target or deadline.
            </InfoNote>
            <div>
              <label htmlFor="dean-obj-progress" className="mb-1 block text-xs font-semibold">Achievement / Progress (%) *</label>
              <input
                id="dean-obj-progress"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={progressValue}
                onChange={(e) => setProgressValue(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">Current recorded progress: {updateTarget.achievementPercent}%</p>
            </div>
            <div>
              <label htmlFor="dean-obj-comment" className="mb-1 block text-xs font-semibold">Management Comment</label>
              <textarea
                id="dean-obj-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Verified Q2 milestone completion with department head; evidence attached."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {formError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{formError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setUpdateTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
              <button type="button" disabled={saving} onClick={submitUpdate} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60">
                {saving ? 'Saving...' : 'Save Progress Update'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
