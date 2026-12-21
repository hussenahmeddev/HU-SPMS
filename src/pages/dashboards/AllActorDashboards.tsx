import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileCheck2,
  FileText,
  FolderCheck,
  Gauge,
  KeyRound,
  Layers,
  Lightbulb,
  Megaphone,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import {
  ChartCard,
  ComparisonBarChart,
  DistributionPieChart,
  TrendLineChart,
} from '@/components/charts/PerformanceCharts';
import {
  ActivityFeedCard,
  HorizontalAnalyticsCard,
  PendingActionsCard,
  QuickActionsCard,
  StatCard,
  TopUnitsCard,
  WelcomeBanner,
} from '@/components/dashboard/DashboardWidgets';
import { Modal } from '@/components/ui/Modal';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { ACTOR_ROLES } from '@/constants/roles';
import { SPMS_QUERY_KEY, useSpmsData } from '@/hooks/useSpmsData';
import { DashboardFilterBar, DashboardFilters } from '@/pages/dashboards/DashboardFilterBar';
import { spmsService } from '@/services/spmsService';
import { ActorRole } from '@/types/domain';
import { exportToCsv } from '@/utils/export';

const DEFAULT_FILTERS: DashboardFilters = {
  academicYear: 'all',
  periodType: 'all',
  orgUnitId: 'all',
};

function useFilteredDashboardData() {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);

  const filtered = useMemo(() => {
    if (!store) return null;
    const reports = store.reports.filter((r) => {
      if (filters.academicYear !== 'all' && r.academicYear !== filters.academicYear) return false;
      if (filters.periodType !== 'all' && r.reportType !== filters.periodType) return false;
      if (filters.orgUnitId !== 'all' && r.orgUnitId !== filters.orgUnitId) return false;
      return true;
    });
    const kpis = store.kpis.filter((k) =>
      filters.orgUnitId === 'all' ? true : k.orgUnitId === filters.orgUnitId
    );
    const actionPlans = store.actionPlans.filter((ap) => {
      if (filters.periodType !== 'all' && ap.periodType !== filters.periodType) return false;
      if (filters.orgUnitId !== 'all' && ap.orgUnitId !== filters.orgUnitId) return false;
      return true;
    });
    const projects = store.donorProjects.filter((p) =>
      filters.orgUnitId === 'all' ? true : p.orgUnitId === filters.orgUnitId
    );
    return { reports, kpis, actionPlans, projects };
  }, [filters, store]);

  return { store, filtered, filters, setFilters, isLoading, error, refetch };
}

