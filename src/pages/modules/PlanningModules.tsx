import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Eye, Gauge, Layers, Plus, Target } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import {
  ActionPlan,
  KPIDefinition,
  KPIMeasurement,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'period' | 'progress' | 'title'>('period');
  const [detailPlan, setDetailPlan] = useState<StrategicPlan | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic plans." onRetry={() => refetch()} />;

  const basePlans = store.strategicPlans.filter((p) => {
    if (readOnlyPublic && filterStatus !== 'archived') return p.status === 'published';
    if (filterStatus === 'all' || filterStatus === 'create' || filterStatus === 'priorities' || filterStatus === 'highlights') return true;
    return p.status === filterStatus;
  });
  const plans = basePlans
    .filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${p.title} ${p.code} ${p.periodLabel} ${p.summary} ${p.ownerUnit}`
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'progress') return b.progressPercent - a.progressPercent;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return b.startYear - a.startYear;
    });

  const activePlan = store.strategicPlans.find((p) => p.id === selectedPlanId) || store.strategicPlans[0];
  const planPillars = store.pillars.filter((pil) => pil.planId === activePlan?.id);
  const planObjectives = store.objectives.filter((o) => o.planId === activePlan?.id);

  if (filterStatus === 'priorities') return <PrioritiesView store={store} plans={basePlans} />;

  const transitionPlan = async (
    plan: StrategicPlan,
    next: 'under_review' | 'approved' | 'published',
  ) => {
    if (statusBusyId) return;
    setStatusBusyId(plan.id);
    try {
      await spmsService.updateStrategicPlanStatus(
        plan.id,
        next,
        next === 'under_review' ? undefined : user?.fullName,
      );
      notify({
        type: next === 'under_review' ? 'info' : 'success',
        title:
          next === 'under_review'
            ? 'Submitted for Review'
            : next === 'approved'
              ? 'Strategic Plan Approved'
              : 'Plan Published to University & Students',
        message: plan.title,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Plan Status Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update the plan status. Please try again.',
      });
    } finally {
      setStatusBusyId(null);
    }
  };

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

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card">
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search strategic plans by title, code, period or summary..."
          aria-label="Search strategic plans"
          className="min-w-56 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter plans by status"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="under_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'period' | 'progress' | 'title')}
          aria-label="Sort plans"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="period">Newest Period First</option>
          <option value="progress">Highest Progress First</option>
          <option value="title">Title (A–Z)</option>
        </select>
        <span className="ml-auto text-[11px] font-semibold text-[#64748B]">
          {plans.length} of {basePlans.length} plan(s)
        </span>
      </div>

      {/* Plans Cards */}
      {plans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#12324D]">No strategic plans match the current search or filters.</p>
          <p className="mt-1 text-xs text-[#64748B]">Clear the search text or reset the status filter to see all plans.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            Clear Filters
          </button>
        </div>
      ) : (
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
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDetailPlan(p);
                }}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
              >
                View Details
              </button>
              {!readOnlyPublic && p.status === 'draft' && canCreate('strategic_plans') && (
                <button
                  type="button"
                  disabled={statusBusyId === p.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void transitionPlan(p, 'under_review');
                  }}
                  className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] disabled:opacity-60"
                >
                  Submit for Review
                </button>
              )}
              {!readOnlyPublic && p.status === 'under_review' && canApprove('strategic_plans') && (
                <button
                  type="button"
                  disabled={statusBusyId === p.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void transitionPlan(p, 'approved');
                  }}
                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] disabled:opacity-60"
                >
                  Approve Plan
                </button>
              )}
              {!readOnlyPublic && p.status === 'approved' && canApprove('strategic_plans') && (
                <button
                  type="button"
                  disabled={statusBusyId === p.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void transitionPlan(p, 'published');
                  }}
                  className="rounded-lg bg-[#1166A5] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
                >
                  Publish Plan
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      )}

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

      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        title={detailPlan?.title || 'Strategic Plan Details'}
        subtitle={
          detailPlan
            ? `${detailPlan.code} · ${detailPlan.periodLabel} · ${detailPlan.version} · Owner: ${detailPlan.ownerUnit}`
            : undefined
        }
        size="xl"
      >
        {detailPlan &&
          (() => {
            const dPillars = store.pillars.filter((pil) => pil.planId === detailPlan.id);
            const dObjectives = store.objectives.filter((o) => o.planId === detailPlan.id);
            const dObjectiveIds = dObjectives.map((o) => o.id);
            const dKpis = store.kpis.filter((k) => dObjectiveIds.includes(k.objectiveId));
            const dActionPlans = store.actionPlans.filter((ap) => dObjectiveIds.includes(ap.objectiveId));
            const otherPlans = store.strategicPlans.filter((p) => p.id !== detailPlan.id);
            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={detailPlan.status} />
                    <span className="text-[11px] text-[#64748B]">
                      {detailPlan.startYear}–{detailPlan.endYear} · Updated{' '}
                      {detailPlan.updatedAt ? new Date(detailPlan.updatedAt).toLocaleDateString() : 'n/a'}
                    </span>
                    {detailPlan.approvedBy && (
                      <span className="text-[11px] text-[#64748B]">Approved by {detailPlan.approvedBy}</span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-[#1166A5]">{detailPlan.progressPercent}% overall progress</span>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Executive Summary</h4>
                  <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-[#12324D]">{detailPlan.summary}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] text-[#64748B]">Strategic Pillars</p>
                    <p className="text-xl font-bold text-[#12324D]">{dPillars.length}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] text-[#64748B]">Strategic Objectives</p>
                    <p className="text-xl font-bold text-[#12324D]">{dObjectives.length}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] text-[#64748B]">Linked KPIs</p>
                    <p className="text-xl font-bold text-[#1166A5]">{dKpis.length}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] text-[#64748B]">Action Plans</p>
                    <p className="text-xl font-bold text-[#16A36A]">{dActionPlans.length}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Strategic Priorities</h4>
                    {detailPlan.priorities.length === 0 ? (
                      <p className="mt-1 text-xs text-[#64748B]">No priorities recorded for this plan.</p>
                    ) : (
                      <ul className="mt-1 space-y-1.5 text-xs text-[#12324D]">
                        {detailPlan.priorities.map((priority) => (
                          <li key={priority} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1166A5]" />
                            {priority}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Expected Outcomes</h4>
                    {detailPlan.outcomes.length === 0 ? (
                      <p className="mt-1 text-xs text-[#64748B]">No outcomes recorded for this plan.</p>
                    ) : (
                      <ul className="mt-1 space-y-1.5 text-xs text-[#12324D]">
                        {detailPlan.outcomes.map((outcome) => (
                          <li key={outcome} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#16A36A]" />
                            {outcome}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Pillars & Objectives Implementation Status
                  </h4>
                  {dPillars.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                      No pillars are linked to this plan.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {dPillars.map((pil) => {
                        const pilObjs = dObjectives.filter((o) => o.pillarId === pil.id);
                        return (
                          <div key={pil.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-[#12324D]">
                                <span className="mr-2 rounded bg-[#1166A5] px-1.5 py-0.5 text-[10px] font-bold text-white">{pil.code}</span>
                                {pil.title}
                              </p>
                              <span className="font-bold text-[#16A36A]">{pil.achievementPercent}%</span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#64748B]">
                              Lead: {pil.leadUnitName} · Weight {pil.weightPercent}% · Objectives: {pilObjs.length}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Historical / Period Comparison
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                        <tr>
                          <th className="px-3 py-2">Plan</th>
                          <th className="px-3 py-2">Period</th>
                          <th className="px-3 py-2">Version</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Progress</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-t border-slate-100 bg-sky-50/50 font-semibold">
                          <td className="px-3 py-2 text-[#12324D]">{detailPlan.title} (current view)</td>
                          <td className="px-3 py-2">{detailPlan.periodLabel}</td>
                          <td className="px-3 py-2">{detailPlan.version}</td>
                          <td className="px-3 py-2"><StatusBadge status={detailPlan.status} /></td>
                          <td className="px-3 py-2 text-right text-[#1166A5]">{detailPlan.progressPercent}%</td>
                        </tr>
                        {otherPlans.map((p) => (
                          <tr key={p.id} className="border-t border-slate-100">
                            <td className="px-3 py-2">{p.title}</td>
                            <td className="px-3 py-2">{p.periodLabel}</td>
                            <td className="px-3 py-2">{p.version}</td>
                            <td className="px-3 py-2"><StatusBadge status={p.status} /></td>
                            <td className="px-3 py-2 text-right">{p.progressPercent}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {otherPlans.length === 0 && (
                    <p className="mt-2 text-[11px] text-[#64748B]">
                      No other strategic plan periods are recorded for historical comparison.
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// STRATEGIC PRIORITIES VIEW
// ------------------------------------------------------------------
interface PrioritiesStore {
  strategicPlans: StrategicPlan[];
  pillars: StrategicPillar[];
  objectives: StrategicObjective[];
  kpis: KPIDefinition[];
  actionPlans: ActionPlan[];
}

const PrioritiesView: React.FC<{ store: PrioritiesStore; plans: StrategicPlan[] }> = ({ store, plans }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'weight' | 'achievement' | 'title'>('weight');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<StrategicPillar | null>(null);

  const average = (values: number[]) =>
    values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : 0;

  const rows = store.pillars.map((pillar) => {
    const objectives = store.objectives.filter((objective) => objective.pillarId === pillar.id);
    const achievement = average(objectives.map((objective) => objective.achievementPercent));
    const status: StrategicObjective['status'] =
      achievement >= 100 ? 'completed' : achievement >= 85 ? 'on_track' : achievement >= 70 ? 'at_risk' : 'delayed';
    const plan = store.strategicPlans.find((item) => item.id === pillar.planId);
    return {
      pillar,
      objectives,
      achievement,
      status,
      plan,
      alignment: objectives.length ? 'Linked to objective hierarchy' : 'No objectives linked',
    };
  });

  const filtered = rows
    .filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (search.trim()) {
        const haystack = `${row.pillar.code} ${row.pillar.title} ${row.pillar.description} ${row.plan?.code || ''} ${row.alignment}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const direction = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'title') return a.pillar.title.localeCompare(b.pillar.title) * direction;
      if (sortBy === 'achievement') return (a.achievement - b.achievement) * direction;
      return (a.pillar.weightPercent - b.pillar.weightPercent) * direction;
    });

  const weightedAchievement = rows.length
    ? average(rows.map((row) => row.achievement * row.pillar.weightPercent)) /
      average(rows.map((row) => row.pillar.weightPercent))
    : 0;
  const atRisk = rows.filter((row) => row.status === 'at_risk' || row.status === 'delayed').length;

  const columns: TableColumn<(typeof rows)[number]>[] = [
    { key: 'code', header: 'Priority Code', accessor: (row) => row.pillar.code },
    {
      key: 'title',
      header: 'Strategic Priority',
      accessor: (row) => row.pillar.title,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.pillar.title}</p>
          <p className="text-[11px] text-[#64748B]">{row.plan?.code || 'No plan'} · {row.alignment}</p>
        </div>
      ),
    },
    { key: 'leadUnitName', header: 'Lead Unit', accessor: (row) => row.pillar.leadUnitName },
    { key: 'weightPercent', header: 'Weight (%)', accessor: (row) => row.pillar.weightPercent, align: 'right' },
    {
      key: 'achievement',
      header: 'Achievement (%)',
      accessor: (row) => row.achievement,
      align: 'right',
      render: (row) => <span className="font-bold text-[#16A36A]">{row.achievement}%</span>,
    },
    { key: 'objectives', header: 'Objectives', accessor: (row) => row.objectives.length, align: 'right' },
    { key: 'status', header: 'Status', accessor: (row) => row.status, render: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (row) => row.pillar.id,
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row.pillar)}
          className="rounded-lg bg-[#1166A5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#07518C]"
        >
          Details
        </button>
      ),
    },
  ];

  const selectedObjectives = selected ? store.objectives.filter((objective) => objective.pillarId === selected.id) : [];
  const selectedKpis = selected ? store.kpis.filter((kpi) => selectedObjectives.some((objective) => objective.id === kpi.objectiveId)) : [];
  const selectedPlans = selected ? store.actionPlans.filter((plan) => selectedObjectives.some((objective) => objective.id === plan.objectiveId)) : [];
  const priorPlan = selected
    ? [...store.strategicPlans]
        .filter((plan) => plan.code === (store.strategicPlans.find((item) => item.id === selected.planId)?.code || '') && plan.id !== selected.planId)
        .sort((a, b) => b.startYear - a.startYear)[0]
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Strategic Priorities</h2>
          <p className="text-xs text-[#64748B]">
            Institutional priorities, alignment to the objective hierarchy and implementation status.
          </p>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D]">
          {rows.length} priority{rows.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Weighted Priority Achievement', value: `${weightedAchievement}%`, tone: 'text-[#1166A5]' },
          { label: 'Priorities at Risk', value: atRisk, tone: 'text-amber-700' },
          { label: 'Linked Objectives', value: store.objectives.length, tone: 'text-emerald-700' },
          { label: 'Approved Plans', value: plans.filter((plan) => plan.status === 'approved' || plan.status === 'published').length, tone: 'text-purple-700' },
        ].map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">{tile.label}</p>
            <p className={`mt-1.5 text-2xl font-bold ${tile.tone}`}>{tile.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <ChartCard title="Priority Weight vs Achievement" subtitle="Institutional weight and verified achievement" unit="%">
            <ComparisonBarChart
              data={rows.map((row) => ({
                name: row.pillar.code,
                weight: row.pillar.weightPercent,
                achievement: row.achievement,
              }))}
              xKey="name"
              bars={[
                { key: 'weight', name: 'Weight (%)', color: '#94A3B8' },
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Priority Register</h3>
                <p className="text-xs text-[#64748B]">Search, filter and sort institutional priorities</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Search priorities"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search priorities..."
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                />
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="on_track">On Track</option>
                  <option value="at_risk">At Risk</option>
                  <option value="delayed">Delayed</option>
                  <option value="completed">Completed</option>
                </select>
                <select
                  aria-label="Sort priorities"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as 'weight' | 'achievement' | 'title')}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="weight">Sort by Weight</option>
                  <option value="achievement">Sort by Achievement</option>
                  <option value="title">Sort by Title</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'))}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#12324D]"
                >
                  {sortDir === 'asc' ? 'Ascending' : 'Descending'}
                </button>
              </div>
            </div>
            <div className="mt-4">
              <DataTable
                data={filtered}
                columns={columns}
                rowKey={(row) => row.pillar.id}
                exportFilename="hu-strategic-priorities"
                searchPlaceholder="Search priorities..."
              />
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Strategic Priority Details'}
        subtitle={selected ? `${selected.code} · ${store.strategicPlans.find((item) => item.id === selected.planId)?.code || 'No plan'}` : undefined}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#64748B]">{selected.description}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Weight</p>
                <p className="text-lg font-bold text-[#12324D]">{selected.weightPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Achievement</p>
                <p className="text-lg font-bold text-[#16A36A]">
                  {average(selectedObjectives.map((objective) => objective.achievementPercent))}%
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Objectives</p>
                <p className="text-lg font-bold text-[#12324D]">{selectedObjectives.length}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">KPIs / Action Plans</p>
                <p className="text-lg font-bold text-[#12324D]">
                  {selectedKpis.length} / {selectedPlans.length}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#12324D]">Alignment & Implementation Status</p>
                <StatusBadge status={selectedObjectives.length ? (average(selectedObjectives.map((o) => o.achievementPercent)) >= 85 ? 'on_track' : 'at_risk') : 'delayed'} />
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {selectedObjectives.length
                  ? 'The priority is fully linked to the objective hierarchy. Objective progress is derived from the linked KPI library and action plans.'
                  : 'No objectives are linked to this priority. Link objectives before the next review cycle.'}
              </p>
            </div>

            <div className="overflow-x-auto">
              <DataTable
                data={selectedObjectives}
                columns={[
                  { key: 'code', header: 'Objective Code', accessor: (o) => o.code },
                  { key: 'title', header: 'Objective', accessor: (o) => o.title, render: (o) => <span className="font-semibold text-[#12324D]">{o.title}</span> },
                  { key: 'assignedUnitName', header: 'Unit', accessor: (o) => o.assignedUnitName },
                  { key: 'targetPercent', header: 'Target (%)', accessor: (o) => o.targetPercent, align: 'right' },
                  { key: 'achievementPercent', header: 'Achieved (%)', accessor: (o) => o.achievementPercent, align: 'right', render: (o) => <span className="font-bold text-[#16A36A]">{o.achievementPercent}%</span> },
                  { key: 'status', header: 'Status', accessor: (o) => o.status, render: (o) => <StatusBadge status={o.status} /> },
                ]}
                rowKey={(o) => o.id}
                exportFilename="hu-priority-objectives"
              />
            </div>

            {priorPlan && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-[11px] text-sky-900">
                <p className="font-bold">Historical Plan Comparison</p>
                <p className="mt-1">
                  Prior plan {priorPlan.code} ({priorPlan.version}, {priorPlan.startYear}–{priorPlan.endYear}) had an overall
                  progress of {priorPlan.progressPercent}%. Current priority achievement is{' '}
                  {average(selectedObjectives.map((objective) => objective.achievementPercent))}%. Differences reflect the
                  current reporting period and linked KPI/action plan records.
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// PILLARS & OBJECTIVES WORKSPACE
// ------------------------------------------------------------------
export const PillarsWorkspace: React.FC<{ openCreate?: boolean }> = ({ openCreate = false }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canCreate, canExport } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [code, setCode] = useState('P5');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [weightPercent, setWeightPercent] = useState(15);
  const [selectedPillar, setSelectedPillar] = useState<StrategicPillar | null>(null);
  const [saving, setSaving] = useState(false);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic pillars." onRetry={() => refetch()} />;

  const planName = (planId: string) =>
    store.strategicPlans.find((p) => p.id === planId)?.title || 'Unassigned Plan';

  const columns: TableColumn<StrategicPillar>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Strategic Pillar',
      accessor: (r) => `${r.title} ${r.leadUnitName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{planName(r.planId)}</p>
        </div>
      ),
    },
    { key: 'leadUnitName', header: 'Lead Unit', accessor: (r) => r.leadUnitName },
    { key: 'weightPercent', header: 'Weight (%)', accessor: (r) => r.weightPercent, align: 'right' },
    {
      key: 'achievementPercent',
      header: 'Achievement (%)',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <span className={`font-bold ${r.achievementPercent >= 80 ? 'text-[#16A36A]' : r.achievementPercent >= 60 ? 'text-amber-600' : 'text-[#DC4652]'}`}>
          {r.achievementPercent}%
        </span>
      ),
    },
    {
      key: 'objectivesCount',
      header: 'Objectives',
      accessor: (r) => store.objectives.filter((o) => o.pillarId === r.id).length,
      align: 'right',
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedPillar(r);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          <Eye className="h-3 w-3" /> View
        </button>
      ),
    },
  ];

  const pillarFilters = [
    {
      key: 'leadUnit',
      label: 'Lead Unit',
      options: Array.from(new Set(store.pillars.map((p) => p.leadUnitName))).map((u) => ({ value: u, label: u })),
      predicate: (r: StrategicPillar, v: string) => r.leadUnitName === v,
    },
    {
      key: 'band',
      label: 'Achievement Band',
      options: [
        { value: 'on_track', label: 'On Track (80%+)' },
        { value: 'watch', label: 'Watch (60–79%)' },
        { value: 'critical', label: 'Critical (below 60%)' },
      ],
      predicate: (r: StrategicPillar, v: string) =>
        v === 'on_track' ? r.achievementPercent >= 80 : v === 'watch' ? r.achievementPercent >= 60 && r.achievementPercent < 80 : r.achievementPercent < 60,
    },
  ];

  const selectedPillarObjectives = selectedPillar
    ? store.objectives.filter((o) => o.pillarId === selectedPillar.id)
    : [];
  const selectedPillarKpis = selectedPillar
    ? store.kpis.filter((k) => selectedPillarObjectives.some((o) => o.id === k.objectiveId))
    : [];
  const selectedPillarPlans = selectedPillar
    ? store.actionPlans.filter((ap) => selectedPillarObjectives.some((o) => o.id === ap.objectiveId))
    : [];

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

      <DataTable
        data={store.pillars}
        columns={columns}
        rowKey={(r) => r.id}
        filters={pillarFilters}
        searchPlaceholder="Search pillars by code, title, lead unit..."
        exportFilename="hu-strategic-pillars"
        canExportData={canExport('pillars') || canCreate('pillars')}
        onRowClick={(r) => setSelectedPillar(r)}
      />

      <Modal
        open={Boolean(selectedPillar)}
        onClose={() => setSelectedPillar(null)}
        title={selectedPillar?.title || 'Strategic Pillar'}
        subtitle={selectedPillar ? `${selectedPillar.code} · ${planName(selectedPillar.planId)} · Lead: ${selectedPillar.leadUnitName}` : undefined}
        size="xl"
      >
        {selectedPillar && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Achievement</p>
                <p className="text-xl font-bold text-[#16A36A]">{selectedPillar.achievementPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Weight</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedPillar.weightPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Objectives</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedPillarObjectives.length}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">KPIs / Action Plans</p>
                <p className="text-xl font-bold text-[#1166A5]">{selectedPillarKpis.length} / {selectedPillarPlans.length}</p>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Pillar Description</h4>
              <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-[#12324D]">{selectedPillar.description}</p>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Strategic Objectives Aligned to this Pillar ({selectedPillarObjectives.length})
              </h4>
              {selectedPillarObjectives.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No strategic objectives are aligned to this pillar yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedPillarObjectives.map((obj) => {
                    const objKpis = store.kpis.filter((k) => k.objectiveId === obj.id);
                    const objPlans = store.actionPlans.filter((ap) => ap.objectiveId === obj.id);
                    return (
                      <div key={obj.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-[#12324D]">{obj.code}: {obj.title}</p>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#1166A5]">{obj.achievementPercent}% / {obj.targetPercent}%</span>
                            <StatusBadge status={obj.status} />
                          </div>
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          Responsible: {obj.assignedUnitName} · KPIs: {objKpis.length} · Action Plans: {objPlans.length}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Pillar Achievement Comparison
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Pillar</th>
                      <th className="px-3 py-2 text-right">Weight</th>
                      <th className="px-3 py-2 text-right">Achievement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.pillars.map((p) => (
                      <tr key={p.id} className={`border-t border-slate-100 ${p.id === selectedPillar.id ? 'bg-sky-50/50 font-semibold' : ''}`}>
                        <td className="px-3 py-2">{p.code}: {p.title}</td>
                        <td className="px-3 py-2 text-right">{p.weightPercent}%</td>
                        <td className="px-3 py-2 text-right">{p.achievementPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Strategic Pillar">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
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
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Create Pillar',
                message: err instanceof Error ? err.message : 'Check the pillar details and try again.',
              });
            } finally {
              setSaving(false);
            }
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
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canExport } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [code, setCode] = useState('SO-4.2');
  const [title, setTitle] = useState('');
  const [pillarId, setPillarId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [outcome, setOutcome] = useState('');
  const [selectedObjective, setSelectedObjective] = useState<StrategicObjective | null>(null);
  const [saving, setSaving] = useState(false);

  const resolvedPillarId =
    store?.pillars.some((p) => p.id === pillarId) ? pillarId : store?.pillars[0]?.id || '';
  const resolvedUnitId =
    store?.orgUnits.some((u) => u.id === unitId) ? unitId : store?.orgUnits[0]?.id || '';

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic objectives." onRetry={() => refetch()} />;

  const objectives = store.objectives.filter((o) =>
    scopeToUnit && user?.role === 'DEPARTMENT_HEAD'
      ? o.assignedUnitId === user.orgUnitId || o.assignedUnitId === 'org-cci'
      : true
  );

  const pillarLabel = (pid: string) => {
    const pillar = store.pillars.find((p) => p.id === pid);
    return pillar ? `${pillar.code}: ${pillar.title}` : 'Unassigned Pillar';
  };

  const columns: TableColumn<StrategicObjective>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Strategic Objective',
      accessor: (r) => `${r.title} ${r.assignedUnitName} ${r.expectedOutcome}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{pillarLabel(r.pillarId)}</p>
        </div>
      ),
    },
    { key: 'assignedUnitName', header: 'Responsible Unit', accessor: (r) => r.assignedUnitName },
    { key: 'expectedOutcome', header: 'Expected Outcome', accessor: (r) => r.expectedOutcome },
    {
      key: 'achievementPercent',
      header: 'Progress (Actual / Target)',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <div className="min-w-28">
          <p className={`font-bold ${r.achievementPercent >= r.targetPercent ? 'text-[#16A36A]' : r.achievementPercent >= r.targetPercent - 15 ? 'text-amber-600' : 'text-[#DC4652]'}`}>
            {r.achievementPercent}% / {r.targetPercent}%
          </p>
          <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.achievementPercent >= r.targetPercent ? 'bg-[#16A36A]' : 'bg-[#DC4652]'}`}
              style={{ width: `${Math.min(100, r.achievementPercent)}%` }}
            />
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
          onClick={(e) => {
            e.stopPropagation();
            setSelectedObjective(r);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          <Eye className="h-3 w-3" /> View
        </button>
      ),
    },
  ];

  const objectiveFilters = [
    {
      key: 'unit',
      label: 'Responsible Unit',
      options: Array.from(new Set(objectives.map((o) => o.assignedUnitName))).map((u) => ({ value: u, label: u })),
      predicate: (r: StrategicObjective, v: string) => r.assignedUnitName === v,
    },
    {
      key: 'status',
      label: 'Implementation Status',
      options: [
        { value: 'on_track', label: 'On Track' },
        { value: 'at_risk', label: 'At Risk' },
        { value: 'delayed', label: 'Delayed' },
        { value: 'completed', label: 'Completed' },
      ],
      predicate: (r: StrategicObjective, v: string) => r.status === v,
    },
    {
      key: 'pillar',
      label: 'Strategic Pillar',
      options: Array.from(new Set(objectives.map((o) => o.pillarId))).map((pid) => ({ value: pid, label: pillarLabel(pid) })),
      predicate: (r: StrategicObjective, v: string) => r.pillarId === v,
    },
  ];

  const selectedKpis = selectedObjective
    ? store.kpis.filter((k) => k.objectiveId === selectedObjective.id)
    : [];
  const selectedPlans = selectedObjective
    ? store.actionPlans.filter((ap) => ap.objectiveId === selectedObjective.id)
    : [];
  const selectedReports = selectedObjective
    ? store.reports.filter((r) => r.objectiveId === selectedObjective.id)
    : [];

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

      <DataTable
        data={objectives}
        columns={columns}
        rowKey={(r) => r.id}
        filters={objectiveFilters}
        searchPlaceholder="Search objectives by code, title, unit, outcome..."
        exportFilename="hu-strategic-objectives"
        canExportData={canExport('objectives') || canCreate('objectives')}
        onRowClick={(r) => setSelectedObjective(r)}
      />

      <Modal
        open={Boolean(selectedObjective)}
        onClose={() => setSelectedObjective(null)}
        title={selectedObjective ? `${selectedObjective.code}: ${selectedObjective.title}` : 'Strategic Objective'}
        subtitle={selectedObjective ? `${pillarLabel(selectedObjective.pillarId)} · Responsible: ${selectedObjective.assignedUnitName}` : undefined}
        size="xl"
      >
        {selectedObjective && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Achievement</p>
                <p className="text-xl font-bold text-[#1166A5]">{selectedObjective.achievementPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Target</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedObjective.targetPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Status</p>
                <div className="mt-1"><StatusBadge status={selectedObjective.status} /></div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">KPIs / Action Plans</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedKpis.length} / {selectedPlans.length}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Objective Description</h4>
                <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-[#12324D]">{selectedObjective.description}</p>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Expected Outcome</h4>
                <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-[#12324D]">{selectedObjective.expectedOutcome}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Linked KPIs ({selectedKpis.length})
              </h4>
              {selectedKpis.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No KPIs are linked to this objective.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">KPI</th>
                        <th className="px-3 py-2">Owner</th>
                        <th className="px-3 py-2 text-right">Target</th>
                        <th className="px-3 py-2 text-right">Actual</th>
                        <th className="px-3 py-2 text-right">Achievement</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedKpis.map((k) => (
                        <tr key={k.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-semibold">{k.code}</td>
                          <td className="px-3 py-2">{k.title}</td>
                          <td className="px-3 py-2">{k.orgUnitName}</td>
                          <td className="px-3 py-2 text-right">{k.q2Target} {k.unitLabel}</td>
                          <td className="px-3 py-2 text-right">{k.currentActual} {k.unitLabel}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{k.achievementPercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Action Plans ({selectedPlans.length})
              </h4>
              {selectedPlans.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No action plans are linked to this objective.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedPlans.map((ap) => (
                    <div key={ap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#12324D]">{ap.title}</p>
                        <p className="text-[11px] text-[#64748B]">{ap.orgUnitName} · {ap.reportingPeriod}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#16A36A]">{ap.completionPercent}%</span>
                        <StatusBadge status={ap.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Performance Reports ({selectedReports.length})
              </h4>
              {selectedReports.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No performance reports reference this objective.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedReports.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#12324D]">{r.title}</p>
                        <p className="text-[11px] text-[#64748B]">{r.code} · {r.orgUnitName} · {r.reportingPeriod}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1166A5]">{r.achievementPercent}%</span>
                        <StatusBadge status={r.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Historical Comparison Across Objectives
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Objective</th>
                      <th className="px-3 py-2">Responsible Unit</th>
                      <th className="px-3 py-2 text-right">Actual</th>
                      <th className="px-3 py-2 text-right">Target</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {objectives.map((o) => (
                      <tr key={o.id} className={`border-t border-slate-100 ${o.id === selectedObjective.id ? 'bg-sky-50/50 font-semibold' : ''}`}>
                        <td className="px-3 py-2">{o.code}: {o.title}</td>
                        <td className="px-3 py-2">{o.assignedUnitName}</td>
                        <td className="px-3 py-2 text-right">{o.achievementPercent}%</td>
                        <td className="px-3 py-2 text-right">{o.targetPercent}%</td>
                        <td className="px-3 py-2"><StatusBadge status={o.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Strategic Objective">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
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
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Create Objective',
                message: err instanceof Error ? err.message : 'Check the objective details and try again.',
              });
            } finally {
              setSaving(false);
            }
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
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const [planModal, setPlanModal] = useState(mode === 'create');
  const [title, setTitle] = useState('');
  const [periodType, setPeriodType] = useState<ActionPlan['periodType']>(
    mode === 'quarterly' || mode === 'midterm' || mode === 'annual' ? mode : 'quarterly'
  );
  const [orgUnitId, setOrgUnitId] = useState(user?.orgUnitId || 'org-se');
  const [detailPlan, setDetailPlan] = useState<ActionPlan | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [updatingActivityId, setUpdatingActivityId] = useState<string | null>(null);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load action plans." onRetry={() => refetch()} />;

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

  const planUnitOptions = Array.from(new Set(actionPlans.map((ap) => ap.orgUnitName))).map((u) => ({ value: u, label: u }));
  const planFilters: TableFilterConfig<ActionPlan>[] = [
    { key: 'unit', label: 'Organizational Unit', options: planUnitOptions, predicate: (r, v) => r.orgUnitName === v },
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'active', label: 'Active' },
        { value: 'completed', label: 'Completed' },
        { value: 'overdue', label: 'Overdue' },
      ],
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'periodType',
      label: 'Cycle',
      options: [
        { value: 'quarterly', label: 'Quarterly' },
        { value: 'midterm', label: 'Midterm' },
        { value: 'annual', label: 'Annual' },
      ],
      predicate: (r, v) => r.periodType === v,
    },
  ];

  const activityUnitOptions = Array.from(new Set(activities.map((a) => a.orgUnitName))).map((u) => ({ value: u, label: u }));
  const activityFilters: TableFilterConfig<PlanActivity>[] = [
    { key: 'unit', label: 'Organizational Unit', options: activityUnitOptions, predicate: (r, v) => r.orgUnitName === v },
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'pending', label: 'Pending' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'completed', label: 'Completed' },
        { value: 'overdue', label: 'Overdue' },
      ],
      predicate: (r, v) => r.status === v,
    },
  ];

  const planColumns: TableColumn<ActionPlan>[] = [
    {
      key: 'title',
      header: 'Action Plan',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.startDate} → {r.endDate}</p>
        </div>
      ),
    },
    { key: 'orgUnitName', header: 'Organizational Unit', accessor: (r) => r.orgUnitName },
    { key: 'periodType', header: 'Cycle', accessor: (r) => r.periodType, render: (r) => <StatusBadge status={r.periodType} /> },
    { key: 'reportingPeriod', header: 'Period', accessor: (r) => r.reportingPeriod },
    {
      key: 'completionPercent',
      header: 'Completion',
      accessor: (r) => r.completionPercent,
      render: (r) => (
        <div className="min-w-24">
          <p className={`font-bold ${r.completionPercent >= 75 ? 'text-[#16A36A]' : r.completionPercent >= 50 ? 'text-amber-600' : 'text-[#DC4652]'}`}>{r.completionPercent}%</p>
          <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${r.completionPercent >= 75 ? 'bg-[#16A36A]' : r.completionPercent >= 50 ? 'bg-amber-500' : 'bg-[#DC4652]'}`} style={{ width: `${Math.min(100, r.completionPercent)}%` }} />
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
          onClick={(e) => {
            e.stopPropagation();
            setDetailPlan(r);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          <Eye className="h-3 w-3" /> View
        </button>
      ),
    },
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
            disabled={updatingActivityId === r.id}
            onClick={async (e) => {
              e.stopPropagation();
              if (updatingActivityId) return;
              setUpdatingActivityId(r.id);
              try {
                await spmsService.updateActivityStatus(r.id, 'completed', r.targetValue);
                notify({ type: 'success', title: 'Activity Completed', message: r.title });
              } catch (err) {
                notify({
                  type: 'error',
                  title: 'Unable to Update Activity',
                  message: err instanceof Error ? err.message : 'Please try again.',
                });
              } finally {
                setUpdatingActivityId(null);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100 disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> {updatingActivityId === r.id ? 'Saving...' : 'Mark Done'}
          </button>
        ) : null,
    },
  ];

  const detailActivities = detailPlan ? store.activities.filter((a) => a.actionPlanId === detailPlan.id) : [];
  const detailObjective = detailPlan ? store.objectives.find((o) => o.id === detailPlan.objectiveId) : undefined;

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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{showActivities ? 'Activities in View' : 'Action Plans in View'}</p>
          <p className="mt-1 text-2xl font-bold text-[#12324D]">{showActivities ? activities.length : actionPlans.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Completed Plans</p>
          <p className="mt-1 text-2xl font-bold text-[#16A36A]">{actionPlans.filter((ap) => ap.status === 'completed').length}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Active Plans</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{actionPlans.filter((ap) => ap.status === 'active').length}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Overdue Items</p>
          <p className="mt-1 text-2xl font-bold text-[#DC4652]">
            {actionPlans.filter((ap) => ap.status === 'overdue').length + store.activities.filter((a) => a.status === 'overdue').length}
          </p>
        </div>
      </div>

      {showActivities ? (
        <DataTable
          data={activities}
          columns={activityColumns}
          rowKey={(r) => r.id}
          filters={activityFilters}
          searchPlaceholder="Search activities by title, milestone, unit..."
          exportFilename={`hu-activities-${mode}`}
        />
      ) : (
        <DataTable
          data={actionPlans}
          columns={planColumns}
          rowKey={(r) => r.id}
          filters={planFilters}
          searchPlaceholder="Search action plans by title, unit, period..."
          exportFilename={`hu-action-plans-${mode}`}
          onRowClick={(r) => setDetailPlan(r)}
        />
      )}

      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        title={detailPlan?.title || 'Action Plan'}
        subtitle={detailPlan ? `${detailPlan.orgUnitName} · ${detailPlan.reportingPeriod} · ${detailPlan.periodType.toUpperCase()}` : undefined}
        size="xl"
      >
        {detailPlan && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <StatusBadge status={detailPlan.status} />
                <StatusBadge status={detailPlan.periodType} />
                <span className="text-[11px] text-[#64748B]">{detailPlan.startDate} → {detailPlan.endDate}</span>
              </div>
              <span className="text-sm font-bold text-[#16A36A]">{detailPlan.completionPercent}% complete</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Completion</p>
                <p className="text-xl font-bold text-[#16A36A]">{detailPlan.completionPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Budget Allocated</p>
                <p className="text-base font-bold text-[#12324D]">{detailPlan.budgetAllocatedEtb.toLocaleString()} ETB</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Linked Activities</p>
                <p className="text-xl font-bold text-[#12324D]">{detailActivities.length}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Completed Activities</p>
                <p className="text-xl font-bold text-[#1166A5]">{detailActivities.filter((a) => a.status === 'completed').length}</p>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Linked Strategic Objective</p>
              {detailObjective ? (
                <p className="mt-1 font-semibold text-[#12324D]">{detailObjective.code}: {detailObjective.title} <span className="font-normal text-[#64748B]">({detailObjective.achievementPercent}% achieved)</span></p>
              ) : (
                <p className="mt-1 text-[#64748B]">No strategic objective is linked to this action plan.</p>
              )}
            </div>
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Activities & Milestones ({detailActivities.length})</h4>
              {detailActivities.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">No activities are recorded under this action plan.</p>
              ) : (
                <div className="space-y-2">
                  {detailActivities.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#12324D]">{a.title}</p>
                        <p className="text-[11px] text-[#64748B]">{a.milestone} · Deliverable: {a.deliverable} · Due {a.dueDate} · Owner: {a.ownerName}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#1166A5]">{a.actualValue} / {a.targetValue}</span>
                        <StatusBadge status={a.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={planModal} onClose={() => setPlanModal(false)} title="Create Action Plan">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingPlan) return;
            if (!title.trim()) {
              notify({ type: 'warning', title: 'Title Required', message: 'Enter an action plan title.' });
              return;
            }
            setSavingPlan(true);
            try {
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
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Create Action Plan',
                message: err instanceof Error ? err.message : 'Check the details and try again.',
              });
            } finally {
              setSavingPlan(false);
            }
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
            <button type="submit" disabled={savingPlan} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingPlan ? 'Creating...' : 'Create Plan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// KPI MONITORING ENGINE (Requirement 4)
// ------------------------------------------------------------------
const KPI_GAP_THRESHOLD_KEY = 'hu-kpi-gap-threshold';

const readStoredThreshold = (): number => {
  try {
    const raw = window.localStorage.getItem(KPI_GAP_THRESHOLD_KEY);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 150) return parsed;
  } catch {
    // ignore storage access errors
  }
  return 85;
};

export const KpiWorkspace: React.FC<{
  mode?: 'library' | 'create' | 'actuals' | 'gaps' | 'history';
}> = ({ mode = 'library' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate, canExport } = useAuth();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(mode === 'create');
  const [measureKpi, setMeasureKpi] = useState<KPIDefinition | null>(null);
  const [actualVal, setActualVal] = useState('');
  const [notes, setNotes] = useState('');
  const [detailKpi, setDetailKpi] = useState<KPIDefinition | null>(null);
  const [gapThreshold, setGapThreshold] = useState<number>(readStoredThreshold);
  const [savingMeasurement, setSavingMeasurement] = useState(false);
  const [savingKpi, setSavingKpi] = useState(false);

  // Create KPI fields
  const [code, setCode] = useState('KPI-NEW-01');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KPIDefinition['category']>('Academic Excellence');
  const [unitType, setUnitType] = useState<KPIDefinition['unitType']>('percentage');
  const [baseline, setBaseline] = useState(50);
  const [annualTarget, setAnnualTarget] = useState(90);
  const [orgUnitId, setOrgUnitId] = useState('');

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load KPI monitoring data." onRetry={() => refetch()} />;

  const resolvedKpiUnitId =
    store.orgUnits.some((u) => u.id === orgUnitId) ? orgUnitId : store.orgUnits[0]?.id || '';

  const updateGapThreshold = (value: number) => {
    const next = Math.min(150, Math.max(1, Number.isFinite(value) ? value : 85));
    setGapThreshold(next);
    try {
      window.localStorage.setItem(KPI_GAP_THRESHOLD_KEY, String(next));
    } catch {
      // ignore storage access errors
    }
  };

  const kpis = store.kpis.filter((k) => {
    if (mode === 'gaps') return k.achievementPercent < gapThreshold;
    if (user?.role === 'DEPARTMENT_HEAD') return k.orgUnitId === user.orgUnitId;
    return true;
  });

  const kpiUnitOptions = Array.from(new Set(kpis.map((k) => k.orgUnitName))).map((u) => ({ value: u, label: u }));
  const kpiFilters: TableFilterConfig<KPIDefinition>[] = [
    { key: 'unit', label: 'Owner Unit', options: kpiUnitOptions, predicate: (r, v) => r.orgUnitName === v },
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'exceeding', label: 'Exceeding' },
        { value: 'on_track', label: 'On Track' },
        { value: 'warning', label: 'Warning' },
        { value: 'critical', label: 'Critical' },
      ],
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'category',
      label: 'Category',
      options: Array.from(new Set(kpis.map((k) => k.category))).map((c) => ({ value: c, label: c })),
      predicate: (r, v) => r.category === v,
    },
    {
      key: 'band',
      label: 'Performance Band',
      options: [
        { value: 'above', label: `At / Above ${gapThreshold}%` },
        { value: 'below', label: `Below ${gapThreshold}% (Gap)` },
      ],
      predicate: (r, v) => (v === 'above' ? r.achievementPercent >= gapThreshold : r.achievementPercent < gapThreshold),
    },
  ];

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
      render: (r) => (
        <div className="text-right">
          <p className={`font-bold ${r.achievementPercent >= gapThreshold ? 'text-[#1166A5]' : 'text-[#DC4652]'}`}>{r.achievementPercent}%</p>
          {r.achievementPercent < gapThreshold && (
            <p className="text-[10px] font-semibold text-[#DC4652]">-{Number((gapThreshold - r.achievementPercent).toFixed(1))}pp gap</p>
          )}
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
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailKpi(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          {canUpdate('kpis') && (
            <button
              type="button"
              onClick={() => {
                setMeasureKpi(r);
                setActualVal(String(r.currentActual));
                setNotes('');
              }}
              className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
            >
              Record Actual
            </button>
          )}
        </div>
      ),
    },
  ];

  const detailMeasurements = detailKpi
    ? store.kpiMeasurements
        .filter((m) => m.kpiId === detailKpi.id)
        .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    : [];
  const detailObjective = detailKpi
    ? store.objectives.find((o) => o.id === detailKpi.objectiveId)
    : undefined;
  const historyMeasurements = store.kpiMeasurements.filter((m) => {
    if (user?.role === 'DEPARTMENT_HEAD') {
      const kpi = store.kpis.find((k) => k.id === m.kpiId);
      return kpi?.orgUnitId === user.orgUnitId;
    }
    return true;
  });

  const measurementColumns: TableColumn<KPIMeasurement>[] = [
    {
      key: 'kpi',
      header: 'KPI',
      accessor: (r) => `${store.kpis.find((k) => k.id === r.kpiId)?.code || ''} ${store.kpis.find((k) => k.id === r.kpiId)?.title || ''}`,
      render: (r) => {
        const kpi = store.kpis.find((k) => k.id === r.kpiId);
        return (
          <div>
            <p className="font-semibold text-[#12324D]">{kpi?.title || 'KPI'}</p>
            <p className="text-[11px] text-[#64748B]">{kpi?.code || r.kpiId} · {kpi?.orgUnitName || 'Unit'}</p>
          </div>
        );
      },
    },
    { key: 'periodLabel', header: 'Reporting Period', accessor: (r) => r.periodLabel },
    {
      key: 'recordedValue',
      header: 'Target vs Actual',
      accessor: (r) => r.recordedValue,
      render: (r) => (
        <span className="font-semibold text-[#12324D]">
          {r.recordedValue} / {r.targetValue}
        </span>
      ),
    },
    {
      key: 'achievementPercent',
      header: 'Achievement',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <span className={`font-bold ${r.achievementPercent >= gapThreshold ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>{r.achievementPercent}%</span>
      ),
    },
    { key: 'recordedBy', header: 'Recorded By', accessor: (r) => r.recordedBy },
    { key: 'recordedAt', header: 'Recorded At', accessor: (r) => r.recordedAt },
    { key: 'notes', header: 'Verification Notes', accessor: (r) => r.notes },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'gaps' ? 'KPI Performance Gap Analysis' : mode === 'history' ? 'KPI Measurement History' : 'University KPI Monitoring Engine'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Supports Percentage, Numerical, Currency, Binary & Milestone indicators with Target vs Actual comparison.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
            <label htmlFor="kpi-gap-threshold" className="text-[11px] font-semibold text-[#64748B]">
              Gap Threshold (%)
            </label>
            <input
              id="kpi-gap-threshold"
              type="number"
              min={1}
              max={150}
              value={gapThreshold}
              onChange={(e) => updateGapThreshold(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-[#12324D]"
            />
          </div>
          {canCreate('kpis') && (
            <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
              <Plus className="h-4 w-4" /> Register KPI
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">KPIs Monitored</p>
          <p className="mt-1 text-2xl font-bold text-[#12324D]">{kpis.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">At / Above Threshold</p>
          <p className="mt-1 text-2xl font-bold text-[#16A36A]">{kpis.filter((k) => k.achievementPercent >= gapThreshold).length}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Below Threshold (Gaps)</p>
          <p className="mt-1 text-2xl font-bold text-[#DC4652]">{kpis.filter((k) => k.achievementPercent < gapThreshold).length}</p>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Average Achievement</p>
          <p className="mt-1 text-2xl font-bold text-[#1166A5]">
            {kpis.length ? `${Number((kpis.reduce((sum, k) => sum + k.achievementPercent, 0) / kpis.length).toFixed(1))}%` : '0%'}
          </p>
        </div>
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

      <DataTable
        data={kpis}
        columns={columns}
        rowKey={(r) => r.id}
        filters={kpiFilters}
        searchPlaceholder="Search KPIs by code, title, category, unit..."
        exportFilename="hu-kpi-monitoring"
        canExportData={canExport('kpis') || canCreate('kpis')}
        onRowClick={(r) => setDetailKpi(r)}
      />

      {mode === 'history' && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-[#12324D]">Recorded Measurement History ({historyMeasurements.length})</h3>
          <DataTable
            data={historyMeasurements}
            columns={measurementColumns}
            rowKey={(r) => r.id}
            searchPlaceholder="Search measurements by KPI, period, recorder..."
            exportFilename="hu-kpi-measurement-history"
            canExportData={canExport('kpis') || canCreate('kpis')}
          />
        </div>
      )}

      {/* KPI Detail Modal */}
      <Modal
        open={Boolean(detailKpi)}
        onClose={() => setDetailKpi(null)}
        title={detailKpi ? `${detailKpi.code}: ${detailKpi.title}` : 'KPI Details'}
        subtitle={detailKpi ? `${detailKpi.category} · ${detailKpi.orgUnitName} · ${detailKpi.unitType.toUpperCase()}` : undefined}
        size="xl"
      >
        {detailKpi && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Achievement</p>
                <p className={`text-xl font-bold ${detailKpi.achievementPercent >= gapThreshold ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>{detailKpi.achievementPercent}%</p>
                {detailKpi.achievementPercent < gapThreshold && (
                  <p className="text-[10px] font-semibold text-[#DC4652]">-{Number((gapThreshold - detailKpi.achievementPercent).toFixed(1))}pp below threshold</p>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Current Actual</p>
                <p className="text-xl font-bold text-[#1166A5]">{detailKpi.currentActual} {detailKpi.unitLabel}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Q2 Target</p>
                <p className="text-xl font-bold text-[#12324D]">{detailKpi.q2Target} {detailKpi.unitLabel}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Status</p>
                <div className="mt-1"><StatusBadge status={detailKpi.status} /></div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Target Progression</h4>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between"><span className="text-[#64748B]">Baseline</span><strong>{detailKpi.baselineValue} {detailKpi.unitLabel}</strong></div>
                  <div className="flex justify-between"><span className="text-[#64748B]">Q1 Target</span><strong>{detailKpi.q1Target} {detailKpi.unitLabel}</strong></div>
                  <div className="flex justify-between"><span className="text-[#64748B]">Q2 Target</span><strong>{detailKpi.q2Target} {detailKpi.unitLabel}</strong></div>
                  <div className="flex justify-between"><span className="text-[#64748B]">Q3 Target</span><strong>{detailKpi.q3Target} {detailKpi.unitLabel}</strong></div>
                  <div className="flex justify-between"><span className="text-[#64748B]">Q4 / Annual Target</span><strong>{detailKpi.q4Target} {detailKpi.unitLabel}</strong></div>
                  <div className="flex justify-between border-t border-slate-100 pt-2"><span className="text-[#64748B]">Current Actual</span><strong className="text-[#1166A5]">{detailKpi.currentActual} {detailKpi.unitLabel}</strong></div>
                  <p className="text-[11px] text-[#64748B]">Last measured: {detailKpi.lastMeasuredAt || 'Not recorded'}</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Strategic Alignment</h4>
                {detailObjective ? (
                  <div className="mt-3 space-y-2 text-xs">
                    <p className="font-semibold text-[#12324D]">{detailObjective.code}: {detailObjective.title}</p>
                    <p className="text-[#64748B]">Responsible: {detailObjective.assignedUnitName}</p>
                    <p className="text-[#64748B]">Expected outcome: {detailObjective.expectedOutcome}</p>
                    <div className="flex justify-between border-t border-slate-100 pt-2"><span className="text-[#64748B]">Objective progress</span><strong className="text-[#1166A5]">{detailObjective.achievementPercent}% / {detailObjective.targetPercent}%</strong></div>
                    <div><StatusBadge status={detailObjective.status} /></div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#64748B]">No strategic objective is linked to this KPI.</p>
                )}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Measurement History ({detailMeasurements.length})</h4>
              {detailMeasurements.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">No measurements have been recorded for this KPI yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Period</th>
                        <th className="px-3 py-2 text-right">Target</th>
                        <th className="px-3 py-2 text-right">Actual</th>
                        <th className="px-3 py-2 text-right">Achievement</th>
                        <th className="px-3 py-2">Recorded By</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailMeasurements.map((m) => (
                        <tr key={m.id} className="border-t border-slate-100">
                          <td className="px-3 py-2">{m.periodLabel}</td>
                          <td className="px-3 py-2 text-right">{m.targetValue} {detailKpi.unitLabel}</td>
                          <td className="px-3 py-2 text-right">{m.recordedValue} {detailKpi.unitLabel}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{m.achievementPercent}%</td>
                          <td className="px-3 py-2">{m.recordedBy}</td>
                          <td className="px-3 py-2">{m.recordedAt}</td>
                          <td className="px-3 py-2 text-[#64748B]">{m.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Record Measurement Modal */}
      <Modal
        open={Boolean(measureKpi)}
        onClose={() => {
          if (!savingMeasurement) setMeasureKpi(null);
        }}
        title={`Record Actual Measurement — ${measureKpi?.code}`}
        subtitle={measureKpi?.title}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!measureKpi || savingMeasurement) return;
            const numeric = Number(actualVal);
            if (!Number.isFinite(numeric) || actualVal === '') {
              notify({ type: 'error', title: 'Invalid Measurement', message: 'Enter a valid numeric actual value.' });
              return;
            }
            setSavingMeasurement(true);
            try {
              await spmsService.recordKPIMeasurement(measureKpi.id, {
                periodLabel: 'FY 2026/27 Q2',
                recordedValue: numeric,
                targetValue: measureKpi.q2Target,
                recordedBy: user?.fullName || 'Focal Person',
                notes,
              });
              notify({ type: 'success', title: 'KPI Measurement Recorded', message: `${measureKpi.code} updated.` });
              setMeasureKpi(null);
              setNotes('');
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Record Measurement',
                message: err instanceof Error ? err.message : 'Check the value and try again.',
              });
            } finally {
              setSavingMeasurement(false);
            }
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
            <button type="button" onClick={() => setMeasureKpi(null)} disabled={savingMeasurement} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
            <button type="submit" disabled={savingMeasurement} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingMeasurement ? 'Saving...' : 'Save Measurement'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register KPI Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register New University KPI">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingKpi) return;
            if (!title.trim() || !code.trim()) {
              notify({ type: 'warning', title: 'Missing KPI Details', message: 'KPI code and title are required.' });
              return;
            }
            if (!Number.isFinite(annualTarget) || annualTarget <= 0) {
              notify({ type: 'warning', title: 'Invalid Annual Target', message: 'Annual target must be greater than zero.' });
              return;
            }
            setSavingKpi(true);
            try {
              const unit = store.orgUnits.find((u) => u.id === resolvedKpiUnitId);
              await spmsService.createKPI({
                code: code.trim(),
                title: title.trim(),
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
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Register KPI',
                message: err instanceof Error ? err.message : 'Check the KPI details and try again.',
              });
            } finally {
              setSavingKpi(false);
            }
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
            <button type="button" onClick={() => setCreateOpen(false)} disabled={savingKpi} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
            <button type="submit" disabled={savingKpi} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingKpi ? 'Saving...' : 'Save KPI'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
