import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FilePlus2, Plus, RefreshCw, ShieldAlert, Wallet } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type {
  DonorExpenditure,
  DonorProject,
  ProjectBudgetAllocation,
  ProjectBudgetRevision,
} from '@/types/domain';
import { computeProjectFinancials, formatMoney, useDonorScope } from './DonorShared';

type BudgetMode = 'approved' | 'allocations' | 'expenditure' | 'remaining';

export const DonorBudgetWorkspace: React.FC<{ mode?: BudgetMode }> = ({
  mode = 'approved',
}) => {
  const { user, canCreate, canUpdate, canApprove, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [projectFilter, setProjectFilter] = useState('all');
  const [allocModal, setAllocModal] = useState(false);
  const [revModal, setRevModal] = useState(false);
  const [expModal, setExpModal] = useState(false);
  const [receiptModal, setReceiptModal] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<DonorExpenditure | null>(null);
  const [saving, setSaving] = useState(false);

  // Forms
  const [selectedProjId, setSelectedProjId] = useState('');
  const [category, setCategory] = useState('Equipment & Lab Supplies');
  const [amount, setAmount] = useState('');
  const [committed, setCommitted] = useState('0');
  const [currency, setCurrency] = useState('ETB');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [txDate, setTxDate] = useState('2026-12-20');
  const [refNumber, setRefNumber] = useState('');
  const [periodLabel, setPeriodLabel] = useState('FY 2026/27 Q2');
  const [docId, setDocId] = useState('');
  const [notes, setNotes] = useState('');
  const [revType, setRevType] = useState<'budget_amendment' | 'reallocation'>('reallocation');
  const [fromCat, setFromCat] = useState('Equipment & Lab Supplies');
  const [toCat, setToCat] = useState('Postgraduate Fellowships');

  useEffect(() => {
    if (scope?.projects.length && !scope.projects.some((p) => p.id === selectedProjId)) {
      const first = scope.projects[0];
      setSelectedProjId(first.id);
      setCurrency(first.currency || 'ETB');
      setExchangeRate(String(first.exchangeRateToEtb || 1));
    }
  }, [scope?.projects, selectedProjId]);

  if (error) return <ErrorState message="Failed to load project budgets." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const projects = scope.projects.filter((p) => projectFilter === 'all' || p.id === projectFilter);
  const allocations = scope.allocations.filter((a) => projectFilter === 'all' || a.projectId === projectFilter);
  const revisions = scope.revisions.filter((r) => projectFilter === 'all' || r.projectId === projectFilter);
  const expenditures = scope.expenditures.filter((e) => projectFilter === 'all' || e.projectId === projectFilter);

  const projectCode = (pid: string) => scope.projects.find((p) => p.id === pid)?.code || pid;

  const approvedCols: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project & Donor Agreement',
      accessor: (r) => `${r.title} ${r.donorName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · Ref: {r.agreementReference || 'Standard MOU'}</p>
        </div>
      ),
    },
    { key: 'currency', header: 'Currency', accessor: (r) => r.currency || 'ETB' },
    {
      key: 'approved',
      header: 'Approved Budget',
      accessor: (r) => r.approvedBudgetEtb,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return <span className="font-bold text-[#12324D]">{formatMoney(fin.approvedBudget, fin.currency)}</span>;
      },
    },
    {
      key: 'allocated',
      header: 'Allocated',
      accessor: (r) => r.allocatedBudgetEtb,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return formatMoney(fin.allocatedBudget, fin.currency);
      },
    },
    {
      key: 'approval',
      header: 'Approval Authority',
      accessor: (r) => r.approvedBy || 'Pending',
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.approvedBy || 'Awaiting Approval'}</p>
          <p className="text-[#64748B]">{r.approvedAt || '—'}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  const allocCols: TableColumn<ProjectBudgetAllocation>[] = [
    { key: 'project', header: 'Project', accessor: (r) => projectCode(r.projectId) },
    { key: 'category', header: 'Budget Category', accessor: (r) => r.category },
    {
      key: 'allocated',
      header: 'Allocated',
      accessor: (r) => r.allocatedAmount,
      align: 'right',
      render: (r) => formatMoney(r.allocatedAmount, r.currency),
    },
    {
      key: 'committed',
      header: 'Committed',
      accessor: (r) => r.committedAmount,
      align: 'right',
      render: (r) => formatMoney(r.committedAmount, r.currency),
    },
    {
      key: 'available',
      header: 'Available (Alloc - Commit)',
      accessor: (r) => r.allocatedAmount - r.committedAmount,
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[#16A36A]">
          {formatMoney(r.allocatedAmount - r.committedAmount, r.currency)}
        </span>
      ),
    },
    { key: 'status', header: 'Approval', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) =>
        canApprove('donor_projects') && r.status === 'pending_approval' ? (
          <button
            type="button"
            onClick={async () => {
              await spmsService.approveBudgetAllocation(r.id, 'APPROVED');
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Allocation Approved' });
            }}
            className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
          >
            Approve
          </button>
        ) : null,
    },
  ];

  const expCols: TableColumn<DonorExpenditure>[] = [
    { key: 'ref', header: 'Voucher / Ref #', accessor: (r) => r.referenceNumber || '—' },
    {
      key: 'project',
      header: 'Project & Category',
      accessor: (r) => `${projectCode(r.projectId)} ${r.category}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{projectCode(r.projectId)} · {r.category}</p>
          <p className="text-[11px] text-[#64748B]">{r.description}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Tx Date', accessor: (r) => r.transactionDate || r.recordedAt },
    { key: 'period', header: 'Period', accessor: (r) => r.periodLabel },
    {
      key: 'amount',
      header: 'Amount & Currency',
      accessor: (r) => r.amountEtb,
      align: 'right',
      render: (r) => (
        <div className="text-right text-xs">
          <p className="font-bold text-[#1166A5]">
            {formatMoney(r.originalAmount ?? r.amountEtb, r.currency || 'ETB')}
          </p>
          {r.currency && r.currency !== 'ETB' && (
            <p className="text-[10px] text-[#64748B]">
              Rate {r.exchangeRate} → {formatMoney(r.amountEtb, 'ETB')}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      accessor: (r) => r.verificationStatus || 'pending',
      render: (r) => (
        <div className="space-y-0.5">
          <StatusBadge status={r.verificationStatus || 'pending'} />
          {r.isAdjustment && <span className="block text-[10px] font-semibold text-purple-700">Adjustment Entry</span>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {canReview('donor_projects') && (r.verificationStatus || 'pending') === 'pending' && (
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                await spmsService.verifyDonorExpenditure(r.id, 'VERIFIED', 'Supporting voucher verified');
                await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                notify({ type: 'success', title: 'Expenditure Verified' });
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A]"
            >
              <CheckCircle2 className="h-3 w-3" /> Verify
            </button>
          )}
          {canUpdate('donor_projects') && !r.isAdjustment && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAdjustTarget(r);
                setAmount('');
                setRefNumber(`ADJ-${Date.now().toString().slice(-5)}`);
                setNotes('');
              }}
              className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D]"
            >
              Adjust
            </button>
          )}
        </div>
      ),
    },
  ];

  const remainingCols: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project',
      accessor: (r) => r.title,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · Currency: {r.currency || 'ETB'}</p>
        </div>
      ),
    },
    {
      key: 'approved',
      header: 'Approved Budget',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).approvedBudget,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return formatMoney(fin.approvedBudget, fin.currency);
      },
    },
    {
      key: 'received',
      header: 'Funding Received',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).fundingReceived,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return (
          <div className="text-right text-xs">
            <p className="font-semibold text-[#16A36A]">{formatMoney(fin.fundingReceived, fin.currency)}</p>
            <p className="text-[10px] text-[#64748B]">{formatMoney(fin.unreceivedFunding, fin.currency)} unreceived</p>
          </div>
        );
      },
    },
    {
      key: 'committed',
      header: 'Committed',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).committedAmount,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return formatMoney(fin.committedAmount, fin.currency);
      },
    },
    {
      key: 'actual',
      header: 'Verified Expenditure',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).verifiedExpenditure,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return (
          <div className="text-right text-xs">
            <p className="font-semibold text-[#1166A5]">{formatMoney(fin.verifiedExpenditure, fin.currency)}</p>
            {fin.pendingExpenditure > 0 && (
              <p className="text-[10px] text-amber-700">+{formatMoney(fin.pendingExpenditure, fin.currency)} unverified</p>
            )}
          </div>
        );
      },
    },
    {
      key: 'remaining',
      header: 'Remaining Available',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).remainingApprovedBudget,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return (
          <div className="text-right text-xs">
            <p className={`font-bold ${fin.remainingApprovedBudget < 0 ? 'text-[#DC4652]' : 'text-[#12324D]'}`}>
              {formatMoney(fin.remainingApprovedBudget, fin.currency)}
            </p>
            <p className="text-[10px] text-[#64748B]">Cash bal: {formatMoney(fin.remainingReceivedCash, fin.currency)}</p>
          </div>
        );
      },
    },
    {
      key: 'utilization',
      header: 'Utilization %',
      accessor: (r) => computeProjectFinancials(r, scope.expenditures, scope.allocations).utilizationPercent,
      align: 'right',
      render: (r) => {
        const fin = computeProjectFinancials(r, scope.expenditures, scope.allocations);
        return (
          <span className={`font-bold ${fin.utilizationPercent > 90 ? 'text-amber-700' : 'text-[#1166A5]'}`}>
            {fin.utilizationPercent}%
          </span>
        );
      },
    },
  ];

  const titles: Record<BudgetMode, { heading: string; sub: string }> = {
    approved: {
      heading: 'Approved Project Budgets & Revision History',
      sub: 'Official approved budgets, donor funding agreements, and authorized budget revisions. Unapproved adjustments cannot alter approved ceilings.',
    },
    allocations: {
      heading: 'Budget Allocations & Reallocation Requests',
      sub: 'Allocate approved budgets to permitted categories, work packages, or activities without exceeding approved ceilings.',
    },
    expenditure: {
      heading: 'Project Expenditure Records & Verification',
      sub: 'Auditable transaction ledger with unique reference checks, currency conversion metadata, supporting receipts, and adjustment entries.',
    },
    remaining: {
      heading: 'Remaining Budgets, Funding Received & Commitments',
      sub: 'Distinguishes funding received from donor commitments, committed obligations from verified expenditure, and unspent vs unreceived funds.',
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
          {canUpdate('donor_projects') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setNotes('');
                  setReceiptModal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-600 bg-white px-3 py-2 text-xs font-semibold text-emerald-700"
              >
                <Wallet className="h-3.5 w-3.5" /> Record Funding Receipt
              </button>
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setCommitted('0');
                  setNotes('');
                  setAllocModal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#1166A5] bg-white px-3 py-2 text-xs font-semibold text-[#1166A5]"
              >
                <Plus className="h-3.5 w-3.5" /> Allocate Budget
              </button>
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setNotes('');
                  setRevModal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#12324D]"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Request Revision
              </button>
              <button
                type="button"
                onClick={() => {
                  setAmount('');
                  setRefNumber(`VCH-${Date.now().toString().slice(-6)}`);
                  setNotes('');
                  setExpModal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
              >
                <FilePlus2 className="h-3.5 w-3.5" /> Record Expenditure
              </button>
            </>
          )}
        </div>
      </div>

      {/* Integrity Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-[#12324D]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#1166A5]" />
        <p>
          <strong>Financial Governance Rule:</strong> Unverified expenditure transactions are tracked separately and do not count as approved expenditure until verified. Funding commitments are never treated as cash received, and original transactions cannot be silently overwritten.
        </p>
      </div>

      {mode === 'approved' && (
        <>
          <DataTable data={projects} columns={approvedCols} rowKey={(r) => r.id} exportFilename="hu-donor-approved-budgets" canExportData={canExport('donor_projects')} />
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Budget Revisions & Reallocation Requests ({revisions.length})</h3>
            <div className="mt-3 space-y-2">
              {revisions.length === 0 ? (
                <p className="text-xs text-[#64748B]">No budget revisions recorded.</p>
              ) : (
                revisions.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                    <div>
                      <p className="font-bold text-[#12324D]">
                        {projectCode(r.projectId)} · {r.revisionType.replace('_', ' ').toUpperCase()} ({formatMoney(r.amount, r.currency)})
                      </p>
                      <p className="text-[#64748B]">
                        {r.fromCategory && r.toCategory ? `${r.fromCategory} → ${r.toCategory} · ` : ''}
                        {r.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={r.status} />
                      {canApprove('donor_projects') && r.status === 'pending_approval' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await spmsService.reviewBudgetRevision(r.id, 'APPROVED', 'Approved budget revision');
                            await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                            notify({ type: 'success', title: 'Revision Approved' });
                          }}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {mode === 'allocations' && (
        <DataTable data={allocations} columns={allocCols} rowKey={(r) => r.id} exportFilename="hu-donor-budget-allocations" canExportData={canExport('donor_projects')} />
      )}

      {mode === 'expenditure' && (
        <DataTable data={expenditures} columns={expCols} rowKey={(r) => r.id} exportFilename="hu-donor-expenditures" canExportData={canExport('donor_projects')} />
      )}

      {mode === 'remaining' && (
        <DataTable data={projects} columns={remainingCols} rowKey={(r) => r.id} exportFilename="hu-donor-remaining-budgets" canExportData={canExport('donor_projects')} />
      )}

      {/* Record Expenditure Modal */}
      <Modal open={expModal} onClose={() => setExpModal(false)} title="Record Project Expenditure" subtitle="Transactions start as Pending Verification and require a unique reference number" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              const proj = scope.projects.find((p) => p.id === selectedProjId);
              if (!proj) throw new Error('Select a project.');
              const orig = Number(amount);
              const rate = Number(exchangeRate) || 1;
              const etb = currency === 'ETB' ? orig : orig * rate;
              await spmsService.recordDonorExpenditure({
                projectId: proj.id,
                periodLabel: periodLabel.trim(),
                category: category.trim(),
                transactionDate: txDate,
                referenceNumber: refNumber.trim(),
                currency,
                originalAmount: orig,
                exchangeRate: rate,
                reportingCurrency: proj.currency || 'ETB',
                amountEtb: etb,
                description: notes.trim(),
                documentId: docId || undefined,
                recordedBy: user?.fullName || 'Coordinator',
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Expenditure Logged (Pending Verification)', message: refNumber.trim() });
              setExpModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Transaction Rejected',
                message: err instanceof Error ? err.message : 'Check voucher reference and currency details.',
              });
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select
              value={selectedProjId}
              onChange={(e) => {
                setSelectedProjId(e.target.value);
                const p = scope.projects.find((x) => x.id === e.target.value);
                if (p) {
                  setCurrency(p.currency || 'ETB');
                  setExchangeRate(String(p.exchangeRateToEtb || 1));
                }
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {scope.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.title} ({p.currency || 'ETB'})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Voucher / Reference # *</label>
              <input required value={refNumber} onChange={(e) => setRefNumber(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Transaction Date *</label>
              <input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Category *</label>
              <input required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Reporting Period *</label>
              <input required value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="ETB">ETB</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="NOK">NOK</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Exchange Rate to ETB</label>
              <input type="number" step="0.01" min={0.01} required value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Amount ({currency}) *</label>
            <input type="number" step="0.01" min={0.01} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Supporting Invoice / Receipt Document</label>
            <select value={docId} onChange={(e) => setDocId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              <option value="">Attach invoice/receipt...</option>
              {scope.documents.map((d) => (
                <option key={d.id} value={d.id}>{d.title} ({d.fileName})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Description *</label>
            <textarea required rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Expenditure</button>
          </div>
        </form>
      </Modal>

      {/* Allocate Budget Modal */}
      <Modal open={allocModal} onClose={() => setAllocModal(false)} title="Allocate Approved Project Budget" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const proj = scope.projects.find((p) => p.id === selectedProjId);
              if (!proj) throw new Error('Select a project.');
              await spmsService.createBudgetAllocation({
                projectId: proj.id,
                category: category.trim(),
                allocatedAmount: Number(amount),
                committedAmount: Number(committed || 0),
                currency: proj.currency || 'ETB',
                exchangeRateToEtb: proj.exchangeRateToEtb || 1,
                notes: notes.trim() || undefined,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Budget Allocation Saved' });
              setAllocModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Allocation Blocked',
                message: err instanceof Error ? err.message : 'Check approved budget limits.',
              });
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={selectedProjId} onChange={(e) => setSelectedProjId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Budget Category *</label>
            <input required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Allocated Amount *</label>
              <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Committed Amount</label>
              <input type="number" min={0} value={committed} onChange={(e) => setCommitted(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAllocModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Save Allocation</button>
          </div>
        </form>
      </Modal>

      {/* Request Budget Revision Modal */}
      <Modal open={revModal} onClose={() => setRevModal(false)} title="Request Budget Revision or Reallocation" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const proj = scope.projects.find((p) => p.id === selectedProjId);
              if (!proj) throw new Error('Select a project.');
              await spmsService.requestBudgetRevision({
                projectId: proj.id,
                revisionType: revType,
                fromCategory: revType === 'reallocation' ? fromCat.trim() : undefined,
                toCategory: revType === 'reallocation' ? toCat.trim() : undefined,
                amount: Number(amount),
                currency: proj.currency || 'ETB',
                reason: notes.trim(),
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Revision Submitted for Approval' });
              setRevModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Revision Failed',
                message: err instanceof Error ? err.message : 'Provide valid justification.',
              });
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={selectedProjId} onChange={(e) => setSelectedProjId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Revision Type</label>
              <select value={revType} onChange={(e) => setRevType(e.target.value as 'budget_amendment' | 'reallocation')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="reallocation">Category Reallocation</option>
                <option value="budget_amendment">Budget Amendment</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Amount *</label>
              <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          {revType === 'reallocation' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">From Category *</label>
                <input required value={fromCat} onChange={(e) => setFromCat(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">To Category *</label>
                <input required value={toCat} onChange={(e) => setToCat(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Justification (min 10 chars) *</label>
            <textarea required minLength={10} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRevModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Submit Request</button>
          </div>
        </form>
      </Modal>

      {/* Funding Receipt Modal */}
      <Modal open={receiptModal} onClose={() => setReceiptModal(false)} title="Record Donor Funding Receipt" subtitle="Only record actual funds disbursed and received from the donor" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const proj = scope.projects.find((p) => p.id === selectedProjId);
              if (!proj) throw new Error('Select a project.');
              await spmsService.recordFundingReceipt(proj.id, {
                amountNative: Number(amount),
                currency: proj.currency || 'ETB',
                exchangeRateToEtb: proj.exchangeRateToEtb || 1,
                notes: notes.trim() || undefined,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Funding Receipt Recorded' });
              setReceiptModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Receipt Blocked',
                message: err instanceof Error ? err.message : 'Unable to record funding receipt.',
              });
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Project *</label>
            <select value={selectedProjId} onChange={(e) => setSelectedProjId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
              {scope.projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title} ({p.currency || 'ETB'})</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Amount Received *</label>
            <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Disbursement Tranche / Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReceiptModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white">Save Receipt</button>
          </div>
        </form>
      </Modal>

      {/* Expenditure Adjustment Modal */}
      <Modal open={Boolean(adjustTarget)} onClose={() => setAdjustTarget(null)} title={`Adjustment Entry — ${adjustTarget?.referenceNumber || adjustTarget?.category}`} subtitle="Preserves original transaction while recording an auditable correction" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!adjustTarget) return;
            try {
              await spmsService.adjustDonorExpenditure(adjustTarget.id, {
                amountDeltaEtb: Number(amount),
                referenceNumber: refNumber.trim(),
                transactionDate: txDate,
                reason: notes.trim(),
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Adjustment Entry Recorded' });
              setAdjustTarget(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Adjustment Failed',
                message: err instanceof Error ? err.message : 'Unable to record adjustment.',
              });
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Adjustment Ref # *</label>
              <input required value={refNumber} onChange={(e) => setRefNumber(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Delta Amount (+/-) *</label>
              <input type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Adjustment Reason *</label>
            <textarea required minLength={5} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">Record Adjustment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
