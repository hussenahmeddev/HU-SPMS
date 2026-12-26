import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, FolderCheck, History, Pencil, Target } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart, TrendLineChart } from '@/components/charts/PerformanceCharts';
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
  useDeptScope,
} from './DeptShared';

type ObjectiveMode = 'assigned' | 'details' | 'progress' | 'kpi' | 'history';

export const DeptObjectivesWorkspace: React.FC<{ mode?: ObjectiveMode }> = ({ mode = 'assigned' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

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

  const progressHistory = useMemo(() => {
    if (!store || !scope) return [];
    const ids = new Set(scope.objectives.map((o) => o.id));
    return store.auditTrail
      .filter((entry) => ids.has(entry.entityId) && entry.action.startsWith('OBJECTIVE_'))
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  }, [store, scope]);

  const historyTrend = useMemo(() => {
    if (!store || !scope) return [];
    const objectiveIds = objectives.map((o) => o.id);
    const points: Array<{ period: string; achievement: number; target: number }> = [];
    objectiveIds.forEach((id) => {
      const objective = objectives.find((o) => o.id === id);
      if (objective) {
        points.push({
          period: `${objective.code} current`,
          achievement: Number(objective.achievementPercent || 0),
          target: Number(objective.targetPercent || 0),
        });
      }
    });
    store.kpiMeasurements
      .filter((m) => scope.kpis.some((k) => k.id === m.kpiId))
      .slice()
      .sort((a, b) => String(a.periodLabel).localeCompare(String(b.periodLabel)))
      .forEach((m) => {
        const kpi = scope.kpis.find((k) => k.id === m.kpiId);
        points.push({
          period: `${kpi?.code || m.kpiId} ${m.periodLabel.replace('FY 2026/27 ', '')}`,
          achievement: Number(m.achievementPercent || 0),
          target: 100,
        });
      });
    return points;
  }, [objectives, scope, store]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic objectives." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so no strategic objectives can be shown. Contact the system administrator." />
    );
  }

  const pillarName = (pillarId: string) => {
    const pillar = store.pillars.find((p) => p.id === pillarId);
    return pillar ? `${pillar.code}: ${pillar.title}` : '—';
  };
  const planTitle = (planId: string) => store.strategicPlans.find((plan) => plan.id === planId)?.title || '—';
  const linkedKpis = (objectiveId: string) => scope.kpis.filter((kpi) => kpi.objectiveId === objectiveId);
  const linkedPlans = (objectiveId: string) => scope.plans.filter((plan) => plan.objectiveId === objectiveId);
  const linkedActivities = (objectiveId: string) => {
    const planIds = new Set(linkedPlans(objectiveId).map((plan) => plan.id));
    return scope.activities.filter((activity) => planIds.has(activity.actionPlanId));
  };
  const linkedReports = (objectiveId: string) => scope.reports.filter((report) => report.objectiveId === objectiveId);
  const linkedEvidence = (objective: StrategicObjective) =>
    scope.evidence.filter(
      (doc) =>
        doc.objectiveId === objective.id ||
        scope.reports.some(
          (r) => r.objectiveId === objective.id && (r.id === doc.reportId || (r.evidenceIds || []).includes(doc.id))
        )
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
    if (progressValue.trim() === '' || !Number.isFinite(value) || value < 0 || value > 100) {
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
      await spmsService.updateObjectiveProgress(updateTarget.id, value, comment.trim() || undefined);
      notify({
        type: 'success',
        title: 'Objective Progress Recorded',
        message: `${updateTarget.code} updated to ${value}%.${comment.trim() ? ' Management comment saved.' : ''}`,
      });
      setUpdateTarget(null);
      if (detail?.id === updateTarget.id) {
        setDetail({ ...detail, achievementPercent: value, managementComment: comment.trim() || detail.managementComment });
      }
      refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update objective progress.';
      setFormError(message);
      notify({ type: 'error', title: 'Update Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const statusOptions = Array.from(new Set(objectives.map((o) => o.status))).map((status) => ({
    value: status,
    label: status.replace(/_/g, ' '),
  }));
  const filters: TableFilterConfig<StrategicObjective>[] = [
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
          {mode === 'assigned' && 'My Strategic Objectives — Assigned Objectives'}
          {mode === 'details' && 'My Strategic Objectives — Objective Details'}
          {mode === 'progress' && 'My Strategic Objectives — Objective Progress'}
          {mode === 'kpi' && 'My Strategic Objectives — Objective KPI Alignment'}
          {mode === 'history' && 'My Strategic Objectives — Objective Performance History'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Strategic objectives assigned to {scope.root.name}. Centrally approved objectives cannot be modified; you may
          record authorised progress updates and management comments for your department.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Assigned Objectives" value={objectives.length} tone="blue" />
        <MetricTile label="Average Achievement" value={`${stats.avg}%`} tone="emerald" />
        <MetricTile label="On Track / Completed" value={`${stats.onTrack} / ${stats.completed}`} tone="purple" />
        <MetricTile label="Underperforming" value={stats.underperforming.length} hint="Below 75% or delayed" tone="rose" />
      </div>

      <InfoNote>
        Objectives, targets and deadlines are centrally approved by the SPDO and university leadership. You can view all
        objectives assigned to your department and record progress updates with management comments; title, target,
        deadline, alignment and ownership remain read-only.
      </InfoNote>

      {objectives.length === 0 ? (
        <EmptyState
          title="No objectives assigned"
          description="No strategic objectives are currently assigned to your department."
        />
      ) : mode === 'kpi' ? (
        <div className="space-y-4">
          {objectives.map((objective) => {
            const kpis = linkedKpis(objective.id);
            const targetAvg = average(kpis.map((kpi) => Number(kpi.annualTarget || 0)));
            return (
              <div key={objective.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-[#1166A5]">{objective.code} · {pillarName(objective.pillarId)}</p>
                    <h3 className="text-sm font-bold text-[#12324D]">{objective.title}</h3>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective Progress</p>
                    <p className="text-lg font-bold text-[#1166A5]">{objective.achievementPercent ?? 0}% / {objective.targetPercent}%</p>
                  </div>
                </div>
                {kpis.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                    No KPIs are aligned to this strategic objective in your department. Contact the SPDO to request KPI alignment.
                  </p>
                ) : (
                  <>
                    <div className="mt-3"><ProgressBar value={Number(objective.achievementPercent || 0)} /></div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-[#64748B]">
                            <th className="py-2">KPI</th>
                            <th className="py-2 text-right">Baseline</th>
                            <th className="py-2 text-right">Annual Target</th>
                            <th className="py-2 text-right">Current Actual</th>
                            <th className="py-2 text-right">Achievement</th>
                            <th className="py-2 text-center">Status</th>
                            <th className="py-2 text-right">Measurements</th>
                          </tr>
                        </thead>
                        <tbody>
                          {kpis.map((kpi) => {
                            const measurements = scope.measurements.filter((m) => m.kpiId === kpi.id);
                            return (
                              <tr key={kpi.id} className="border-b border-slate-100">
                                <td className="py-2">
                                  <p className="font-bold text-[#12324D]">{kpi.code}</p>
                                  <p className="text-[11px] text-[#64748B]">{kpi.title}</p>
                                </td>
                                <td className="py-2 text-right text-[#12324D]">{kpi.baselineValue} {kpi.unitLabel}</td>
                                <td className="py-2 text-right text-[#12324D]">{kpi.annualTarget} {kpi.unitLabel}</td>
                                <td className="py-2 text-right text-[#12324D]">{kpi.currentActual} {kpi.unitLabel}</td>
                                <td className="py-2 text-right font-bold text-[#1166A5]">{Number(kpi.achievementPercent || 0).toFixed(1)}%</td>
                                <td className="py-2 text-center"><StatusBadge status={kpi.status} /></td>
                                <td className="py-2 text-right text-[#12324D]">{measurements.length}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-[11px] text-[#64748B]">
                      Average annual target across aligned KPIs: {targetAvg} {scope.kpis[0]?.unitLabel || ''}.{' '}
                      <button
                        type="button"
                        onClick={() => navigate('/department/kpis/history')}
                        className="font-semibold text-[#1166A5] hover:underline"
                      >
                        Open KPI History
                      </button>
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : mode === 'history' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard title="Objective & Measurement Performance Trend" subtitle="Recorded objective achievement and KPI measurement history for your department" unit="%">
                <TrendLineChart
                  data={historyTrend}
                  xKey="period"
                  lines={[
                    { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                    { key: 'target', name: 'Reference Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
            </div>
            <div className="lg:col-span-5">
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <History className="h-4 w-4 text-[#1166A5]" /> Objective Progress Update Log
                </h3>
                <p className="text-[11px] text-[#64748B]">Audit-tracked progress updates recorded for objectives assigned to your department.</p>
                {progressHistory.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                    No progress updates have been recorded yet. Use “Update Progress” to record an authorised update.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-[330px] space-y-2 overflow-y-auto pr-1">
                    {progressHistory.map((entry) => (
                      <li key={entry.id} className="rounded-xl border border-slate-200 p-3 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#12324D]">{entry.action.replace(/_/g, ' ')}</span>
                          <span className="text-[10px] text-[#64748B]">{formatDate(entry.timestamp)}</span>
                        </div>
                        <p className="mt-1 text-[#64748B]">{entry.summary}</p>
                        <p className="mt-1 text-[10px] font-semibold text-[#1166A5]">{entry.actorName}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Objective Performance Snapshot</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-2">Objective</th>
                    <th className="py-2 text-right">Baseline</th>
                    <th className="py-2 text-right">Target</th>
                    <th className="py-2 text-right">Current</th>
                    <th className="py-2 text-right">Aligned KPIs</th>
                    <th className="py-2 text-right">Action Plans</th>
                    <th className="py-2 text-right">Reports</th>
                    <th className="py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {objectives.map((o) => (
                    <tr key={o.id} className="border-b border-slate-100">
                      <td className="py-2">
                        <p className="font-bold text-[#12324D]">{o.code}</p>
                        <p className="text-[11px] text-[#64748B]">{o.title}</p>
                      </td>
                      <td className="py-2 text-right text-[#12324D]">{o.baselinePercent ?? 0}%</td>
                      <td className="py-2 text-right text-[#12324D]">{o.targetPercent}%</td>
                      <td className="py-2 text-right font-bold text-[#1166A5]">{o.achievementPercent ?? 0}%</td>
                      <td className="py-2 text-right text-[#12324D]">{linkedKpis(o.id).length}</td>
                      <td className="py-2 text-right text-[#12324D]">{linkedPlans(o.id).length}</td>
                      <td className="py-2 text-right text-[#12324D]">{linkedReports(o.id).length}</td>
                      <td className="py-2 text-center"><StatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Last progress update: {objectives.find((o) => o.progressUpdatedAt)?.progressUpdatedAt ? formatDate(objectives.find((o) => o.progressUpdatedAt)?.progressUpdatedAt) : '—'} by{' '}
              {objectives.find((o) => o.progressUpdatedBy)?.progressUpdatedBy || '—'}.
            </p>
          </div>
        </div>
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
                <div><span className="text-[#64748B]">Linked KPIs: </span><span className="font-semibold text-[#12324D]">{linkedKpis(o.id).length}</span></div>
                <div><span className="text-[#64748B]">Action Plans: </span><span className="font-semibold text-[#12324D]">{linkedPlans(o.id).length}</span></div>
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
            exportFilename={`department-objectives-${mode}`}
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
              <span className="text-xs font-semibold text-[#1166A5]">{detail.achievementPercent ?? 0}% achieved of {detail.targetPercent}% target</span>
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
                      <span className="font-semibold text-[#1166A5]">{Number(kpi.achievementPercent || 0).toFixed(1)}%</span>
                    </li>
                  ))}
                  {linkedKpis(detail.id).length === 0 && <li className="text-[#64748B]">No KPIs linked.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Action Plans, Activities & Evidence</p>
                <p className="mt-2 text-[11px] text-[#64748B]">
                  {linkedPlans(detail.id).length} action plan(s) · {linkedActivities(detail.id).length} activity(ies) · {linkedEvidence(detail).length} evidence document(s)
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
                onClick={() => { setDetail(null); navigate('/department/evidence/documents'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <FolderCheck className="h-3.5 w-3.5" /> View Evidence Repository
              </button>
              <button
                type="button"
                onClick={() => { setDetail(null); navigate('/department/kpis'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <Target className="h-3.5 w-3.5" /> View Linked KPIs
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
              <label htmlFor="dept-obj-progress" className="mb-1 block text-xs font-semibold">Achievement / Progress (%) *</label>
              <input
                id="dept-obj-progress"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={progressValue}
                onChange={(e) => setProgressValue(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">Current recorded progress: {updateTarget.achievementPercent ?? 0}%</p>
            </div>
            <div>
              <label htmlFor="dept-obj-comment" className="mb-1 block text-xs font-semibold">Management Comment</label>
              <textarea
                id="dept-obj-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Verified Q2 milestone completion with evidence attached."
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