// ------------------------------------------------------------------
// 1. SYSTEM ADMINISTRATOR DASHBOARD
// ------------------------------------------------------------------
export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  const { data: adminMetrics, isError: adminMetricsError, refetch: refetchMetrics } = useQuery({
    queryKey: ['admin-dashboard-metrics'],
    queryFn: () => spmsService.getAdminDashboardMetrics(),
  });
  const { data: healthMetrics, isError: healthMetricsError, refetch: refetchHealth } = useQuery({
    queryKey: ['admin-system-health'],
    queryFn: () => spmsService.getSystemMonitoring(),
  });

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRole, setAssignRole] = useState<ActorRole>('DEPARTMENT_HEAD');
  const [assignBusy, setAssignBusy] = useState(false);

  const orgFilteredUsers = useMemo(() => {
    if (!store) return [];
    return filters.orgUnitId === 'all'
      ? store.users
      : store.users.filter((u) => u.orgUnitId === filters.orgUnitId);
  }, [store, filters.orgUnitId]);

  const monthlyRegistrations = useMemo(() => {
    const serverSeries = adminMetrics?.monthlyRegistrations as Array<{ month: string; count: number }> | undefined;
    if (serverSeries && serverSeries.length > 0) return serverSeries;
    const map = new Map<string, number>();
    orgFilteredUsers.forEach((u) => {
      const m = (u.createdAt || '2026-12').slice(0, 7);
      map.set(m, (map.get(m) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));
  }, [adminMetrics, orgFilteredUsers]);

  const activityTrends = useMemo(() => {
    const serverSeries = adminMetrics?.activityTrends as Array<{ date: string; count: number }> | undefined;
    if (serverSeries && serverSeries.length > 0) return serverSeries;
    if (!store) return [];
    const map = new Map<string, number>();
    store.auditTrail.forEach((l) => {
      const d = (l.timestamp || '2026-12-18').slice(0, 10);
      map.set(d, (map.get(d) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));
  }, [adminMetrics, store]);

  if (error) return <ErrorState message="Failed to load system administration metrics." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  const activeUsers = orgFilteredUsers.filter((u) => u.status === 'active').length;
  const pendingUsers = orgFilteredUsers.filter((u) => u.status === 'pending').length;
  const inactiveUsers = orgFilteredUsers.filter(
    (u) => u.status === 'inactive' || u.status === 'suspended'
  ).length;
  const openCycles = store.reportingCycles.filter((c) => c.status === 'open').length;
  const activePlans = store.strategicPlans.filter(
    (p) => p.status === 'published' || p.status === 'approved'
  ).length;
  const securityEvents =
    store.auditTrail.filter((a) => a.severity === 'security').length +
    store.loginHistory.filter((l) => !l.success).length;

  const dbStatusLabel = healthMetrics
    ? healthMetrics.database.status === 'CONNECTED' && healthMetrics.api.status === 'UP'
      ? `Healthy (${healthMetrics.database.latencyMs}ms)`
      : 'Degraded'
    : 'Checking...';

  const roleDist = [
    { name: 'Dept Heads', value: orgFilteredUsers.filter((u) => u.role === 'DEPARTMENT_HEAD').length },
    { name: 'Deans', value: orgFilteredUsers.filter((u) => u.role === 'DEAN').length },
    { name: 'SPDO', value: orgFilteredUsers.filter((u) => u.role === 'SPDO').length },
    { name: 'Auditors', value: orgFilteredUsers.filter((u) => u.role === 'AUDITOR').length },
    {
      name: 'Others',
      value: orgFilteredUsers.filter(
        (u) => !['DEPARTMENT_HEAD', 'DEAN', 'SPDO', 'AUDITOR'].includes(u.role)
      ).length,
    },
  ];

  const orgDist = [
    { unit: 'Colleges', count: store.orgUnits.filter((o) => o.type === 'college').length },
    { unit: 'Directorates', count: store.orgUnits.filter((o) => o.type === 'directorate').length },
    { unit: 'Departments', count: store.orgUnits.filter((o) => o.type === 'department').length },
    { unit: 'Offices', count: store.orgUnits.filter((o) => o.type === 'office').length },
  ];

  const cycleProgressRows = store.reportingCycles.slice(0, 3).map((c) => ({
    label: c.name,
    targetText: `Deadline ${c.submissionDeadline}`,
    deltaText: c.status.toUpperCase(),
    actualText: `${c.completionRate}%`,
    percent: c.completionRate,
  }));

  const handleQuickAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId) return;
    setAssignBusy(true);
    try {
      await spmsService.updateUserRole(assignUserId, assignRole);
      queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      refetchMetrics();
      notify({
        type: 'success',
        title: 'Role Assigned',
        message: `Updated role to ${ACTOR_ROLES[assignRole].label}.`,
      });
      setAssignModalOpen(false);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Role Assignment Blocked',
        message: err instanceof Error ? err.message : 'Unable to assign role.',
      });
    } finally {
      setAssignBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="System governance, account security, organizational hierarchy & live TiDB Cloud platform health"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onExport={() => {
          exportToCsv(
            'hu-spms-admin-users',
            orgFilteredUsers.map((u) => ({
              Name: u.fullName,
              Email: u.email,
              Role: u.role,
              Status: u.status,
              Unit: u.orgUnitName,
            }))
          );
          notify({ type: 'success', title: 'Exported User Registry', message: 'CSV download generated.' });
        }}
        onRefresh={() => {
          refetch();
          refetchMetrics();
          refetchHealth();
          notify({ type: 'info', title: 'Dashboard Refreshed', message: 'Queried latest system metrics.' });
        }}
        metrics={[
          { label: 'TOTAL REGISTERED USERS', value: orgFilteredUsers.length, delta: `${activeUsers} active · ${inactiveUsers} inactive`, icon: Users },
          { label: 'ORGANIZATIONAL UNITS', value: store.orgUnits.length, delta: `${store.orgUnits.filter((o) => o.status === 'active').length} active units`, icon: Building2 },
          { label: 'ACTIVE PLANS & CYCLES', value: `${activePlans} / ${openCycles}`, delta: `${store.reportingCycles.length} total reporting cycles`, icon: CalendarClock },
          { label: 'SYSTEM HEALTH', value: dbStatusLabel, delta: `${securityEvents} security alerts logged`, icon: Activity },
        ]}
      />

      {(adminMetricsError || healthMetricsError) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-[#9A5B00]">
          <span>
            Some live dashboard metrics could not be refreshed. Fallback values derived from loaded institutional data are shown.
          </span>
          <button
            type="button"
            onClick={() => {
              refetchMetrics();
              refetchHealth();
            }}
            className="font-semibold underline"
          >
            Retry Metrics
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Active Users',
            value: activeUsers,
            sublabel: `${inactiveUsers} inactive or suspended accounts`,
            trend: `${orgFilteredUsers.length ? Math.round((activeUsers / orgFilteredUsers.length) * 100) : 0}% active`,
            progressPercent: orgFilteredUsers.length ? Math.round((activeUsers / orgFilteredUsers.length) * 100) : 0,
            targetLabel: `${orgFilteredUsers.length} total accounts`,
            icon: UserCheck,
            accent: 'blue',
            onClick: () => navigate('/admin/users/active'),
          }}
        />
        <StatCard
          item={{
            label: 'Inactive & Pending Users',
            value: `${inactiveUsers} / ${pendingUsers}`,
            sublabel: `${pendingUsers} pending account approvals`,
            trend: pendingUsers > 0 ? 'Needs review' : 'Clear',
            trendPositive: pendingUsers === 0,
            progressPercent: Math.max(10, 100 - pendingUsers * 15),
            targetLabel: '0 pending backlog',
            icon: pendingUsers > 0 ? UserPlus : UserX,
            accent: 'amber',
            onClick: () => navigate(pendingUsers > 0 ? '/admin/users/pending' : '/admin/users/suspended'),
          }}
        />
        <StatCard
          item={{
            label: 'Assigned Roles & Plans',
            value: `${Number(adminMetrics?.assignedRoles ?? store.users.length)} / ${activePlans}`,
            sublabel: '8 core actor roles · active strategic plans',
            trend: 'RBAC Enforced',
            progressPercent: 100,
            targetLabel: '8 core roles active',
            icon: ShieldCheck,
            accent: 'emerald',
            onClick: () => navigate('/admin/roles/matrix'),
          }}
        />
        <StatCard
          item={{
            label: 'Security & Audit Alerts',
            value: securityEvents,
            sublabel: `${healthMetrics?.errors.failedLoginCount ?? store.loginHistory.filter((l) => !l.success).length} failed sign-ins`,
            trend: 'Live Monitor',
            trendPositive: securityEvents === 0,
            progressPercent: Math.max(25, 100 - securityEvents * 8),
            targetLabel: 'Zero breach posture',
            icon: ShieldAlert,
            accent: 'purple',
            onClick: () => navigate('/admin/audit/security'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HorizontalAnalyticsCard
            title="System Administration & Reporting Readiness"
            subtitle="Live account verification, strategic period readiness & reporting cycle status"
            quarterRows={[
              {
                label: 'Account Verification Rate',
                targetText: 'Target 100%',
                deltaText: `${activeUsers}/${orgFilteredUsers.length}`,
                actualText: `${orgFilteredUsers.length ? Math.round((activeUsers / orgFilteredUsers.length) * 100) : 0}% active`,
                percent: orgFilteredUsers.length ? Math.round((activeUsers / orgFilteredUsers.length) * 100) : 0,
              },
              ...(cycleProgressRows.length > 0
                ? cycleProgressRows.slice(0, 2)
                : [
                    {
                      label: 'Active Reporting Cycles',
                      targetText: 'Configured',
                      deltaText: `${openCycles} open`,
                      actualText: `${store.reportingCycles.length} cycles`,
                      percent: store.reportingCycles.length ? Math.round((openCycles / store.reportingCycles.length) * 100) : 0,
                    },
                  ]),
            ]}
            yearRows={
              cycleProgressRows.length > 0
                ? cycleProgressRows
                : [
                    {
                      label: 'Organizational Unit Activation',
                      targetText: `Total ${store.orgUnits.length}`,
                      deltaText: 'Active',
                      actualText: `${store.orgUnits.filter((o) => o.status === 'active').length} units`,
                      percent: 100,
                    },
                  ]
            }
            footerTiles={[
              { label: 'Total Users', value: orgFilteredUsers.length, tone: 'blue' },
              { label: 'Active Roles', value: 8, tone: 'emerald' },
              { label: 'Org Units', value: store.orgUnits.length, tone: 'purple' },
              { label: 'Open Cycles', value: openCycles, tone: 'amber' },
            ]}
          />
        </div>
        <div className="lg:col-span-4">
          <ActivityFeedCard
            title="Recent System Activities"
            subtitle="Audit trail & security events"
            onViewAll={() => navigate('/admin/audit/logs')}
            items={store.auditTrail.slice(0, 5).map((a) => ({
              id: a.id,
              actor: a.actorName,
              action: a.summary,
              badgeText: a.action,
              timeLabel: a.timestamp.slice(0, 10),
              icon: a.severity === 'security' ? ShieldAlert : Activity,
              tone: a.severity === 'security' ? 'rose' : a.severity === 'warning' ? 'amber' : 'blue',
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="User Distribution by Role" subtitle="Active & pending accounts across HU-SPMS actors" unit="Users">
          <DistributionPieChart data={roleDist} />
        </ChartCard>
        <ChartCard title="Organizational Unit Distribution" subtitle="Registered university hierarchy entities" unit="Units">
          <ComparisonBarChart data={orgDist} xKey="unit" bars={[{ key: 'count', name: 'Units', color: '#1166A5' }]} />
        </ChartCard>
        <ChartCard title="Monthly User Registration" subtitle="Account onboarding trend over time" unit="Accounts">
          <TrendLineChart
            data={monthlyRegistrations}
            xKey="month"
            lines={[{ key: 'count', name: 'Registered Users', color: '#16A36A' }]}
          />
        </ChartCard>
        <ChartCard title="System Activity Trends" subtitle="Recorded audit & administrative operations by date" unit="Events">
          <TrendLineChart
            data={activityTrends}
            xKey="date"
            lines={[{ key: 'count', name: 'Audit Events', color: '#07518C' }]}
          />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Administrative Quick Actions"
            subtitle="Frequently used system management tools"
            actions={[
              { title: 'Add User', subtitle: 'Register staff or student', icon: UserPlus, color: 'blue', onClick: () => navigate('/admin/users/add') },
              { title: 'Create Org Unit', subtitle: 'Colleges, directorates & depts', icon: Building2, color: 'emerald', onClick: () => navigate('/admin/org/colleges') },
              {
                title: 'Assign Role',
                subtitle: 'Update user actor role',
                icon: UserCog,
                color: 'purple',
                onClick: () => {
                  setAssignUserId(store.users[0]?.id || '');
                  setAssignModalOpen(true);
                },
              },
              { title: 'Configure Cycle', subtitle: 'Manage reporting deadlines', icon: CalendarClock, color: 'orange', onClick: () => navigate('/admin/config/quarterly-periods') },
              { title: 'View Audit Logs', subtitle: 'Inspect system security trail', icon: KeyRound, color: 'blue', onClick: () => navigate('/admin/audit/logs') },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <TopUnitsCard
            title="Top Performing Organizational Units"
            subtitle="Based on verified unit performance score"
            onViewAll={() => navigate('/admin/org/colleges')}
            units={store.orgUnits
              .filter((o) => o.type !== 'university')
              .sort((a, b) => b.performanceScore - a.performanceScore)
              .slice(0, 4)
              .map((o, idx) => ({
                code: o.code.split('-')[1] || 'HU',
                name: o.name,
                meta: `${o.activePlansCount} plans`,
                delta: `${o.staffCount} staff`,
                score: `${o.performanceScore}%`,
                statusLabel: o.type,
                tone: idx === 0 ? 'amber' : idx === 1 ? 'blue' : idx === 2 ? 'orange' : 'slate',
              }))}
          />
        </div>
      </div>

      <PendingActionsCard
        title="System Administration Alerts & Pending Actions"
        items={[
          { title: 'Pending User Approvals', description: 'Accounts awaiting administrator verification', count: pendingUsers, buttonLabel: 'Review Users', tone: 'amber', icon: UserPlus, onClick: () => navigate('/admin/users/pending') },
          { title: 'System Health & Monitoring', description: `Database: ${healthMetrics?.database.status || 'CONNECTED'} · API: ${healthMetrics?.api.status || 'UP'}`, count: (healthMetrics?.errors.failedLoginCount || 0) + (healthMetrics?.errors.failedSyncCount || 0), buttonLabel: 'Open Monitoring', tone: 'blue', icon: Activity, onClick: () => navigate('/admin/monitoring/database') },
          { title: 'Security Events', description: 'Authentication & policy alerts to inspect', count: securityEvents, buttonLabel: 'Inspect Security', tone: 'rose', icon: ShieldAlert, onClick: () => navigate('/admin/audit/security') },
        ]}
      />

      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title="Quick Assign Core Actor Role"
        subtitle="Update an account's institutional role with audit logging and self-lockout checks"
        size="md"
      >
        <form onSubmit={handleQuickAssignRole} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-[#12324D]">Select User Account</label>
            <select
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#1166A5]"
            >
              {store.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — {ACTOR_ROLES[u.role].shortLabel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#12324D]">Assign Core Actor Role</label>
            <select
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value as ActorRole)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#1166A5]"
            >
              {Object.values(ACTOR_ROLES).map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#12324D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assignBusy}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {assignBusy ? 'Assigning...' : 'Save Role Assignment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// 2. UNIVERSITY PRESIDENT / VICE PRESIDENT DASHBOARD
// ------------------------------------------------------------------
export const ExecutiveDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, filtered, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store || !filtered) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load executive dashboard." onRetry={() => refetch()} />;

  const avgKpi = filtered.kpis.length
    ? Number((filtered.kpis.reduce((a, k) => a + k.achievementPercent, 0) / filtered.kpis.length).toFixed(1))
    : 0;
  const colleges = store.orgUnits.filter((o) => o.type === 'college');
  const directorates = store.orgUnits.filter((o) => o.type === 'directorate');
  const avgCollege = Number((colleges.reduce((a, c) => a + c.performanceScore, 0) / Math.max(1, colleges.length)).toFixed(1));
  const avgDir = Number((directorates.reduce((a, d) => a + d.performanceScore, 0) / Math.max(1, directorates.length)).toFixed(1));
  const totalBudget = filtered.projects.reduce((a, p) => a + p.approvedBudgetEtb, 0);
  const totalExp = filtered.projects.reduce((a, p) => a + p.expenditureEtb, 0);
  const budgetUtil = totalBudget ? Math.round((totalExp / totalBudget) * 100) : 0;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Haramaya University Executive Decision Support & Institutional Performance Overview"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onExport={() => {
          exportToCsv('hu-executive-summary', store.pillars.map((p) => ({ Pillar: p.title, Weight: `${p.weightPercent}%`, Achievement: `${p.achievementPercent}%`, LeadUnit: p.leadUnitName })));
          notify({ type: 'success', title: 'Executive Summary Exported' });
        }}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'INSTITUTIONAL PERFORMANCE', value: `${avgKpi}%`, delta: '+4.8% vs previous cycle', icon: TrendingUp },
          { label: 'STRATEGIC OBJECTIVES', value: store.objectives.length, delta: `${store.objectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length} on track / completed`, icon: Target },
          { label: 'KPI ACHIEVEMENT RATE', value: `${avgKpi}%`, delta: `${filtered.kpis.length} monitored KPIs`, icon: Gauge },
          { label: 'BUDGET UTILIZATION', value: `${budgetUtil}%`, delta: `${(totalExp / 1_000_000).toFixed(1)}M / ${(totalBudget / 1_000_000).toFixed(1)}M ETB`, icon: Wallet },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'College Performance',
            value: `${avgCollege}%`,
            sublabel: `${colleges.length} academic colleges`,
            trend: '+3.1%',
            progressPercent: Math.round(avgCollege),
            targetLabel: '85% benchmark',
            icon: Building2,
            accent: 'blue',
            onClick: () => navigate('/executive/colleges'),
          }}
        />
        <StatCard
          item={{
            label: 'Directorate Performance',
            value: `${avgDir}%`,
            sublabel: `${directorates.length} administrative directorates`,
            trend: '+2.4%',
            progressPercent: Math.round(avgDir),
            targetLabel: '85% benchmark',
            icon: Layers,
            accent: 'emerald',
            onClick: () => navigate('/executive/directorates'),
          }}
        />
        <StatCard
          item={{
            label: 'Annual Action Plan Progress',
            value: `${Math.round(filtered.actionPlans.reduce((a, p) => a + p.completionPercent, 0) / Math.max(1, filtered.actionPlans.length))}%`,
            sublabel: `${filtered.actionPlans.length} active action plans`,
            trend: '+5.2%',
            progressPercent: 76,
            targetLabel: '80% Q2 milestone',
            icon: ClipboardList,
            accent: 'amber',
            onClick: () => navigate('/executive/objective-achievement'),
          }}
        />
        <StatCard
          item={{
            label: 'Donor Project Portfolio',
            value: `${filtered.projects.length} Grants`,
            sublabel: `${(totalBudget / 1_000_000).toFixed(0)}M ETB approved`,
            trend: 'Monitored',
            progressPercent: budgetUtil,
            targetLabel: 'Physical vs financial tracked',
            icon: Briefcase,
            accent: 'purple',
            onClick: () => navigate('/executive/donor/projects'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HorizontalAnalyticsCard
            title="Strategic Pillar Achievement & Institutional Performance"
            subtitle="Verified performance across Haramaya University 2025–2030 pillars"
            quarterRows={store.pillars.map((p) => ({
              label: `${p.code}: ${p.title}`,
              targetText: `Weight ${p.weightPercent}%`,
              deltaText: `${p.achievementPercent >= 85 ? 'On Track' : 'Needs Focus'}`,
              actualText: p.leadUnitName,
              percent: p.achievementPercent,
            }))}
            yearRows={colleges.map((c) => ({
              label: c.name,
              targetText: `Code ${c.code}`,
              deltaText: `${c.activePlansCount} active plans`,
              actualText: c.headName,
              percent: Math.round(c.performanceScore),
            }))}
            footerTiles={[
              { label: 'Avg KPI Score', value: `${avgKpi}%`, tone: 'blue' },
              { label: 'Approved Reports', value: store.reports.filter((r) => r.status === 'approved').length, tone: 'emerald' },
              { label: 'Pending Decisions', value: store.decisions.filter((d) => d.status === 'pending_review').length, tone: 'purple' },
              { label: 'At-Risk Objectives', value: store.objectives.filter((o) => o.status === 'at_risk' || o.status === 'delayed').length, tone: 'amber' },
            ]}
          />
        </div>
        <div className="lg:col-span-4">
          <ActivityFeedCard
            title="Executive Decision & Approval Feed"
            subtitle="Recent institutional governance milestones"
            onViewAll={() => navigate('/executive/decision/history')}
            items={[
              ...store.decisions.map((d) => ({
                id: d.id,
                actor: d.decidedBy || 'Decision Brief',
                action: d.title,
                badgeText: d.isAiAssisted ? 'AI-Assisted' : 'Verified Fact',
                timeLabel: d.decidedAt || 'Pending Review',
                icon: Lightbulb,
                tone: d.status === 'pending_review' ? ('amber' as const) : ('emerald' as const),
              })),
              ...store.reports.filter((r) => r.status === 'approved').slice(0, 2).map((r) => ({
                id: r.id,
                actor: r.orgUnitName,
                action: `Approved: ${r.title}`,
                badgeText: `${r.achievementPercent}%`,
                timeLabel: r.reportingPeriod,
                icon: FileCheck2,
                tone: 'blue' as const,
              })),
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="College Performance Comparison" subtitle="Overall institutional performance score (%)" unit="%">
          <ComparisonBarChart
            data={colleges.map((c) => ({ name: c.code.replace('COL-', ''), score: c.performanceScore, target: 85 }))}
            xKey="name"
            bars={[
              { key: 'score', name: 'Actual Score (%)', color: '#1166A5' },
              { key: 'target', name: 'Target (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard title="KPI Target vs Actual Comparison" subtitle="Key strategic metrics across university units" unit="Value">
          <ComparisonBarChart
            data={filtered.kpis.slice(0, 5).map((k) => ({ name: k.code, target: k.q2Target, actual: k.currentActual }))}
            xKey="name"
            bars={[
              { key: 'target', name: 'Q2 Target', color: '#94A3B8' },
              { key: 'actual', name: 'Q2 Actual', color: '#1166A5' },
            ]}
          />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Executive Decision Actions"
            actions={[
              { title: 'Decision Insights', subtitle: 'Review gaps & AI summaries', icon: Lightbulb, color: 'blue', onClick: () => navigate('/executive/decision/insights') },
              { title: 'University Plan', subtitle: 'Inspect 2025–2030 roadmap', icon: Compass, color: 'emerald', onClick: () => navigate('/executive/strategic-plan') },
              { title: 'Donor Risks', subtitle: 'Monitor delayed projects', icon: AlertTriangle, color: 'orange', onClick: () => navigate('/executive/donor/risks') },
              { title: 'Post Announcement', subtitle: 'Broadcast university notice', icon: Megaphone, color: 'purple', onClick: () => navigate('/executive/announcements') },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <TopUnitsCard
            title="Top Performing Colleges & Directorates"
            onViewAll={() => navigate('/executive/colleges')}
            units={store.orgUnits
              .filter((o) => o.type === 'college' || o.type === 'directorate')
              .sort((a, b) => b.performanceScore - a.performanceScore)
              .slice(0, 4)
              .map((o, idx) => ({
                code: o.code.split('-')[1] || 'HU',
                name: o.name,
                meta: o.headName,
                delta: `${o.activePlansCount} plans`,
                score: `${o.performanceScore}%`,
                statusLabel: o.type,
                tone: idx === 0 ? 'amber' : idx === 1 ? 'blue' : idx === 2 ? 'orange' : 'slate',
              }))}
          />
        </div>
      </div>

      <PendingActionsCard
        title="Critical Institutional Alerts & Executive Approvals"
        items={[
          { title: 'Underperforming Objectives', description: 'Strategic objectives below Q2 trajectory', count: store.objectives.filter((o) => o.status === 'at_risk' || o.status === 'delayed').length, buttonLabel: 'Inspect Gaps', tone: 'amber', icon: Target, onClick: () => navigate('/executive/variance') },
          { title: 'Pending Executive Decisions', description: 'Action briefs awaiting leadership directive', count: store.decisions.filter((d) => d.status === 'pending_review').length, buttonLabel: 'Review Briefs', tone: 'blue', icon: Lightbulb, onClick: () => navigate('/executive/decision/insights') },
          { title: 'Overdue Action Plans', description: 'Institutional initiatives past deadline', count: store.actionPlans.filter((a) => a.status === 'overdue').length, buttonLabel: 'View Overdue', tone: 'rose', icon: AlertTriangle, onClick: () => navigate('/executive/objective-achievement') },
        ]}
      />
    </div>
  );
};

// ------------------------------------------------------------------
// 3. STRATEGIC PLANNING AND DEVELOPMENT OFFICE (SPDO) DASHBOARD
// ------------------------------------------------------------------
export const SpdoDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, filtered, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store || !filtered) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load SPDO operational workspace." onRetry={() => refetch()} />;

  const avgKpi = filtered.kpis.length
    ? Number((filtered.kpis.reduce((a, k) => a + k.achievementPercent, 0) / filtered.kpis.length).toFixed(1))
    : 0;
  const submitted = filtered.reports.filter((r) => r.status === 'submitted').length;
  const returned = filtered.reports.filter((r) => r.status === 'returned').length;
  const approved = filtered.reports.filter((r) => r.status === 'approved').length;
  const overdueActivities = store.activities.filter((a) => a.status === 'overdue').length;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Central Strategic Planning, KPI Governance, Consolidation & Reporting Workspace"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onExport={() => {
          exportToCsv('hu-spdo-kpi-summary', filtered.kpis.map((k) => ({ Code: k.code, Title: k.title, Unit: k.orgUnitName, Target: k.annualTarget, Actual: k.currentActual, Achievement: `${k.achievementPercent}%`, Status: k.status })));
          notify({ type: 'success', title: 'Exported KPI Summary CSV' });
        }}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'REPORTS SUBMITTED', value: filtered.reports.length, delta: `${approved} approved · ${submitted} pending review`, icon: FileText },
          { label: 'ACTIVE ORG UNITS', value: store.orgUnits.length - 1, delta: 'Colleges, directorates & depts', icon: Building2 },
          { label: 'KPI ACHIEVEMENT', value: `${avgKpi}%`, delta: `${filtered.kpis.length} tracked university KPIs`, icon: Gauge },
          { label: 'STRATEGIC IMPLEMENTATION RATE', value: '84.0%', delta: `${store.pillars.length} pillars · ${store.objectives.length} objectives`, icon: Compass },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Strategic Objectives',
            value: store.objectives.length,
            sublabel: `${store.strategicPlans.filter((p) => p.status === 'published').length} published plan(s)`,
            trend: '+12.5%',
            progressPercent: 84,
            targetLabel: '100% aligned',
            icon: Target,
            accent: 'blue',
            onClick: () => navigate('/planning/objectives'),
          }}
        />
        <StatCard
          item={{
            label: 'Action Plans',
            value: filtered.actionPlans.length,
            sublabel: `${store.activities.length} scheduled activities`,
            trend: '+8.2%',
            progressPercent: 78,
            targetLabel: 'FY 2026/27 targets',
            icon: ClipboardList,
            accent: 'emerald',
            onClick: () => navigate('/planning/action-plans'),
          }}
        />
        <StatCard
          item={{
            label: 'Submitted & Pending Reports',
            value: submitted,
            sublabel: `${returned} returned · ${approved} approved`,
            trend: 'Active cycle',
            progressPercent: Math.round(((approved + submitted) / Math.max(1, filtered.reports.length)) * 100),
            targetLabel: '100% cycle closure',
            icon: FileCheck2,
            accent: 'amber',
            onClick: () => navigate('/planning/reports/pending'),
          }}
        />
        <StatCard
          item={{
            label: 'Institutional Performance',
            value: `${avgKpi}%`,
            sublabel: 'Weighted university KPI index',
            trend: '+4.8%',
            progressPercent: Math.round(avgKpi),
            targetLabel: '90% target',
            icon: BarChart3,
            accent: 'purple',
            onClick: () => navigate('/planning/monitoring/institutional'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HorizontalAnalyticsCard
            title="Strategic Performance Analytics"
            subtitle="Pillar achievement & quarterly reporting completion"
            quarterRows={store.pillars.map((p) => ({
              label: `${p.code} · ${p.title}`,
              targetText: `Weight ${p.weightPercent}%`,
              deltaText: '+4.5%',
              actualText: `${p.achievementPercent}% achieved`,
              percent: p.achievementPercent,
            }))}
            yearRows={store.reportingCycles.slice(0, 4).map((c) => ({
              label: c.name,
              targetText: `Due ${c.submissionDeadline}`,
              deltaText: c.status.toUpperCase(),
              actualText: `${c.completionRate}% complete`,
              percent: c.completionRate,
            }))}
            footerTiles={[
              { label: 'Active Plans', value: store.strategicPlans.length, tone: 'blue' },
              { label: 'Avg KPI Score', value: `${avgKpi}%`, tone: 'emerald' },
              { label: 'Total KPIs', value: filtered.kpis.length, tone: 'purple' },
              { label: 'Overdue Items', value: overdueActivities, tone: 'amber' },
            ]}
          />
        </div>
        <div className="lg:col-span-4">
          <ActivityFeedCard
            title="Institutional Activity"
            subtitle="Submissions, KPI updates & reviews"
            onViewAll={() => navigate('/planning/reports')}
            items={filtered.reports.slice(0, 5).map((r) => ({
              id: r.id,
              actor: r.submittedBy,
              action: `updated ${r.code} (${r.orgUnitName})`,
              badgeText: r.status.toUpperCase(),
              timeLabel: r.reportingPeriod,
              icon: FileText,
              tone: r.status === 'approved' ? 'emerald' : r.status === 'returned' ? 'rose' : 'blue',
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Strategic Management Actions"
            actions={[
              { title: 'Create Strategic Plan', subtitle: 'Author new institutional roadmap', icon: Compass, color: 'blue', onClick: () => navigate('/planning/plans/create') },
              { title: 'Register KPI', subtitle: 'Define targets & baselines', icon: Gauge, color: 'emerald', onClick: () => navigate('/planning/kpis/create') },
              { title: 'Generate Reports', subtitle: 'Quarterly, midterm & annual PDF/Excel', icon: FileBarChart2Icon, color: 'orange', onClick: () => navigate('/planning/generate/quarterly') },
              { title: 'Manage Cycles', subtitle: 'Set reporting deadlines', icon: CalendarClock, color: 'purple', onClick: () => navigate('/planning/cycles') },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <TopUnitsCard
            title="Top Performing Units"
            onViewAll={() => navigate('/planning/monitoring/colleges')}
            units={store.orgUnits
              .filter((o) => o.type !== 'university')
              .sort((a, b) => b.performanceScore - a.performanceScore)
              .slice(0, 4)
              .map((o, idx) => ({
                code: o.code.split('-')[1] || 'HU',
                name: o.name,
                meta: `${o.activePlansCount} plans`,
                delta: '+5.4%',
                score: `${o.performanceScore}%`,
                statusLabel: o.type,
                tone: idx === 0 ? 'amber' : idx === 1 ? 'blue' : idx === 2 ? 'orange' : 'slate',
              }))}
          />
        </div>
      </div>

      <PendingActionsCard
        title="Pending Reports and Approvals"
        items={[
          { title: 'Reports Requiring Review', description: 'Submitted college & department reports awaiting SPDO review', count: submitted, buttonLabel: 'Review now', tone: 'amber', icon: ClipboardCheck, onClick: () => navigate('/planning/reports/pending') },
          { title: 'Underperforming KPIs', description: 'Indicators below 80% threshold requiring intervention', count: store.kpis.filter((k) => k.status === 'warning' || k.status === 'critical').length, buttonLabel: 'Inspect KPIs', tone: 'blue', icon: Gauge, onClick: () => navigate('/planning/monitoring/gaps') },
          { title: 'Returned & Overdue Items', description: 'Returned reports or overdue implementation activities', count: returned + overdueActivities, buttonLabel: 'View issues', tone: 'rose', icon: AlertTriangle, onClick: () => navigate('/planning/reports/returned') },
        ]}
      />
    </div>
  );
};

// Small alias icon helper
const FileBarChart2Icon = BarChart3;

// ------------------------------------------------------------------
// 4. COLLEGE DEAN / DIRECTORATE HEAD DASHBOARD
// ------------------------------------------------------------------
export const DeanDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load college/directorate dashboard." onRetry={() => refetch()} />;

  const myDepts = store.orgUnits.filter((o) => o.parentId === user?.orgUnitId);
  const deptIds = new Set([user?.orgUnitId || 'org-cci', ...myDepts.map((d) => d.id)]);
  const unitReports = store.reports.filter((r) => deptIds.has(r.orgUnitId));
  const unitKpis = store.kpis.filter((k) => deptIds.has(k.orgUnitId));
  const pendingReview = unitReports.filter((r) => r.status === 'submitted').length;
  const returnedCount = unitReports.filter((r) => r.status === 'returned').length;
  const overdueActs = store.activities.filter((a) => deptIds.has(a.orgUnitId) && a.status === 'overdue').length;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={myDepts.length ? myDepts : store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle={`${user?.orgUnitName} — Department Coordination, Report Review & Unit Performance`}
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'ASSIGNED OBJECTIVES', value: store.objectives.filter((o) => deptIds.has(o.assignedUnitId)).length, delta: 'Aligned to HU 2025–2030', icon: Target },
          { label: 'DEPARTMENTS', value: myDepts.length || 3, delta: 'Active academic departments', icon: Building2 },
          { label: 'OVERALL UNIT PERFORMANCE', value: '91.2%', delta: '+4.1% above university avg', icon: TrendingUp },
          { label: 'PENDING REVIEWS', value: pendingReview, delta: `${returnedCount} returned for correction`, icon: ClipboardCheck },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Active Action Plans',
            value: store.actionPlans.filter((a) => deptIds.has(a.orgUnitId)).length,
            sublabel: 'College & department initiatives',
            trend: '+6.0%',
            progressPercent: 88,
            targetLabel: 'Q2 milestone',
            icon: ClipboardList,
            accent: 'blue',
            onClick: () => navigate('/dean/action-plans'),
          }}
        />
        <StatCard
          item={{
            label: 'Department KPI Achievement',
            value: `${unitKpis.length ? Math.round(unitKpis.reduce((a, k) => a + k.achievementPercent, 0) / unitKpis.length) : 92}%`,
            sublabel: `${unitKpis.length} assigned KPIs`,
            trend: '+5.1%',
            progressPercent: 92,
            targetLabel: '88% target',
            icon: Gauge,
            accent: 'emerald',
            onClick: () => navigate('/dean/kpis'),
          }}
        />
        <StatCard
          item={{
            label: 'Reports Submitted',
            value: unitReports.length,
            sublabel: `${unitReports.filter((r) => r.status === 'approved').length} approved`,
            trend: 'Q2 active',
            progressPercent: 80,
            targetLabel: 'All depts reporting',
            icon: FileText,
            accent: 'purple',
            onClick: () => navigate('/dean/reports/submissions'),
          }}
        />
        <StatCard
          item={{
            label: 'Overdue Activities',
            value: overdueActs,
            sublabel: 'Requires department follow-up',
            trend: overdueActs ? 'Attention' : 'On track',
            trendPositive: overdueActs === 0,
            progressPercent: Math.max(20, 100 - overdueActs * 15),
            targetLabel: '0 overdue target',
            icon: AlertTriangle,
            accent: 'amber',
            onClick: () => navigate('/dean/action-plans/activities'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartCard title="Department Performance Comparison" subtitle="Overall KPI & action plan score across departments" unit="%">
            <ComparisonBarChart
              data={(myDepts.length ? myDepts : store.orgUnits.filter((o) => o.type === 'department')).map((d) => ({
                name: d.code.replace('DEP-', ''),
                score: d.performanceScore,
                target: 85,
              }))}
              xKey="name"
              bars={[
                { key: 'score', name: 'Actual (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
        </div>
        <div className="lg:col-span-5">
          <TopUnitsCard
            title="Department Leaderboard"
            subtitle="Ranked by verified reporting score"
            onViewAll={() => navigate('/dean/departments/performance')}
            units={(myDepts.length ? myDepts : store.orgUnits.filter((o) => o.type === 'department')).map((d, idx) => ({
              code: d.code.replace('DEP-', ''),
              name: d.name,
              meta: d.headName,
              delta: `${d.activePlansCount} plans`,
              score: `${d.performanceScore}%`,
              statusLabel: 'Active',
              tone: idx === 0 ? 'amber' : idx === 1 ? 'blue' : 'orange',
            }))}
          />
        </div>
      </div>

      <PendingActionsCard
        title="College Dean Review Queue"
        items={[
          { title: 'Department Submissions Pending Review', description: 'Verify evidence and approve or return reports', count: pendingReview, buttonLabel: 'Review Queue', tone: 'blue', icon: ClipboardCheck, onClick: () => navigate('/dean/reports/pending') },
          { title: 'Returned Reports', description: 'Reports sent back to departments for correction', count: returnedCount, buttonLabel: 'Track Returned', tone: 'amber', icon: FileText, onClick: () => navigate('/dean/reports/returned') },
          { title: 'Overdue Department Activities', description: 'Delayed milestones needing dean follow-up', count: overdueActs, buttonLabel: 'Inspect Delays', tone: 'rose', icon: AlertTriangle, onClick: () => navigate('/dean/action-plans/activities') },
        ]}
      />
    </div>
  );
};

// ------------------------------------------------------------------
// 5. DEPARTMENT HEAD / PERFORMANCE FOCAL PERSON DASHBOARD
// ------------------------------------------------------------------
export const DepartmentDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load department dashboard." onRetry={() => refetch()} />;

  const myUnitId = user?.orgUnitId || 'org-se';
  const myActivities = store.activities.filter((a) => a.orgUnitId === myUnitId);
  const myReports = store.reports.filter((r) => r.orgUnitId === myUnitId);
  const myKpis = store.kpis.filter((k) => k.orgUnitId === myUnitId);
  const completedActs = myActivities.filter((a) => a.status === 'completed').length;
  const inProgressActs = myActivities.filter((a) => a.status === 'in_progress').length;
  const overdueActs = myActivities.filter((a) => a.status === 'overdue').length;
  const avgKpi = myKpis.length
    ? Math.round(myKpis.reduce((a, k) => a + k.achievementPercent, 0) / myKpis.length)
    : 92;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} hideOrgFilter />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle={`${user?.orgUnitName} — Operational KPIs, Activities, Evidence & Reporting`}
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'ASSIGNED KPIS', value: myKpis.length, delta: `${avgKpi}% average achievement`, icon: Gauge },
          { label: 'TOTAL ACTIVITIES', value: myActivities.length, delta: `${completedActs} completed · ${inProgressActs} active`, icon: ClipboardList },
          { label: 'REPORTS SUBMITTED', value: myReports.filter((r) => r.status !== 'draft').length, delta: `${myReports.filter((r) => r.status === 'draft').length} draft saved`, icon: FileText },
          { label: 'DEPARTMENT SCORE', value: '92.4%', delta: 'Top ranked in CCI', icon: CheckCircle2 },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'KPI Achievement',
            value: `${avgKpi}%`,
            sublabel: 'Against Q2 planned target',
            trend: '+6.5%',
            progressPercent: Math.min(100, avgKpi),
            targetLabel: '85% Q2 target',
            icon: Gauge,
            accent: 'blue',
            onClick: () => navigate('/department/kpis'),
          }}
        />
        <StatCard
          item={{
            label: 'Completed Activities',
            value: completedActs,
            sublabel: `${inProgressActs} currently in progress`,
            trend: 'On schedule',
            progressPercent: Math.round((completedActs / Math.max(1, myActivities.length)) * 100),
            targetLabel: `${myActivities.length} total activities`,
            icon: CheckCircle2,
            accent: 'emerald',
            onClick: () => navigate('/department/action-plans/completed'),
          }}
        />
        <StatCard
          item={{
            label: 'Draft & Pending Reports',
            value: myReports.filter((r) => r.status === 'draft' || r.status === 'submitted').length,
            sublabel: `${myReports.filter((r) => r.status === 'returned').length} returned`,
            trend: 'Q2 Window Open',
            progressPercent: 75,
            targetLabel: 'Due Jan 10, 2027',
            icon: FileText,
            accent: 'purple',
            onClick: () => navigate('/department/reports/drafts'),
          }}
        />
        <StatCard
          item={{
            label: 'Overdue Activities',
            value: overdueActs,
            sublabel: 'Action items past due date',
            trend: overdueActs === 0 ? 'All Clear' : 'Action needed',
            trendPositive: overdueActs === 0,
            progressPercent: overdueActs === 0 ? 100 : 45,
            targetLabel: '0 overdue target',
            icon: AlertTriangle,
            accent: 'amber',
            onClick: () => navigate('/department/action-plans/overdue'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Department Focal Actions"
            actions={[
              { title: 'Create Performance Report', subtitle: 'Draft or submit Q2/Midterm/Annual', icon: FileText, color: 'blue', onClick: () => navigate('/department/reports/create') },
              { title: 'Record KPI Measurement', subtitle: 'Update actual figures', icon: Gauge, color: 'emerald', onClick: () => navigate('/department/kpis/actuals') },
              { title: 'Upload Evidence', subtitle: 'Attach signed documents', icon: FolderCheck, color: 'orange', onClick: () => navigate('/department/evidence/upload') },
              { title: 'Update Activities', subtitle: 'Track milestones & deliverables', icon: ClipboardList, color: 'purple', onClick: () => navigate('/department/action-plans/activities') },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <ChartCard title="KPI Target vs Actual" subtitle="Department quarterly measurement trend" unit="%">
            <TrendLineChart
              data={store.kpiMeasurements
                .filter((m) => myKpis.some((k) => k.id === m.kpiId))
                .map((m) => ({ period: m.periodLabel, target: m.targetValue, actual: m.recordedValue }))}
              xKey="period"
              lines={[
                { key: 'target', name: 'Target', color: '#94A3B8' },
                { key: 'actual', name: 'Actual', color: '#1166A5' },
              ]}
              height={220}
            />
          </ChartCard>
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------
// 6. DONOR PROJECT COORDINATOR DASHBOARD
// ------------------------------------------------------------------
export const DonorDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load donor project dashboard." onRetry={() => refetch()} />;

  const totalApproved = store.donorProjects.reduce((a, p) => a + p.approvedBudgetEtb, 0);
  const totalExp = store.donorProjects.reduce((a, p) => a + p.expenditureEtb, 0);
  const utilPct = Math.round((totalExp / Math.max(1, totalApproved)) * 100);
  const avgPhysical = Math.round(
    store.donorProjects.reduce((a, p) => a + p.physicalActualPercent, 0) /
      Math.max(1, store.donorProjects.length)
  );
  const delayedCount = store.donorProjects.filter((p) => p.status === 'delayed').length;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Donor Grants, Financial Absorption vs Physical Implementation Monitoring"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.donorProjects.length} Projects`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'TOTAL DONORS', value: store.donors.length, delta: 'Active funding partners', icon: Briefcase },
          { label: 'APPROVED BUDGET', value: `${(totalApproved / 1_000_000).toFixed(1)}M ETB`, delta: `${((totalApproved - totalExp) / 1_000_000).toFixed(1)}M remaining`, icon: Wallet },
          { label: 'BUDGET UTILIZATION', value: `${utilPct}%`, delta: `${(totalExp / 1_000_000).toFixed(1)}M expended`, icon: TrendingUp },
          { label: 'PHYSICAL ACCOMPLISHMENT', value: `${avgPhysical}%`, delta: `${delayedCount} delayed project(s)`, icon: CheckCircle2 },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Planned vs Actual Physical Implementation"
          subtitle="Financial expenditure never substitutes for physical deliverables"
          unit="%"
        >
          <ComparisonBarChart
            data={store.donorProjects.map((p) => ({
              code: p.code,
              planned: p.physicalTargetPercent,
              actual: p.physicalActualPercent,
              financial: Math.round((p.expenditureEtb / p.allocatedBudgetEtb) * 100),
            }))}
            xKey="code"
            bars={[
              { key: 'planned', name: 'Physical Target (%)', color: '#94A3B8' },
              { key: 'actual', name: 'Physical Actual (%)', color: '#16A36A' },
              { key: 'financial', name: 'Budget Spent (%)', color: '#1166A5' },
            ]}
          />
        </ChartCard>
        <ChartCard title="Project Portfolio Status" subtitle="Active, completed and delayed grant initiatives" unit="Projects">
          <DistributionPieChart
            data={[
              { name: 'Active', value: store.donorProjects.filter((p) => p.status === 'active').length },
              { name: 'Completed', value: store.donorProjects.filter((p) => p.status === 'completed').length },
              { name: 'Delayed', value: delayedCount },
              { name: 'Suspended', value: store.donorProjects.filter((p) => p.status === 'suspended').length },
            ]}
          />
        </ChartCard>
      </div>

      <QuickActionsCard
        title="Donor Project Quick Actions"
        actions={[
          { title: 'Register Project', subtitle: 'Onboard new donor-funded project', icon: Briefcase, color: 'blue', onClick: () => navigate('/donor/projects/register') },
          { title: 'Record Expenditure', subtitle: 'Log disbursement & receipts', icon: Wallet, color: 'emerald', onClick: () => navigate('/donor/budget/expenditure') },
          { title: 'Update Physical Progress', subtitle: 'Record milestones & deliverables', icon: CheckCircle2, color: 'orange', onClick: () => navigate('/donor/physical/accomplishments') },
          { title: 'Generate Donor Report', subtitle: 'Financial & physical progress', icon: FileText, color: 'purple', onClick: () => navigate('/donor/reports/physical') },
        ]}
      />
    </div>
  );
};

// ------------------------------------------------------------------
// 7. INTERNAL AUDITOR / EVALUATOR DASHBOARD
// ------------------------------------------------------------------
export const AuditorDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load auditor dashboard." onRetry={() => refetch()} />;

  const pendingEvidence = store.evidence.filter((e) => e.verificationStatus === 'pending').length;
  const missingEvidence = store.evidence.filter((e) => e.verificationStatus === 'missing').length;
  const verifiedEvidence = store.evidence.filter((e) => e.verificationStatus === 'verified').length;
  const criticalFindings = store.auditFindings.filter((f) => f.severity === 'critical' || f.severity === 'high').length;
  const pendingCorrective = store.correctiveActions.filter((c) => c.status !== 'verified').length;

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Independent Performance Verification, Evidence Inspection & Audit Compliance"
        periodBadge={`${store.settings.currentAcademicYear} · Audit Cycle`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'REPORTS INSPECTED', value: store.reports.filter((r) => r.status === 'approved' || r.status === 'returned').length, delta: `${store.reports.filter((r) => r.status === 'submitted').length} pending audit`, icon: ClipboardCheck },
          { label: 'TOTAL AUDIT FINDINGS', value: store.auditFindings.length, delta: `${criticalFindings} high/critical`, icon: AlertTriangle },
          { label: 'EVIDENCE VERIFIED', value: `${verifiedEvidence}/${store.evidence.length}`, delta: `${pendingEvidence} pending · ${missingEvidence} missing`, icon: FolderCheck },
          { label: 'PENDING CORRECTIVE ACTIONS', value: pendingCorrective, delta: 'Read-only on submitted records', icon: ShieldCheck },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Audit Findings by Severity" subtitle="Current open and resolved institutional findings" unit="Findings">
          <ComparisonBarChart
            data={[
              { severity: 'Critical', count: store.auditFindings.filter((f) => f.severity === 'critical').length },
              { severity: 'High', count: store.auditFindings.filter((f) => f.severity === 'high').length },
              { severity: 'Medium', count: store.auditFindings.filter((f) => f.severity === 'medium').length },
              { severity: 'Low', count: store.auditFindings.filter((f) => f.severity === 'low').length },
            ]}
            xKey="severity"
            bars={[{ key: 'count', name: 'Findings', color: '#DC4652' }]}
          />
        </ChartCard>
        <ChartCard title="Evidence Verification Breakdown" subtitle="Document verification status across units" unit="Docs">
          <DistributionPieChart
            data={[
              { name: 'Verified', value: verifiedEvidence },
              { name: 'Pending', value: pendingEvidence },
              { name: 'Missing', value: missingEvidence },
            ]}
          />
        </ChartCard>
      </div>

      <PendingActionsCard
        title="Audit Verification & Compliance Queue"
        items={[
          { title: 'Evidence Pending Verification', description: 'Uploaded PDFs & registries awaiting auditor sign-off', count: pendingEvidence, buttonLabel: 'Verify Evidence', tone: 'blue', icon: FolderCheck, onClick: () => navigate('/auditor/evidence/pending') },
          { title: 'Open Critical & High Findings', description: 'Findings requiring unit remediation plans', count: criticalFindings, buttonLabel: 'Inspect Findings', tone: 'rose', icon: AlertTriangle, onClick: () => navigate('/auditor/findings/critical') },
          { title: 'Pending Corrective Actions', description: 'Corrective actions awaiting closure verification', count: pendingCorrective, buttonLabel: 'Track Actions', tone: 'amber', icon: ClipboardCheck, onClick: () => navigate('/auditor/corrective/pending') },
        ]}
      />
    </div>
  );
};

// ------------------------------------------------------------------
// 8. STUDENT DASHBOARD
// ------------------------------------------------------------------
export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: store, isLoading, error, refetch } = useSpmsData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load student portal." onRetry={() => refetch()} />;

  const publishedPlans = store.strategicPlans.filter((p) => p.status === 'published');
  const activeSurveys = store.surveys.filter((s) => s.status === 'active');
  const pendingSurveys = activeSurveys.filter((s) => !s.userResponded).length;
  const studentAnnouncements = store.announcements.filter((a) => a.audience === 'all' || a.audience === 'students');

  return (
    <div className="space-y-6">
      <WelcomeBanner
        title={`Welcome Student, ${user?.fullName}`}
        subtitle="Explore Haramaya University's Published Strategic Plan, Participate in Surveys & Share Suggestions"
        periodBadge={`${store.settings.currentAcademicYear} · Student Portal`}
        onRefresh={() => refetch()}
        metrics={[
          { label: 'PUBLISHED STRATEGIC PLANS', value: publishedPlans.length, delta: '2025–2030 public roadmap', icon: BookOpen },
          { label: 'ACTIVE SURVEYS', value: activeSurveys.length, delta: `${pendingSurveys} awaiting your feedback`, icon: ClipboardCheck },
          { label: 'MY SUGGESTIONS', value: store.suggestions.length, delta: `${store.suggestions.filter((s) => s.status === 'responded' || s.status === 'implemented').length} responded`, icon: MessageSquarePlus },
          { label: 'ANNOUNCEMENTS', value: studentAnnouncements.length, delta: 'Latest university updates', icon: Megaphone },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <h3 className="text-base font-bold text-[#12324D]">University Strategic Priorities (2025–2030)</h3>
            <p className="text-xs text-[#64748B]">Public institutional goals shaping your campus experience</p>
            <div className="mt-4 space-y-3">
              {store.pillars.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1166A5]">{p.code}</span>
                    <span className="text-xs font-bold text-[#16A36A]">{p.achievementPercent}% Progress</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#12324D]">{p.title}</p>
                  <p className="mt-1 text-xs text-[#64748B]">{p.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <QuickActionsCard
            title="Student Participation"
            subtitle="Engage with university planning"
            actions={[
              { title: 'Take Active Survey', subtitle: `${pendingSurveys} pending survey`, icon: ClipboardCheck, color: 'blue', onClick: () => navigate('/student/surveys/active') },
              { title: 'Submit Suggestion', subtitle: 'Propose campus improvements', icon: MessageSquarePlus, color: 'emerald', onClick: () => navigate('/student/suggestions/submit') },
              { title: 'View Strategic Plan', subtitle: 'Pillars & public highlights', icon: BookOpen, color: 'orange', onClick: () => navigate('/student/plan/current') },
              { title: 'Consultations', subtitle: 'Town-halls & events', icon: Users, color: 'purple', onClick: () => navigate('/student/community/consultations') },
            ]}
          />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Latest Public Announcements</h3>
            <div className="mt-3 space-y-3">
              {studentAnnouncements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <p className="text-xs font-bold text-[#12324D]">{a.title}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">{a.content}</p>
                  <p className="mt-1 text-[10px] text-[#1166A5]">{a.publishedBy} · {a.publishedAt}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
