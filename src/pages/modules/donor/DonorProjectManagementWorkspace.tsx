import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  FileCheck2,
  Lock,
  Pencil,
  Play,
  Plus,
  Send,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { DonorProject, DonorProjectStatus } from '@/types/domain';
import { computeProjectFinancials, formatMoney, useDonorScope } from './DonorShared';

type ProjectMode = 'all' | 'register' | 'active' | 'completed' | 'suspended';

export const DonorProjectManagementWorkspace: React.FC<{ mode?: ProjectMode }> = ({
  mode = 'all',
}) => {
  const { user, canCreate, canUpdate, canApprove, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [registerOpen, setRegisterOpen] = useState(mode === 'register');
  const [editProject, setEditProject] = useState<DonorProject | null>(null);
  const [detailProject, setDetailProject] = useState<DonorProject | null>(null);
  const [closureTarget, setClosureTarget] = useState<DonorProject | null>(null);
  const [closureNotes, setClosureNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Registration form
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [donorId, setDonorId] = useState('');
  const [agreementReference, setAgreementReference] = useState('');
  const [orgUnitId, setOrgUnitId] = useState('');
  const [strategicObjectiveId, setStrategicObjectiveId] = useState('');
  const [location, setLocation] = useState('Haramaya Main Campus');
  const [fundingPeriod, setFundingPeriod] = useState('2026–2029');
  const [currency, setCurrency] = useState('ETB');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [approvedBudget, setApprovedBudget] = useState('25000000');
  const [allocatedBudget, setAllocatedBudget] = useState('15000000');
  const [totalMilestones, setTotalMilestones] = useState('8');
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2029-11-30');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [expectedOutcomes, setExpectedOutcomes] = useState('');
  const [submitImmediately, setSubmitImmediately] = useState(true);

  useEffect(() => {
    if (mode === 'register') {
      setEditProject(null);
      setRegisterOpen(true);
    }
  }, [mode]);

  useEffect(() => {
    if (scope?.donors.length && !scope.donors.some((d) => d.id === donorId)) {
      setDonorId(scope.donors[0].id);
    }
    if (store?.orgUnits.length && !store.orgUnits.some((u) => u.id === orgUnitId)) {
      setOrgUnitId(store.orgUnits[0].id);
    }
    if (store?.objectives.length && !strategicObjectiveId) {
      setStrategicObjectiveId(store.objectives[0].id);
    }
  }, [scope?.donors, store?.orgUnits, store?.objectives, donorId, orgUnitId, strategicObjectiveId]);

  useEffect(() => {
    const pid = searchParams.get('project');
    if (pid && scope?.projects.length) {
      const found = scope.projects.find((p) => p.id === pid);
      if (found) setDetailProject(found);
    }
  }, [searchParams, scope?.projects]);

  if (error) return <ErrorState message="Failed to load donor projects." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const projects = scope.projects.filter((p) => {
    if (mode === 'active') return p.status === 'active' || p.status === 'delayed';
    if (mode === 'completed') return p.status === 'completed' || p.status === 'closed';
    if (mode === 'suspended') return p.status === 'suspended' || p.status === 'cancelled';
    return true;
  });

  const openEdit = (proj: DonorProject) => {
    setEditProject(proj);
    setCode(proj.code);
    setTitle(proj.title);
    setDonorId(proj.donorId);
    setAgreementReference(proj.agreementReference || '');
    setOrgUnitId(proj.orgUnitId);
    setStrategicObjectiveId(proj.strategicObjectiveId || '');
    setLocation(proj.location || '');
    setFundingPeriod(proj.fundingPeriod || '');
    setCurrency(proj.currency || 'ETB');
    setExchangeRate(String(proj.exchangeRateToEtb || 1));
    setApprovedBudget(String(proj.approvedBudgetNative ?? proj.approvedBudgetEtb));
    setAllocatedBudget(String(proj.allocatedBudgetEtb));
    setTotalMilestones(String(proj.totalMilestones));
    setStartDate(proj.startDate);
    setEndDate(proj.endDate);
    setDescription(proj.deliverablesSummary);
    setObjectives(proj.objectives || '');
    setExpectedOutcomes(proj.expectedOutcomes || '');
    setRegisterOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const donor = scope.donors.find((d) => d.id === donorId);
      const unit = store.orgUnits.find((u) => u.id === orgUnitId);
      const rate = Math.max(0.0001, Number(exchangeRate) || 1);
      const nativeBudget = Math.max(0, Number(approvedBudget) || 0);
      const etbBudget = currency === 'ETB' ? nativeBudget : nativeBudget * rate;

      if (editProject) {
        await spmsService.updateDonorProject(editProject.id, {
          title: title.trim(),
          deliverablesSummary: description.trim(),
          objectives: objectives.trim(),
          expectedOutcomes: expectedOutcomes.trim(),
          location: location.trim(),
          agreementReference: agreementReference.trim(),
          orgUnitId,
          orgUnitName: unit?.name || editProject.orgUnitName,
          strategicObjectiveId: strategicObjectiveId || undefined,
          fundingPeriod: fundingPeriod.trim(),
          startDate,
          endDate,
          totalMilestones: Math.max(1, Number(totalMilestones) || 1),
        });
        notify({ type: 'success', title: 'Project Updated', message: editProject.code });
      } else {
        await spmsService.createDonorProject({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          objectives: objectives.trim(),
          expectedOutcomes: expectedOutcomes.trim(),
          location: location.trim(),
          agreementReference: agreementReference.trim() || donor?.agreementReference,
          donorId,
          donorName: donor?.name || 'Donor Partner',
          orgUnitId,
          orgUnitName: unit?.name || 'Haramaya University',
          strategicObjectiveId: strategicObjectiveId || undefined,
          coordinatorName: user?.fullName || 'Donor Coordinator',
          status: submitImmediately ? 'pending_approval' : 'draft',
          currency,
          exchangeRateToEtb: rate,
          approvedBudgetNative: nativeBudget,
          fundingReceivedNative: 0,
          approvedBudgetEtb: etbBudget,
          fundingReceivedEtb: 0,
          allocatedBudgetEtb: Math.max(0, Number(allocatedBudget) || 0),
          committedAmountEtb: 0,
          expenditureEtb: 0,
          fundingPeriod: fundingPeriod.trim(),
          physicalTargetPercent: 100,
          physicalActualPercent: 0,
          startDate,
          endDate,
          milestonesCompleted: 0,
          totalMilestones: Math.max(1, Number(totalMilestones) || 1),
          deliverablesSummary: description.trim() || 'Donor-funded project registered for institutional review.',
          submitForApproval: submitImmediately,
        });
        notify({
          type: 'success',
          title: submitImmediately ? 'Submitted for Institutional Approval' : 'Project Saved as Draft',
          message: `${code.trim().toUpperCase()} — ${title.trim()}`,
        });
      }
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      setRegisterOpen(false);
      setEditProject(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Project Save Failed',
        message: err instanceof Error ? err.message : 'Check project details and try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycleAction = async (
    proj: DonorProject,
    action: 'submit' | 'activate' | 'delay' | 'suspend' | 'complete'
  ) => {
    try {
      if (action === 'submit') {
        await spmsService.submitProjectForApproval(proj.id);
        notify({ type: 'success', title: 'Submitted for Approval', message: `${proj.code} sent to SPDO/President.` });
      } else if (action === 'activate') {
        await spmsService.activateDonorProject(proj.id);
        notify({ type: 'success', title: 'Project Activated', message: `${proj.code} is now active.` });
      } else {
        const nextStatus: DonorProjectStatus =
          action === 'delay' ? 'delayed' : action === 'suspend' ? 'suspended' : 'completed';
        await spmsService.updateProjectOperationalStatus(proj.id, nextStatus);
        notify({ type: 'success', title: 'Status Updated', message: `${proj.code} set to ${nextStatus}.` });
      }
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Action Blocked',
        message: err instanceof Error ? err.message : 'Unable to transition project status.',
      });
    }
  };

  const columns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project Title & Alignment',
      accessor: (r) => `${r.title} ${r.donorName} ${r.orgUnitName}`,
      render: (r) => {
        const obj = store.objectives.find((o) => o.id === r.strategicObjectiveId);
        return (
          <div>
            <p className="font-bold text-[#12324D]">{r.title}</p>
            <p className="text-[11px] text-[#64748B]">
              {r.donorName} · {r.orgUnitName}
              {obj ? ` · ${obj.code}` : ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'budget',
      header: 'Approved Budget & Spend',
      accessor: (r) => r.approvedBudgetEtb,
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return (
          <div className="text-xs">
            <p className="font-semibold text-[#12324D]">{formatMoney(fin.approvedBudget, fin.currency)}</p>
            <p className="text-[11px] text-[#64748B]">
              Spent: {formatMoney(fin.verifiedExpenditure, fin.currency)} ({fin.utilizationPercent}%)
            </p>
          </div>
        );
      },
    },
    {
      key: 'physical',
      header: 'Physical Progress',
      accessor: (r) => r.physicalActualPercent,
      render: (r) => (
        <div className="min-w-36 space-y-1 text-xs">
          <div className="flex justify-between text-[11px]">
            <span>Actual <strong>{r.physicalActualPercent}%</strong></span>
            <span className="text-[#64748B]">Target {r.physicalTargetPercent}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.physicalActualPercent < r.physicalTargetPercent - 10 ? 'bg-[#DC4652]' : 'bg-[#16A36A]'}`}
              style={{ width: `${Math.min(100, r.physicalActualPercent)}%` }}
            />
          </div>
          <p className="text-[10px] text-[#64748B]">Milestones {r.milestonesCompleted}/{r.totalMilestones}</p>
        </div>
      ),
    },
    { key: 'dates', header: 'Timeline', accessor: (r) => `${r.startDate} → ${r.endDate}` },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDetailProject(r);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D]"
          >
            <Eye className="h-3 w-3" /> Details
          </button>
          {canUpdate('donor_projects') && !['closed', 'cancelled'].includes(r.status) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openEdit(r);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          )}
          {r.status === 'draft' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleLifecycleAction(r, 'submit');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700"
            >
              <Send className="h-3 w-3" /> Submit
            </button>
          )}
          {r.status === 'approved' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleLifecycleAction(r, 'activate');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A]"
            >
              <Play className="h-3 w-3" /> Activate
            </button>
          )}
        </div>
      ),
    },
  ];

  const headingMap: Record<ProjectMode, string> = {
    all: 'All Donor-Funded Projects',
    register: 'Register Donor-Funded Project',
    active: 'Active & Delayed Projects',
    completed: 'Completed & Closed Projects',
    suspended: 'Suspended & Cancelled Projects',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{headingMap[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Full project lifecycle governance: Draft → Institutional Approval → Activation → Implementation → Closure.
            Project approval and closure require SPDO or University President authorization.
          </p>
        </div>
        {canCreate('donor_projects') && (
          <button
            type="button"
            onClick={() => {
              setEditProject(null);
              setCode(`DP-${new Date().getFullYear()}-${String(scope.projects.length + 1).padStart(2, '0')}`);
              setTitle('');
              setRegisterOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Plus className="h-4 w-4" /> Register Project
          </button>
        )}
      </div>

      <DataTable
        data={projects}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Search by code, title, donor, unit..."
        exportFilename={`hu-donor-projects-${mode}`}
        canExportData={canExport('donor_projects')}
        onRowClick={(r) => setDetailProject(r)}
      />

      {/* Project Detail & Lifecycle Modal */}
      <Modal
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        title={detailProject ? `${detailProject.code} — ${detailProject.title}` : 'Project'}
        subtitle={detailProject ? `${detailProject.donorName} · ${detailProject.orgUnitName}` : undefined}
        size="xl"
      >
        {detailProject && (() => {
          const fin = computeProjectFinancials(detailProject, scope.expenditures, scope.allocations);
          const obj = store.objectives.find((o) => o.id === detailProject.strategicObjectiveId);
          const pHistory = store.auditTrail.filter((a) => a.entityId === detailProject.id);
          return (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={detailProject.status} />
                  <span className="text-[#64748B]">Agreement: {detailProject.agreementReference || 'Standard MOU'}</span>
                  <span className="text-[#64748B]">Location: {detailProject.location || 'Main Campus'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detailProject.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => void handleLifecycleAction(detailProject, 'submit')}
                      className="rounded-lg bg-[#1166A5] px-2.5 py-1 font-semibold text-white"
                    >
                      Submit for Institutional Approval
                    </button>
                  )}
                  {detailProject.status === 'pending_approval' && canApprove('donor_projects') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await spmsService.approveDonorProject(detailProject.id, 'APPROVED', 'Approved for implementation');
                        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                        setDetailProject(null);
                      }}
                      className="rounded-lg bg-[#16A36A] px-2.5 py-1 font-semibold text-white"
                    >
                      Approve Project
                    </button>
                  )}
                  {detailProject.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => void handleLifecycleAction(detailProject, 'activate')}
                      className="rounded-lg bg-[#16A36A] px-2.5 py-1 font-semibold text-white"
                    >
                      Activate Project
                    </button>
                  )}
                  {['active', 'delayed'].includes(detailProject.status) && (
                    <>
                      {detailProject.status !== 'delayed' && (
                        <button
                          type="button"
                          onClick={() => void handleLifecycleAction(detailProject, 'delay')}
                          className="rounded-lg bg-amber-50 px-2.5 py-1 font-semibold text-amber-700"
                        >
                          Flag Delayed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleLifecycleAction(detailProject, 'suspend')}
                        className="rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-[#DC4652]"
                      >
                        Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLifecycleAction(detailProject, 'complete')}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-[#16A36A]"
                      >
                        Mark Completed
                      </button>
                    </>
                  )}
                  {['completed', 'active'].includes(detailProject.status) && !detailProject.closureRequestedAt && (
                    <button
                      type="button"
                      onClick={() => {
                        setClosureTarget(detailProject);
                        setClosureNotes('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-[#12324D]"
                    >
                      <Lock className="h-3 w-3" /> Request Closure
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-[#64748B]">Approved Budget</p>
                  <p className="text-sm font-bold text-[#12324D]">{formatMoney(fin.approvedBudget, fin.currency)}</p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <p className="text-[11px] text-[#64748B]">Funding Received</p>
                  <p className="text-sm font-bold text-[#16A36A]">{formatMoney(fin.fundingReceived, fin.currency)}</p>
                </div>
                <div className="rounded-xl bg-sky-50 p-3">
                  <p className="text-[11px] text-[#64748B]">Verified Expenditure</p>
                  <p className="text-sm font-bold text-[#1166A5]">{formatMoney(fin.verifiedExpenditure, fin.currency)}</p>
                </div>
                <div className="rounded-xl bg-purple-50/70 p-3">
                  <p className="text-[11px] text-[#64748B]">Remaining Available</p>
                  <p className="text-sm font-bold text-purple-800">{formatMoney(fin.remainingApprovedBudget, fin.currency)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <h4 className="font-bold text-[#12324D]">Scope, Objectives & Alignment</h4>
                  <p><strong>Strategic Objective:</strong> {obj ? `${obj.code} — ${obj.title}` : 'Not linked'}</p>
                  <p><strong>Objectives:</strong> {detailProject.objectives || detailProject.deliverablesSummary}</p>
                  <p><strong>Expected Outcomes:</strong> {detailProject.expectedOutcomes || 'Defined in project charter.'}</p>
                  <p><strong>Funding Period:</strong> {detailProject.fundingPeriod || `${detailProject.startDate} → ${detailProject.endDate}`}</p>
                </div>
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <h4 className="font-bold text-[#12324D]">Governance & Approval History</h4>
                  <p><strong>Coordinator:</strong> {detailProject.coordinatorName}</p>
                  <p><strong>Approved By:</strong> {detailProject.approvedBy || 'Pending institutional approval'} {detailProject.approvedAt ? `(${detailProject.approvedAt})` : ''}</p>
                  {detailProject.approvalComment && <p><strong>Approval Note:</strong> {detailProject.approvalComment}</p>}
                  {detailProject.closureRequestedAt && (
                    <p className="rounded-lg bg-amber-50 p-2 text-amber-800">
                      <FileCheck2 className="mr-1 inline h-3.5 w-3.5" />
                      Closure requested on {detailProject.closureRequestedAt}: {detailProject.closureNotes}
                    </p>
                  )}
                  {detailProject.closedAt && (
                    <p className="rounded-lg bg-emerald-50 p-2 text-[#16A36A]">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                      Closed on {detailProject.closedAt} by {detailProject.closedBy}
                    </p>
                  )}
                </div>
              </div>

              {pHistory.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-4">
                  <h4 className="mb-2 font-bold text-[#12324D]">Audit & Change History</h4>
                  <div className="space-y-1.5">
                    {pHistory.slice(0, 6).map((h) => (
                      <div key={h.id} className="flex justify-between border-b border-slate-100 pb-1">
                        <span><strong>{h.action}</strong> — {h.summary}</span>
                        <span className="text-[#64748B]">{h.timestamp.slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* Register / Edit Project Modal */}
      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title={editProject ? `Edit Project — ${editProject.code}` : 'Register Donor-Funded Project'}
        subtitle="New projects enter Draft or Pending Approval and require SPDO / Executive approval before activation"
        size="xl"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Project Code *</label>
              <input
                required
                disabled={Boolean(editProject)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="DP-2026-07"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Project Title *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Donor Partner *</label>
              <select
                disabled={Boolean(editProject)}
                value={donorId}
                onChange={(e) => setDonorId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
              >
                {scope.donors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Funding Agreement Ref</label>
              <input
                value={agreementReference}
                onChange={(e) => setAgreementReference(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Responsible Org Unit *</label>
              <select
                value={orgUnitId}
                onChange={(e) => setOrgUnitId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {store.orgUnits.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Strategic Objective Alignment</label>
              <select
                value={strategicObjectiveId}
                onChange={(e) => setStrategicObjectiveId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Select strategic objective...</option>
                {store.objectives.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} — {o.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Project Location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Funding Period</label>
              <input
                value={fundingPeriod}
                onChange={(e) => setFundingPeriod(e.target.value)}
                placeholder="2026–2029"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Date *</label>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expected Completion *</label>
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Total Milestones *</label>
              <input type="number" min={1} required value={totalMilestones} onChange={(e) => setTotalMilestones(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            {!editProject && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Currency *</label>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <option value="ETB">ETB</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="NOK">NOK</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Exchange Rate to ETB</label>
                  <input type="number" step="0.01" min={0.01} value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Approved Budget ({currency}) *</label>
                  <input type="number" min={0} required value={approvedBudget} onChange={(e) => setApprovedBudget(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Initial Allocation (ETB)</label>
                  <input type="number" min={0} value={allocatedBudget} onChange={(e) => setAllocatedBudget(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Project Objectives</label>
              <textarea rows={2} value={objectives} onChange={(e) => setObjectives(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Expected Outcomes</label>
              <textarea rows={2} value={expectedOutcomes} onChange={(e) => setExpectedOutcomes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Scope & Key Deliverables Summary</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>

          {!editProject && (
            <label className="flex items-center gap-2 text-xs font-semibold text-[#12324D]">
              <input
                type="checkbox"
                checked={submitImmediately}
                onChange={(e) => setSubmitImmediately(e.target.checked)}
              />
              Submit immediately for SPDO / Executive institutional approval (uncheck to save as Draft)
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRegisterOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving...' : editProject ? 'Save Changes' : submitImmediately ? 'Register & Submit' : 'Save Draft'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Closure Modal */}
      <Modal
        open={Boolean(closureTarget)}
        onClose={() => setClosureTarget(null)}
        title={`Request Project Closure — ${closureTarget?.code}`}
        subtitle="Project closure requires SPDO / University President verification and approval"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!closureTarget) return;
            try {
              await spmsService.requestProjectClosure(closureTarget.id, closureNotes);
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Closure Request Submitted', message: closureTarget.code });
              setClosureTarget(null);
              setDetailProject(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Closure Request Failed',
                message: err instanceof Error ? err.message : 'Provide closure justification.',
              });
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Closure Summary & Handover Notes *</label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={closureNotes}
              onChange={(e) => setClosureNotes(e.target.value)}
              placeholder="Confirm all deliverables verified, financial accounts reconciled, and final donor report submitted..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setClosureTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Submit Closure Request</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
