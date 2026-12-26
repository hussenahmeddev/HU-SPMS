import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, Target, TrendingUp } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type {
  KpiDirection,
  ProjectIndicator,
  ProjectPhysicalAccomplishment,
} from '@/types/domain';
import { computeProjectFinancials, useDonorScope } from './DonorShared';

type PhysicalMode = 'targets' | 'accomplishments' | 'indicators';

export const DonorPhysicalWorkspace: React.FC<{ mode?: PhysicalMode }> = ({
  mode = 'targets',
}) => {
  const { canCreate, canUpdate, canApprove, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [projectFilter, setProjectFilter] = useState('all');
  const [indModal, setIndModal] = useState(false);
  const [accModal, setAccModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Indicator form
  const [projId, setProjId] = useState('');
  const [wpId, setWpId] = useState('');
  const [iCode, setICode] = useState('');
  const [iName, setIName] = useState('');
  const [iUnit, setIUnit] = useState('units');
  const [iMethod, setIMethod] = useState<ProjectIndicator['measurementMethod']>('number');
  const [iDir, setIDir] = useState<KpiDirection>('higher_is_better');
  const [iBase, setIBase] = useState('0');
  const [iTarget, setITarget] = useState('100');
  const [iFreq, setIFreq] = useState('QUARTERLY');

  // Accomplishment form
  const [aIndId, setAIndId] = useState('');
  const [aDate, setADate] = useState('2026-12-20');
  const [aQty, setAQty] = useState('');
  const [aPct, setAPct] = useState('75');
  const [aMilestones, setAMilestones] = useState('6');
  const [aSummary, setASummary] = useState('');
  const [aExplanation, setAExplanation] = useState('');
  const [aDocId, setADocId] = useState('');

  useEffect(() => {
    if (scope?.projects.length && !scope.projects.some((p) => p.id === projId)) {
      setProjId(scope.projects[0].id);
    }
  }, [scope?.projects, projId]);

  if (error) return <ErrorState message="Failed to load physical performance records." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const projectCode = (pid: string) => scope.projects.find((p) => p.id === pid)?.code || pid;
  const indicators = scope.indicators.filter((i) => projectFilter === 'all' || i.projectId === projectFilter);
  const accomplishments = scope.accomplishments.filter((a) => projectFilter === 'all' || a.projectId === projectFilter);
  const projects = scope.projects.filter((p) => projectFilter === 'all' || p.id === projectFilter);

  const flaggedProjects = projects
    .map((p) => ({ project: p, fin: computeProjectFinancials(p, scope.expenditures, scope.allocations) }))
    .filter(({ fin }) => fin.isHighSpendLowPhysical);

  const indicatorCols: TableColumn<ProjectIndicator>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'name',
      header: 'Indicator & Project',
      accessor: (r) => `${r.name} ${projectCode(r.projectId)}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.name}</p>
          <p className="text-[11px] text-[#64748B]">
            {projectCode(r.projectId)} · {r.frequency} · {r.direction === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
          </p>
        </div>
      ),
    },
    { key: 'baseline', header: 'Baseline', accessor: (r) => r.baselineValue, align: 'right', render: (r) => `${r.baselineValue} ${r.unit}` },
    { key: 'target', header: 'Target', accessor: (r) => r.targetValue, align: 'right', render: (r) => `${r.targetValue} ${r.unit}` },
    { key: 'current', header: 'Current Actual', accessor: (r) => r.currentValue, align: 'right', render: (r) => <strong>{r.currentValue} {r.unit}</strong> },
    {
      key: 'achievement',
      header: 'Achievement %',
      accessor: (r) => r.achievementPercent,
      align: 'right',
      render: (r) => (
        <span className={`font-bold ${r.achievementPercent >= 80 ? 'text-[#16A36A]' : r.achievementPercent >= 60 ? 'text-amber-700' : 'text-[#DC4652]'}`}>
          {r.achievementPercent}%
        </span>
      ),
    },
    {
      key: 'approval',
      header: 'Target Approval',
      accessor: (r) => r.approvalStatus,
      render: (r) => <StatusBadge status={r.approvalStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canApprove('donor_projects') && r.approvalStatus === 'draft' ? (
          <button
            type="button"
            onClick={async () => {
              await spmsService.approveProjectIndicator(r.id);
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Target Approved' });
            }}
            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
          >
            Approve Target
          </button>
        ) : null,
    },
  ];

  const accCols: TableColumn<ProjectPhysicalAccomplishment>[] = [
    { key: 'date', header: 'Date', accessor: (r) => r.achievementDate },
    {
      key: 'project',
      header: 'Project & Deliverable Summary',
      accessor: (r) => `${projectCode(r.projectId)} ${r.deliverablesSummary}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{projectCode(r.projectId)} · {r.deliverablesSummary}</p>
          {r.explanation && <p className="text-[11px] text-[#64748B]">{r.explanation}</p>}
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Quantity',
      accessor: (r) => r.quantityAchieved ?? 0,
      align: 'right',
      render: (r) => (r.quantityAchieved !== undefined ? `${r.quantityAchieved} ${r.measurementUnit || ''}` : '—'),
    },
    {
      key: 'pct',
      header: 'Physical %',
      accessor: (r) => r.physicalActualPercent,
      align: 'right',
      render: (r) => <strong className="text-[#16A36A]">{r.physicalActualPercent}%</strong>,
    },
    { key: 'milestones', header: 'Milestones', accessor: (r) => r.milestonesCompleted, align: 'right' },
    {
      key: 'verification',
      header: 'Verification',
      accessor: (r) => r.verificationStatus,
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canReview('donor_projects') && r.verificationStatus === 'pending' ? (
          <button
            type="button"
            onClick={async () => {
              await spmsService.verifyPhysicalAccomplishment(r.id, 'VERIFIED', 'Field accomplishments verified');
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Accomplishment Verified' });
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
          >
            <CheckCircle2 className="h-3 w-3" /> Verify
          </button>
        ) : null,
    },
  ];

  const titles: Record<PhysicalMode, { heading: string; sub: string }> = {
    targets: {
      heading: 'Project Output & Outcome Targets',
      sub: 'Approved baselines, target values, measurement frequencies, and work package alignment.',
    },
    accomplishments: {
      heading: 'Physical Accomplishments & Verification',
      sub: 'Record actual implementation progress, attach evidence, and monitor financial vs physical alignment.',
    },
    indicators: {
      heading: 'Project Performance Indicators',
      sub: 'Configure higher-is-better and lower-is-better indicators with method-specific achievement calculations.',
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
              onClick={() => {
                setICode(`PI-${Date.now().toString().slice(-4)}`);
                setIName('');
                setIndModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1166A5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1166A5]"
            >
              <Target className="h-3.5 w-3.5" /> Add Target / Indicator
            </button>
          )}
          {canUpdate('donor_projects') && (
            <button
              type="button"
              onClick={() => {
                const proj = scope.projects.find((p) => p.id === projId);
                setAPct(String(proj?.physicalActualPercent ?? 50));
                setAMilestones(String(proj?.milestonesCompleted ?? 1));
                setASummary('');
                setAccModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Record Accomplishment
            </button>
          )}
        </div>
      </div>

      {flaggedProjects.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-[#DC4652]">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            High Expenditure / Low Physical Accomplishment Investigation Flag ({flaggedProjects.length})
          </div>
          <div className="mt-2 space-y-1">
            {flaggedProjects.map(({ project, fin }) => (
              <p key={project.id}>
                <strong>{project.code}:</strong> Budget utilization is {fin.utilizationPercent}% while physical accomplishment is {project.physicalActualPercent}% (gap +{fin.absorptionGapPp}pp).
              </p>
            ))}
          </div>
        </div>
      )}

      <ChartCard
        title="Financial Progress vs Physical Progress by Project"
        subtitle="Compares budget utilization against verified physical accomplishment"
        unit="%"
      >
        <ComparisonBarChart
          data={projects.map((p) => {
            const fin = computeProjectFinancials(p, scope.expenditures, scope.allocations);
            return {
              code: p.code,
              target: p.physicalTargetPercent,
              physical: p.physicalActualPercent,
              financial: fin.utilizationPercent,
            };
          })}
          xKey="code"
          bars={[
            { key: 'target', name: 'Physical Target (%)', color: '#94A3B8' },
            { key: 'physical', name: 'Physical Accomplishment (%)', color: '#16A36A' },
            { key: 'financial', name: 'Budget Utilization (%)', color: '#1166A5' },
          ]}
        />
      </ChartCard>

      {mode === 'accomplishments' ? (
        <DataTable data={accomplishments} columns={accCols} rowKey={(r) => r.id} exportFilename="hu-donor-accomplishments" canExportData={canExport('donor_projects')} />
      ) : (
        <DataTable data={indicators} columns={indicatorCols} rowKey={(r) => r.id} exportFilename="hu-donor-indicators" canExportData={canExport('donor_projects')} />
      )}

      {/* Create Indicator / Target Modal */}
      <Modal open={indModal} onClose={() => setIndModal(false)} title="Define Project Indicator & Target" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              const proj = scope.projects.find((p) => p.id === projId);
              if (!proj) throw new Error('Select a project.');
              await spmsService.createProjectIndicator({
                projectId: proj.id,
                objectiveId: proj.strategicObjectiveId,
                workPackageId: wpId || undefined,
                code: iCode.trim(),
                name: iName.trim(),
                unit: iUnit.trim(),
                measurementMethod: iMethod,
                direction: iDir,
                baselineValue: Number(iBase || 0),
                targetValue: Number(iTarget),
                frequency: iFreq,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Project Indicator Created' });
              setIndModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Indicator Error',
                message: err instanceof Error ? err.message : 'Unable to save indicator.',
              });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={projId} onChange={(e) => setProjId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Indicator Code *</label>
              <input required value={iCode} onChange={(e) => setICode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Unit *</label>
              <input required value={iUnit} onChange={(e) => setIUnit(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Indicator Name *</label>
            <input required value={iName} onChange={(e) => setIName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Method</label>
              <select value={iMethod} onChange={(e) => setIMethod(e.target.value as ProjectIndicator['measurementMethod'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="number">Number</option>
                <option value="percentage">Percentage</option>
                <option value="currency">Currency</option>
                <option value="binary">Binary (0/1)</option>
                <option value="milestone">Milestone Count</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Calculation Direction</label>
              <select value={iDir} onChange={(e) => setIDir(e.target.value as KpiDirection)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="higher_is_better">Higher is Better</option>
                <option value="lower_is_better">Lower is Better (e.g. turnaround time)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Baseline Value *</label>
              <input type="number" step="0.01" required value={iBase} onChange={(e) => setIBase(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Target Value *</label>
              <input type="number" step="0.01" required value={iTarget} onChange={(e) => setITarget(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Measurement Frequency</label>
              <select value={iFreq} onChange={(e) => setIFreq(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="QUARTERLY">Quarterly</option>
                <option value="MIDTERM">Midterm</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Work Package</label>
              <select value={wpId} onChange={(e) => setWpId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="">Project-wide</option>
                {scope.workPackages.filter((w) => w.projectId === projId).map((w) => (
                  <option key={w.id} value={w.id}>{w.code}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIndModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Indicator</button>
          </div>
        </form>
      </Modal>

      {/* Record Physical Accomplishment Modal */}
      <Modal open={accModal} onClose={() => setAccModal(false)} title="Record Physical Accomplishment" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              const proj = scope.projects.find((p) => p.id === projId);
              if (!proj) throw new Error('Select a project.');
              const ind = scope.indicators.find((i) => i.id === aIndId);
              await spmsService.updateProjectPhysicalProgress(
                proj.id,
                Number(aPct || 0),
                Number(aMilestones || 0),
                {
                  indicatorId: aIndId || undefined,
                  achievementDate: aDate,
                  quantityAchieved: aQty ? Number(aQty) : undefined,
                  measurementUnit: ind?.unit,
                  deliverablesSummary: aSummary.trim(),
                  explanation: aExplanation.trim() || undefined,
                  documentId: aDocId || undefined,
                }
              );
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Physical Accomplishment Recorded' });
              setAccModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Update Failed',
                message: err instanceof Error ? err.message : 'Unable to save physical accomplishment.',
              });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={projId} onChange={(e) => setProjId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Linked Indicator</label>
              <select value={aIndId} onChange={(e) => setAIndId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="">General project progress...</option>
                {scope.indicators.filter((i) => i.projectId === projId).map((i) => (
                  <option key={i.id} value={i.id}>{i.code}: {i.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Achievement Date *</label>
              <input type="date" required value={aDate} onChange={(e) => setADate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Quantity Achieved</label>
              <input type="number" step="0.01" value={aQty} onChange={(e) => setAQty(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Project Physical % *</label>
              <input type="number" min={0} max={100} required value={aPct} onChange={(e) => setAPct(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Milestones Completed *</label>
              <input type="number" min={0} required value={aMilestones} onChange={(e) => setAMilestones(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Supporting Evidence</label>
              <select value={aDocId} onChange={(e) => setADocId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="">Attach evidence...</option>
                {scope.documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Deliverables Summary *</label>
            <textarea required rows={2} value={aSummary} onChange={(e) => setASummary(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Implementation Explanation</label>
            <textarea rows={2} value={aExplanation} onChange={(e) => setAExplanation(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAccModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white">Save Accomplishment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
