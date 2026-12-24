import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ClipboardCheck, Eye, FileText, Gauge, Pencil, Target, Users } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { OrgUnit, UserAccount } from '@/types/domain';
import {
  average,
  computeDeptMetrics,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  useDeanScope,
} from './DeanShared';

type UnitMode = 'profile' | 'structure' | 'departments' | 'staff';

export const DeanUnitWorkspace: React.FC<{ mode?: UnitMode }> = ({ mode = 'profile' }) => {
  const { user, canUpdate } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [headName, setHeadName] = useState('');
  const [staffCount, setStaffCount] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [detailUnit, setDetailUnit] = useState<OrgUnit | null>(null);

  const deptRows = useMemo(() => {
    if (!store || !scope) return [];
    return scope.reportingUnits.map((unit) => {
      const metrics = computeDeptMetrics(unit, store);
      return {
        unit,
        headName: unit.headName || 'Not assigned',
        staffCount: unit.staffCount || scope.staff.filter((s) => s.orgUnitId === unit.id).length,
        kpiAvg: metrics.kpiAvg,
        planCompletion: metrics.planAvg,
        performance: metrics.perf,
        reportsSubmitted: metrics.reports.filter((r) => r.status !== 'draft').length,
        pendingReviews: metrics.pendingReviews,
        returned: metrics.returnedReports,
        overdueActivities: metrics.overdueActivities,
        activePlans: metrics.activePlans,
        metrics,
      };
    });
  }, [scope, store]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load your organizational unit." onRetry={() => refetch()} />;
  if (!scope || !scope.root) {
    return <ScopeEmpty message="Your account is not yet assigned to an organizational unit. Contact the system administrator." />;
  }

  const root = scope.root;
  const rootMetrics = computeDeptMetrics(root, store);
  const unitStaff = scope.staff;

  const openEdit = () => {
    setName(root.name || '');
    setHeadName(root.headName || '');
    setStaffCount(String(root.staffCount || unitStaff.length || 0));
    setFormError('');
    setEditOpen(true);
  };

  const savePermitted = async () => {
    if (saving) return;
    if (name.trim().length < 3) {
      setFormError('Unit name must be at least 3 characters.');
      return;
    }
    const count = Number(staffCount);
    if (!Number.isFinite(count) || count < 0) {
      setFormError('Staff count must be a non-negative number.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await spmsService.updateOrgUnit(root.id, {
        name: name.trim(),
        headName: headName.trim(),
        staffCount: Math.round(count),
      });
      notify({
        type: 'success',
        title: 'Unit Profile Updated',
        message: `${name.trim()} details were saved. Structural fields remain centrally controlled.`,
      });
      setEditOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update the unit profile.';
      setFormError(message);
      notify({ type: 'error', title: 'Update Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const deptColumns: TableColumn<(typeof deptRows)[number]>[] = [
    {
      key: 'unit',
      header: 'Department',
      accessor: (row) => `${row.unit.code} ${row.unit.name} ${row.unit.headName || ''}`,
      render: (row) => (
        <div>
          <p className="font-bold text-[#12324D]">{row.unit.name}</p>
          <p className="text-[11px] text-[#64748B]">
            {row.unit.code} · Head: {row.headName}
          </p>
        </div>
      ),
    },
    {
      key: 'staff',
      header: 'Staff',
      accessor: (row) => row.staffCount,
      align: 'right',
    },
    {
      key: 'kpi',
      header: 'KPI Achievement',
      accessor: (row) => row.kpiAvg,
      render: (row) => (
        <div className="min-w-[120px]">
          <ProgressBar value={row.kpiAvg} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">{row.metrics.kpis.length} KPI(s)</p>
        </div>
      ),
    },
    {
      key: 'plans',
      header: 'Action Plan Completion',
      accessor: (row) => row.planCompletion,
      render: (row) => (
        <div className="min-w-[120px]">
          <ProgressBar value={row.planCompletion} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">
            {row.metrics.plans.length} plan(s) · {row.overdueActivities} overdue activities
          </p>
        </div>
      ),
    },
    {
      key: 'reports',
      header: 'Reporting',
      accessor: (row) => row.reportsSubmitted,
      render: (row) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{row.reportsSubmitted} submitted</p>
          <p className="text-[#64748B]">
            {row.pendingReviews} pending · {row.returned} returned
          </p>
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
      key: 'status',
      header: 'Status',
      accessor: (row) => row.unit.status,
      render: (row) => <StatusBadge status={row.unit.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (row) => row.unit.id,
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDetailUnit(row.unit);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          <Eye className="h-3 w-3" /> Details
        </button>
      ),
    },
  ];

  const deptFilters: TableFilterConfig<(typeof deptRows)[number]>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(deptRows.map((row) => row.unit.status))).map((value) => ({
        value,
        label: value.replace(/\b\w/g, (c) => c.toUpperCase()),
      })),
      predicate: (row, value) => row.unit.status === value,
    },
  ];

  const staffColumns: TableColumn<UserAccount>[] = [
    {
      key: 'fullName',
      header: 'Staff Member',
      accessor: (account) => `${account.fullName} ${account.email} ${account.title}`,
      render: (account) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[11px] font-bold text-[#1166A5]">
            {account.avatarInitials || account.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="font-bold text-[#12324D]">{account.fullName}</p>
            <p className="text-[11px] text-[#64748B]">{account.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'title', header: 'Title / Position', accessor: (account) => account.title || '—' },
    {
      key: 'role',
      header: 'Role',
      accessor: (account) => account.role,
      render: (account) => <StatusBadge status={account.role.toLowerCase()} />,
    },
    {
      key: 'unit',
      header: 'Organizational Unit',
      accessor: (account) => account.orgUnitName || '—',
    },
    { key: 'employeeId', header: 'Employee ID', accessor: (account) => account.employeeOrStudentId || '—' },
    {
      key: 'status',
      header: 'Account Status',
      accessor: (account) => account.status,
      render: (account) => <StatusBadge status={account.status} />,
    },
    { key: 'lastLogin', header: 'Last Login', accessor: (account) => formatDate(account.lastLoginAt) },
  ];

  const staffFilters: TableFilterConfig<UserAccount>[] = [
    {
      key: 'unit',
      label: 'Organizational Unit',
      options: scope.units.map((unit) => ({ value: unit.id, label: unit.name })),
      predicate: (account, value) => account.orgUnitId === value,
    },
    {
      key: 'role',
      label: 'Role',
      options: Array.from(new Set(unitStaff.map((account) => account.role))).map((role) => ({
        value: role,
        label: role.replace(/_/g, ' '),
      })),
      predicate: (account, value) => account.role === value,
    },
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(unitStaff.map((account) => account.status))).map((status) => ({
        value: status,
        label: status,
      })),
      predicate: (account, value) => account.status === value,
    },
  ];

  const detailMetrics = detailUnit ? computeDeptMetrics(detailUnit, store) : null;
  const detailStaff = detailUnit ? unitStaff.filter((account) => account.orgUnitId === detailUnit.id) : [];
  const detailObjectives = detailUnit
    ? scope.objectives.filter((objective) => objective.assignedUnitId === detailUnit.id)
    : [];
  const avgUnitKpi = average(rootMetrics.kpis.map((kpi) => kpi.achievementPercent));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'profile' && 'My Organizational Unit — Profile'}
            {mode === 'structure' && 'My Organizational Unit — Structure'}
            {mode === 'departments' && 'My Organizational Unit — Departments'}
            {mode === 'staff' && 'My Organizational Unit — Assigned Staff'}
          </h2>
          <p className="text-xs text-[#64748B]">
            {root.name} ({root.code}) · Scope enforced to your college/directorate and its authorised subordinate units.
          </p>
        </div>
        {mode === 'profile' && canUpdate('org_units') && (
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Pencil className="h-3.5 w-3.5" /> Edit Permitted Details
          </button>
        )}
      </div>

      {mode === 'profile' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Departments / Sub-units" value={scope.reportingUnits.length} tone="blue" />
            <MetricTile label="Assigned Staff" value={unitStaff.length} tone="purple" />
            <MetricTile label="Assigned KPIs" value={rootMetrics.kpis.length} hint={`${avgUnitKpi.toFixed(1)}% average achievement`} tone="emerald" />
            <MetricTile label="Assigned Objectives" value={scope.objectives.length} tone="amber" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-2">
              <h3 className="text-sm font-bold text-[#12324D]">Unit Profile</h3>
              <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
                <div><dt className="text-[#64748B]">Unit Name</dt><dd className="font-semibold text-[#12324D]">{root.name}</dd></div>
                <div><dt className="text-[#64748B]">Unit Code</dt><dd className="font-semibold text-[#12324D]">{root.code}</dd></div>
                <div><dt className="text-[#64748B]">Unit Type</dt><dd className="font-semibold capitalize text-[#12324D]">{root.type}</dd></div>
                <div><dt className="text-[#64748B]">Parent Unit</dt><dd className="font-semibold text-[#12324D]">{store.orgUnits.find((u) => u.id === root.parentId)?.name || 'Haramaya University (Top Level)'}</dd></div>
                <div><dt className="text-[#64748B]">Head of Unit</dt><dd className="font-semibold text-[#12324D]">{root.headName || 'Not assigned'}</dd></div>
                <div><dt className="text-[#64748B]">Staff Establishment</dt><dd className="font-semibold text-[#12324D]">{root.staffCount} staff</dd></div>
                <div><dt className="text-[#64748B]">Operational Status</dt><dd><StatusBadge status={root.status} /></dd></div>
                <div><dt className="text-[#64748B]">Active Action Plans</dt><dd className="font-semibold text-[#12324D]">{rootMetrics.activePlans} active / {rootMetrics.plans.length} total</dd></div>
              </dl>
              <InfoNote>
                Centrally approved strategic objectives and structural unit attributes (code, type, parent unit and
                activation status) cannot be modified here. Deans may maintain descriptive details and record
                authorised objective progress updates.
              </InfoNote>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h3 className="text-sm font-bold text-[#12324D]">Unit Performance Snapshot</h3>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Overall Performance Score</span>
                    <span className="font-bold text-[#1166A5]">{rootMetrics.perf.toFixed(1)}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">KPI Achievement</span>
                    <span className="font-bold text-[#12324D]">{avgUnitKpi.toFixed(1)}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Action Plan Completion</span>
                    <span className="font-bold text-[#12324D]">{rootMetrics.planAvg.toFixed(1)}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Reports Approved</span>
                    <span className="font-bold text-[#16A36A]">{rootMetrics.approvedReports}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Pending Reviews</span>
                    <span className="font-bold text-[#E99A21]">{rootMetrics.pendingReviews}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Overdue Activities</span>
                    <span className="font-bold text-[#DC4652]">{rootMetrics.overdueActivities}</span>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h3 className="text-sm font-bold text-[#12324D]">Quick Navigation</h3>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-semibold">
                  <button type="button" onClick={() => navigate('/dean/unit/structure')} className="rounded-xl border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><Building2 className="mb-1 h-3.5 w-3.5 text-[#1166A5]" />Unit Structure</button>
                  <button type="button" onClick={() => navigate('/dean/unit/staff')} className="rounded-xl border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><Users className="mb-1 h-3.5 w-3.5 text-[#1166A5]" />Assigned Staff</button>
                  <button type="button" onClick={() => navigate('/dean/objectives')} className="rounded-xl border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><Target className="mb-1 h-3.5 w-3.5 text-[#1166A5]" />Objectives</button>
                  <button type="button" onClick={() => navigate('/dean/analytics')} className="rounded-xl border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"><Gauge className="mb-1 h-3.5 w-3.5 text-[#1166A5]" />Analytics</button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {mode === 'structure' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">College / Directorate</p>
                <h3 className="text-lg font-bold text-[#12324D]">{root.name}</h3>
                <p className="text-xs text-[#64748B]">Head: {root.headName || 'Not assigned'} · {scope.reportingUnits.length} subordinate unit(s) · {unitStaff.length} staff in scope</p>
              </div>
              <StatusBadge status={root.status} />
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-2 rounded-full bg-[#1166A5]" style={{ width: `${Math.min(100, rootMetrics.perf)}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">Performance score: {rootMetrics.perf.toFixed(1)}%</p>
          </div>

          {scope.reportingUnits.length === 0 ? (
            <ScopeEmpty message="No subordinate departments or offices are registered under this organizational unit." />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {deptRows.map((row) => (
                <div key={row.unit.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-[#1166A5]">{row.unit.code}</p>
                      <h4 className="text-sm font-bold text-[#12324D]">{row.unit.name}</h4>
                      <p className="text-[11px] text-[#64748B]">Head: {row.headName}</p>
                    </div>
                    <StatusBadge status={row.unit.status} />
                  </div>
                  <div className="mt-3 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Staff</span>
                      <span className="font-semibold text-[#12324D]">{row.staffCount}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">KPI Achievement</span>
                      <span className="font-semibold text-[#12324D]">{row.kpiAvg.toFixed(1)}%</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Action Plan Completion</span>
                      <span className="font-semibold text-[#12324D]">{row.planCompletion.toFixed(1)}%</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Reports Pending / Returned</span>
                      <span className="font-semibold text-[#12324D]">{row.pendingReviews} / {row.returned}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Overdue Activities</span>
                      <span className={`font-semibold ${row.overdueActivities ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{row.overdueActivities}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex-1"><ProgressBar value={row.performance} /></div>
                    <button
                      type="button"
                      onClick={() => setDetailUnit(row.unit)}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <InfoNote>
            Organizational structure is centrally maintained by the System Administrator. Deans and Directorate Heads
            have visibility over their assigned unit hierarchy and may update permitted descriptive details only.
          </InfoNote>
        </div>
      )}

      {mode === 'departments' && (
        <DataTable
          data={deptRows}
          columns={deptColumns}
          rowKey={(row) => row.unit.id}
          filters={deptFilters}
          searchPlaceholder="Search departments by name, code or head..."
          exportFilename="dean-unit-departments"
          onRowClick={(row) => setDetailUnit(row.unit)}
          emptyTitle="No departments in your scope"
          emptyDescription="Subordinate departments assigned to your organizational unit will appear here."
        />
      )}

      {mode === 'staff' && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile label="Total Staff in Scope" value={unitStaff.length} tone="blue" />
            <MetricTile label="Active Accounts" value={unitStaff.filter((s) => s.status === 'active').length} tone="emerald" />
            <MetricTile label="Departments with Staff" value={new Set(unitStaff.map((s) => s.orgUnitId)).size} tone="purple" />
            <MetricTile label="Department Heads / Focal Persons" value={unitStaff.filter((s) => s.role === 'DEPARTMENT_HEAD').length} tone="amber" />
          </div>
          <DataTable
            data={unitStaff}
            columns={staffColumns}
            rowKey={(account) => account.id}
            filters={staffFilters}
            searchPlaceholder="Search assigned staff by name, email, title or role..."
            exportFilename="dean-unit-staff"
            emptyTitle="No staff records in your scope"
            emptyDescription="Staff assigned to your college or subordinate units will appear here."
          />
        </>
      )}

      {/* Permitted Profile Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => {
          if (!saving) setEditOpen(false);
        }}
        title="Edit Permitted Unit Details"
        subtitle={`${root.code} · ${root.name}`}
        size="md"
      >
        <div className="space-y-4">
          <InfoNote>
            Only descriptive fields may be updated. Code, unit type, parent unit and activation status require
            central System Administrator authority.
          </InfoNote>
          <div>
            <label htmlFor="dean-unit-name" className="mb-1 block text-xs font-semibold">Unit Name *</label>
            <input
              id="dean-unit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor="dean-unit-head" className="mb-1 block text-xs font-semibold">Head of Unit</label>
            <input
              id="dean-unit-head"
              value={headName}
              onChange={(e) => setHeadName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              placeholder="e.g. Dr. Chaltu Regassa"
            />
          </div>
          <div>
            <label htmlFor="dean-unit-staff" className="mb-1 block text-xs font-semibold">Staff Establishment</label>
            <input
              id="dean-unit-staff"
              type="number"
              min={0}
              value={staffCount}
              onChange={(e) => setStaffCount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          {formError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={savePermitted}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Department Detail Modal */}
      <Modal
        open={Boolean(detailUnit)}
        onClose={() => setDetailUnit(null)}
        title={detailUnit ? `${detailUnit.name} (${detailUnit.code})` : ''}
        subtitle={detailUnit ? `Head: ${detailUnit.headName || 'Not assigned'} · ${detailUnit.type}` : undefined}
        size="lg"
      >
        {detailUnit && detailMetrics && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile label="Performance" value={`${detailMetrics.perf.toFixed(1)}%`} tone="blue" />
              <MetricTile label="KPI Achievement" value={`${detailMetrics.kpiAvg.toFixed(1)}%`} tone="emerald" />
              <MetricTile label="Plan Completion" value={`${detailMetrics.planAvg.toFixed(1)}%`} tone="amber" />
              <MetricTile label="Overdue Activities" value={detailMetrics.overdueActivities} tone={detailMetrics.overdueActivities ? 'rose' : 'purple'} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Reporting</p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  {detailMetrics.reports.length} report(s) · {detailMetrics.pendingReviews} pending review ·{' '}
                  {detailMetrics.returnedReports} returned · {detailMetrics.approvedReports} approved
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Staff ({detailStaff.length})</p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  {detailStaff.slice(0, 4).map((s) => s.fullName).join(', ') || 'No staff records in scope.'}
                  {detailStaff.length > 4 ? ` +${detailStaff.length - 4} more` : ''}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Assigned Strategic Objectives ({detailObjectives.length})</p>
              {detailObjectives.length ? (
                <ul className="mt-2 space-y-1.5 text-[11px] text-[#64748B]">
                  {detailObjectives.map((objective) => (
                    <li key={objective.id} className="flex items-center justify-between gap-2">
                      <span><strong className="text-[#12324D]">{objective.code}</strong> {objective.title}</span>
                      <span className="font-semibold text-[#1166A5]">{objective.achievementPercent}%</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[11px] text-[#64748B]">No objectives assigned directly to this department.</p>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDetailUnit(null); navigate('/dean/departments/details'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <Building2 className="h-3.5 w-3.5" /> Department Management
              </button>
              <button
                type="button"
                onClick={() => { setDetailUnit(null); navigate('/dean/kpis'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <Gauge className="h-3.5 w-3.5" /> KPI Monitoring
              </button>
              <button
                type="button"
                onClick={() => { setDetailUnit(null); navigate('/dean/reports/submissions'); }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white"
              >
                <FileText className="h-3.5 w-3.5" /> Reports
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
