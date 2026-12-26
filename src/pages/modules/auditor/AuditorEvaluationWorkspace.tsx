import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Eye, Lock, Plus, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type {
  ActionPlan,
  KPIDefinition,
  PerformanceEvaluation,
  StrategicObjective,
  StrategicPlan,
} from '@/types/domain';
import { useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorEvaluationWorkspace: React.FC<{
  mode?: 'plans' | 'kpis' | 'objectives' | 'action-plans';
}> = ({ mode = 'plans' }) => {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useAuditorScope();

  const [evalModal, setEvalModal] = useState<{
    type: PerformanceEvaluation['evaluationType'];
    targetId: string;
    targetLabel: string;
    orgUnitId: string;
    reportedActual?: string;
  } | null>(null);
  const [rating, setRating] = useState<PerformanceEvaluation['rating']>('SATISFACTORY');
  const [alignmentScore, setAlignmentScore] = useState(85);
  const [verifiedActual, setVerifiedActual] = useState('');
  const [calcVerified, setCalcVerified] = useState(true);
  const [evSufficient, setEvSufficient] = useState(true);
  const [observations, setObservations] = useState('');
  const [gaps, setGaps] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [saving, setSaving] = useState(false);

  const [inspectedKpi, setInspectedKpi] = useState<KPIDefinition | null>(null);

  if (error) return <ErrorState message="Unable to load performance evaluation records." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const evalTypeMap: Record<NonNullable<typeof mode>, PerformanceEvaluation['evaluationType']> = {
    plans: 'STRATEGIC_PLAN',
    kpis: 'KPI',
    objectives: 'OBJECTIVE',
    'action-plans': 'ACTION_PLAN',
  };
  const currentType = evalTypeMap[mode];
  const relevantEvaluations = scope.evaluations.filter((e) => e.evaluationType === currentType);

  const openEvalModal = (params: {
    type: PerformanceEvaluation['evaluationType'];
    targetId: string;
    targetLabel: string;
    orgUnitId: string;
    reportedActual?: string;
  }) => {
    setEvalModal(params);
    setVerifiedActual(params.reportedActual || '');
    setObservations('');
    setGaps('');
    setRecommendations('');
    setAssignmentId(scope.assignments[0]?.id || '');
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalModal || saving) return;
    setSaving(true);
    try {
      await spmsService.createPerformanceEvaluation({
        assignmentId: assignmentId || undefined,
        evaluationType: evalModal.type,
        targetEntityId: evalModal.targetId,
        targetLabel: evalModal.targetLabel,
        orgUnitId: evalModal.orgUnitId,
        reportingPeriodLabel: store.settings.currentAcademicYear,
        rating,
        alignmentScore,
        reportedActual: evalModal.reportedActual,
        verifiedActual: verifiedActual || undefined,
        calculationVerified: calcVerified,
        evidenceSufficient: evSufficient,
        observations,
        gapsIdentified: gaps,
        recommendations,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: 'Evaluation Recorded',
        message: `${evalModal.targetLabel} evaluated without altering source record.`,
      });
      setEvalModal(null);
    } catch (err) {
      notify({ type: 'error', title: 'Evaluation Failed', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const evalCols: TableColumn<PerformanceEvaluation>[] = [
    { key: 'code', header: 'Eval Ref', accessor: (r) => r.code },
    { key: 'orgUnitName', header: 'Unit', accessor: (r) => r.orgUnitName },
    {
      key: 'rating',
      header: 'Rating',
      accessor: (r) => r.rating,
      render: (r) => <StatusBadge status={r.rating.toLowerCase()} />,
    },
    {
      key: 'checks',
      header: 'Verification Checks',
      accessor: (r) => `${r.calculationVerified}`,
      render: (r) => (
        <div className="text-[11px]">
          <p>Calculation: <strong>{r.calculationVerified ? 'Verified' : 'Inconsistent'}</strong></p>
          <p>Evidence: <strong>{r.evidenceSufficient ? 'Sufficient' : 'Gap Noted'}</strong></p>
        </div>
      ),
    },
    { key: 'observations', header: 'Evaluation Observations', accessor: (r) => r.observations },
    { key: 'recommendations', header: 'Recommendations', accessor: (r) => r.recommendations },
    { key: 'createdAt', header: 'Date', accessor: (r) => r.createdAt },
  ];

  const planCols: TableColumn<StrategicPlan>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Strategic Plan',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.periodLabel} · {r.version}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    { key: 'progress', header: 'Progress', accessor: (r) => `${r.progressPercent}%` },
    {
      key: 'eval',
      header: 'Independent Evaluation',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            openEvalModal({
              type: 'STRATEGIC_PLAN',
              targetId: r.id,
              targetLabel: `${r.code}: ${r.title}`,
              orgUnitId: scope.orgUnits[0]?.id || 'org-hu',
              reportedActual: `${r.progressPercent}%`,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
        >
          <Plus className="h-3 w-3" /> Record Evaluation
        </button>
      ),
    },
  ];

  const kpiCols: TableColumn<KPIDefinition>[] = [
    { key: 'code', header: 'KPI Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'KPI Definition & Unit',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.orgUnitName} · {r.unitType} ({r.direction || 'higher_is_better'})</p>
        </div>
      ),
    },
    { key: 'target', header: 'Annual Target', accessor: (r) => `${r.annualTarget} ${r.unitLabel}` },
    { key: 'actual', header: 'Reported Actual', accessor: (r) => `${r.currentActual} ${r.unitLabel}` },
    { key: 'ach', header: 'Achievement', accessor: (r) => `${r.achievementPercent}%` },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Evaluate',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setInspectedKpi(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D]"
          >
            <Eye className="h-3 w-3" /> Trends
          </button>
          <button
            type="button"
            onClick={() =>
              openEvalModal({
                type: 'KPI',
                targetId: r.id,
                targetLabel: `${r.code}: ${r.title}`,
                orgUnitId: r.orgUnitId,
                reportedActual: `${r.currentActual} ${r.unitLabel} (${r.achievementPercent}%)`,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
          >
            <ClipboardCheck className="h-3 w-3" /> Evaluate
          </button>
        </div>
      ),
    },
  ];

  const objCols: TableColumn<StrategicObjective>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Strategic Objective',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.assignedUnitName}</p>
        </div>
      ),
    },
    { key: 'target', header: 'Target %', accessor: (r) => `${r.targetPercent}%` },
    { key: 'actual', header: 'Achievement %', accessor: (r) => `${r.achievementPercent}%` },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Evaluate',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            openEvalModal({
              type: 'OBJECTIVE',
              targetId: r.id,
              targetLabel: `${r.code}: ${r.title}`,
              orgUnitId: r.assignedUnitId,
              reportedActual: `${r.achievementPercent}% vs ${r.targetPercent}%`,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
        >
          <ClipboardCheck className="h-3 w-3" /> Evaluate
        </button>
      ),
    },
  ];

  const apCols: TableColumn<ActionPlan>[] = [
    {
      key: 'title',
      header: 'Action Plan',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.orgUnitName} · {r.reportingPeriod}</p>
        </div>
      ),
    },
    { key: 'window', header: 'Timeline', accessor: (r) => `${r.startDate} → ${r.endDate}` },
    { key: 'progress', header: 'Completion', accessor: (r) => `${r.completionPercent}%` },
    {
      key: 'activities',
      header: 'Activities (Done / Overdue)',
      accessor: (r) => r.id,
      render: (r) => {
        const acts = scope.activities.filter((a) => a.actionPlanId === r.id);
        const done = acts.filter((a) => a.status === 'completed').length;
        const overdue = acts.filter((a) => a.status === 'overdue').length;
        return `${done}/${acts.length} done · ${overdue} overdue`;
      },
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Evaluate',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            openEvalModal({
              type: 'ACTION_PLAN',
              targetId: r.id,
              targetLabel: r.title,
              orgUnitId: r.orgUnitId,
              reportedActual: `${r.completionPercent}%`,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
        >
          <ClipboardCheck className="h-3 w-3" /> Evaluate
        </button>
      ),
    },
  ];

  const headings: Record<NonNullable<typeof mode>, { title: string; subtitle: string }> = {
    plans: {
      title: 'Strategic Plan Evaluation',
      subtitle: 'Inspect approved strategic plans, pillar alignment & implementation gaps without altering source plans.',
    },
    kpis: {
      title: 'KPI Evaluation & Verification',
      subtitle: 'Verify KPI definitions, calculation methods, historical measurements & unsupported actuals (read-only on targets).',
    },
    objectives: {
      title: 'Strategic Objective Evaluation',
      subtitle: 'Examine objective progress, linked KPIs & action plans to record independent objective-level evaluations.',
    },
    'action-plans': {
      title: 'Action Plan Implementation Evaluation',
      subtitle: 'Assess completed and overdue activities, milestones, deliverables & supporting evidence.',
    },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{headings[mode].title}</h2>
          <p className="text-xs text-[#64748B]">{headings[mode].subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#12324D]">
          <Lock className="h-3.5 w-3.5 text-[#1166A5]" /> Read-Only on Institutional Targets & Records
        </span>
      </div>

      {mode === 'plans' && (
        <>
          <DataTable
            data={scope.strategicPlans.filter((p) => ['approved', 'published', 'archived'].includes(p.status))}
            columns={planCols}
            rowKey={(r) => r.id}
            exportFilename="hu-audit-strategic-plans"
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Strategic Pillar Alignment Overview</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              {store.pillars.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#12324D]">{p.code}: {p.title}</span>
                    <span className="font-bold text-[#1166A5]">{p.achievementPercent}%</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">Lead: {p.leadUnitName} · Weight {p.weightPercent}%</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'kpis' && (
        <DataTable data={scope.kpis} columns={kpiCols} rowKey={(r) => r.id} exportFilename="hu-audit-kpis" />
      )}

      {mode === 'objectives' && (
        <DataTable data={scope.objectives} columns={objCols} rowKey={(r) => r.id} exportFilename="hu-audit-objectives" />
      )}

      {mode === 'action-plans' && (
        <DataTable data={scope.actionPlans} columns={apCols} rowKey={(r) => r.id} exportFilename="hu-audit-action-plans" />
      )}

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1166A5]" />
          <h3 className="text-sm font-bold text-[#12324D]">Recorded Evaluation Observations ({relevantEvaluations.length})</h3>
        </div>
        <DataTable data={relevantEvaluations} columns={evalCols} rowKey={(r) => r.id} exportFilename={`hu-evaluations-${mode}`} />
      </div>

      {/* KPI Historical Trend Modal */}
      <Modal
        open={Boolean(inspectedKpi)}
        onClose={() => setInspectedKpi(null)}
        title={inspectedKpi ? `${inspectedKpi.code}: ${inspectedKpi.title}` : ''}
        subtitle="Historical KPI Measurements & Verification Status (Read-Only)"
        size="lg"
      >
        {inspectedKpi && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3">
              <div><span className="text-[#64748B]">Baseline</span><p className="font-bold">{inspectedKpi.baselineValue} {inspectedKpi.unitLabel}</p></div>
              <div><span className="text-[#64748B]">Annual Target</span><p className="font-bold">{inspectedKpi.annualTarget} {inspectedKpi.unitLabel}</p></div>
              <div><span className="text-[#64748B]">Current Actual</span><p className="font-bold text-[#1166A5]">{inspectedKpi.currentActual} {inspectedKpi.unitLabel} ({inspectedKpi.achievementPercent}%)</p></div>
            </div>
            <div className="space-y-2">
              {store.kpiMeasurements
                .filter((m) => m.kpiId === inspectedKpi.id)
                .map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <div>
                      <p className="font-bold text-[#12324D]">{m.periodLabel}: {m.recordedValue} vs target {m.targetValue} ({m.achievementPercent}%)</p>
                      <p className="text-[#64748B]">Recorded by {m.recordedBy} on {m.recordedAt} · {m.notes || 'No notes'}</p>
                    </div>
                    <StatusBadge status={m.verificationStatus || 'pending'} />
                  </div>
                ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Evaluation Entry Modal */}
      <Modal
        open={Boolean(evalModal)}
        onClose={() => setEvalModal(null)}
        title="Record Independent Performance Evaluation"
        subtitle={evalModal?.targetLabel || ''}
        size="lg"
      >
        {evalModal && (
          <form onSubmit={handleSaveEvaluation} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold">Evaluation Rating *</label>
                <select value={rating} onChange={(e) => setRating(e.target.value as PerformanceEvaluation['rating'])} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                  <option value="EXEMPLARY">Exemplary</option>
                  <option value="SATISFACTORY">Satisfactory</option>
                  <option value="NEEDS_IMPROVEMENT">Needs Improvement</option>
                  <option value="UNSATISFACTORY">Unsatisfactory</option>
                  <option value="INCONSISTENT">Inconsistent / Unsupported</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Audit Assignment</label>
                <select value={assignmentId} onChange={(e) => setAssignmentId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2">
                  <option value="">Standalone Evaluation</option>
                  {scope.assignments.map((a) => (
                    <option key={a.id} value={a.id}>{a.code}: {a.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Alignment / Verification Score (%)</label>
                <input type="number" min={0} max={100} value={alignmentScore} onChange={(e) => setAlignmentScore(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Independently Verified Actual</label>
                <input value={verifiedActual} onChange={(e) => setVerifiedActual(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 font-medium text-[#12324D]">
                <input type="checkbox" checked={calcVerified} onChange={(e) => setCalcVerified(e.target.checked)} />
                Calculation method verified
              </label>
              <label className="flex items-center gap-2 font-medium text-[#12324D]">
                <input type="checkbox" checked={evSufficient} onChange={(e) => setEvSufficient(e.target.checked)} />
                Supporting evidence sufficient
              </label>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Evaluation Observations *</label>
              <textarea required rows={3} value={observations} onChange={(e) => setObservations(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Implementation Gaps / Inconsistencies</label>
              <textarea rows={2} value={gaps} onChange={(e) => setGaps(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Audit Recommendations *</label>
              <textarea required rows={2} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEvalModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 font-semibold text-white">
                {saving ? 'Saving...' : 'Save Evaluation'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
