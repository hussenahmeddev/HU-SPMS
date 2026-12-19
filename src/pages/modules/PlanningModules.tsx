import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Gauge, Layers, Plus, Target } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import {
  ActionPlan,
  KPIDefinition,
  PlanActivity,
  StrategicObjective,
  StrategicPillar,
  StrategicPlan,
} from '@/types/domain';

// ------------------------------------------------------------------
// STRATEGIC PLANS & HIERARCHY VISUALIZER (Requirement 2)
// ------------------------------------------------------------------
export const StrategicPlansWorkspace: React.FC<{
  filterStatus?: StrategicPlan['status'] | 'all' | 'create' | 'priorities' | 'highlights';
  readOnlyPublic?: boolean;
}> = ({ filterStatus = 'all', readOnlyPublic = false }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canApprove } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(filterStatus === 'create');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan-2025-2030');

  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [startYear, setStartYear] = useState(2027);
  const [endYear, setEndYear] = useState(2031);
  const [summary, setSummary] = useState('');

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic plans." onRetry={() => refetch()} />;

  const plans = store.strategicPlans.filter((p) => {
    if (readOnlyPublic && filterStatus !== 'archived') return p.status === 'published';
    if (filterStatus === 'all' || filterStatus === 'create' || filterStatus === 'priorities' || filterStatus === 'highlights') return true;
    return p.status === filterStatus;
  });

  const activePlan = store.strategicPlans.find((p) => p.id === selectedPlanId) || store.strategicPlans[0];
  const planPillars = store.pillars.filter((pil) => pil.planId === activePlan?.id);
  const planObjectives = store.objectives.filter((o) => o.planId === activePlan?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {readOnlyPublic ? 'Published University Strategic Plans' : 'Strategic Plan Management & Hierarchy'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Strategic Plan → Strategic Pillars → Strategic Objectives → KPIs → Action Plans → Activities → Actual Accomplishments
          </p>
        </div>
        {!readOnlyPublic && canCreate('strategic_plans') && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Plus className="h-4 w-4" />
            Create Strategic Plan
          </button>
        )}
      </div>

      {/* Plans Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {plans.map((p) => (
          <div
            key={p.id}
            onClick={() => setSelectedPlanId(p.id)}
            className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-card transition ${
              activePlan?.id === p.id ? 'border-[#1166A5] ring-2 ring-[#1166A5]/15' : 'border-slate-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1166A5]">{p.code} · {p.version}</span>
              <StatusBadge status={p.status} />
            </div>
            <h3 className="mt-2 text-sm font-bold text-[#12324D]">{p.title}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{p.summary}</p>
            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#64748B]">Overall Progress</span>
                <span className="font-bold text-[#12324D]">{p.progressPercent}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-[#1166A5]" style={{ width: `${p.progressPercent}%` }} />
              </div>
            </div>
            {!readOnlyPublic && (
              <div className="mt-4 flex flex-wrap gap-2">
                {p.status === 'draft' && canCreate('strategic_plans') && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await spmsService.updateStrategicPlanStatus(p.id, 'under_review');
                      notify({ type: 'info', title: 'Submitted for Review' });
                    }}
                    className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
                  >
                    Submit for Review
                  </button>
                )}
                {p.status === 'under_review' && canApprove('strategic_plans') && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await spmsService.updateStrategicPlanStatus(p.id, 'approved', user?.fullName);
                      notify({ type: 'success', title: 'Strategic Plan Approved' });
                    }}
                    className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
                  >
                    Approve Plan
                  </button>
                )}
                {p.status === 'approved' && canApprove('strategic_plans') && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await spmsService.updateStrategicPlanStatus(p.id, 'published', user?.fullName);
                      notify({ type: 'success', title: 'Plan Published to University & Students' });
                    }}
                    className="rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Publish Plan
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Requirement 2 Strategic Hierarchy Visualizer */}
      {activePlan && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1166A5]">
                Strategic Alignment Cascade
              </span>
              <h3 className="text-base font-bold text-[#12324D]">{activePlan.title}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#64748B]">
              <span>Plan</span> <ArrowRight className="h-3 w-3" />
              <span>Pillars ({planPillars.length})</span> <ArrowRight className="h-3 w-3" />
              <span>Objectives ({planObjectives.length})</span> <ArrowRight className="h-3 w-3" />
              <span>KPIs ({store.kpis.length})</span> <ArrowRight className="h-3 w-3" />
              <span>Action Plans & Accomplishments</span>
            </div>
          </div>

          <div className="space-y-4">
            {planPillars.length === 0 ? (
              <p className="text-xs text-[#64748B]">No pillars linked to this plan yet. Add pillars in Strategic Pillars workspace.</p>
            ) : (
              planPillars.map((pil) => {
                const objs = planObjectives.filter((o) => o.pillarId === pil.id);
                return (
                  <div key={pil.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-[#1166A5] px-2 py-0.5 text-xs font-bold text-white">{pil.code}</span>
                        <h4 className="text-sm font-bold text-[#12324D]">{pil.title}</h4>
                      </div>
                      <span className="text-xs font-bold text-[#16A36A]">{pil.achievementPercent}% Achieved</span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {objs.map((obj) => {
                        const objKpis = store.kpis.filter((k) => k.objectiveId === obj.id);
                        const objPlans = store.actionPlans.filter((ap) => ap.objectiveId === obj.id);
                        return (
                          <div key={obj.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#1166A5]">{obj.code}</span>
                              <StatusBadge status={obj.status} />
                            </div>
                            <p className="mt-1 text-xs font-bold text-[#12324D]">{obj.title}</p>
                            <p className="mt-1 text-[11px] text-[#64748B]">Unit: {obj.assignedUnitName}</p>
                            <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px]">
                              <p className="font-semibold text-[#12324D]">
                                KPIs ({objKpis.length}):{' '}
                                <span className="font-normal text-[#64748B]">
                                  {objKpis.map((k) => `${k.code} (${k.achievementPercent}%)`).join(', ') || 'None'}
                                </span>
                              </p>
                              <p className="font-semibold text-[#12324D]">
                                Action Plans ({objPlans.length}):{' '}
                                <span className="font-normal text-[#64748B]">
                                  {objPlans.map((ap) => `${ap.title} (${ap.completionPercent}%)`).join(', ') || 'None'}
                                </span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create New Strategic Plan">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await spmsService.createStrategicPlan({
              code,
              title,
              periodLabel: `${startYear}–${endYear}`,
              startYear,
              endYear,
              status: 'draft',
              version: 'v1.0',
              ownerUnit: 'Strategic Planning & Development Office',
              progressPercent: 0,
              summary,
              priorities: ['Academic & Research Excellence'],
              outcomes: ['Measurable institutional performance uplift'],
            });
            notify({ type: 'success', title: 'Strategic Plan Draft Created', message: title });
            setTitle('');
            setCode('');
            setSummary('');
            setModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Plan Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="HU-SP-2030" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Year</label>
              <input type="number" value={startYear} onChange={(e) => setStartYear(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Year</label>
              <input type="number" value={endYear} onChange={(e) => setEndYear(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Strategic Plan Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Executive Summary *</label>
            <textarea required rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Draft Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// PILLARS & OBJECTIVES WORKSPACE
// ------------------------------------------------------------------
export const PillarsWorkspace: React.FC<{ openCreate?: boolean }> = ({ openCreate = false }) => {
  const { data: store, isLoading } = useSpmsData();
  const { canCreate } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [code, setCode] = useState('P5');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [weightPercent, setWeightPercent] = useState(15);

  if (isLoading || !store) return <DashboardSkeleton />;

  const columns: TableColumn<StrategicPillar>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    { key: 'title', header: 'Strategic Pillar', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
    { key: 'leadUnitName', header: 'Lead Unit', accessor: (r) => r.leadUnitName },
    { key: 'weightPercent', header: 'Weight (%)', accessor: (r) => r.weightPercent, align: 'right' },
    { key: 'achievementPercent', header: 'Achievement (%)', accessor: (r) => r.achievementPercent, align: 'right', render: (r) => <span className="font-bold text-[#16A36A]">{r.achievementPercent}%</span> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Strategic Pillars</h2>
          <p className="text-xs text-[#64748B]">Core institutional pillars anchoring Haramaya University's strategic plan.</p>
        </div>
        {canCreate('pillars') && (
          <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4" /> Create Pillar
          </button>
        )}
      </div>

      <DataTable data={store.pillars} columns={columns} rowKey={(r) => r.id} exportFilename="hu-strategic-pillars" />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Strategic Pillar">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await spmsService.createPillar({
              planId: store.strategicPlans[0]?.id || 'plan-2025-2030',
              code,
              title,
              description,
              weightPercent,
              achievementPercent: 0,
              leadUnitName: 'Strategic Planning & Development Office',
            });
            notify({ type: 'success', title: 'Pillar Created', message: title });
            setTitle('');
            setDescription('');
            setModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Weight (%)</label>
              <input type="number" value={weightPercent} onChange={(e) => setWeightPercent(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Pillar Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Description *</label>
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Pillar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const ObjectivesWorkspace: React.FC<{ openCreate?: boolean; scopeToUnit?: boolean }> = ({
  openCreate = false,
  scopeToUnit = false,
}) => {
  const { data: store, isLoading } = useSpmsData();
  const { user, canCreate } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [code, setCode] = useState('SO-4.2');
  const [title, setTitle] = useState('');
  const [pillarId, setPillarId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [outcome, setOutcome] = useState('');

  const resolvedPillarId =
    store?.pillars.some((p) => p.id === pillarId) ? pillarId : store?.pillars[0]?.id || '';
  const resolvedUnitId =
    store?.orgUnits.some((u) => u.id === unitId) ? unitId : store?.orgUnits[0]?.id || '';

  if (isLoading || !store) return <DashboardSkeleton />;

  const objectives = store.objectives.filter((o) =>
    scopeToUnit && user?.role === 'DEPARTMENT_HEAD'
      ? o.assignedUnitId === user.orgUnitId || o.assignedUnitId === 'org-cci'
      : true
  );

  const columns: TableColumn<StrategicObjective>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    { key: 'title', header: 'Strategic Objective', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
    { key: 'assignedUnitName', header: 'Assigned Unit', accessor: (r) => r.assignedUnitName },
    { key: 'expectedOutcome', header: 'Expected Outcome', accessor: (r) => r.expectedOutcome },
    { key: 'achievementPercent', header: 'Progress', accessor: (r) => r.achievementPercent, render: (r) => `${r.achievementPercent}% / ${r.targetPercent}%` },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Strategic Objectives & Assignments</h2>
          <p className="text-xs text-[#64748B]">Track strategic objectives, expected outcomes, unit ownership, and progress.</p>
        </div>
        {canCreate('objectives') && (
          <button type="button" onClick={() => setModalOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4" /> Create Objective
          </button>
        )}
      </div>

      <DataTable data={objectives} columns={columns} rowKey={(r) => r.id} exportFilename="hu-strategic-objectives" />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Strategic Objective">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const effectiveUnitId = resolvedUnitId;
            const unit = store.orgUnits.find((u) => u.id === effectiveUnitId);
            await spmsService.createObjective({
              planId: store.strategicPlans[0]?.id || '',
              pillarId: resolvedPillarId,
              code,
              title,
              description: title,
              expectedOutcome: outcome,
              assignedUnitId: effectiveUnitId,
              assignedUnitName: unit?.name || 'Haramaya University',
              targetPercent: 85,
              achievementPercent: 0,
              status: 'on_track',
            });
            notify({ type: 'success', title: 'Objective Created', message: code });
            setTitle('');
            setOutcome('');
            setModalOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Objective Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Pillar</label>
              <select value={resolvedPillarId} onChange={(e) => setPillarId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.pillars.map((p) => <option key={p.id} value={p.id}>{p.code}: {p.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Unit</label>
              <select value={resolvedUnitId} onChange={(e) => setUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Objective Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Expected Outcome *</label>
            <input required value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Objective</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// ACTION PLANS & ACTIVITIES WORKSPACE (Requirement 1 & 2)
// ------------------------------------------------------------------
export const ActionPlansWorkspace: React.FC<{
  mode?: 'plans' | 'create' | 'activities' | 'completed' | 'overdue' | 'quarterly' | 'midterm' | 'annual';
}> = ({ mode = 'plans' }) => {
  const { data: store, isLoading } = useSpmsData();
  const { user, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const [planModal, setPlanModal] = useState(mode === 'create');
  const [title, setTitle] = useState('');
  const [periodType, setPeriodType] = useState<ActionPlan['periodType']>(
    mode === 'quarterly' || mode === 'midterm' || mode === 'annual' ? mode : 'quarterly'
  );
  const [orgUnitId, setOrgUnitId] = useState(user?.orgUnitId || 'org-se');

  if (isLoading || !store) return <DashboardSkeleton />;

  const showActivities = mode === 'activities' || mode === 'completed' || mode === 'overdue';

  const activities = store.activities.filter((a) => {
    if (user?.role === 'DEPARTMENT_HEAD' && a.orgUnitId !== user.orgUnitId) return false;
    if (mode === 'completed') return a.status === 'completed';
    if (mode === 'overdue') return a.status === 'overdue';
    return true;
  });

  const actionPlans = store.actionPlans.filter((ap) => {
    if (mode === 'quarterly' || mode === 'midterm' || mode === 'annual') return ap.periodType === mode;
    if (user?.role === 'DEPARTMENT_HEAD') return ap.orgUnitId === user.orgUnitId || ap.orgUnitId === 'org-cci';
    return true;
  });

  const planColumns: TableColumn<ActionPlan>[] = [
    { key: 'title', header: 'Action Plan', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
    { key: 'orgUnitName', header: 'Organizational Unit', accessor: (r) => r.orgUnitName },
    { key: 'periodType', header: 'Cycle', accessor: (r) => r.periodType, render: (r) => <StatusBadge status={r.periodType} /> },
    { key: 'reportingPeriod', header: 'Period', accessor: (r) => r.reportingPeriod },
    { key: 'completionPercent', header: 'Completion', accessor: (r) => r.completionPercent, render: (r) => `${r.completionPercent}%` },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  const activityColumns: TableColumn<PlanActivity>[] = [
    { key: 'title', header: 'Activity', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
    { key: 'milestone', header: 'Milestone / Deliverable', accessor: (r) => `${r.milestone} ${r.deliverable}`, render: (r) => <div><p className="font-medium">{r.milestone}</p><p className="text-[11px] text-[#64748B]">{r.deliverable}</p></div> },
    { key: 'orgUnitName', header: 'Unit', accessor: (r) => r.orgUnitName },
    { key: 'progress', header: 'Target vs Actual', accessor: (r) => `${r.actualValue} / ${r.targetValue}` },
    { key: 'dueDate', header: 'Due Date', accessor: (r) => r.dueDate },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Update',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canUpdate('action_plans') && r.status !== 'completed' ? (
          <button
            type="button"
            onClick={async () => {
              await spmsService.updateActivityStatus(r.id, 'completed', r.targetValue);
              notify({ type: 'success', title: 'Activity Completed', message: r.title });
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Done
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {showActivities ? `Action Plan Activities (${mode.toUpperCase()})` : `${mode === 'quarterly' ? 'Quarterly' : mode === 'midterm' ? 'Midterm' : mode === 'annual' ? 'Annual' : 'Institutional'} Action Plan Management`}
          </h2>
          <p className="text-xs text-[#64748B]">Define activities, milestones, deliverables, targets, and implementation timelines.</p>
        </div>
        {canCreate('action_plans') && (
          <button type="button" onClick={() => setPlanModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4" /> Create Action Plan
          </button>
        )}
      </div>

      {showActivities ? (
        <DataTable data={activities} columns={activityColumns} rowKey={(r) => r.id} exportFilename={`hu-activities-${mode}`} />
      ) : (
        <DataTable data={actionPlans} columns={planColumns} rowKey={(r) => r.id} exportFilename={`hu-action-plans-${mode}`} />
      )}

      <Modal open={planModal} onClose={() => setPlanModal(false)} title="Create Action Plan">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const effUnitId = store.orgUnits.some((u) => u.id === orgUnitId)
              ? orgUnitId
              : store.orgUnits[0]?.id || '';
            const unit = store.orgUnits.find((u) => u.id === effUnitId);
            await spmsService.createActionPlan({
              objectiveId: store.objectives[0]?.id || '',
              orgUnitId: effUnitId,
              orgUnitName: unit?.name || 'Haramaya University',
              title,
              periodType,
              reportingPeriod: `FY 2026/27 ${periodType.toUpperCase()}`,
              status: 'active',
              completionPercent: 0,
              budgetAllocatedEtb: 1200000,
              startDate: '2026-12-01',
              endDate: '2027-06-30',
            });
            notify({ type: 'success', title: 'Action Plan Created', message: title });
            setTitle('');
            setPlanModal(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Action Plan Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Period Type</label>
              <select value={periodType} onChange={(e) => setPeriodType(e.target.value as ActionPlan['periodType'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="quarterly">Quarterly</option>
                <option value="midterm">Midterm</option>
                <option value="annual">Annual</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Organizational Unit</label>
              <select
                value={store.orgUnits.some((u) => u.id === orgUnitId) ? orgUnitId : store.orgUnits[0]?.id || ''}
                onChange={(e) => setOrgUnitId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPlanModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Create Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// KPI MONITORING ENGINE (Requirement 4)
// ------------------------------------------------------------------
export const KpiWorkspace: React.FC<{
  mode?: 'library' | 'create' | 'actuals' | 'gaps' | 'history';
}> = ({ mode = 'library' }) => {
  const { data: store, isLoading } = useSpmsData();
  const { user, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(mode === 'create');
  const [measureKpi, setMeasureKpi] = useState<KPIDefinition | null>(null);
  const [actualVal, setActualVal] = useState('');
  const [notes, setNotes] = useState('');

  // Create KPI fields
  const [code, setCode] = useState('KPI-NEW-01');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KPIDefinition['category']>('Academic Excellence');
  const [unitType, setUnitType] = useState<KPIDefinition['unitType']>('percentage');
  const [baseline, setBaseline] = useState(50);
  const [annualTarget, setAnnualTarget] = useState(90);
  const [orgUnitId, setOrgUnitId] = useState('');

  if (isLoading || !store) return <DashboardSkeleton />;

  const resolvedKpiUnitId =
    store.orgUnits.some((u) => u.id === orgUnitId) ? orgUnitId : store.orgUnits[0]?.id || '';

  const kpis = store.kpis.filter((k) => {
    if (mode === 'gaps') return k.achievementPercent < 85;
    if (user?.role === 'DEPARTMENT_HEAD') return k.orgUnitId === user.orgUnitId;
    return true;
  });

  const columns: TableColumn<KPIDefinition>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'KPI Definition',
      accessor: (r) => `${r.title} ${r.category}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.category} · {r.unitType.toUpperCase()}</p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Owner Unit', accessor: (r) => r.orgUnitName },
    { key: 'baseline', header: 'Baseline', accessor: (r) => `${r.baselineValue} ${r.unitLabel}`, align: 'right' },
    { key: 'q2Target', header: 'Q2 Target', accessor: (r) => `${r.q2Target} ${r.unitLabel}`, align: 'right' },
    { key: 'currentActual', header: 'Actual', accessor: (r) => `${r.currentActual} ${r.unitLabel}`, align: 'right' },
    {
      key: 'achievementPercent',
      header: 'Achievement',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => <span className="font-bold text-[#1166A5]">{r.achievementPercent}%</span>,
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Measure',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canUpdate('kpis') ? (
          <button
            type="button"
            onClick={() => {
              setMeasureKpi(r);
              setActualVal(String(r.currentActual));
            }}
            className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            Record Actual
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'gaps' ? 'KPI Performance Gap Analysis' : 'University KPI Monitoring Engine'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Supports Percentage, Numerical, Currency, Binary & Milestone indicators with Target vs Actual comparison.
          </p>
        </div>
        {canCreate('kpis') && (
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4" /> Register KPI
          </button>
        )}
      </div>

      <ChartCard title="KPI Target vs Actual Achievement (%)" subtitle="Real-time comparison across monitored indicators" unit="%">
        <ComparisonBarChart
          data={kpis.map((k) => ({ name: k.code, achievement: k.achievementPercent, benchmark: 100 }))}
          xKey="name"
          bars={[
            { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
            { key: 'benchmark', name: 'Target Benchmark (%)', color: '#16A36A' },
          ]}
          height={220}
        />
      </ChartCard>

      <DataTable data={kpis} columns={columns} rowKey={(r) => r.id} exportFilename="hu-kpi-monitoring" />

      {/* Record Measurement Modal */}
      <Modal
        open={Boolean(measureKpi)}
        onClose={() => setMeasureKpi(null)}
        title={`Record Actual Measurement — ${measureKpi?.code}`}
        subtitle={measureKpi?.title}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!measureKpi) return;
            await spmsService.recordKPIMeasurement(measureKpi.id, {
              periodLabel: 'FY 2026/27 Q2',
              recordedValue: Number(actualVal),
              targetValue: measureKpi.q2Target,
              recordedBy: user?.fullName || 'Focal Person',
              notes,
            });
            notify({ type: 'success', title: 'KPI Measurement Recorded', message: `${measureKpi.code} updated.` });
            setMeasureKpi(null);
            setNotes('');
          }}
          className="space-y-4"
        >
          <div className="rounded-xl bg-slate-50 p-3 text-xs">
            Q2 Target: <strong>{measureKpi?.q2Target} {measureKpi?.unitLabel}</strong> · Annual Target: <strong>{measureKpi?.annualTarget} {measureKpi?.unitLabel}</strong>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Actual Recorded Value ({measureKpi?.unitLabel}) *</label>
            <input type="number" step="0.1" required value={actualVal} onChange={(e) => setActualVal(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Verification Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMeasureKpi(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Measurement</button>
          </div>
        </form>
      </Modal>

      {/* Register KPI Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register New University KPI">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const unit = store.orgUnits.find((u) => u.id === resolvedKpiUnitId);
            await spmsService.createKPI({
              code,
              title,
              category,
              objectiveId: store.objectives[0]?.id || '',
              orgUnitId: resolvedKpiUnitId,
              orgUnitName: unit?.name || 'Haramaya University',
              unitType,
              unitLabel: unitType === 'percentage' ? '%' : unitType === 'currency' ? 'ETB (M)' : 'units',
              baselineValue: baseline,
              annualTarget,
              q1Target: Math.round(annualTarget * 0.25),
              q2Target: Math.round(annualTarget * 0.5),
              q3Target: Math.round(annualTarget * 0.75),
              q4Target: annualTarget,
              currentActual: baseline,
              achievementPercent: Math.round((baseline / Math.max(1, annualTarget)) * 100),
              status: 'on_track',
            });
            notify({ type: 'success', title: 'KPI Registered', message: code });
            setTitle('');
            setCreateOpen(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">KPI Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Type</label>
              <select value={unitType} onChange={(e) => setUnitType(e.target.value as KPIDefinition['unitType'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="percentage">Percentage</option>
                <option value="number">Numerical Value</option>
                <option value="currency">Currency (ETB)</option>
                <option value="binary">Binary Indicator</option>
                <option value="milestone">Milestone-based</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">KPI Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as KPIDefinition['category'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="Academic Excellence">Academic Excellence</option>
                <option value="Research & Innovation">Research & Innovation</option>
                <option value="Community Engagement">Community Engagement</option>
                <option value="Institutional Governance">Institutional Governance</option>
                <option value="Finance & Infrastructure">Finance & Infrastructure</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Unit</label>
              <select value={resolvedKpiUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Baseline</label>
              <input type="number" value={baseline} onChange={(e) => setBaseline(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Annual Target</label>
              <input type="number" value={annualTarget} onChange={(e) => setAnnualTarget(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save KPI</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
