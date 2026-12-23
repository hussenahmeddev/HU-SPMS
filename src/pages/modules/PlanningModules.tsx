import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Eye, Gauge, Layers, Plus, Target } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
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
  StrategicPlanVersion,
} from '@/types/domain';

// ------------------------------------------------------------------
// STRATEGIC PLANS & HIERARCHY VISUALIZER (Requirement 2)
// ------------------------------------------------------------------
export const StrategicPlansWorkspace: React.FC<{
  filterStatus?: StrategicPlan['status'] | 'all' | 'create' | 'priorities' | 'highlights';
  readOnlyPublic?: boolean;
}> = ({ filterStatus = 'all', readOnlyPublic = false }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canApprove, canUpdate } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(filterStatus === 'create');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan-2025-2030');

  // Plan form state
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [startYear, setStartYear] = useState(2027);
  const [endYear, setEndYear] = useState(2031);
  const [summary, setSummary] = useState('');
  const [vision, setVision] = useState('');
  const [mission, setMission] = useState('');
  const [goalsText, setGoalsText] = useState('');
  const [prioritiesText, setPrioritiesText] = useState('');
  const [outcomesText, setOutcomesText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // List state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'period' | 'progress' | 'title'>('period');
  const [detailPlanId, setDetailPlanId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'versions'>('overview');
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  // Review / return state
  const [returnTarget, setReturnTarget] = useState<StrategicPlan | null>(null);
  const [returnComment, setReturnComment] = useState('');
  const [returnError, setReturnError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<StrategicPlan | null>(null);

  // Version history state
  const [versions, setVersions] = useState<StrategicPlanVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState('');
  const [compareLeftId, setCompareLeftId] = useState('');
  const [compareRightId, setCompareRightId] = useState('');

  const toLines = (value: string) =>
    value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  const resetForm = () => {
    setEditingPlanId(null);
    setTitle('');
    setCode('');
    setStartYear(2027);
    setEndYear(2031);
    setSummary('');
    setVision('');
    setMission('');
    setGoalsText('');
    setPrioritiesText('');
    setOutcomesText('');
    setChangeSummary('');
    setFormError('');
  };

  const openCreate = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEdit = (plan: StrategicPlan) => {
    setEditingPlanId(plan.id);
    setCode(plan.code);
    setTitle(plan.title);
    setStartYear(plan.startYear);
    setEndYear(plan.endYear);
    setSummary(plan.summary);
    setVision(plan.vision || '');
    setMission(plan.mission || '');
    setGoalsText((plan.goals || []).join('\n'));
    setPrioritiesText((plan.priorities || []).join('\n'));
    setOutcomesText((plan.outcomes || []).join('\n'));
    setChangeSummary('');
    setFormError('');
    setModalOpen(true);
  };

  const loadVersions = async (planId: string) => {
    setVersionsLoading(true);
    setVersionsError('');
    try {
      const rows = await spmsService.listStrategicPlanVersions(planId);
      setVersions(rows);
      setCompareLeftId(rows[1]?.id || rows[0]?.id || '');
      setCompareRightId(rows[0]?.id || '');
    } catch (err) {
      setVersions([]);
      setVersionsError(err instanceof Error ? err.message : 'Unable to load plan version history.');
    } finally {
      setVersionsLoading(false);
    }
  };

  const openDetail = (plan: StrategicPlan) => {
    setDetailPlanId(plan.id);
    setDetailTab('overview');
    void loadVersions(plan.id);
  };

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic plans." onRetry={() => refetch()} />;

  const basePlans = store.strategicPlans.filter((p) => {
    if (readOnlyPublic && filterStatus !== 'archived') return p.status === 'published';
    if (filterStatus === 'all' || filterStatus === 'create' || filterStatus === 'priorities' || filterStatus === 'highlights') return true;
    if (filterStatus === 'draft') return p.status === 'draft' || p.status === 'returned';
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
  const detailPlan = store.strategicPlans.find((p) => p.id === detailPlanId) || null;

  if (filterStatus === 'priorities') return <PrioritiesView store={store} plans={basePlans} />;

  const canManagePlan = canUpdate('strategic_plans') || canCreate('strategic_plans');

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const trimmedCode = code.trim();
    const trimmedTitle = title.trim();
    const trimmedSummary = summary.trim();
    if (!trimmedCode || !trimmedTitle || !trimmedSummary) {
      setFormError('Plan code, title and executive summary are required.');
      return;
    }
    if (endYear <= startYear) {
      setFormError('End year must be greater than start year.');
      return;
    }
    if (startYear < 1990 || endYear > 2200) {
      setFormError('Enter a valid strategic plan period between 1990 and 2200.');
      return;
    }
    const duplicate = store.strategicPlans.some(
      (p) => p.code.toLowerCase() === trimmedCode.toLowerCase() && p.id !== editingPlanId
    );
    if (duplicate) {
      setFormError(`A strategic plan with code ${trimmedCode} already exists. Use a unique plan code.`);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: trimmedCode,
        title: trimmedTitle,
        periodLabel: `${startYear}–${endYear}`,
        startYear,
        endYear,
        summary: trimmedSummary,
        vision: vision.trim() || undefined,
        mission: mission.trim() || undefined,
        goals: toLines(goalsText),
        priorities: toLines(prioritiesText),
        outcomes: toLines(outcomesText),
      };
      if (editingPlanId) {
        await spmsService.updateStrategicPlan(
          editingPlanId,
          { ...payload, changeSummary: changeSummary.trim() || undefined },
          user?.fullName
        );
        notify({
          type: 'success',
          title: 'Strategic Plan Updated',
          message: `${trimmedTitle} was saved as a new plan version.`,
        });
        if (detailPlanId === editingPlanId) void loadVersions(editingPlanId);
      } else {
        await spmsService.createStrategicPlan({
          ...payload,
          status: 'draft',
          version: 'v1.0',
          ownerUnit: 'Strategic Planning & Development Office',
          progressPercent: 0,
          priorities: payload.priorities.length ? payload.priorities : ['Academic & Research Excellence'],
          outcomes: payload.outcomes.length ? payload.outcomes : ['Measurable institutional performance uplift'],
        });
        notify({ type: 'success', title: 'Strategic Plan Draft Created', message: trimmedTitle });
      }
      resetForm();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save the strategic plan. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const transitionPlan = async (
    plan: StrategicPlan,
    next: 'under_review' | 'approved' | 'published' | 'archived',
    remarks?: string
  ) => {
    if (statusBusyId) return;
    setStatusBusyId(plan.id);
    try {
      await spmsService.updateStrategicPlanStatus(
        plan.id,
        next,
        next === 'under_review' ? undefined : user?.fullName,
        remarks,
        user?.fullName
      );
      notify({
        type: next === 'under_review' ? 'info' : 'success',
        title:
          next === 'under_review'
            ? plan.status === 'returned'
              ? 'Plan Resubmitted for Review'
              : 'Submitted for Review'
            : next === 'approved'
              ? 'Strategic Plan Approved'
              : next === 'published'
                ? 'Plan Published to University & Students'
                : 'Strategic Plan Archived',
        message: plan.title,
      });
      setArchiveTarget(null);
      if (detailPlanId === plan.id) void loadVersions(plan.id);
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

  const submitReturn = async () => {
    if (!returnTarget) return;
    const note = returnComment.trim();
    if (note.length < 5) {
      setReturnError('Please provide a review comment of at least 5 characters explaining the required changes.');
      return;
    }
    const target = returnTarget;
    if (statusBusyId) return;
    setStatusBusyId(target.id);
    try {
      await spmsService.updateStrategicPlanStatus(target.id, 'returned', user?.fullName, note, user?.fullName);
      notify({
        type: 'info',
        title: 'Plan Returned for Revision',
        message: `${target.title} was returned to the planning team with review comments.`,
      });
      setReturnTarget(null);
      setReturnComment('');
      setReturnError('');
      if (detailPlanId === target.id) void loadVersions(target.id);
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Unable to return the plan. Please try again.');
    } finally {
      setStatusBusyId(null);
    }
  };

  const compareLeft = versions.find((v) => v.id === compareLeftId);
  const compareRight = versions.find((v) => v.id === compareRightId);
  const compareRows: Array<{ label: string; left: string; right: string }> = compareLeft && compareRight
    ? [
        { label: 'Version', left: compareLeft.version, right: compareRight.version },
        { label: 'Status', left: compareLeft.status, right: compareRight.status },
        { label: 'Title', left: compareLeft.snapshot?.title || '', right: compareRight.snapshot?.title || '' },
        { label: 'Summary', left: compareLeft.snapshot?.summary || '', right: compareRight.snapshot?.summary || '' },
        { label: 'Vision', left: compareLeft.snapshot?.vision || '', right: compareRight.snapshot?.vision || '' },
        { label: 'Mission', left: compareLeft.snapshot?.mission || '', right: compareRight.snapshot?.mission || '' },
        {
          label: 'Goals',
          left: (compareLeft.snapshot?.goals || []).join('\n'),
          right: (compareRight.snapshot?.goals || []).join('\n'),
        },
        {
          label: 'Priorities',
          left: (compareLeft.snapshot?.priorities || []).join('\n'),
          right: (compareRight.snapshot?.priorities || []).join('\n'),
        },
        {
          label: 'Outcomes',
          left: (compareLeft.snapshot?.outcomes || []).join('\n'),
          right: (compareRight.snapshot?.outcomes || []).join('\n'),
        },
        { label: 'Review Remarks', left: compareLeft.remarks || '', right: compareRight.remarks || '' },
      ]
    : [];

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
            onClick={openCreate}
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
          <option value="returned">Returned for Revision</option>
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
            {p.status === 'returned' && p.reviewComment && (
              <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                Reviewer comment: {p.reviewComment}
              </p>
            )}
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
                  openDetail(p);
                }}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
              >
                View Details
              </button>
              {!readOnlyPublic && (p.status === 'draft' || p.status === 'returned') && canManagePlan && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(p);
                  }}
                  className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
                >
                  Edit Plan
                </button>
              )}
              {!readOnlyPublic && (p.status === 'draft' || p.status === 'returned') && canCreate('strategic_plans') && (
                <button
                  type="button"
                  disabled={statusBusyId === p.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void transitionPlan(p, 'under_review');
                  }}
                  className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] disabled:opacity-60"
                >
                  {p.status === 'returned' ? 'Resubmit for Review' : 'Submit for Review'}
                </button>
              )}
              {!readOnlyPublic && p.status === 'under_review' && canApprove('strategic_plans') && (
                <>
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
                  <button
                    type="button"
                    disabled={statusBusyId === p.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setReturnTarget(p);
                      setReturnComment('');
                      setReturnError('');
                    }}
                    className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
                  >
                    Return for Revision
                  </button>
                </>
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
              {!readOnlyPublic && (p.status === 'approved' || p.status === 'published') && canApprove('strategic_plans') && (
                <button
                  type="button"
                  disabled={statusBusyId === p.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setArchiveTarget(p);
                  }}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                >
                  Archive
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

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={editingPlanId ? 'Edit Strategic Plan' : 'Create New Strategic Plan'}
        subtitle={
          editingPlanId
            ? 'Only draft or returned plans can be edited. Saving creates a new tracked plan version.'
            : 'Draft a new strategic plan with vision, mission, goals, priorities and expected outcomes.'
        }
        size="xl"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Plan Code *</label>
              <input
                required
                value={code}
                disabled={Boolean(editingPlanId)}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
                placeholder="HU-SP-2030"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Year *</label>
              <input type="number" required min={1990} max={2200} value={startYear} onChange={(e) => setStartYear(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Year *</label>
              <input type="number" required min={1991} max={2200} value={endYear} onChange={(e) => setEndYear(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Vision Statement</label>
              <textarea rows={2} value={vision} onChange={(e) => setVision(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Institutional vision for this plan period" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Mission Statement</label>
              <textarea rows={2} value={mission} onChange={(e) => setMission(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Institutional mission for this plan period" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Goals (one per line)</label>
              <textarea rows={3} value={goalsText} onChange={(e) => setGoalsText(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder={'Goal 1\nGoal 2'} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Priorities (one per line)</label>
              <textarea rows={3} value={prioritiesText} onChange={(e) => setPrioritiesText(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder={'Priority 1\nPriority 2'} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expected Outcomes (one per line)</label>
              <textarea rows={3} value={outcomesText} onChange={(e) => setOutcomesText(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder={'Outcome 1\nOutcome 2'} />
            </div>
          </div>
          {editingPlanId && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Change Summary (stored in version history)</label>
              <input value={changeSummary} onChange={(e) => setChangeSummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Describe what changed in this revision" />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setModalOpen(false);
                resetForm();
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving...' : editingPlanId ? 'Save New Version' : 'Save Draft Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Return for revision modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => {
          setReturnTarget(null);
          setReturnError('');
        }}
        title="Return Strategic Plan for Revision"
        subtitle={returnTarget ? `${returnTarget.code} · ${returnTarget.title}` : undefined}
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#64748B]">
            Provide clear review comments. The planning team will see these comments and can revise and resubmit the plan.
          </p>
          {returnError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {returnError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Review Comment *</label>
            <textarea
              rows={4}
              value={returnComment}
              onChange={(e) => setReturnComment(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              placeholder="Explain the revisions required before approval..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setReturnTarget(null);
                setReturnError('');
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={statusBusyId === returnTarget?.id}
              onClick={() => void submitReturn()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              Return Plan
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) void transitionPlan(archiveTarget, 'archived');
        }}
        title="Archive Strategic Plan"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.title}"? Archived plans remain available in historical records but are removed from active planning.`
            : ''
        }
        confirmLabel="Archive Plan"
        variant="danger"
        busy={Boolean(archiveTarget && statusBusyId === archiveTarget.id)}
      />

      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlanId(null)}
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
                    {detailPlan.submittedAt && (
                      <span className="text-[11px] text-[#64748B]">Submitted {detailPlan.submittedAt}</span>
                    )}
                    {detailPlan.publishedAt && (
                      <span className="text-[11px] text-[#64748B]">Published {detailPlan.publishedAt}</span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-[#1166A5]">{detailPlan.progressPercent}% overall progress</span>
                </div>

                <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setDetailTab('overview')}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      detailTab === 'overview' ? 'bg-white text-[#1166A5] shadow-sm' : 'text-[#64748B]'
                    }`}
                  >
                    Plan Overview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTab('versions');
                      if (detailPlan) void loadVersions(detailPlan.id);
                    }}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      detailTab === 'versions' ? 'bg-white text-[#1166A5] shadow-sm' : 'text-[#64748B]'
                    }`}
                  >
                    Version History & Comparison ({versions.length})
                  </button>
                </div>

                {detailPlan.status === 'returned' && detailPlan.reviewComment && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                    <p className="text-xs font-bold text-rose-700">Returned for Revision — Reviewer Comment</p>
                    <p className="mt-1 text-xs text-rose-700">{detailPlan.reviewComment}</p>
                  </div>
                )}

                {detailTab === 'overview' && (
                  <>
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Executive Summary</h4>
                      <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-[#12324D]">{detailPlan.summary}</p>
                    </div>

                    {(detailPlan.vision || detailPlan.mission) && (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#1166A5]">Vision</h4>
                          <p className="mt-1 text-xs leading-relaxed text-[#12324D]">
                            {detailPlan.vision || 'No vision statement recorded.'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#16A36A]">Mission</h4>
                          <p className="mt-1 text-xs leading-relaxed text-[#12324D]">
                            {detailPlan.mission || 'No mission statement recorded.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {detailPlan.goals && detailPlan.goals.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Strategic Goals</h4>
                        <ul className="mt-1 grid grid-cols-1 gap-1.5 text-xs text-[#12324D] md:grid-cols-2">
                          {detailPlan.goals.map((goal) => (
                            <li key={goal} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
                              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1166A5]" />
                              {goal}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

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
                  </>
                )}

                {detailTab === 'versions' && (
                  <div className="space-y-5">
                    {versionsLoading && (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-[#64748B]">
                        Loading version history...
                      </p>
                    )}
                    {versionsError && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                        <span>{versionsError}</span>
                        <button
                          type="button"
                          onClick={() => void loadVersions(detailPlan.id)}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {!versionsLoading && !versionsError && versions.length === 0 && (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                        No version or review history has been recorded for this plan yet.
                      </p>
                    )}

                    {versions.length > 0 && (
                      <>
                        <div>
                          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                            Version & Review History (newest first)
                          </h4>
                          <div className="space-y-2">
                            {versions.map((v) => (
                              <div key={v.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="rounded-lg bg-[#1166A5] px-2 py-0.5 text-[11px] font-bold text-white">{v.version}</span>
                                    <StatusBadge status={v.status} />
                                  </div>
                                  <span className="text-[11px] text-[#64748B]">
                                    {v.changedAt} · {v.changedBy}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-[#12324D]">{v.remarks || 'No remarks recorded.'}</p>
                                {v.snapshot && (
                                  <p className="mt-1 text-[11px] text-[#64748B]">
                                    Snapshot: {v.snapshot.title} · {(v.snapshot.priorities || []).length} priorities ·{' '}
                                    {(v.snapshot.outcomes || []).length} outcomes
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                            Compare Plan Versions
                          </h4>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Earlier / Baseline Version</label>
                              <select
                                value={compareLeftId}
                                onChange={(e) => setCompareLeftId(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                              >
                                {versions.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.version} · {v.status} · {v.changedAt}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Newer Version</label>
                              <select
                                value={compareRightId}
                                onChange={(e) => setCompareRightId(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                              >
                                {versions.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.version} · {v.status} · {v.changedAt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          {compareLeft && compareRight && (
                            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                                  <tr>
                                    <th className="px-3 py-2">Field</th>
                                    <th className="px-3 py-2">{compareLeft.version} ({compareLeft.changedAt})</th>
                                    <th className="px-3 py-2">{compareRight.version} ({compareRight.changedAt})</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {compareRows.map((row) => {
                                    const changed = row.left.trim() !== row.right.trim();
                                    return (
                                      <tr key={row.label} className={`border-t border-slate-100 ${changed ? 'bg-amber-50/60' : ''}`}>
                                        <td className="px-3 py-2 align-top font-semibold text-[#12324D]">{row.label}</td>
                                        <td className="whitespace-pre-wrap px-3 py-2 align-top text-[#64748B]">{row.left || '—'}</td>
                                        <td className={`whitespace-pre-wrap px-3 py-2 align-top ${changed ? 'font-medium text-[#12324D]' : 'text-[#64748B]'}`}>
                                          {row.right || '—'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                              {compareRows.every((row) => row.left.trim() === row.right.trim()) && (
                                <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-[#64748B]">
                                  No differences detected between the selected versions.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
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
export const PillarsWorkspace: React.FC<{
  openCreate?: boolean;
  mode?: 'manage' | 'performance';
}> = ({ openCreate = false, mode = 'manage' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canCreate, canExport } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [planId, setPlanId] = useState('');
  const [leadUnitId, setLeadUnitId] = useState('');
  const [code, setCode] = useState('P5');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [weightPercent, setWeightPercent] = useState(15);
  const [formError, setFormError] = useState('');
  const [selectedPillar, setSelectedPillar] = useState<StrategicPillar | null>(null);
  const [saving, setSaving] = useState(false);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load strategic pillars." onRetry={() => refetch()} />;

  const planName = (pid: string) =>
    store.strategicPlans.find((p) => p.id === pid)?.title || 'Unassigned Plan';
  const resolvedPlanId = store.strategicPlans.some((p) => p.id === planId)
    ? planId
    : store.strategicPlans[0]?.id || '';
  const resolvedLeadUnitId = store.orgUnits.some((u) => u.id === leadUnitId)
    ? leadUnitId
    : store.orgUnits[0]?.id || '';

  const totalWeight = store.pillars.reduce((sum, p) => sum + Number(p.weightPercent || 0), 0);
  const weightedAchievement = totalWeight
    ? Number(
        (
          store.pillars.reduce((sum, p) => sum + Number(p.achievementPercent || 0) * Number(p.weightPercent || 0), 0) /
          totalWeight
        ).toFixed(1)
      )
    : 0;
  const rankedPillars = [...store.pillars].sort((a, b) => b.achievementPercent - a.achievementPercent);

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
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'performance' ? 'Strategic Pillar Performance' : 'Strategic Pillars'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {mode === 'performance'
              ? 'Weighted achievement, ranking and comparison of institutional strategic pillars.'
              : "Core institutional pillars anchoring Haramaya University's strategic plan."}
          </p>
        </div>
        {canCreate('pillars') && (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Create Pillar
          </button>
        )}
      </div>

      {mode === 'performance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Weighted Achievement</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{weightedAchievement}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Pillar Weight</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{totalWeight}%</p>
              {totalWeight !== 100 && (
                <p className="text-[10px] font-semibold text-amber-600">Weights should total 100%</p>
              )}
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Leading Pillar</p>
              <p className="mt-1 truncate text-sm font-bold text-[#16A36A]">
                {rankedPillars[0] ? `${rankedPillars[0].code} · ${rankedPillars[0].achievementPercent}%` : '—'}
              </p>
              <p className="truncate text-[10px] text-[#64748B]">{rankedPillars[0]?.title || ''}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Needs Attention</p>
              <p className="mt-1 truncate text-sm font-bold text-[#DC4652]">
                {rankedPillars[rankedPillars.length - 1]
                  ? `${rankedPillars[rankedPillars.length - 1].code} · ${rankedPillars[rankedPillars.length - 1].achievementPercent}%`
                  : '—'}
              </p>
              <p className="truncate text-[10px] text-[#64748B]">
                {rankedPillars[rankedPillars.length - 1]?.title || ''}
              </p>
            </div>
          </div>
          <ChartCard title="Pillar Achievement vs Target Benchmark (%)" subtitle="Actual achievement against the 100% strategic target" unit="%">
            <ComparisonBarChart
              data={store.pillars.map((p) => ({ name: p.code, achievement: p.achievementPercent, benchmark: 100 }))}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                { key: 'benchmark', name: 'Target Benchmark (%)', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Pillar Performance Ranking</h3>
            <div className="space-y-2">
              {rankedPillars.map((p, index) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1166A5] text-[11px] font-bold text-white">{index + 1}</span>
                    <div>
                      <p className="font-semibold text-[#12324D]">{p.code}: {p.title}</p>
                      <p className="text-[11px] text-[#64748B]">Lead: {p.leadUnitName} · Weight {p.weightPercent}%</p>
                    </div>
                  </div>
                  <span className={`font-bold ${p.achievementPercent >= 80 ? 'text-[#16A36A]' : p.achievementPercent >= 60 ? 'text-amber-600' : 'text-[#DC4652]'}`}>
                    {p.achievementPercent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
            setFormError('');
            const trimmedCode = code.trim();
            const trimmedTitle = title.trim();
            const trimmedDescription = description.trim();
            if (!trimmedCode || !trimmedTitle || !trimmedDescription) {
              setFormError('Pillar code, title and description are required.');
              return;
            }
            if (!Number.isFinite(weightPercent) || weightPercent <= 0 || weightPercent > 100) {
              setFormError('Pillar weight must be between 1 and 100 percent.');
              return;
            }
            const duplicate = store.pillars.some(
              (p) => p.planId === resolvedPlanId && p.code.toLowerCase() === trimmedCode.toLowerCase()
            );
            if (duplicate) {
              setFormError(`Pillar code ${trimmedCode} already exists under the selected strategic plan.`);
              return;
            }
            setSaving(true);
            try {
              const leadUnit = store.orgUnits.find((u) => u.id === resolvedLeadUnitId);
              await spmsService.createPillar({
                planId: resolvedPlanId,
                code: trimmedCode,
                title: trimmedTitle,
                description: trimmedDescription,
                weightPercent,
                achievementPercent: 0,
                leadUnitId: resolvedLeadUnitId || undefined,
                leadUnitName: leadUnit?.name || 'Strategic Planning & Development Office',
              });
              notify({ type: 'success', title: 'Pillar Created', message: trimmedTitle });
              setTitle('');
              setDescription('');
              setFormError('');
              setModalOpen(false);
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Check the pillar details and try again.';
              setFormError(message);
              notify({ type: 'error', title: 'Unable to Create Pillar', message });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Plan</label>
              <select value={resolvedPlanId} onChange={(e) => setPlanId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.strategicPlans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Lead Unit</label>
              <select value={resolvedLeadUnitId} onChange={(e) => setLeadUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Weight (%)</label>
              <input type="number" min={1} max={100} value={weightPercent} onChange={(e) => setWeightPercent(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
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
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Pillar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const ObjectivesWorkspace: React.FC<{
  openCreate?: boolean;
  scopeToUnit?: boolean;
  mode?: 'manage' | 'assignments' | 'progress' | 'evaluation';
}> = ({ openCreate = false, scopeToUnit = false, mode = 'manage' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canExport } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(openCreate);
  const [code, setCode] = useState('SO-4.2');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pillarId, setPillarId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [outcome, setOutcome] = useState('');
  const [baselinePercent, setBaselinePercent] = useState(40);
  const [targetPercent, setTargetPercent] = useState(85);
  const [deadline, setDeadline] = useState('2027-06-30');
  const [formError, setFormError] = useState('');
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

  const avgAchievement = objectives.length
    ? Number((objectives.reduce((sum, o) => sum + Number(o.achievementPercent || 0), 0) / objectives.length).toFixed(1))
    : 0;
  const avgTarget = objectives.length
    ? Number((objectives.reduce((sum, o) => sum + Number(o.targetPercent || 0), 0) / objectives.length).toFixed(1))
    : 0;
  const metTargetCount = objectives.filter((o) => o.achievementPercent >= o.targetPercent).length;
  const unitGroups = Array.from(new Set(objectives.map((o) => o.assignedUnitId))).map((uid) => {
    const items = objectives.filter((o) => o.assignedUnitId === uid);
    return {
      unitId: uid,
      unitName: items[0]?.assignedUnitName || 'Unassigned Unit',
      count: items.length,
      avgAchievement: Number((items.reduce((sum, o) => sum + Number(o.achievementPercent || 0), 0) / items.length).toFixed(1)),
      avgTarget: Number((items.reduce((sum, o) => sum + Number(o.targetPercent || 0), 0) / items.length).toFixed(1)),
      delayed: items.filter((o) => o.status === 'delayed' || o.status === 'at_risk').length,
    };
  });

  const ratingFor = (o: StrategicObjective) => {
    if (o.achievementPercent >= 100) return { label: 'Exceeded', tone: 'text-[#16A36A]' };
    if (o.achievementPercent >= o.targetPercent) return { label: 'Met Target', tone: 'text-[#16A36A]' };
    if (o.achievementPercent >= o.targetPercent - 15) return { label: 'Partially Met', tone: 'text-amber-600' };
    return { label: 'Off Track', tone: 'text-[#DC4652]' };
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
      key: 'deadline',
      header: 'Baseline / Deadline',
      accessor: (r) => `${r.baselinePercent ?? 0}% ${r.deadline || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">Baseline {r.baselinePercent ?? 0}%</p>
          <p className="text-[#64748B]">{r.deadline || 'No deadline set'}</p>
        </div>
      ),
    },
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

  const headingByMode: Record<typeof mode, string> = {
    manage: 'Strategic Objectives & Assignments',
    assignments: 'Objective Assignments by Organizational Unit',
    progress: 'Strategic Objective Progress Tracking',
    evaluation: 'Strategic Objective Evaluation',
  };
  const subtitleByMode: Record<typeof mode, string> = {
    manage: 'Track strategic objectives, expected outcomes, unit ownership, and progress.',
    assignments: 'Review which organizational units own each strategic objective and their delivery load.',
    progress: 'Monitor baseline, actual and target progress for every strategic objective.',
    evaluation: 'Evaluate objective achievement against baselines, targets and deadlines.',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{headingByMode[mode]}</h2>
          <p className="text-xs text-[#64748B]">{subtitleByMode[mode]}</p>
        </div>
        {canCreate('objectives') && (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Create Objective
          </button>
        )}
      </div>

      {mode === 'assignments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Assigned Units</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{unitGroups.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Objectives Assigned</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{objectives.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Avg Achievement</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{avgAchievement}%</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">At Risk / Delayed</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">
                {objectives.filter((o) => o.status === 'delayed' || o.status === 'at_risk').length}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Unit Assignment Summary</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Organizational Unit</th>
                    <th className="px-3 py-2 text-right">Objectives</th>
                    <th className="px-3 py-2 text-right">Avg Actual</th>
                    <th className="px-3 py-2 text-right">Avg Target</th>
                    <th className="px-3 py-2 text-right">At Risk / Delayed</th>
                  </tr>
                </thead>
                <tbody>
                  {unitGroups.map((g) => (
                    <tr key={g.unitId} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold text-[#12324D]">{g.unitName}</td>
                      <td className="px-3 py-2 text-right">{g.count}</td>
                      <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{g.avgAchievement}%</td>
                      <td className="px-3 py-2 text-right">{g.avgTarget}%</td>
                      <td className={`px-3 py-2 text-right font-bold ${g.delayed > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{g.delayed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {mode === 'progress' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">On Track / Completed</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">
                {objectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">At Risk</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">{objectives.filter((o) => o.status === 'at_risk').length}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Delayed</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">{objectives.filter((o) => o.status === 'delayed').length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Average Progress</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{avgAchievement}%</p>
            </div>
          </div>
          <ChartCard title="Objective Progress vs Target (%)" subtitle="Actual achievement compared with each objective's target" unit="%">
            <ComparisonBarChart
              data={objectives.map((o) => ({ name: o.code, achievement: o.achievementPercent, target: o.targetPercent }))}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (%)', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
        </div>
      )}

      {mode === 'evaluation' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Average Achievement</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">{avgAchievement}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Average Target</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{avgTarget}%</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Met / Exceeded Target</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">{metTargetCount}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Below Target</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">{objectives.length - metTargetCount}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Objective Evaluation Matrix</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Objective</th>
                    <th className="px-3 py-2">Responsible Unit</th>
                    <th className="px-3 py-2 text-right">Baseline</th>
                    <th className="px-3 py-2 text-right">Actual</th>
                    <th className="px-3 py-2 text-right">Target</th>
                    <th className="px-3 py-2 text-right">Variance</th>
                    <th className="px-3 py-2">Deadline</th>
                    <th className="px-3 py-2">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {objectives.map((o) => {
                    const rating = ratingFor(o);
                    return (
                      <tr key={o.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{o.code}: {o.title}</td>
                        <td className="px-3 py-2">{o.assignedUnitName}</td>
                        <td className="px-3 py-2 text-right">{o.baselinePercent ?? 0}%</td>
                        <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{o.achievementPercent}%</td>
                        <td className="px-3 py-2 text-right">{o.targetPercent}%</td>
                        <td className={`px-3 py-2 text-right font-semibold ${o.achievementPercent >= o.targetPercent ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                          {Number((o.achievementPercent - o.targetPercent).toFixed(1))} pp
                        </td>
                        <td className="px-3 py-2">{o.deadline || '—'}</td>
                        <td className={`px-3 py-2 font-semibold ${rating.tone}`}>{rating.label}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
                <p className="text-[11px] text-[#64748B]">Baseline / Target</p>
                <p className="text-xl font-bold text-[#12324D]">{selectedObjective.baselinePercent ?? 0}% → {selectedObjective.targetPercent}%</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Status / Rating</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={selectedObjective.status} />
                  <span className={`text-[11px] font-semibold ${ratingFor(selectedObjective).tone}`}>{ratingFor(selectedObjective).label}</span>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Deadline</p>
                <p className="text-base font-bold text-[#12324D]">{selectedObjective.deadline || 'Not set'}</p>
                <p className="text-[10px] text-[#64748B]">{selectedKpis.length} KPIs · {selectedPlans.length} action plans</p>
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

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-3 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Baseline → Target</p>
                <p className="mt-1 font-bold text-[#12324D]">
                  {selectedObjective.baselinePercent ?? 0}% → {selectedObjective.targetPercent}%
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Required uplift: {Math.max(0, Number(((selectedObjective.targetPercent || 0) - (selectedObjective.baselinePercent || 0)).toFixed(1)))} pp
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Actual vs Target</p>
                <p className={`mt-1 font-bold ${selectedObjective.achievementPercent >= selectedObjective.targetPercent ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                  {selectedObjective.achievementPercent}% / {selectedObjective.targetPercent}%
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Variance: {Number((selectedObjective.achievementPercent - selectedObjective.targetPercent).toFixed(1))} pp
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Historical Performance</p>
                <p className="mt-1 font-bold text-[#12324D]">{selectedReports.length} performance report(s)</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Avg reported achievement:{' '}
                  {selectedReports.length
                    ? `${Number((selectedReports.reduce((sum, r) => sum + Number(r.achievementPercent || 0), 0) / selectedReports.length).toFixed(1))}%`
                    : 'n/a'}
                </p>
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
                      <th className="px-3 py-2 text-right">Baseline</th>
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
                        <td className="px-3 py-2 text-right">{o.baselinePercent ?? 0}%</td>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Strategic Objective" size="lg">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setFormError('');
            const trimmedCode = code.trim();
            const trimmedTitle = title.trim();
            const trimmedOutcome = outcome.trim();
            if (!trimmedCode || !trimmedTitle || !trimmedOutcome) {
              setFormError('Objective code, title and expected outcome are required.');
              return;
            }
            if (!resolvedPillarId) {
              setFormError('Create at least one strategic pillar before adding objectives.');
              return;
            }
            if (!resolvedUnitId) {
              setFormError('Select a responsible organizational unit.');
              return;
            }
            if (!Number.isFinite(targetPercent) || targetPercent < 0 || targetPercent > 100) {
              setFormError('Target must be between 0 and 100 percent.');
              return;
            }
            if (!Number.isFinite(baselinePercent) || baselinePercent < 0 || baselinePercent > 100) {
              setFormError('Baseline must be between 0 and 100 percent.');
              return;
            }
            if (deadline && Number.isNaN(new Date(deadline).getTime())) {
              setFormError('Deadline must be a valid date.');
              return;
            }
            if (store.objectives.some((o) => o.code.toLowerCase() === trimmedCode.toLowerCase())) {
              setFormError(`Objective code ${trimmedCode} already exists. Use a unique code.`);
              return;
            }
            setSaving(true);
            try {
              const pillar = store.pillars.find((p) => p.id === resolvedPillarId);
              const unit = store.orgUnits.find((u) => u.id === resolvedUnitId);
              await spmsService.createObjective({
                planId: pillar?.planId || store.strategicPlans[0]?.id || '',
                pillarId: resolvedPillarId,
                code: trimmedCode,
                title: trimmedTitle,
                description: description.trim() || trimmedTitle,
                expectedOutcome: trimmedOutcome,
                assignedUnitId: resolvedUnitId,
                assignedUnitName: unit?.name || 'Haramaya University',
                baselinePercent,
                targetPercent,
                deadline: deadline || undefined,
                achievementPercent: baselinePercent,
                status: 'on_track',
              });
              notify({ type: 'success', title: 'Objective Created', message: trimmedCode });
              setTitle('');
              setDescription('');
              setOutcome('');
              setFormError('');
              setModalOpen(false);
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Check the objective details and try again.';
              setFormError(message);
              notify({ type: 'error', title: 'Unable to Create Objective', message });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</div>
          )}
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
            <label className="mb-1 block text-xs font-semibold">Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Defaults to the objective title if left blank" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Expected Outcome *</label>
            <input required value={outcome} onChange={(e) => setOutcome(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Baseline (%)</label>
              <input type="number" min={0} max={100} step="0.1" value={baselinePercent} onChange={(e) => setBaselinePercent(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Target (%)</label>
              <input type="number" min={0} max={100} step="0.1" value={targetPercent} onChange={(e) => setTargetPercent(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deadline</label>
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Objective'}
            </button>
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
  mode?:
    | 'plans'
    | 'create'
    | 'activities'
    | 'completed'
    | 'overdue'
    | 'quarterly'
    | 'midterm'
    | 'annual'
    | 'milestones'
    | 'assignments'
    | 'status';
}> = ({ mode = 'plans' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const [planModal, setPlanModal] = useState(mode === 'create');
  const [title, setTitle] = useState('');
  const [objectiveId, setObjectiveId] = useState('');
  const [periodType, setPeriodType] = useState<ActionPlan['periodType']>(
    mode === 'quarterly' || mode === 'midterm' || mode === 'annual' ? mode : 'quarterly'
  );
  const [orgUnitId, setOrgUnitId] = useState(user?.orgUnitId || 'org-se');
  const [budget, setBudget] = useState(1200000);
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2027-06-30');
  const [planFormError, setPlanFormError] = useState('');
  const [detailPlan, setDetailPlan] = useState<ActionPlan | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [updatingActivityId, setUpdatingActivityId] = useState<string | null>(null);

  // Activity create / update modal state
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [actTitle, setActTitle] = useState('');
  const [actPlanId, setActPlanId] = useState('');
  const [actMilestone, setActMilestone] = useState('');
  const [actDeliverable, setActDeliverable] = useState('');
  const [actTargetValue, setActTargetValue] = useState('');
  const [actActualValue, setActActualValue] = useState('0');
  const [actDueDate, setActDueDate] = useState('2027-03-31');
  const [actStatus, setActStatus] = useState<PlanActivity['status']>('in_progress');
  const [actProgress, setActProgress] = useState(0);
  const [actEvidenceIds, setActEvidenceIds] = useState<string[]>([]);
  const [actError, setActError] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load action plans." onRetry={() => refetch()} />;

  const today = new Date().toISOString().slice(0, 10);
  const showActivities = mode === 'activities' || mode === 'completed' || mode === 'overdue' || mode === 'milestones';
  const effectiveStatus = (a: PlanActivity): PlanActivity['status'] =>
    a.status !== 'completed' && a.dueDate && a.dueDate < today ? 'overdue' : a.status;

  const activities = store.activities.filter((a) => {
    if (user?.role === 'DEPARTMENT_HEAD' && a.orgUnitId !== user.orgUnitId) return false;
    const status = effectiveStatus(a);
    if (mode === 'completed') return status === 'completed';
    if (mode === 'overdue') return status === 'overdue';
    return true;
  });

  const actionPlans = store.actionPlans.filter((ap) => {
    if (mode === 'quarterly' || mode === 'midterm' || mode === 'annual') return ap.periodType === mode;
    if (user?.role === 'DEPARTMENT_HEAD') return ap.orgUnitId === user.orgUnitId || ap.orgUnitId === 'org-cci';
    return true;
  });

  const resolvedObjectiveId = store.objectives.some((o) => o.id === objectiveId)
    ? objectiveId
    : store.objectives[0]?.id || '';
  const resolvedPlanUnitId = store.orgUnits.some((u) => u.id === orgUnitId)
    ? orgUnitId
    : store.orgUnits[0]?.id || '';
  const resolvedActPlanId = actionPlans.some((ap) => ap.id === actPlanId)
    ? actPlanId
    : actionPlans[0]?.id || store.actionPlans[0]?.id || '';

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
      predicate: (r, v) => effectiveStatus(r) === v,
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
    {
      key: 'progressPercent',
      header: 'Progress',
      accessor: (r) => r.progressPercent ?? 0,
      align: 'right',
      render: (r) => <span className="font-bold text-[#1166A5]">{r.progressPercent ?? (r.status === 'completed' ? 100 : 0)}%</span>,
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      accessor: (r) => r.dueDate,
      render: (r) => (
        <span className={effectiveStatus(r) === 'overdue' ? 'font-semibold text-[#DC4652]' : ''}>
          {r.dueDate}
          {effectiveStatus(r) === 'overdue' && <span className="ml-1 text-[10px]">(overdue)</span>}
        </span>
      ),
    },
    { key: 'status', header: 'Status', accessor: (r) => effectiveStatus(r), render: (r) => <StatusBadge status={effectiveStatus(r)} /> },
    {
      key: 'evidence',
      header: 'Evidence / Verification',
      accessor: (r) => `${(r.evidenceIds || []).length} ${r.verifiedBy || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="text-[#12324D]">{(r.evidenceIds || []).length} evidence item(s)</p>
          {r.verifiedBy ? (
            <p className="font-semibold text-[#16A36A]">Verified by {r.verifiedBy}</p>
          ) : r.status === 'completed' ? (
            <p className="font-semibold text-amber-600">Pending verification</p>
          ) : (
            <p className="text-[#64748B]">Not submitted</p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canUpdate('action_plans') && !r.verifiedBy && (
            <button
              type="button"
              onClick={() => openActivityModal(r)}
              className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
            >
              Update
            </button>
          )}
          {canUpdate('action_plans') && r.status === 'completed' && !r.verifiedBy && (
            <button
              type="button"
              disabled={updatingActivityId === r.id}
              onClick={() => void verifyActivity(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> {updatingActivityId === r.id ? 'Saving...' : 'Verify'}
            </button>
          )}
        </div>
      ),
    },
  ];

  const detailActivities = detailPlan ? store.activities.filter((a) => a.actionPlanId === detailPlan.id) : [];
  const detailObjective = detailPlan ? store.objectives.find((o) => o.id === detailPlan.objectiveId) : undefined;

  const unitAssignments = Array.from(new Set(actionPlans.map((ap) => ap.orgUnitId))).map((uid) => {
    const items = actionPlans.filter((ap) => ap.orgUnitId === uid);
    return {
      unitId: uid,
      unitName: items[0]?.orgUnitName || 'Unassigned Unit',
      count: items.length,
      avgCompletion: Number((items.reduce((sum, ap) => sum + Number(ap.completionPercent || 0), 0) / items.length).toFixed(1)),
      budget: items.reduce((sum, ap) => sum + Number(ap.budgetAllocatedEtb || 0), 0),
      overdue: items.filter((ap) => ap.status === 'overdue').length,
    };
  });

  const evidenceTitle = (id: string) => store.evidence.find((e) => e.id === id)?.title || id;

  function openCreateActivityModal() {
    setEditingActivityId(null);
    setActTitle('');
    setActPlanId(actionPlans[0]?.id || store?.actionPlans[0]?.id || '');
    setActMilestone('');
    setActDeliverable('');
    setActTargetValue('');
    setActActualValue('0');
    setActDueDate('2027-03-31');
    setActStatus('in_progress');
    setActProgress(0);
    setActEvidenceIds([]);
    setActError('');
    setActivityModalOpen(true);
  }

  function openActivityModal(activity: PlanActivity) {
    setEditingActivityId(activity.id);
    setActTitle(activity.title);
    setActPlanId(activity.actionPlanId);
    setActMilestone(activity.milestone);
    setActDeliverable(activity.deliverable);
    setActTargetValue(activity.targetValue);
    setActActualValue(activity.actualValue);
    setActDueDate(activity.dueDate);
    setActStatus(activity.status);
    setActProgress(activity.progressPercent ?? (activity.status === 'completed' ? 100 : 0));
    setActEvidenceIds(activity.evidenceIds || []);
    setActError('');
    setActivityModalOpen(true);
  }

  async function verifyActivity(activity: PlanActivity) {
    if (updatingActivityId) return;
    setUpdatingActivityId(activity.id);
    try {
      await spmsService.updateActivityStatus(activity.id, 'completed', activity.actualValue || activity.targetValue, {
        progressPercent: 100,
        evidenceIds: activity.evidenceIds,
        verified: true,
        verifiedBy: user?.fullName,
      });
      notify({ type: 'success', title: 'Activity Completion Verified', message: activity.title });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Verify Activity',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setUpdatingActivityId(null);
    }
  }

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingActivity) return;
    setActError('');
    const plan = store.actionPlans.find((ap) => ap.id === resolvedActPlanId);
    if (!plan) {
      setActError('Select an action plan for this activity.');
      return;
    }
    if (!actTitle.trim() || !actMilestone.trim() || !actDeliverable.trim() || !actTargetValue.trim()) {
      setActError('Activity title, milestone, deliverable and target value are required.');
      return;
    }
    if (!actDueDate || Number.isNaN(new Date(actDueDate).getTime())) {
      setActError('Enter a valid due date.');
      return;
    }
    if (actProgress < 0 || actProgress > 100 || !Number.isFinite(actProgress)) {
      setActError('Progress must be between 0 and 100 percent.');
      return;
    }
    setSavingActivity(true);
    try {
      if (editingActivityId) {
        await spmsService.updateActivityStatus(editingActivityId, actStatus, actActualValue.trim() || '0', {
          progressPercent: actStatus === 'completed' ? 100 : actProgress,
          evidenceIds: actEvidenceIds,
        });
        notify({ type: 'success', title: 'Activity Updated', message: actTitle.trim() });
      } else {
        await spmsService.createActivity({
          actionPlanId: plan.id,
          orgUnitId: plan.orgUnitId,
          orgUnitName: plan.orgUnitName,
          title: actTitle.trim(),
          milestone: actMilestone.trim(),
          deliverable: actDeliverable.trim(),
          targetValue: actTargetValue.trim(),
          actualValue: actActualValue.trim() || '0',
          dueDate: actDueDate,
          status: actStatus,
          ownerName: user?.fullName || 'Unit Focal Person',
          progressPercent: actStatus === 'completed' ? 100 : actProgress,
          evidenceIds: actEvidenceIds,
        });
        notify({ type: 'success', title: 'Activity Added', message: actTitle.trim() });
      }
      setActivityModalOpen(false);
      setEditingActivityId(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Check the activity details and try again.';
      setActError(message);
      notify({ type: 'error', title: 'Unable to Save Activity', message });
    } finally {
      setSavingActivity(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'milestones'
              ? 'Action Plan Milestones & Deliverables'
              : mode === 'assignments'
                ? 'Action Plan Unit Assignments'
                : mode === 'status'
                  ? 'Action Plan Implementation Status'
                  : showActivities
                    ? `Action Plan Activities (${mode.toUpperCase()})`
                    : `${mode === 'quarterly' ? 'Quarterly' : mode === 'midterm' ? 'Midterm' : mode === 'annual' ? 'Annual' : 'Institutional'} Action Plan Management`}
          </h2>
          <p className="text-xs text-[#64748B]">Define activities, milestones, deliverables, targets, evidence, and implementation timelines.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {showActivities && canCreate('action_plans') && (
            <button
              type="button"
              onClick={openCreateActivityModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1166A5] bg-white px-4 py-2 text-xs font-semibold text-[#1166A5]"
            >
              <Plus className="h-4 w-4" /> Add Activity
            </button>
          )}
          {canCreate('action_plans') && (
            <button
              type="button"
              onClick={() => {
                setPlanFormError('');
                setPlanModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Create Action Plan
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">{showActivities ? 'Activities in View' : 'Action Plans in View'}</p>
          <p className="mt-1 text-2xl font-bold text-[#12324D]">{showActivities ? activities.length : actionPlans.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">{showActivities ? 'Completed Activities' : 'Completed Plans'}</p>
          <p className="mt-1 text-2xl font-bold text-[#16A36A]">
            {showActivities
              ? activities.filter((a) => effectiveStatus(a) === 'completed').length
              : actionPlans.filter((ap) => ap.status === 'completed').length}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">{showActivities ? 'In Progress' : 'Active Plans'}</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            {showActivities
              ? activities.filter((a) => effectiveStatus(a) === 'in_progress').length
              : actionPlans.filter((ap) => ap.status === 'active').length}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Overdue Items</p>
          <p className="mt-1 text-2xl font-bold text-[#DC4652]">
            {actionPlans.filter((ap) => ap.status === 'overdue').length +
              store.activities.filter((a) => effectiveStatus(a) === 'overdue').length}
          </p>
        </div>
      </div>

      {mode === 'milestones' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Milestones Pending Verification</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {store.activities.filter((a) => a.status === 'completed' && !a.verifiedBy).length}
            </p>
            <p className="text-[11px] text-[#64748B]">Completed activities awaiting SPDO verification</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Overdue Milestones</p>
            <p className="mt-1 text-2xl font-bold text-[#DC4652]">
              {store.activities.filter((a) => effectiveStatus(a) === 'overdue').length}
            </p>
            <p className="text-[11px] text-[#64748B]">Past due date and not yet completed</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Verified Completions</p>
            <p className="mt-1 text-2xl font-bold text-[#16A36A]">
              {store.activities.filter((a) => Boolean(a.verifiedBy)).length}
            </p>
            <p className="text-[11px] text-[#64748B]">Completion verified with evidence</p>
          </div>
        </div>
      )}

      {mode === 'assignments' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <h3 className="mb-3 text-sm font-bold text-[#12324D]">Unit Assignment Summary</h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-3 py-2">Organizational Unit</th>
                  <th className="px-3 py-2 text-right">Action Plans</th>
                  <th className="px-3 py-2 text-right">Avg Completion</th>
                  <th className="px-3 py-2 text-right">Budget (ETB)</th>
                  <th className="px-3 py-2 text-right">Overdue</th>
                </tr>
              </thead>
              <tbody>
                {unitAssignments.map((u) => (
                  <tr key={u.unitId} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-semibold text-[#12324D]">{u.unitName}</td>
                    <td className="px-3 py-2 text-right">{u.count}</td>
                    <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{u.avgCompletion}%</td>
                    <td className="px-3 py-2 text-right">{u.budget.toLocaleString()}</td>
                    <td className={`px-3 py-2 text-right font-bold ${u.overdue > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{u.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'status' && (
        <div className="space-y-4">
          <ChartCard title="Action Plan Completion (%)" subtitle="Implementation completion by action plan" unit="%">
            <ComparisonBarChart
              data={actionPlans.map((ap) => ({ name: ap.title.length > 24 ? `${ap.title.slice(0, 22)}…` : ap.title, completion: ap.completionPercent, benchmark: 100 }))}
              xKey="name"
              bars={[
                { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
                { key: 'benchmark', name: 'Target Benchmark (%)', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
          {store.activities.filter((a) => effectiveStatus(a) === 'overdue').length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
              <h3 className="text-sm font-bold text-rose-700">Overdue Activities Requiring Attention</h3>
              <div className="mt-2 space-y-1.5">
                {store.activities.filter((a) => effectiveStatus(a) === 'overdue').map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs">
                    <span className="font-semibold text-[#12324D]">{a.title}</span>
                    <span className="text-rose-700">Due {a.dueDate} · {a.orgUnitName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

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
                    <div key={a.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#12324D]">{a.title}</p>
                          <p className="text-[11px] text-[#64748B]">{a.milestone} · Deliverable: {a.deliverable} · Due {a.dueDate} · Owner: {a.ownerName}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1166A5]">{a.actualValue} / {a.targetValue}</span>
                          <StatusBadge status={effectiveStatus(a)} />
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2 text-[11px] text-[#64748B]">
                        <span>Progress: <strong className="text-[#12324D]">{a.progressPercent ?? (a.status === 'completed' ? 100 : 0)}%</strong></span>
                        <span>Evidence: <strong className="text-[#12324D]">{(a.evidenceIds || []).length ? (a.evidenceIds || []).map(evidenceTitle).join(', ') : 'None attached'}</strong></span>
                        <span>
                          Verification:{' '}
                          <strong className={a.verifiedBy ? 'text-[#16A36A]' : 'text-amber-600'}>
                            {a.verifiedBy ? `${a.verifiedBy} (${a.verifiedAt || 'verified'})` : a.status === 'completed' ? 'Pending SPDO verification' : 'Not yet completed'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create / update activity modal */}
      <Modal
        open={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        title={editingActivityId ? 'Update Activity Progress' : 'Add Action Plan Activity'}
        subtitle={editingActivityId ? actTitle : 'Define a milestone, deliverable, target, due date and supporting evidence.'}
        size="lg"
      >
        <form onSubmit={handleSaveActivity} className="space-y-4">
          {actError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{actError}</div>
          )}
          {!editingActivityId && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Action Plan *</label>
              <select value={resolvedActPlanId} onChange={(e) => setActPlanId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.actionPlans.map((ap) => (
                  <option key={ap.id} value={ap.id}>{ap.title} — {ap.orgUnitName}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Activity Title *</label>
            <input required disabled={Boolean(editingActivityId)} value={actTitle} onChange={(e) => setActTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Milestone *</label>
              <input required disabled={Boolean(editingActivityId)} value={actMilestone} onChange={(e) => setActMilestone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deliverable *</label>
              <input required disabled={Boolean(editingActivityId)} value={actDeliverable} onChange={(e) => setActDeliverable(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Target Value *</label>
              <input required disabled={Boolean(editingActivityId)} value={actTargetValue} onChange={(e) => setActTargetValue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100" placeholder="e.g. 45 PCs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Actual Value</label>
              <input value={actActualValue} onChange={(e) => setActActualValue(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Due Date *</label>
              <input type="date" required disabled={Boolean(editingActivityId)} value={actDueDate} onChange={(e) => setActDueDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Progress (%)</label>
              <input type="number" min={0} max={100} value={actProgress} onChange={(e) => setActProgress(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Implementation Status</label>
              <select value={actStatus} onChange={(e) => setActStatus(e.target.value as PlanActivity['status'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Evidence Attachments</label>
              <div className="max-h-24 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 text-[11px]">
                {store.evidence.length === 0 ? (
                  <p className="text-[#64748B]">No evidence documents available.</p>
                ) : (
                  store.evidence.map((ev) => (
                    <label key={ev.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={actEvidenceIds.includes(ev.id)}
                        onChange={(e) =>
                          setActEvidenceIds((prev) =>
                            e.target.checked ? [...prev, ev.id] : prev.filter((id) => id !== ev.id)
                          )
                        }
                      />
                      <span className="text-[#12324D]">{ev.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActivityModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={savingActivity} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingActivity ? 'Saving...' : editingActivityId ? 'Save Activity Update' : 'Add Activity'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={planModal} onClose={() => setPlanModal(false)} title="Create Action Plan" size="lg">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingPlan) return;
            setPlanFormError('');
            if (!title.trim()) {
              setPlanFormError('Enter an action plan title.');
              return;
            }
            if (!resolvedObjectiveId) {
              setPlanFormError('Select a strategic objective for this action plan.');
              return;
            }
            if (!startDate || !endDate || Number.isNaN(new Date(startDate).getTime()) || Number.isNaN(new Date(endDate).getTime())) {
              setPlanFormError('Enter valid start and end dates.');
              return;
            }
            if (endDate <= startDate) {
              setPlanFormError('End date must be after the start date.');
              return;
            }
            if (!Number.isFinite(budget) || budget < 0) {
              setPlanFormError('Budget must be a non-negative number.');
              return;
            }
            if (store.actionPlans.some((ap) => ap.title.trim().toLowerCase() === title.trim().toLowerCase())) {
              setPlanFormError('An action plan with this title already exists. Use a distinct title.');
              return;
            }
            setSavingPlan(true);
            try {
              const unit = store.orgUnits.find((u) => u.id === resolvedPlanUnitId);
              await spmsService.createActionPlan({
                objectiveId: resolvedObjectiveId,
                orgUnitId: resolvedPlanUnitId,
                orgUnitName: unit?.name || 'Haramaya University',
                title: title.trim(),
                periodType,
                reportingPeriod: `FY 2026/27 ${periodType.toUpperCase()}`,
                status: 'active',
                completionPercent: 0,
                budgetAllocatedEtb: budget,
                startDate,
                endDate,
              });
              notify({ type: 'success', title: 'Action Plan Created', message: title.trim() });
              setTitle('');
              setPlanFormError('');
              setPlanModal(false);
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Check the details and try again.';
              setPlanFormError(message);
              notify({ type: 'error', title: 'Unable to Create Action Plan', message });
            } finally {
              setSavingPlan(false);
            }
          }}
          className="space-y-4"
        >
          {planFormError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{planFormError}</div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Action Plan Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Linked Strategic Objective *</label>
              <select value={resolvedObjectiveId} onChange={(e) => setObjectiveId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Organizational Unit</label>
              <select value={resolvedPlanUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Period Type</label>
              <select value={periodType} onChange={(e) => setPeriodType(e.target.value as ActionPlan['periodType'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="quarterly">Quarterly</option>
                <option value="midterm">Midterm</option>
                <option value="annual">Annual</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Date *</label>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Date *</label>
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Budget Allocated (ETB)</label>
            <input type="number" min={0} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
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
  mode?:
    | 'library'
    | 'create'
    | 'actuals'
    | 'gaps'
    | 'history'
    | 'categories'
    | 'units'
    | 'assignments'
    | 'targets';
}> = ({ mode = 'library' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate, canExport } = useAuth();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(mode === 'create');
  const [measureKpi, setMeasureKpi] = useState<KPIDefinition | null>(null);
  const [actualVal, setActualVal] = useState('');
  const [measureTarget, setMeasureTarget] = useState('');
  const [measurePeriod, setMeasurePeriod] = useState('FY 2026/27 Q2');
  const [notes, setNotes] = useState('');
  const [detailKpi, setDetailKpi] = useState<KPIDefinition | null>(null);
  const [gapThreshold, setGapThreshold] = useState<number>(readStoredThreshold);
  const [savingMeasurement, setSavingMeasurement] = useState(false);
  const [savingKpi, setSavingKpi] = useState(false);
  const [createError, setCreateError] = useState('');

  // Create KPI fields
  const [code, setCode] = useState('KPI-NEW-01');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [measurementMethod, setMeasurementMethod] = useState('');
  const [category, setCategory] = useState<KPIDefinition['category']>('Academic Excellence');
  const [objectiveId, setObjectiveId] = useState('');
  const [unitType, setUnitType] = useState<KPIDefinition['unitType']>('percentage');
  const [unitLabel, setUnitLabel] = useState('%');
  const [direction, setDirection] = useState<NonNullable<KPIDefinition['direction']>>('higher_is_better');
  const [baseline, setBaseline] = useState(50);
  const [annualTarget, setAnnualTarget] = useState(90);
  const [q1Target, setQ1Target] = useState(60);
  const [q2Target, setQ2Target] = useState(70);
  const [q3Target, setQ3Target] = useState(80);
  const [q4Target, setQ4Target] = useState(90);
  const [orgUnitId, setOrgUnitId] = useState('');

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load KPI monitoring data." onRetry={() => refetch()} />;

  const resolvedKpiUnitId =
    store.orgUnits.some((u) => u.id === orgUnitId) ? orgUnitId : store.orgUnits[0]?.id || '';
  const resolvedObjectiveId = store.objectives.some((o) => o.id === objectiveId)
    ? objectiveId
    : store.objectives[0]?.id || '';

  const updateGapThreshold = (value: number) => {
    const next = Math.min(150, Math.max(1, Number.isFinite(value) ? value : 85));
    setGapThreshold(next);
    try {
      window.localStorage.setItem(KPI_GAP_THRESHOLD_KEY, String(next));
    } catch {
      // ignore storage access errors
    }
  };

  const previewAchievement = (kpi: KPIDefinition, recorded: number, target: number): number => {
    const dir = kpi.direction || 'higher_is_better';
    let raw = 0;
    if (kpi.unitType === 'binary') {
      raw = recorded >= 1 ? 100 : 0;
    } else if (kpi.unitType === 'milestone') {
      raw = target <= 0 ? (recorded > 0 ? 100 : 0) : (recorded / target) * 100;
    } else if (dir === 'lower_is_better') {
      if (recorded <= target) raw = 100;
      else if (kpi.baselineValue > target) {
        const span = kpi.baselineValue - target;
        raw = Math.max(0, ((kpi.baselineValue - recorded) / span) * 100);
      } else {
        raw = target === 0 ? 0 : Math.max(0, (target / recorded) * 100);
      }
    } else if (target === 0) {
      raw = recorded > 0 ? 100 : 0;
    } else {
      raw = (recorded / target) * 100;
    }
    return Number(Math.max(0, Math.min(200, raw)).toFixed(2));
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
          <p className="text-[11px] text-[#64748B]">
            {r.category} · {r.unitType.toUpperCase()} ·{' '}
            {(r.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
          </p>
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
              onClick={() => openMeasureModal(r)}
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

  const categoryGroups = Array.from(new Set(store.kpis.map((k) => k.category))).map((cat) => {
    const items = store.kpis.filter((k) => k.category === cat);
    return {
      category: cat,
      count: items.length,
      avgAchievement: items.length
        ? Number((items.reduce((sum, k) => sum + Number(k.achievementPercent || 0), 0) / items.length).toFixed(1))
        : 0,
      below: items.filter((k) => k.achievementPercent < gapThreshold).length,
    };
  });

  const unitGroups = Array.from(new Set(store.kpis.map((k) => k.orgUnitId))).map((uid) => {
    const items = store.kpis.filter((k) => k.orgUnitId === uid);
    return {
      unitId: uid,
      unitName: items[0]?.orgUnitName || 'Unassigned Unit',
      count: items.length,
      avgAchievement: items.length
        ? Number((items.reduce((sum, k) => sum + Number(k.achievementPercent || 0), 0) / items.length).toFixed(1))
        : 0,
      below: items.filter((k) => k.achievementPercent < gapThreshold).length,
    };
  });

  const underperforming = store.kpis.filter((k) => k.achievementPercent < gapThreshold);
  const avgAchievement = kpis.length
    ? Number((kpis.reduce((sum, k) => sum + k.achievementPercent, 0) / kpis.length).toFixed(1))
    : 0;

  const headingByMode: Record<typeof mode, string> = {
    library: 'University KPI Monitoring Engine',
    create: 'Register New University KPI',
    actuals: 'KPI Actuals & Data Entry',
    gaps: 'KPI Performance Gap Analysis',
    history: 'KPI Measurement History',
    categories: 'KPI Categories Overview',
    units: 'KPI Measurement Units & Owners',
    assignments: 'KPI Assignments & Strategic Alignment',
    targets: 'KPI Targets & Baselines',
  };

  function openMeasureModal(kpi: KPIDefinition) {
    setMeasureKpi(kpi);
    setActualVal(String(kpi.currentActual));
    setMeasureTarget(String(kpi.q2Target));
    setMeasurePeriod('FY 2026/27 Q2');
    setNotes('');
  }

  const resetCreateForm = () => {
    setCode('KPI-NEW-01');
    setTitle('');
    setDescription('');
    setMeasurementMethod('');
    setCategory('Academic Excellence');
    setUnitType('percentage');
    setUnitLabel('%');
    setDirection('higher_is_better');
    setBaseline(50);
    setAnnualTarget(90);
    setQ1Target(60);
    setQ2Target(70);
    setQ3Target(80);
    setQ4Target(90);
    setCreateError('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{headingByMode[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Supports Percentage, Numerical, Currency, Binary & Milestone indicators with direction-aware Target vs Actual comparison.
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
            <button
              type="button"
              onClick={() => {
                setCreateError('');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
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
          <p className="mt-1 text-2xl font-bold text-[#1166A5]">{avgAchievement}%</p>
        </div>
      </div>

      {mode === 'categories' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {categoryGroups.map((c) => (
            <div key={c.category} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#12324D]">{c.category}</h3>
                <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#1166A5]">{c.count} KPI(s)</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase text-[#64748B]">Avg Achievement</p>
                  <p className="text-lg font-bold text-[#1166A5]">{c.avgAchievement}%</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase text-[#64748B]">Below Threshold</p>
                  <p className={`text-lg font-bold ${c.below > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{c.below}</p>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-[#1166A5]" style={{ width: `${Math.min(100, c.avgAchievement)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {(mode === 'units' || mode === 'assignments') && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">KPI Ownership by Organizational Unit</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Organizational Unit</th>
                    <th className="px-3 py-2 text-right">KPIs</th>
                    <th className="px-3 py-2 text-right">Avg Achievement</th>
                    <th className="px-3 py-2 text-right">Below Threshold</th>
                  </tr>
                </thead>
                <tbody>
                  {unitGroups.map((u) => (
                    <tr key={u.unitId} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold text-[#12324D]">{u.unitName}</td>
                      <td className="px-3 py-2 text-right">{u.count}</td>
                      <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{u.avgAchievement}%</td>
                      <td className={`px-3 py-2 text-right font-bold ${u.below > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{u.below}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {mode === 'assignments' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <h3 className="mb-3 text-sm font-bold text-[#12324D]">KPI → Strategic Objective → Responsible Unit</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">KPI</th>
                      <th className="px-3 py-2">Strategic Objective</th>
                      <th className="px-3 py-2">Responsible Unit</th>
                      <th className="px-3 py-2">Measurement Method</th>
                      <th className="px-3 py-2 text-right">Achievement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.kpis.map((k) => {
                      const obj = store.objectives.find((o) => o.id === k.objectiveId);
                      return (
                        <tr key={k.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-semibold text-[#12324D]">{k.code}: {k.title}</td>
                          <td className="px-3 py-2">{obj ? `${obj.code}: ${obj.title}` : 'Unlinked objective'}</td>
                          <td className="px-3 py-2">{k.orgUnitName}</td>
                          <td className="px-3 py-2 text-[#64748B]">{k.measurementMethod || `${k.unitType} (${k.unitLabel})`}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#1166A5]">{k.achievementPercent}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'targets' && (
        <div className="space-y-4">
          <ChartCard title="KPI Actual vs Annual Target" subtitle="Current actual values compared with annual targets" unit="">
            <ComparisonBarChart
              data={store.kpis.map((k) => ({ name: k.code, actual: k.currentActual, target: k.annualTarget }))}
              xKey="name"
              bars={[
                { key: 'actual', name: 'Current Actual', color: '#1166A5' },
                { key: 'target', name: 'Annual Target', color: '#16A36A' },
              ]}
              height={220}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Target & Baseline Matrix</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">KPI</th>
                    <th className="px-3 py-2">Direction</th>
                    <th className="px-3 py-2 text-right">Baseline</th>
                    <th className="px-3 py-2 text-right">Q1</th>
                    <th className="px-3 py-2 text-right">Q2</th>
                    <th className="px-3 py-2 text-right">Q3</th>
                    <th className="px-3 py-2 text-right">Q4 / Annual</th>
                    <th className="px-3 py-2 text-right">Actual</th>
                    <th className="px-3 py-2 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody>
                  {store.kpis.map((k) => (
                    <tr key={k.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-semibold text-[#12324D]">{k.code}: {k.title}</td>
                      <td className="px-3 py-2">{(k.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}</td>
                      <td className="px-3 py-2 text-right">{k.baselineValue} {k.unitLabel}</td>
                      <td className="px-3 py-2 text-right">{k.q1Target}</td>
                      <td className="px-3 py-2 text-right">{k.q2Target}</td>
                      <td className="px-3 py-2 text-right">{k.q3Target}</td>
                      <td className="px-3 py-2 text-right font-semibold">{k.q4Target}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#1166A5]">{k.currentActual}</td>
                      <td className={`px-3 py-2 text-right font-bold ${k.achievementPercent >= gapThreshold ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>{k.achievementPercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {(mode === 'library' || mode === 'actuals' || mode === 'gaps' || mode === 'create' || mode === 'history') && (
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
      )}

      {(mode === 'library' || mode === 'actuals' || mode === 'gaps' || mode === 'create') && underperforming.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <h3 className="text-sm font-bold text-rose-700">Underperforming KPIs Detected ({underperforming.length})</h3>
          <p className="text-[11px] text-rose-700/80">KPIs below the {gapThreshold}% performance threshold require corrective action.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {underperforming.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setDetailKpi(k)}
                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-rose-50"
              >
                <span className="font-bold text-[#12324D]">{k.code}</span>{' '}
                <span className="font-semibold text-rose-700">{k.achievementPercent}%</span>
                <span className="block text-[#64748B]">{k.orgUnitName}</span>
              </button>
            ))}
          </div>
        </div>
      )}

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
                <p className="text-[11px] text-[#64748B]">Status / Direction</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={detailKpi.status} />
                  <span className="text-[10px] font-semibold text-[#64748B]">
                    {(detailKpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
                  </span>
                </div>
              </div>
            </div>

            {(detailKpi.description || detailKpi.measurementMethod) && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 text-xs">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Indicator Description</p>
                  <p className="mt-1 text-[#12324D]">{detailKpi.description || 'No description recorded.'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 text-xs">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Measurement Method</p>
                  <p className="mt-1 text-[#12324D]">{detailKpi.measurementMethod || `Measured as ${detailKpi.unitType} (${detailKpi.unitLabel}).`}</p>
                </div>
              </div>
            )}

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

            {detailMeasurements.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Measurement Trend</h4>
                <ChartCard title="Recorded Actual vs Target" subtitle={`Historical measurements for ${detailKpi.code}`} unit={detailKpi.unitLabel}>
                  <ComparisonBarChart
                    data={detailMeasurements.map((m) => ({ name: m.periodLabel.replace('FY 2026/27 ', ''), actual: m.recordedValue, target: m.targetValue }))}
                    xKey="name"
                    bars={[
                      { key: 'actual', name: 'Recorded Actual', color: '#1166A5' },
                      { key: 'target', name: 'Target', color: '#16A36A' },
                    ]}
                    height={180}
                  />
                </ChartCard>
              </div>
            )}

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
            const numericTarget = Number(measureTarget);
            if (!Number.isFinite(numeric) || actualVal === '') {
              notify({ type: 'error', title: 'Invalid Measurement', message: 'Enter a valid numeric actual value.' });
              return;
            }
            if (!Number.isFinite(numericTarget) || measureTarget === '' || numericTarget < 0) {
              notify({ type: 'error', title: 'Invalid Target', message: 'Enter a valid non-negative target value.' });
              return;
            }
            if (measureKpi.unitType !== 'number' && numeric < 0) {
              notify({ type: 'error', title: 'Invalid Measurement', message: 'Actual value cannot be negative for this measurement type.' });
              return;
            }
            if (measureKpi.unitType === 'binary' && numeric !== 0 && numeric !== 1) {
              notify({ type: 'error', title: 'Invalid Binary Measurement', message: 'Binary indicators accept 0 (not achieved) or 1 (achieved).' });
              return;
            }
            setSavingMeasurement(true);
            try {
              await spmsService.recordKPIMeasurement(measureKpi.id, {
                periodLabel: measurePeriod,
                recordedValue: numeric,
                targetValue: numericTarget,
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
            Q2 Target: <strong>{measureKpi?.q2Target} {measureKpi?.unitLabel}</strong> · Annual Target: <strong>{measureKpi?.annualTarget} {measureKpi?.unitLabel}</strong> · Direction:{' '}
            <strong>{(measureKpi?.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}</strong>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Reporting Period</label>
              <select value={measurePeriod} onChange={(e) => setMeasurePeriod(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="FY 2026/27 Q1">FY 2026/27 Q1</option>
                <option value="FY 2026/27 Q2">FY 2026/27 Q2</option>
                <option value="FY 2026/27 Q3">FY 2026/27 Q3</option>
                <option value="FY 2026/27 Q4">FY 2026/27 Q4</option>
                <option value="FY 2026/27 Midterm">FY 2026/27 Midterm</option>
                <option value="FY 2026/27 Annual">FY 2026/27 Annual</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Target for Selected Period ({measureKpi?.unitLabel}) *</label>
              <input type="number" step="0.1" required value={measureTarget} onChange={(e) => setMeasureTarget(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Actual Recorded Value ({measureKpi?.unitLabel}) *</label>
            <input type="number" step="0.1" required value={actualVal} onChange={(e) => setActualVal(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          {measureKpi && actualVal !== '' && measureTarget !== '' && Number.isFinite(Number(actualVal)) && Number.isFinite(Number(measureTarget)) && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-[#12324D]">
              Calculated achievement:{' '}
              <strong className="text-[#1166A5]">
                {previewAchievement(measureKpi, Number(actualVal), Number(measureTarget))}%
              </strong>{' '}
              <span className="text-[#64748B]">
                ({(measureKpi.direction || 'higher_is_better') === 'lower_is_better' ? 'lower is better, inverse formula' : 'higher is better'}, clamped 0–200%)
              </span>
            </div>
          )}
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
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New University KPI"
        size="xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingKpi) return;
            setCreateError('');
            const trimmedCode = code.trim();
            const trimmedTitle = title.trim();
            if (!trimmedTitle || !trimmedCode) {
              setCreateError('KPI code and title are required.');
              return;
            }
            if (store.kpis.some((k) => k.code.toLowerCase() === trimmedCode.toLowerCase())) {
              setCreateError(`KPI code ${trimmedCode} already exists. Use a unique code.`);
              return;
            }
            if (!resolvedObjectiveId) {
              setCreateError('Select a strategic objective for this KPI.');
              return;
            }
            if (!Number.isFinite(annualTarget) || annualTarget <= 0) {
              setCreateError('Annual target must be greater than zero.');
              return;
            }
            if (baseline < 0 || [q1Target, q2Target, q3Target, q4Target].some((t) => !Number.isFinite(t) || t < 0)) {
              setCreateError('Baseline and quarterly targets must be non-negative numbers.');
              return;
            }
            if (direction === 'lower_is_better' && annualTarget >= baseline) {
              setCreateError('For a lower-is-better KPI, the annual target should be lower than the baseline.');
              return;
            }
            if (direction === 'higher_is_better' && annualTarget <= baseline) {
              setCreateError('For a higher-is-better KPI, the annual target should be greater than the baseline.');
              return;
            }
            setSavingKpi(true);
            try {
              const unit = store.orgUnits.find((u) => u.id === resolvedKpiUnitId);
              const label =
                unitLabel.trim() ||
                (unitType === 'percentage' ? '%' : unitType === 'currency' ? 'ETB (M)' : 'units');
              await spmsService.createKPI({
                code: trimmedCode,
                title: trimmedTitle,
                description: description.trim() || undefined,
                measurementMethod: measurementMethod.trim() || undefined,
                category,
                objectiveId: resolvedObjectiveId,
                orgUnitId: resolvedKpiUnitId,
                orgUnitName: unit?.name || 'Haramaya University',
                unitType,
                unitLabel: label,
                direction,
                isActive: true,
                baselineValue: baseline,
                annualTarget,
                q1Target,
                q2Target,
                q3Target,
                q4Target,
                currentActual: baseline,
                achievementPercent: 0,
                status: 'on_track',
              });
              notify({ type: 'success', title: 'KPI Registered', message: trimmedCode });
              resetCreateForm();
              setCreateOpen(false);
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Check the KPI details and try again.';
              setCreateError(message);
              notify({ type: 'error', title: 'Unable to Register KPI', message });
            } finally {
              setSavingKpi(false);
            }
          }}
          className="space-y-4"
        >
          {createError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{createError}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">KPI Code *</label>
              <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Type</label>
              <select
                value={unitType}
                onChange={(e) => {
                  const next = e.target.value as KPIDefinition['unitType'];
                  setUnitType(next);
                  setUnitLabel(next === 'percentage' ? '%' : next === 'currency' ? 'ETB (M)' : next === 'binary' ? '0/1' : 'units');
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Indicator Description</label>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Method</label>
              <textarea rows={2} value={measurementMethod} onChange={(e) => setMeasurementMethod(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Data source, collection frequency and calculation method" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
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
              <label className="mb-1 block text-xs font-semibold">Linked Strategic Objective</label>
              <select value={resolvedObjectiveId} onChange={(e) => setObjectiveId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.objectives.map((o) => <option key={o.id} value={o.id}>{o.code}: {o.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Unit</label>
              <select value={resolvedKpiUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Direction of Improvement</label>
              <select value={direction} onChange={(e) => setDirection(e.target.value as NonNullable<KPIDefinition['direction']>)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="higher_is_better">Higher is better</option>
                <option value="lower_is_better">Lower is better</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Unit Label</label>
              <input value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="%, papers, ETB (M), days" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Baseline Value</label>
              <input type="number" step="0.1" value={baseline} onChange={(e) => setBaseline(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Annual Target *</label>
              <input type="number" step="0.1" value={annualTarget} onChange={(e) => setAnnualTarget(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Q1 Target</label>
              <input type="number" step="0.1" value={q1Target} onChange={(e) => setQ1Target(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Q2 Target</label>
              <input type="number" step="0.1" value={q2Target} onChange={(e) => setQ2Target(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Q3 Target</label>
              <input type="number" step="0.1" value={q3Target} onChange={(e) => setQ3Target(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Q4 Target</label>
              <input type="number" step="0.1" value={q4Target} onChange={(e) => setQ4Target(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <p className="text-[11px] text-[#64748B]">
            Achievement is calculated using the approved formula: percentage/number/currency use actual ÷ target (higher is better) or baseline-aware inverse progress (lower is better); binary uses 0/1; milestone uses actual ÷ target. Results are clamped to 0–200%.
          </p>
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
