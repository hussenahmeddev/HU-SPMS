import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Building2, Eye, FileText, Gauge, Users } from 'lucide-react';
import { ChartCard, ComparisonBarChart, TrendLineChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { PerformanceReport } from '@/types/domain';
import {
  computeDeptMetrics,
  findActiveReportingCycle,
  formatDate,
  InfoNote,
  isDeptReportOverdue,
  MetricTile,
  ProgressBar,
  reportMatchesCycle,
  ScopeEmpty,
  useDeanScope,
} from './DeanShared';

type DeptMode = 'all' | 'details' | 'performance' | 'reporting';

export const DeanDepartmentsWorkspace: React.FC<{ mode?: DeptMode }> = ({ mode = 'all' }) => {
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();
  const [selectedId, setSelectedId] = useState<string>('');
  const [detailUnitId, setDetailUnitId] = useState<string | null>(null);

  const activeCycle = store ? findActiveReportingCycle(store) : null;

  const rows = useMemo(() => {
    if (!store || !scope) return [];
    return scope.reportingUnits.map((unit) => {
      const metrics = computeDeptMetrics(unit, store);
      const cycleReports = activeCycle
        ? metrics.reports.filter((r) => reportMatchesCycle(r, activeCycle.name))
        : [];
      const submittedForCycle = cycleReports.filter((r) =>
        ['submitted', 'under_review', 'approved'].includes(r.status)
      );
      const pendingForCycle = cycleReports.filter((r) =>
        ['submitted', 'under_review'].includes(r.status)
      );
      const overdueSubmission = isDeptReportOverdue(metrics.reports, activeCycle?.name);
      const expected = 1;
      const compliance = activeCycle
        ? Math.min(100, Math.round((submittedForCycle.length / expected) * 100))
        : 0;
      const pendingEvidence = scope.evidence.filter(
        (doc) => doc.orgUnitId === unit.id && doc.verificationStatus === 'pending'
      ).length;
      const staff = scope.staff.filter((account) => account.orgUnitId === unit.id);
      return {
        unit,
        metrics,
        staffCount: unit.staffCount || staff.length,
        staff,
        kpiAvg: metrics.kpiAvg,
        planCompletion: metrics.planAvg,
        performance: metrics.perf,
        reportsTotal: metrics.reports.length,
        reportsSubmitted: metrics.reports.filter((r) => r.status !== 'draft').length,
        pendingReviews: metrics.pendingReviews,
        returned: metrics.returnedReports,
        approved: metrics.approvedReports,
        overdueActivities: metrics.overdueActivities,
        overdueSubmission,
        compliance,
        pendingEvidence,
        cycleReports,
      };
    });
  }, [activeCycle, scope, store]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load department management data." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const effectiveSelectedId = selectedId || rows[0]?.unit.id || '';
  const selected = rows.find((row) => row.unit.id === effectiveSelectedId) || rows[0] || null;
  const detailRow = detailUnitId ? rows.find((row) => row.unit.id === detailUnitId) || null : null;

  const overdueRows = rows.filter((row) => row.overdueSubmission);
  const avgPerformance = rows.length
    ? Number((rows.reduce((sum, row) => sum + row.performance, 0) / rows.length).toFixed(1))
    : 0;
  const avgCompliance = rows.length
    ? Number((rows.reduce((sum, row) => sum + row.compliance, 0) / rows.length).toFixed(1))
    : 0;

  const columns: TableColumn<(typeof rows)[number]>[] = [
    {
      key: 'unit',
      header: 'Department',
      accessor: (row) => `${row.unit.code} ${row.unit.name} ${row.unit.headName || ''}`,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.unit.name}</p>
          <p className="text-[11px] text-[#64748B]">{row.unit.code} · Head: {row.unit.headName || 'Not assigned'}</p>
        </div>
      ),
    },
    { key: 'staff', header: 'Staff', accessor: (row) => row.staffCount, align: 'right' },
    {
      key: 'kpi',
      header: 'KPI Achievement',
      accessor: (row) => row.kpiAvg,
      render: (row) => <ProgressBar value={row.kpiAvg} />,
    },
    {
      key: 'plan',
      header: 'Action Plan Implementation',
      accessor: (row) => row.planCompletion,
      render: (row) => (
        <div>
          <ProgressBar value={row.planCompletion} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">{row.metrics.plans.length} plan(s)</p>
        </div>
      ),
    },
    {
      key: 'reporting',
      header: 'Reporting Status',
      accessor: (row) => row.reportsSubmitted,
      render: (row) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{row.reportsSubmitted} submitted · {row.approved} approved</p>
          <p className="text-[#64748B]">{row.pendingReviews} pending · {row.returned} returned</p>
        </div>
      ),
    },
    {
      key: 'compliance',
      header: 'Compliance',
      accessor: (row) => row.compliance,
      render: (row) => (
        <div className="text-[11px]">
          <p className={`font-bold ${row.overdueSubmission ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>
            {row.overdueSubmission ? 'Overdue Submission' : `${row.compliance}% Compliant`}
          </p>
          <p className="text-[#64748B]">{activeCycle ? activeCycle.name : 'No open cycle'}</p>
        </div>
      ),
    },
    {
      key: 'performance',
      header: 'Performance',
      accessor: (row) => row.performance,
      align: 'right',
      render: (row) => <span className="font-bold text-[#1166A5]">{row.performance.toFixed(1)}%</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (row) => row.unit.id,
      render: (row) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => { setSelectedId(row.unit.id); setDetailUnitId(row.unit.id); }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> Details
          </button>
          <button
            type="button"
            onClick={() => navigate('/dean/reports/submissions')}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <FileText className="h-3 w-3" /> Reports
          </button>
        </div>
      ),
    },
  ];

  const filters: TableFilterConfig<(typeof rows)[number]>[] = [
    {
      key: 'status',
      label: 'Unit Status',
      options: Array.from(new Set(rows.map((row) => row.unit.status))).map((value) => ({ value, label: value })),
      predicate: (row, value) => row.unit.status === value,
    },
    {
      key: 'compliance',
      label: 'Reporting Compliance',
      options: [
        { value: 'overdue', label: 'Overdue Submission' },
        { value: 'compliant', label: 'Submitted for Active Cycle' },
      ],
      predicate: (row, value) => (value === 'overdue' ? row.overdueSubmission : !row.overdueSubmission),
    },
  ];

  const chartData = rows.map((row) => ({
    name: row.unit.code.replace('DEP-', ''),
    actual: row.performance,
    target: 85,
    kpi: row.kpiAvg,
    plan: row.planCompletion,
  }));

  const historySeries = selected
    ? Array.from(new Set(selected.metrics.reports.map((r) => r.reportingPeriod)))
        .sort()
        .map((period) => {
          const periodReports = selected.metrics.reports.filter((r) => r.reportingPeriod === period);
          return {
            period: period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
            achievement: Number(
              (
                periodReports.reduce((sum, r) => sum + Number(r.achievementPercent || 0), 0) /
                Math.max(periodReports.length, 1)
              ).toFixed(1)
            ),
          };
        })
    : [];

  const renderDetailPanel = (unitId: string) => {
    const row = rows.find((item) => item.unit.id === unitId);
    if (!row) return null;
    const unitObjectives = scope.objectives.filter((o) => o.assignedUnitId === row.unit.id);
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-[#1166A5]">{row.unit.code}</p>
              <h3 className="text-lg font-bold text-[#12324D]">{row.unit.name}</h3>
              <p className="text-xs text-[#64748B]">
                Head: {row.unit.headName || 'Not assigned'} · {row.staffCount} staff · Parent: {scope.root?.name || '—'}
              </p>
            </div>
            <StatusBadge status={row.unit.status} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricTile label="Performance" value={`${row.performance.toFixed(1)}%`} tone="blue" />
            <MetricTile label="KPI Achievement" value={`${row.kpiAvg.toFixed(1)}%`} tone="emerald" />
            <MetricTile label="Plan Implementation" value={`${row.planCompletion.toFixed(1)}%`} tone="amber" />
            <MetricTile label="Overdue Activities" value={row.overdueActivities} tone={row.overdueActivities ? 'rose' : 'purple'} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h4 className="text-sm font-bold text-[#12324D]">Reporting Compliance & History</h4>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Active cycle: {activeCycle ? `${activeCycle.name} (deadline ${formatDate(activeCycle.submissionDeadline)})` : 'None'}
            </p>
            <div className="mt-3 space-y-2 text-[11px]">
              <div className="flex justify-between"><span className="text-[#64748B]">Reports total / submitted</span><span className="font-semibold">{row.reportsTotal} / {row.reportsSubmitted}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">Pending review / returned / approved</span><span className="font-semibold">{row.pendingReviews} / {row.returned} / {row.approved}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">Submission status</span><span className={`font-semibold ${row.overdueSubmission ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{row.overdueSubmission ? 'Overdue for active cycle' : 'Compliant'}</span></div>
              <div className="flex justify-between"><span className="text-[#64748B]">Pending evidence verification</span><span className="font-semibold">{row.pendingEvidence}</span></div>
            </div>
            {row.metrics.reports.length > 0 && (
              <div className="mt-3 max-h-48 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead><tr className="text-[#64748B]"><th className="py-1">Period</th><th className="py-1">Report</th><th className="py-1 text-right">Achievement</th><th className="py-1 text-right">Status</th></tr></thead>
                  <tbody>
                    {row.metrics.reports.map((report) => (
                      <tr key={report.id} className="border-t border-slate-100">
                        <td className="py-1.5">{report.reportingPeriod}</td>
                        <td className="py-1.5">{report.title}</td>
                        <td className="py-1.5 text-right font-semibold text-[#1166A5]">{report.achievementPercent}%</td>
                        <td className="py-1.5 text-right"><StatusBadge status={report.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h4 className="text-sm font-bold text-[#12324D]">Department Composition</h4>
            <div className="mt-3 space-y-2 text-[11px]">
              <p><span className="text-[#64748B]">KPIs assigned: </span><strong>{row.metrics.kpis.length}</strong> ({row.metrics.kpis.map((k) => k.code).join(', ') || 'none'})</p>
              <p><span className="text-[#64748B]">Action plans: </span><strong>{row.metrics.plans.length}</strong> ({row.metrics.activePlans} active, {row.metrics.overduePlans} overdue)</p>
              <p><span className="text-[#64748B]">Activities: </span><strong>{row.metrics.activities.length}</strong> ({row.overdueActivities} overdue)</p>
            </div>
            <h5 className="mt-4 text-xs font-bold text-[#12324D]">Strategic Objectives ({unitObjectives.length})</h5>
            <ul className="mt-2 space-y-1.5 text-[11px]">
              {unitObjectives.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2">
                  <span className="text-[#12324D]">{o.code} · {o.title}</span>
                  <span className="font-semibold text-[#1166A5]">{o.achievementPercent}%</span>
                </li>
              ))}
              {unitObjectives.length === 0 && <li className="text-[#64748B]">No objectives directly assigned.</li>}
            </ul>
            <h5 className="mt-4 text-xs font-bold text-[#12324D]">Assigned Staff ({row.staff.length})</h5>
            <ul className="mt-2 space-y-1.5 text-[11px]">
              {row.staff.slice(0, 6).map((account) => (
                <li key={account.id} className="flex items-center justify-between gap-2">
                  <span className="text-[#12324D]">{account.fullName}{account.title ? ` · ${account.title}` : ''}</span>
                  <span className="text-[#64748B]">{account.role.replace(/_/g, ' ')}</span>
                </li>
              ))}
              {row.staff.length === 0 && <li className="text-[#64748B]">No staff records in scope for this department.</li>}
            </ul>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h4 className="text-sm font-bold text-[#12324D]">Performance History</h4>
          <div className="mt-3">
            {historySeries.length > 0 ? (
              <TrendLineChart
                data={historySeries}
                xKey="period"
                lines={[{ key: 'achievement', name: 'Report Achievement (%)', color: '#1166A5' }]}
                height={220}
              />
            ) : (
              <p className="text-[11px] text-[#64748B]">No submitted reports yet to build a performance history.</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => navigate('/dean/kpis')} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"><Gauge className="h-3.5 w-3.5" /> KPI Monitoring</button>
          <button type="button" onClick={() => navigate('/dean/action-plans')} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"><Building2 className="h-3.5 w-3.5" /> Action Plans</button>
          <button type="button" onClick={() => navigate('/dean/reports/submissions')} className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white"><FileText className="h-3.5 w-3.5" /> Department Reporting</button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          {mode === 'all' && 'Department Management — All Departments'}
          {mode === 'details' && 'Department Management — Department Details'}
          {mode === 'performance' && 'Department Management — Department Performance'}
          {mode === 'reporting' && 'Department Management — Department Reporting & Compliance'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Departments under {scope.root?.name || 'your unit'}: performance, KPI achievement, action plan implementation,
          reporting compliance and overdue submissions.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Departments in Scope" value={rows.length} tone="blue" />
        <MetricTile label="Average Performance" value={`${avgPerformance}%`} tone="emerald" />
        <MetricTile label="Reporting Compliance" value={`${avgCompliance}%`} hint={activeCycle ? activeCycle.name : 'No open cycle'} tone="purple" />
        <MetricTile label="Overdue Submissions" value={overdueRows.length} hint="Departments without a valid cycle submission" tone={overdueRows.length ? 'rose' : 'emerald'} />
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No departments found" description="No subordinate departments are registered under your organizational unit." />
      ) : mode === 'all' ? (
        <DataTable
          data={rows}
          columns={columns}
          rowKey={(row) => row.unit.id}
          filters={filters}
          searchPlaceholder="Search departments by name, code or head..."
          exportFilename="dean-departments"
          onRowClick={(row) => { setSelectedId(row.unit.id); setDetailUnitId(row.unit.id); }}
        />
      ) : mode === 'details' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-card">
              <p className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Select a department</p>
              <div className="space-y-1.5">
                {rows.map((row) => (
                  <button
                    key={row.unit.id}
                    type="button"
                    onClick={() => setSelectedId(row.unit.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${selected?.unit.id === row.unit.id ? 'bg-sky-50 font-semibold text-[#1166A5]' : 'text-[#12324D] hover:bg-slate-50'}`}
                  >
                    <span>{row.unit.name}</span>
                    <span className="text-[11px]">{row.performance.toFixed(0)}%</span>
                  </button>
                ))}
              </div>
            </div>
            {overdueRows.length > 0 && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#DC4652]"><AlertTriangle className="h-3.5 w-3.5" /> Overdue Submissions</p>
                <ul className="mt-2 space-y-1.5 text-[11px] text-[#12324D]">
                  {overdueRows.map((row) => (
                    <li key={row.unit.id} className="flex items-center justify-between gap-2">
                      <span>{row.unit.name}</span>
                      <button type="button" onClick={() => setSelectedId(row.unit.id)} className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#DC4652]">Inspect</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="lg:col-span-8">{selected ? renderDetailPanel(selected.unit.id) : null}</div>
        </div>
      ) : mode === 'performance' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard title="Department Performance Comparison" subtitle="Overall performance score against the 85% institutional benchmark" unit="%">
                <ComparisonBarChart
                  data={chartData}
                  xKey="name"
                  bars={[
                    { key: 'actual', name: 'Performance (%)', color: '#1166A5' },
                    { key: 'kpi', name: 'KPI Achievement (%)', color: '#16A36A' },
                    { key: 'target', name: 'Institutional Target (%)', color: '#E99A21' },
                  ]}
                />
              </ChartCard>
            </div>
            <div className="lg:col-span-5">
              <ChartCard title="Action Plan Implementation" subtitle="Plan completion by department" unit="%">
                <ComparisonBarChart
                  data={chartData}
                  xKey="name"
                  bars={[
                    { key: 'plan', name: 'Plan Completion (%)', color: '#7C3AED' },
                    { key: 'target', name: 'Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
            </div>
          </div>
          <DataTable
            data={[...rows].sort((a, b) => b.performance - a.performance)}
            columns={[
              columns[0],
              { ...columns[1], header: 'Rank', accessor: (row) => rows.findIndex((r) => r.unit.id === row.unit.id) + 1, render: (row) => <span className="font-bold text-[#12324D]">{[...rows].sort((a, b) => b.performance - a.performance).findIndex((r) => r.unit.id === row.unit.id) + 1}</span> },
              columns[2],
              columns[3],
              columns[5],
              columns[6],
              columns[7],
            ]}
            rowKey={(row) => `${row.unit.id}-perf`}
            filters={filters}
            searchPlaceholder="Search department performance..."
            exportFilename="dean-department-performance"
            onRowClick={(row) => { setSelectedId(row.unit.id); setDetailUnitId(row.unit.id); }}
          />
          {rows.some((row) => row.performance < 80) && (
            <InfoNote tone="warning">
              Underperforming departments (below 80%): {rows.filter((row) => row.performance < 80).map((row) => `${row.unit.name} (${row.performance.toFixed(1)}%)`).join(', ')}.
              Use the department details view to identify KPI, plan and reporting gaps.
            </InfoNote>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <InfoNote>
            Compliance tracks whether each department has submitted a report for the active reporting cycle
            {activeCycle ? ` (${activeCycle.name}, deadline ${formatDate(activeCycle.submissionDeadline)})` : ''}.
            Departments with only drafts or no submission for an open cycle are flagged as overdue.
          </InfoNote>
          <DataTable
            data={[...rows].sort((a, b) => Number(b.overdueSubmission) - Number(a.overdueSubmission))}
            columns={[columns[0], columns[1], columns[4], { ...columns[2], header: 'KPI Achievement' }, columns[5], columns[7]]}
            rowKey={(row) => `${row.unit.id}-reporting`}
            filters={filters}
            searchPlaceholder="Search department reporting..."
            exportFilename="dean-department-reporting"
            onRowClick={(row) => { setSelectedId(row.unit.id); setDetailUnitId(row.unit.id); }}
          />
        </div>
      )}

      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailUnitId(null)}
        title={detailRow ? `${detailRow.unit.name} (${detailRow.unit.code})` : ''}
        subtitle="Department details, performance and reporting compliance"
        size="xl"
      >
        {detailRow && (
          <div className="max-h-[70vh] overflow-y-auto pr-1">
            {renderDetailPanel(detailRow.unit.id)}
          </div>
        )}
      </Modal>
    </div>
  );
};
