import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Lock, RefreshCw } from 'lucide-react';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';

export const AuditorTrailWorkspace: React.FC<{
  mode?: 'activity' | 'modifications' | 'approvals';
}> = ({ mode = 'activity' }) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [selectedRow, setSelectedRow] = useState<Record<string, unknown> | null>(null);

  const { data: rows = [], isLoading, isError, refetch, isFetching } = useQuery<Array<Record<string, unknown>>>({
    queryKey: ['auditor-trail', mode, dateFrom, dateTo, search],
    queryFn: async () =>
      (await spmsService.getAuditTrailTab(mode, { from: dateFrom, to: dateTo, search })) as unknown as Array<Record<string, unknown>>,
  });

  if (isError) return <ErrorState message="Unable to load protected audit trail." onRetry={() => refetch()} />;
  if (isLoading) return <DashboardSkeleton />;

  const titles: Record<NonNullable<typeof mode>, { title: string; subtitle: string }> = {
    activity: {
      title: 'System User Activity Trail',
      subtitle: 'Read-only chronological record of user logins, creations, updates, report submissions, evidence uploads & administrative events across HU-SPMS.',
    },
    modifications: {
      title: 'Record Modifications & Value Change Trail',
      subtitle: 'Protected trail of record updates capturing record type, reference, responsible actor, timestamps & before/after values.',
    },
    approvals: {
      title: 'Institutional Approval & Review History',
      subtitle: 'Immutable log of approval requests, approvals, rejections, returned records, reviewer identities & status transitions.',
    },
  };

  const activityCols: TableColumn<Record<string, unknown>>[] = [
    { key: 'ts', header: 'Timestamp', accessor: (r) => String(r.createdAt || r.timestamp || '').slice(0, 19).replace('T', ' ') },
    { key: 'actor', header: 'Actor', accessor: (r) => String(r.actorName || 'System') },
    { key: 'action', header: 'Action', accessor: (r) => String(r.action || '') },
    { key: 'resource', header: 'Record', accessor: (r) => `${r.resourceType || r.entityType || ''} (${r.resourceId || r.entityId || '—'})` },
    { key: 'summary', header: 'Details', accessor: (r) => String(r.summary || '') },
    {
      key: 'inspect',
      header: 'Inspect',
      sortable: false,
      accessor: (r) => String(r.id || ''),
      render: (r) => (
        <button type="button" onClick={() => setSelectedRow(r)} className="rounded-lg bg-slate-100 p-1.5 text-[#12324D]">
          <Eye className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  const modificationCols: TableColumn<Record<string, unknown>>[] = [
    { key: 'ts', header: 'Timestamp', accessor: (r) => String(r.createdAt || r.timestamp || '').slice(0, 19).replace('T', ' ') },
    { key: 'type', header: 'Record Type', accessor: (r) => String(r.resourceType || r.entityType || '') },
    { key: 'ref', header: 'Record Reference', accessor: (r) => String(r.resourceId || r.entityId || '—') },
    { key: 'actor', header: 'Responsible User', accessor: (r) => String(r.actorName || '') },
    { key: 'action', header: 'Modification', accessor: (r) => String(r.action || '') },
    {
      key: 'diff',
      header: 'Captured Values',
      accessor: (r) => String(r.summary || ''),
      render: (r) => (
        <div className="max-w-xs text-[11px]">
          <p className="font-medium text-[#12324D]">{String(r.summary || '')}</p>
          {Boolean(r.modificationReason) && (
            <p className="text-[#64748B]">Reason: {String(r.modificationReason)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'inspect',
      header: 'Inspect',
      sortable: false,
      accessor: (r) => String(r.id || ''),
      render: (r) => (
        <button type="button" onClick={() => setSelectedRow(r)} className="rounded-lg bg-slate-100 p-1.5 text-[#12324D]">
          <Eye className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  const approvalCols: TableColumn<Record<string, unknown>>[] = [
    { key: 'ts', header: 'Decision Date', accessor: (r) => String(r.timestamp || '').slice(0, 19).replace('T', ' ') },
    { key: 'type', header: 'Record Type', accessor: (r) => String(r.recordType || '') },
    { key: 'ref', header: 'Record Ref', accessor: (r) => String(r.recordId || '—') },
    { key: 'reviewer', header: 'Reviewer', accessor: (r) => String(r.reviewerName || '') },
    {
      key: 'decision',
      header: 'Decision / Transition',
      accessor: (r) => String(r.decision || ''),
      render: (r) => <StatusBadge status={String(r.decision || 'info').toLowerCase()} />,
    },
    { key: 'comments', header: 'Comments', accessor: (r) => String(r.comments || '') },
  ];

  const cols =
    mode === 'approvals' ? approvalCols : mode === 'modifications' ? modificationCols : activityCols;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{titles[mode].title}</h2>
          <p className="text-xs text-[#64748B]">{titles[mode].subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#12324D]">
            <Lock className="h-3.5 w-3.5 text-[#1166A5]" /> Read-Only Protected Log
          </span>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Search Trail</label>
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs" placeholder="Actor, action, record ID..." />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">From Date</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs" />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">To Date</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs" />
        </div>
      </div>

      <DataTable
        data={rows}
        columns={cols}
        rowKey={(r) => String(r.id || Math.random())}
        exportFilename={`hu-audit-trail-${mode}`}
      />

      <Modal open={Boolean(selectedRow)} onClose={() => setSelectedRow(null)} title="Protected Audit Log Entry" size="md">
        {selectedRow && (
          <div className="space-y-3 text-xs">
            <pre className="max-h-96 overflow-auto rounded-xl bg-slate-50 p-3 text-[11px] text-[#12324D]">
              {JSON.stringify(selectedRow, null, 2)}
            </pre>
            <p className="text-[11px] text-[#64748B]">
              System audit logs are protected by backend governance and cannot be altered or deleted.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};
