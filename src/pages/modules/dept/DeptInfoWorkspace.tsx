import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardList,
  FileText,
  FolderCheck,
  Gauge,
  Network,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { ACTOR_ROLES } from '@/constants/roles';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/auth/AuthContext';
import type { UserAccount } from '@/types/domain';
import {
  computeDeptMetrics,
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeptScope,
} from './DeptShared';

type InfoMode = 'profile' | 'structure' | 'staff' | 'responsibilities' | 'alignment';

const UNIT_TYPE_LABEL: Record<string, string> = {
  university: 'University',
  college: 'College',
  directorate: 'Directorate',
  department: 'Department',
  office: 'Office',
};

export const DeptInfoWorkspace: React.FC<{ mode?: InfoMode }> = ({ mode = 'profile' }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { store, scope, isLoading, error, refetch } = useDeptScope();
  const [detailStaff, setDetailStaff] = useState<UserAccount | null>(null);

  const metrics = useMemo(
    () => (store && scope ? computeDeptMetrics(store, scope.unitId) : null),
    [store, scope]
  );

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load department information." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not yet linked to a department. Contact the system administrator to assign your organizational unit." />
    );
  }
  if (!metrics) return <ScopeEmpty />;

  const unit = scope.root;
  const parent = unit.parentId ? store.orgUnits.find((u) => u.id === unit.parentId) || null : null;
  const strategicPlan = store.strategicPlans[0] || null;
  const headAccount = store.users.find((u) => u.fullName === unit.headName) || null;
  const focalAccount = scope.users.find((u) => u.role === 'DEPARTMENT_HEAD') || user;
  const unitObjectives = scope.objectives;
  const unitPillars = Array.from(
    new Set(
      unitObjectives
        .map((objective) => store.pillars.find((pillar) => pillar.id === objective.pillarId))
        .filter(Boolean)
        .map((pillar) => pillar!.id)
    )
  )
    .map((pillarId) => store.pillars.find((pillar) => pillar.id === pillarId)!)
    .filter(Boolean);
  const juniorUnits = store.orgUnits.filter((u) => u.parentId === unit.id);

  const activitiesForStaff = (account: UserAccount) =>
    scope.activities.filter(
      (activity) => activity.responsibleUserId === account.id || activity.ownerName === account.fullName
    );

  const staffColumns: TableColumn<UserAccount>[] = [
    {
      key: 'staff',
      header: 'Staff Member',
      accessor: (s) => `${s.fullName} ${s.email} ${s.title}`,
      render: (s) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1166A5]/10 text-xs font-bold text-[#1166A5]">
            {s.avatarInitials || s.fullName.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <p className="font-bold text-[#12324D]">{s.fullName}</p>
            <p className="text-[11px] text-[#64748B]">{s.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'title', header: 'Position', accessor: (s) => s.title || '—' },
    {
      key: 'role',
      header: 'System Role',
      accessor: (s) => s.role,
      render: (s) => (
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-[#12324D]">
          {ACTOR_ROLES[s.role]?.label || statusLabel(s.role)}
        </span>
      ),
    },
    {
      key: 'phone',
      header: 'Contact',
      accessor: (s) => s.phone || '',
      render: (s) => <span className="text-[11px] text-[#12324D]">{s.phone || '—'}</span>,
    },
    {
      key: 'activities',
      header: 'Assigned Activities',
      accessor: (s) => activitiesForStaff(s).length,
      align: 'right',
      render: (s) => {
        const list = activitiesForStaff(s);
        return (
          <span className="text-[11px] font-semibold text-[#12324D]">
            {list.length} ({list.filter((a) => a.status === 'completed').length} completed)
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Account Status',
      accessor: (s) => s.status,
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (s) => s.id,
      render: (s) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDetailStaff(s);
          }}
          className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
        >
          View
        </button>
      ),
    },
  ];

  const staffFilters: TableFilterConfig<UserAccount>[] = [
    {
      key: 'role',
      label: 'Role',
      options: Array.from(new Set(scope.users.map((u) => u.role))).map((role) => ({
        value: role,
        label: ACTOR_ROLES[role]?.label || statusLabel(role),
      })),
      predicate: (s, v) => s.role === v,
    },
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(scope.users.map((u) => u.status))).map((status) => ({
        value: status,
        label: statusLabel(status),
      })),
      predicate: (s, v) => s.status === v,
    },
  ];

  const responsibilities = [
    {
      id: 'res-objectives',
      title: 'Monitor assigned strategic objectives',
      detail: `${unitObjectives.length} strategic objective(s) assigned to ${unit.name}. Track achievement and flag underperformance.`,
      count: unitObjectives.length,
      action: 'Open My Strategic Objectives',
      route: '/department/objectives',
      icon: Target,
    },
    {
      id: 'res-plans',
      title: 'Implement action plans and departmental activities',
      detail: `${scope.plans.length} action plan(s), ${scope.activities.length} activit(ies) — ${metrics.completedActivities.length} completed, ${metrics.overdueActivities.length} overdue.`,
      count: scope.activities.length,
      action: 'Open Action Plans & Activities',
      route: '/department/action-plans',
      icon: ClipboardList,
    },
    {
      id: 'res-kpis',
      title: 'Record and validate KPI actual measurements',
      detail: `${scope.kpis.length} KPI(s) assigned, ${scope.measurements.length} measurement(s) recorded across reporting periods.`,
      count: scope.measurements.length,
      action: 'Open KPI Management',
      route: '/department/kpis/actuals',
      icon: Gauge,
    },
    {
      id: 'res-reports',
      title: 'Prepare and submit periodic performance reports',
      detail: `${metrics.draftReports.length} draft(s), ${metrics.pendingReviewReports.length} submitted, ${metrics.returnedReports.length} returned, ${metrics.approvedReports.length} approved.`,
      count: metrics.reports.length,
      action: 'Open Performance Reporting',
      route: '/department/reports/create',
      icon: FileText,
    },
    {
      id: 'res-evidence',
      title: 'Upload and maintain supporting evidence',
      detail: `${scope.evidence.length} document(s) — ${metrics.pendingEvidence.length} pending verification, ${metrics.verifiedEvidence.length} verified.`,
      count: scope.evidence.length,
      action: 'Open Evidence Management',
      route: '/department/evidence/upload',
      icon: FolderCheck,
    },
    {
      id: 'res-returns',
      title: 'Respond to returned reports and review comments',
      detail: `${metrics.returnedReports.length} returned report(s) require correction and resubmission.`,
      count: metrics.returnedReports.length,
      action: 'Open Returned Reports',
      route: '/department/reports/returned',
      icon: ShieldCheck,
    },
  ];

  const alignmentRows = unitObjectives.map((objective) => {
    const pillar = store.pillars.find((p) => p.id === objective.pillarId);
    const kpis = scope.kpis.filter((kpi) => kpi.objectiveId === objective.id);
    const plans = scope.plans.filter((plan) => plan.objectiveId === objective.id);
    return { objective, pillar, kpis, plans };
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          {mode === 'profile' && 'Department Information — Department Profile'}
          {mode === 'structure' && 'Department Information — Department Structure'}
          {mode === 'staff' && 'Department Information — Assigned Staff'}
          {mode === 'responsibilities' && 'Department Information — Department Responsibilities'}
          {mode === 'alignment' && 'Department Information — Department Strategic Alignment'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Authoritative record of {unit.name}. Read-only information is synchronised from institutional registries;
          your account can only view records belonging to your own department.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Assigned Objectives" value={scope.objectives.length} tone="blue" />
        <MetricTile label="Assigned KPIs" value={scope.kpis.length} tone="purple" />
        <MetricTile label="Action Plans" value={scope.plans.length} hint={`${scope.activities.length} activities`} tone="emerald" />
        <MetricTile
          label="Department Performance"
          value={`${metrics.perf.toFixed(1)}%`}
          hint={`KPI avg ${metrics.kpiAvg.toFixed(1)}%`}
          tone={metrics.perf >= 85 ? 'emerald' : metrics.perf >= 70 ? 'amber' : 'rose'}
        />
      </div>

      {mode === 'profile' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="rounded-2xl bg-[#1166A5]/10 p-3 text-[#1166A5]">
                    <Building2 className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">{unit.code}</p>
                    <h3 className="text-base font-bold text-[#12324D]">{unit.name}</h3>
                    <p className="text-xs text-[#64748B]">
                      {UNIT_TYPE_LABEL[unit.type] || statusLabel(unit.type)}
                      {parent ? ` · ${parent.name}` : ''}
                    </p>
                  </div>
                </div>
                <StatusBadge status={unit.status} />
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Department Head</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{unit.headName || '—'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Parent College / Directorate</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{parent?.name || '—'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Staff Establishment</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{unit.staffCount} staff</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Performance Score</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{Number(unit.performanceScore || 0).toFixed(1)}%</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Active Action Plans</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{unit.activePlansCount}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-[#64748B]">Strategic Plan Alignment</p>
                  <p className="mt-1 font-semibold text-[#12324D]">{strategicPlan ? strategicPlan.code : '—'}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-bold text-[#12324D]">Department Performance Snapshot</h3>
              <p className="mb-3 text-[11px] text-[#64748B]">Live figures from assigned KPIs, action plans, activities and reports.</p>
              <div className="space-y-3">
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-[#64748B]">KPI Achievement Average ({scope.kpis.length} KPIs)</p>
                  <ProgressBar value={metrics.kpiAvg} />
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-[#64748B]">Action Plan Completion Average ({scope.plans.length} plans)</p>
                  <ProgressBar value={metrics.planAvg} />
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-[#64748B]">Activity Completion ({metrics.completedActivities.length}/{scope.activities.length})</p>
                  <ProgressBar
                    value={scope.activities.length ? (metrics.completedActivities.length / scope.activities.length) * 100 : 0}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-bold text-[#12324D]">Performance Focal Person Account</h3>
              <p className="text-[11px] text-[#64748B]">Account details are read-only here; update permitted fields from My Profile.</p>
              {focalAccount ? (
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Name</dt><dd className="font-semibold text-[#12324D]">{focalAccount.fullName}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Email</dt><dd className="font-semibold text-[#12324D]">{focalAccount.email}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Title</dt><dd className="text-right font-semibold text-[#12324D]">{focalAccount.title}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Phone</dt><dd className="font-semibold text-[#12324D]">{focalAccount.phone || '—'}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Role</dt><dd className="text-right font-semibold text-[#12324D]">{ACTOR_ROLES[focalAccount.role]?.label || focalAccount.role}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Last Login</dt><dd className="font-semibold text-[#12324D]">{focalAccount.lastLoginAt ? formatDate(focalAccount.lastLoginAt) : '—'}</dd></div>
                </dl>
              ) : (
                <p className="mt-3 text-xs text-[#64748B]">No focal person account found for this department.</p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigate('/department/profile')} className="rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]">
                  Open My Profile
                </button>
                <button type="button" onClick={() => navigate('/department/objectives/kpi-alignment')} className="rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
                  Strategic Alignment
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-bold text-[#12324D]">Quick Links</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { label: 'Department Structure', route: '/department/info/structure', icon: Network },
                  { label: 'Assigned Staff', route: '/department/info/staff', icon: Users },
                  { label: 'Responsibilities', route: '/department/info/responsibilities', icon: ShieldCheck },
                  { label: 'Strategic Alignment', route: '/department/info/alignment', icon: Target },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.route}
                      type="button"
                      onClick={() => navigate(link.route)}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#1166A5]" /> {link.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'structure' && (
        <div className="space-y-5">
          <InfoNote>
            The department structure is centrally maintained by the system administration. You cannot create, merge or
            reassign organizational units; contact the SPDO or system administrator for structural changes.
          </InfoNote>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Organizational Hierarchy</h3>
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">University</p>
                <p className="text-sm font-bold text-[#12324D]">Haramaya University</p>
              </div>
              <ArrowRight className="hidden h-4 w-4 text-[#64748B]" />
              <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {parent ? UNIT_TYPE_LABEL[parent.type] || statusLabel(parent.type) : 'Parent Unit'}
                </p>
                <p className="text-sm font-bold text-[#12324D]">{parent?.name || '—'}</p>
                <p className="text-[11px] text-[#64748B]">{parent?.headName || '—'}</p>
              </div>
              <ArrowRight className="hidden h-4 w-4 text-[#64748B]" />
              <div className="w-full max-w-md rounded-2xl border-2 border-[#1166A5] bg-sky-50 p-4 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1166A5]">Your Department</p>
                <p className="text-base font-bold text-[#12324D]">{unit.name}</p>
                <p className="text-[11px] text-[#64748B]">
                  {unit.code} · Head: {unit.headName || '—'} · {unit.staffCount} staff
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[10px]">
                  <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#12324D]">{scope.users.length} registered account(s)</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#12324D]">{scope.objectives.length} objective(s)</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#12324D]">{scope.kpis.length} KPI(s)</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-[#12324D]">{scope.plans.length} plan(s)</span>
                </div>
              </div>
              {juniorUnits.length > 0 && (
                <>
                  <ArrowRight className="hidden h-4 w-4 text-[#64748B]" />
                  <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                    {juniorUnits.map((child) => (
                      <div key={child.id} className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{UNIT_TYPE_LABEL[child.type]}</p>
                        <p className="text-sm font-bold text-[#12324D]">{child.name}</p>
                        <p className="text-[11px] text-[#64748B]">Head: {child.headName || '—'}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            {juniorUnits.length === 0 && (
              <p className="mt-4 text-center text-[11px] text-[#64748B]">
                No subordinate organizational units are registered under this department.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-bold text-[#12324D]">Staff Distribution by Role</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-[#64748B]">
                      <th className="py-2">Role</th>
                      <th className="py-2 text-right">Registered Accounts</th>
                      <th className="py-2 text-right">Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(scope.users.map((u) => u.role))).map((role) => {
                      const list = scope.users.filter((u) => u.role === role);
                      return (
                        <tr key={role} className="border-b border-slate-100">
                          <td className="py-2 font-semibold text-[#12324D]">{ACTOR_ROLES[role]?.label || statusLabel(role)}</td>
                          <td className="py-2 text-right text-[#12324D]">{list.length}</td>
                          <td className="py-2 text-right text-[#12324D]">{list.filter((u) => u.status === 'active').length}</td>
                        </tr>
                      );
                    })}
                    {scope.users.length === 0 && (
                      <tr><td colSpan={3} className="py-4 text-center text-[#64748B]">No registered accounts in this department.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-bold text-[#12324D]">Functional Units & Reporting Lines</h3>
              <ul className="mt-3 space-y-2 text-xs text-[#12324D]">
                <li className="flex justify-between gap-3 rounded-xl bg-slate-50 p-2.5"><span>Academic programmes & examinations</span><span className="font-semibold">{scope.kpis.length} KPI(s)</span></li>
                <li className="flex justify-between gap-3 rounded-xl bg-slate-50 p-2.5"><span>Action plan implementation</span><span className="font-semibold">{scope.plans.length} plan(s)</span></li>
                <li className="flex justify-between gap-3 rounded-xl bg-slate-50 p-2.5"><span>Performance reporting to College Dean</span><span className="font-semibold">{scope.reports.length} report(s)</span></li>
                <li className="flex justify-between gap-3 rounded-xl bg-slate-50 p-2.5"><span>Evidence & records management</span><span className="font-semibold">{scope.evidence.length} document(s)</span></li>
              </ul>
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={() => navigate('/department/info/staff')} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
                  View Assigned Staff <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'staff' && (
        <div className="space-y-4">
          <InfoNote>
            Only staff accounts registered to {unit.name} are shown. Accounts from other departments cannot be viewed or
            assigned as activity owners. Account creation and role changes are performed by the system administrator.
          </InfoNote>
          {scope.users.length === 0 ? (
            <EmptyState title="No staff accounts" description="No user accounts are registered under your department yet." />
          ) : (
            <DataTable
              data={scope.users}
              columns={staffColumns}
              rowKey={(s) => s.id}
              filters={staffFilters}
              searchPlaceholder="Search staff by name, email, position or phone..."
              exportFilename="department-assigned-staff"
              onRowClick={(s) => setDetailStaff(s)}
            />
          )}
        </div>
      )}

      {mode === 'responsibilities' && (
        <div className="space-y-4">
          <InfoNote>
            Departmental responsibilities are derived from the institutional performance management framework and your
            live workload. Every responsibility links directly to the workspace where the work is performed.
          </InfoNote>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {responsibilities.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-xl bg-[#1166A5]/10 p-2.5 text-[#1166A5]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-2xl font-bold text-[#12324D]">{item.count}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-[#12324D]">{item.title}</h3>
                  <p className="mt-1 flex-1 text-xs text-[#64748B]">{item.detail}</p>
                  <button
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="mt-4 inline-flex items-center justify-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                  >
                    {item.action} <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Department Head & Performance Focal Person Charter</h3>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-[#64748B]">
              <li>Accountable to the College Dean / Directorate Head for departmental performance results and timely reporting.</li>
              <li>Records KPI actual measurements for the correct reporting period with supporting evidence; duplicates require a correction workflow.</li>
              <li>Creates and updates departmental activities under assigned action plans; completion requires notes, actual value and verified evidence rules.</li>
              <li>Prepares periodic, midterm and annual performance reports, submits them for review, and corrects returned reports.</li>
              <li>Cannot approve own reports, alter centrally approved targets/objectives, or verify evidence uploaded by themselves.</li>
              <li>All create, update, submit, resubmit and export actions are written to the institutional audit trail.</li>
            </ul>
          </div>
        </div>
      )}

      {mode === 'alignment' && (
        <div className="space-y-5">
          {strategicPlan ? (
            <div className="rounded-2xl bg-gradient-to-r from-[#07518C] to-[#1166A5] p-5 text-white shadow-banner">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-100">
                {strategicPlan.code} · {strategicPlan.periodLabel}
              </p>
              <h3 className="mt-1 text-lg font-bold">{strategicPlan.title}</h3>
              <p className="mt-1 text-xs text-sky-100">
                Status: {statusLabel(strategicPlan.status)} · Owner: {strategicPlan.ownerUnit} · Strategic plan progress {strategicPlan.progressPercent}%
              </p>
            </div>
          ) : (
            <InfoNote tone="warning">No strategic plan is currently published. Alignment will appear once the SPDO publishes the plan.</InfoNote>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {unitPillars.map((pillar) => (
              <div key={pillar.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1166A5]">{pillar.code} · Strategic Pillar</p>
                <h4 className="mt-1 text-sm font-bold text-[#12324D]">{pillar.title}</h4>
                <p className="mt-1 text-[11px] text-[#64748B]">{pillar.description}</p>
              </div>
            ))}
          </div>

          {alignmentRows.length === 0 ? (
            <EmptyState title="No strategic objectives assigned" description="No strategic objectives are currently assigned to this department." />
          ) : (
            <div className="space-y-4">
              {alignmentRows.map(({ objective, pillar, kpis, plans }) => (
                <div key={objective.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold text-[#1166A5]">
                        {objective.code} · {pillar ? `${pillar.code} ${pillar.title}` : 'Pillar'}
                      </p>
                      <h4 className="text-sm font-bold text-[#12324D]">{objective.title}</h4>
                      <p className="text-[11px] text-[#64748B]">Expected outcome: {objective.expectedOutcome}</p>
                    </div>
                    <StatusBadge status={objective.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] font-bold text-[#12324D]">Objective Progress</p>
                      <div className="mt-2"><ProgressBar value={Number(objective.achievementPercent || 0)} label={`${objective.achievementPercent ?? 0}% of ${objective.targetPercent}%`} /></div>
                      <p className="mt-1 text-[10px] text-[#64748B]">Deadline {formatDate(objective.deadline)}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] font-bold text-[#12324D]">Aligned KPIs ({kpis.length})</p>
                      <ul className="mt-1.5 space-y-1 text-[11px]">
                        {kpis.map((kpi) => (
                          <li key={kpi.id} className="flex items-center justify-between gap-2">
                            <span className="text-[#12324D]">{kpi.code}</span>
                            <span className="font-semibold text-[#1166A5]">{Number(kpi.achievementPercent || 0).toFixed(1)}%</span>
                          </li>
                        ))}
                        {kpis.length === 0 && <li className="text-[#64748B]">No KPIs aligned.</li>}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] font-bold text-[#12324D]">Action Plans ({plans.length})</p>
                      <ul className="mt-1.5 space-y-1 text-[11px]">
                        {plans.map((plan) => (
                          <li key={plan.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[#12324D]" title={plan.title}>{plan.title}</span>
                            <span className="shrink-0 font-semibold text-[#1166A5]">{plan.completionPercent}%</span>
                          </li>
                        ))}
                        {plans.length === 0 && <li className="text-[#64748B]">No action plans linked.</li>}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => navigate('/department/objectives')} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50">
              <Target className="h-3.5 w-3.5" /> My Strategic Objectives
            </button>
            <button type="button" onClick={() => navigate('/department/reports')} className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]">
              <FileText className="h-3.5 w-3.5" /> Go to Performance Reporting
            </button>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(detailStaff)}
        onClose={() => setDetailStaff(null)}
        title={detailStaff ? detailStaff.fullName : ''}
        subtitle={detailStaff ? `${detailStaff.title} · ${detailStaff.orgUnitName}` : undefined}
        size="md"
      >
        {detailStaff && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#12324D]">
                {ACTOR_ROLES[detailStaff.role]?.label || statusLabel(detailStaff.role)}
              </span>
              <StatusBadge status={detailStaff.status} />
            </div>
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] font-semibold text-[#64748B]">Email</p><p className="mt-1 text-[#12324D]">{detailStaff.email}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] font-semibold text-[#64748B]">Phone</p><p className="mt-1 text-[#12324D]">{detailStaff.phone || '—'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] font-semibold text-[#64748B]">Staff / Student ID</p><p className="mt-1 text-[#12324D]">{detailStaff.employeeOrStudentId || '—'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] font-semibold text-[#64748B]">Last Login</p><p className="mt-1 text-[#12324D]">{detailStaff.lastLoginAt ? formatDate(detailStaff.lastLoginAt) : '—'}</p></div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Assigned Department Activities ({activitiesForStaff(detailStaff).length})</p>
              {activitiesForStaff(detailStaff).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#64748B]">No activities are currently assigned to this staff member.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {activitiesForStaff(detailStaff).map((activity) => (
                    <li key={activity.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{activity.title}</span>
                      <StatusBadge status={activity.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <InfoNote>
              Profile edits for your own account are available in{' '}
              <button type="button" onClick={() => navigate('/department/profile')} className="font-semibold underline">My Profile</button>. Changes to other staff accounts require the system administrator.
            </InfoNote>
          </div>
        )}
      </Modal>
    </div>
  );
};
