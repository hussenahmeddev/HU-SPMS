import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  ClipboardList,
  Compass,
  DollarSign,
  FileCheck2,
  FileText,
  Flag,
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
  TrendingDown,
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
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ACTOR_ROLES } from '@/constants/roles';
import { SPMS_QUERY_KEY, useSpmsData } from '@/hooks/useSpmsData';
import { DashboardFilterBar, DashboardFilters } from '@/pages/dashboards/DashboardFilterBar';
import { spmsService, buildExecutiveAnalyticsFallback } from '@/services/spmsService';
import type { PerformanceReport } from '@/types/domain';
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
export const ExecutiveDashboardLegacy: React.FC = () => {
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
// 2B. UNIVERSITY PRESIDENT / VICE PRESIDENT DASHBOARD (LIVE ANALYTICS)
// ------------------------------------------------------------------
interface ExecutivePillarRow {
  id: string;
  code: string;
  title: string;
  achievementPercent: number;
  weightPercent: number;
  leadUnitName: string;
  objectiveCount?: number;
  status?: string;
}

interface ExecutiveObjectiveRow {
  id: string;
  code: string;
  title: string;
  assignedUnitId: string;
  assignedUnitName: string;
  targetPercent: number;
  achievementPercent: number;
  status: string;
  pillarId: string;
}

interface ExecutiveOrgRow {
  id: string;
  code: string;
  name: string;
  type: string;
  headName?: string | null;
  performanceScore: number;
  kpiCount: number;
  reportCount: number;
  approvedReportCount: number;
  actionPlanCount: number;
  actionPlanProgress: number;
}

interface ExecutiveActionPlanRow {
  id: string;
  title: string;
  orgUnitId: string;
  orgUnitName: string;
  periodType: string;
  status: string;
  completionPercent: number;
  endDate?: string;
}

interface ExecutiveAlertRow {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  entityType: string;
  entityId: string;
  orgUnitId?: string;
  orgUnitName: string;
  value: number | null;
  threshold: number | null;
  status: string;
}

export const ExecutiveDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();
  const analyticsQuery = useQuery({
    queryKey: ['executive-analytics'],
    queryFn: () => spmsService.getExecutiveAnalytics(),
    staleTime: 30000,
  });

  const analytics = useMemo(() => {
    const snapshot = store;
    if (!snapshot) return undefined;
    if (analyticsQuery.data) return analyticsQuery.data;
    if (analyticsQuery.error) return buildExecutiveAnalyticsFallback(snapshot);
    return undefined;
  }, [analyticsQuery.data, analyticsQuery.error, store]);

  const descendants = useMemo(() => {
    const units = store?.orgUnits || [];
    const childrenByParent = new Map<string, string[]>();
    units.forEach((unit) => {
      if (unit.parentId) childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
    });
    const collect = (rootId: string): Set<string> => {
      const ids = new Set<string>([rootId]);
      const queue = [rootId];
      while (queue.length) {
        const current = queue.pop() as string;
        for (const child of childrenByParent.get(current) || []) {
          if (!ids.has(child)) {
            ids.add(child);
            queue.push(child);
          }
        }
      }
      return ids;
    };
    return filters.orgUnitId === 'all' ? new Set(units.map((unit) => unit.id)) : collect(filters.orgUnitId);
  }, [store, filters.orgUnitId]);

  const view = useMemo(() => {
    if (!store || !analytics) return null;
    const matches = (unitId: string) => filters.orgUnitId === 'all' || descendants.has(unitId);
    const periodOk = (periodType: string) => filters.periodType === 'all' || periodType === filters.periodType;
    const yearOk = (report: PerformanceReport) =>
      filters.academicYear === 'all' || report.academicYear === filters.academicYear;

    const pillars = analytics.pillars as unknown as ExecutivePillarRow[];
    const objectives = analytics.objectives
      .filter((item) => matches(String(item.assignedUnitId))) as unknown as ExecutiveObjectiveRow[];
    const visiblePillarIds = new Set(objectives.map((objective) => objective.pillarId));
    const filteredPillars = pillars.filter(
      (pillar) => filters.orgUnitId === 'all' || visiblePillarIds.has(pillar.id)
    );
    const kpis = analytics.kpis.filter((kpi) => matches(kpi.orgUnitId));
    const actionPlans = analytics.actionPlans
      .filter((plan) => matches(plan.orgUnitId) && periodOk(plan.periodType))
      .map((plan) => ({ ...plan, status: String(plan.status).toLowerCase() })) as ExecutiveActionPlanRow[];
    const donorProjects = analytics.donorProjects.filter((project) => matches(project.orgUnitId));
    const reports = store.reports.filter(
      (report) => matches(report.orgUnitId) && periodOk(report.reportType) && yearOk(report)
    );
    const colleges = (analytics.colleges as unknown as ExecutiveOrgRow[]).filter((unit) =>
      matches(unit.id)
    );
    const directorates = (analytics.directorates as unknown as ExecutiveOrgRow[]).filter((unit) =>
      matches(unit.id)
    );
    const departments = (analytics.departments as unknown as ExecutiveOrgRow[]).filter((unit) =>
      matches(unit.id)
    );
    const alerts = analytics.alerts.filter(
      (alert) =>
        filters.orgUnitId === 'all' ||
        !alert.orgUnitId ||
        descendants.has(String(alert.orgUnitId))
    ) as unknown as ExecutiveAlertRow[];

    const average = (values: number[]) =>
      values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : 0;
    const avgKpi = average(kpis.map((kpi) => Number(kpi.achievementPercent)));
    const weightedPillar = pillars.length
      ? Number(
          (
            pillars.reduce((sum, pillar) => sum + Number(pillar.achievementPercent) * Number(pillar.weightPercent || 0), 0) /
            pillars.reduce((sum, pillar) => sum + Number(pillar.weightPercent || 0), 0)
          ).toFixed(1)
        )
      : avgKpi;
    const totalBudget = donorProjects.reduce((sum, project) => sum + Number(project.approvedBudgetEtb), 0);
    const totalExpenditure = donorProjects.reduce((sum, project) => sum + Number(project.expenditureEtb), 0);
    const budgetUtilization = totalBudget ? Number(((totalExpenditure / totalBudget) * 100).toFixed(1)) : 0;

    const trends = analytics.annualTrends || [];
    const lastTrend = trends.length > 0 ? trends[trends.length - 1] : null;
    const priorTrend = trends.length > 1 ? trends[trends.length - 2] : null;
    const institutionalTrendDelta =
      lastTrend && priorTrend
        ? Number((Number(lastTrend.kpiAchievement) - Number(priorTrend.kpiAchievement)).toFixed(1))
        : 0;
    const collegeAverage = average(colleges.map((unit) => Number(unit.performanceScore)));
    const directorateAverage = average(directorates.map((unit) => Number(unit.performanceScore)));
    const collegeTrendDelta = Number((collegeAverage - avgKpi).toFixed(1));
    const directorateTrendDelta = Number((directorateAverage - avgKpi).toFixed(1));

    return {
      pillars: filteredPillars,
      objectives,
      kpis,
      actionPlans,
      donorProjects,
      reports,
      colleges,
      directorates,
      departments,
      alerts,
      decisions: store.decisions,
      approvedReports: reports.filter((report) => report.status === 'approved'),
      metrics: {
        institutionalPerformancePercent: avgKpi,
        strategicAchievement: weightedPillar,
        strategicObjectivesTotal: objectives.length,
        strategicObjectivesOnTrack: objectives.filter((objective) =>
          ['on_track', 'completed'].includes(objective.status)
        ).length,
        kpiAchievementRate: avgKpi,
        totalKpis: kpis.length,
        underperformingKpis: kpis.filter((kpi) => Number(kpi.achievementPercent) < 80).length,
        annualActionPlanProgress: average(actionPlans.map((plan) => Number(plan.completionPercent))),
        actionPlansTotal: actionPlans.length,
        overdueActionPlans: actionPlans.filter((plan) => plan.status === 'overdue').length,
        collegePerformanceAverage: collegeAverage,
        directoratePerformanceAverage: directorateAverage,
        departmentPerformanceAverage: average(departments.map((unit) => Number(unit.performanceScore))),
        collegeTrendDelta,
        directorateTrendDelta,
        institutionalTrendDelta,
        budgetUtilizationPercent: budgetUtilization,
        approvedBudgetEtb: totalBudget,
        expenditureEtb: totalExpenditure,
        donorProjectsTotal: donorProjects.length,
        delayedDonorProjects: donorProjects.filter((project) => !['completed', 'COMPLETED'].includes(String(project.status))).length,
        approvedReportsCount: reports.filter((report) => report.status === 'approved').length,
        pendingDecisionsCount: store.decisions.filter((decision) => decision.status === 'pending_review').length,
        totalStrategicPlans: store.strategicPlans.length,
      },
    };
  }, [analytics, store, filters, descendants]);

  if (isLoading || !store || !analytics || !view) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load executive dashboard." onRetry={() => refetch()} />;

  const {
    pillars,
    objectives,
    kpis,
    actionPlans,
    donorProjects,
    colleges,
    directorates,
    departments,
    alerts,
    decisions,
    approvedReports,
    metrics,
  } = view;

  const onTrackObjectives = objectives.filter((objective) =>
    ['on_track', 'completed'].includes(objective.status)
  ).length;
  const underperformingObjectives = objectives.filter(
    (objective) => objective.status === 'at_risk' || objective.status === 'delayed'
  );
  const overduePlans = actionPlans.filter((plan) => plan.status === 'overdue');
  const criticalAlerts = alerts.filter((alert) => ['critical', 'high'].includes(alert.severity));
  const pendingDecisions = decisions.filter((decision) => decision.status === 'pending_review');

  const alertDestination = (alert: ExecutiveAlertRow) => {
    if (['KPI_DEVIATION', 'UNDERPERFORMING_OBJECTIVE'].includes(alert.type)) return '/executive/variance';
    if (alert.type === 'OVERDUE_ACTION_PLAN') return '/executive/objective-achievement';
    return '/executive/donor/risks';
  };

  const exportSummary = () => {
    exportToCsv('hu-executive-summary', [
      ...pillars.map((pillar) => ({
        RecordType: 'Pillar',
        Code: pillar.code,
        Name: pillar.title,
        Achievement: `${pillar.achievementPercent}%`,
        Weight: `${pillar.weightPercent}%`,
      })),
      ...objectives.map((objective) => ({
        RecordType: 'Objective',
        Code: objective.code,
        Name: objective.title,
        Achievement: `${objective.achievementPercent}%`,
        Target: `${objective.targetPercent}%`,
        Status: objective.status,
      })),
      ...kpis.map((kpi) => ({
        RecordType: 'KPI',
        Code: kpi.code,
        Name: kpi.title,
        Target: kpi.annualTarget,
        Actual: kpi.currentActual,
        Achievement: `${kpi.achievementPercent}%`,
        Status: kpi.status,
      })),
    ]);
    notify({ type: 'success', title: 'Executive Summary Exported', message: 'Institutional performance CSV generated.' });
  };

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Haramaya University Executive Decision Support — institutional strategic oversight, performance evaluation and risk management"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onExport={exportSummary}
        onRefresh={() => {
          refetch();
          analyticsQuery.refetch();
        }}
        metrics={[
          {
            label: 'INSTITUTIONAL PERFORMANCE',
            value: `${metrics.institutionalPerformancePercent}%`,
            delta: `${metrics.underperformingKpis} KPIs below the 80% threshold`,
            icon: TrendingUp,
          },
          {
            label: 'STRATEGIC ACHIEVEMENT',
            value: `${metrics.strategicAchievement}%`,
            delta: `${onTrackObjectives}/${objectives.length} objectives on track or completed`,
            icon: Compass,
          },
          {
            label: 'KPI ACHIEVEMENT RATE',
            value: `${metrics.kpiAchievementRate}%`,
            delta: `${metrics.totalKpis} KPIs monitored across the institution`,
            icon: Gauge,
          },
          {
            label: 'BUDGET UTILIZATION',
            value: `${metrics.budgetUtilizationPercent}%`,
            delta: `${(metrics.expenditureEtb / 1_000_000).toFixed(1)}M / ${(metrics.approvedBudgetEtb / 1_000_000).toFixed(1)}M ETB`,
            icon: Wallet,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Strategic Achievement',
            value: `${metrics.strategicAchievement}%`,
            sublabel: `${metrics.strategicObjectivesTotal} strategic objectives across the institutional plan`,
            trend: `${onTrackObjectives} on track`,
            progressPercent: Math.round(metrics.strategicAchievement),
            targetLabel: '85% benchmark',
            icon: Compass,
            accent: 'emerald',
            onClick: () => navigate('/executive/objectives'),
          }}
        />
        <StatCard
          item={{
            label: 'Total Strategic Objectives',
            value: metrics.strategicObjectivesTotal,
            sublabel: `${metrics.strategicObjectivesOnTrack} on track / completed · ${underperformingObjectives.length} at risk`,
            trend: underperformingObjectives.length ? 'Action required' : 'On track',
            trendPositive: underperformingObjectives.length === 0,
            progressPercent: metrics.strategicObjectivesTotal
              ? Math.round((onTrackObjectives / metrics.strategicObjectivesTotal) * 100)
              : 0,
            targetLabel: 'Full plan coverage',
            icon: Target,
            accent: 'blue',
            onClick: () => navigate('/executive/objectives'),
          }}
        />
        <StatCard
          item={{
            label: 'KPI Achievement Rate',
            value: `${metrics.kpiAchievementRate}%`,
            sublabel: `${metrics.totalKpis} KPIs · ${metrics.underperformingKpis} underperforming`,
            trend: metrics.underperformingKpis ? 'Needs attention' : 'Healthy',
            trendPositive: metrics.underperformingKpis === 0,
            progressPercent: Math.round(metrics.kpiAchievementRate),
            targetLabel: '80% minimum threshold',
            icon: Gauge,
            accent: 'amber',
            onClick: () => navigate('/executive/variance'),
          }}
        />
        <StatCard
          item={{
            label: 'Annual Action Plan Progress',
            value: `${Math.round(metrics.annualActionPlanProgress)}%`,
            sublabel: `${metrics.actionPlansTotal} action plans · ${metrics.overdueActionPlans} overdue`,
            trend: metrics.overdueActionPlans ? 'Overdue items' : 'On schedule',
            trendPositive: metrics.overdueActionPlans === 0,
            progressPercent: Math.round(metrics.annualActionPlanProgress),
            targetLabel: '80% Q2 milestone',
            icon: ClipboardList,
            accent: 'purple',
            onClick: () => navigate('/executive/objective-achievement'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'College Performance',
            value: `${metrics.collegePerformanceAverage}%`,
            sublabel: `${colleges.length} colleges · ${departments.length} departments`,
            trend: `${metrics.collegeTrendDelta >= 0 ? '+' : ''}${metrics.collegeTrendDelta}% vs institutional avg`,
            trendPositive: metrics.collegeTrendDelta >= 0,
            progressPercent: Math.round(metrics.collegePerformanceAverage),
            targetLabel: '85% benchmark',
            icon: Building2,
            accent: 'blue',
            onClick: () => navigate('/executive/colleges'),
          }}
        />
        <StatCard
          item={{
            label: 'Directorate Performance',
            value: `${metrics.directoratePerformanceAverage}%`,
            sublabel: `${directorates.length} directorates · institutional oversight`,
            trend: `${metrics.directorateTrendDelta >= 0 ? '+' : ''}${metrics.directorateTrendDelta}% vs institutional avg`,
            trendPositive: metrics.directorateTrendDelta >= 0,
            progressPercent: Math.round(metrics.directoratePerformanceAverage),
            targetLabel: '85% benchmark',
            icon: Layers,
            accent: 'emerald',
            onClick: () => navigate('/executive/directorates'),
          }}
        />
        <StatCard
          item={{
            label: 'Budget Utilization',
            value: `${metrics.budgetUtilizationPercent}%`,
            sublabel: `ETB ${metrics.expenditureEtb.toLocaleString()} of ${metrics.approvedBudgetEtb.toLocaleString()} committed`,
            trend: metrics.budgetUtilizationPercent > 90 ? 'Threshold warning' : 'Within controls',
            trendPositive: metrics.budgetUtilizationPercent <= 90,
            progressPercent: Math.round(metrics.budgetUtilizationPercent),
            targetLabel: '90% warning threshold',
            icon: Wallet,
            accent: 'amber',
            onClick: () => navigate('/executive/donor/budget'),
          }}
        />
        <StatCard
          item={{
            label: 'Donor Project Portfolio',
            value: `${metrics.donorProjectsTotal} Grants`,
            sublabel: `${metrics.delayedDonorProjects} at risk · ${metrics.donorProjectsTotal} tracked`,
            trend: metrics.delayedDonorProjects ? 'Monitoring required' : 'Portfolio healthy',
            trendPositive: metrics.delayedDonorProjects === 0,
            progressPercent: Math.round(metrics.budgetUtilizationPercent),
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
            title="University Strategic Performance"
            subtitle="Verified pillar achievement and college/directorate performance for the selected scope"
            quarterRows={pillars.map((pillar) => ({
              label: `${pillar.code}: ${pillar.title}`,
              targetText: `Weight ${pillar.weightPercent}%`,
              deltaText: pillar.status && pillar.status !== 'on_track' ? 'Needs focus' : 'On Track',
              actualText: pillar.leadUnitName,
              percent: pillar.achievementPercent,
            }))}
            yearRows={[
              ...colleges.map((college) => ({
                label: college.name,
                targetText: `Code ${college.code}`,
                deltaText: `${college.kpiCount} KPIs · ${college.approvedReportCount} approved reports`,
                actualText: college.headName || 'College',
                percent: college.performanceScore,
              })),
              ...directorates.map((directorate) => ({
                label: directorate.name,
                targetText: `Code ${directorate.code}`,
                deltaText: `${directorate.actionPlanCount} action plans`,
                actualText: directorate.headName || 'Directorate',
                percent: directorate.performanceScore,
              })),
            ]}
            footerTiles={[
              { label: 'Avg KPI Score', value: `${metrics.institutionalPerformancePercent}%`, tone: 'blue' },
              { label: 'Approved Reports', value: metrics.approvedReportsCount, tone: 'emerald' },
              { label: 'Pending Decisions', value: metrics.pendingDecisionsCount, tone: 'purple' },
              { label: 'At-Risk Items', value: alerts.filter((alert) => ['critical', 'high'].includes(alert.severity)).length, tone: 'amber' },
            ]}
          />
        </div>
        <div className="lg:col-span-4">
          <ActivityFeedCard
            title="Executive Decision & Approval Feed"
            subtitle="Recent institutional governance milestones"
            onViewAll={() => navigate('/executive/decision/history')}
            items={[
              ...decisions.slice(0, 3).map((decision) => ({
                id: decision.id,
                actor: decision.decidedBy || 'Decision Brief',
                action: decision.title,
                badgeText: decision.isAiAssisted ? 'AI-Assisted' : 'Verified Fact',
                timeLabel: decision.decidedAt || 'Pending Review',
                icon: Lightbulb,
                tone: decision.status === 'pending_review' ? ('amber' as const) : ('emerald' as const),
              })),
              ...approvedReports.slice(0, 2).map((report) => ({
                id: report.id,
                actor: report.orgUnitName,
                action: `Approved: ${report.title}`,
                badgeText: `${report.achievementPercent}%`,
                timeLabel: report.reportingPeriod,
                icon: FileCheck2,
                tone: 'blue' as const,
              })),
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Strategic Pillar Achievement"
          subtitle="Pillar performance against the 100% institutional target"
          unit="%">
          <ComparisonBarChart
            data={pillars.map((pillar) => ({
              name: pillar.code,
              achievement: pillar.achievementPercent,
              target: 100,
            }))}
            xKey="name"
            bars={[
              { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
              { key: 'target', name: 'Target (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="College & Directorate Performance"
          subtitle="Unit performance scores against the 85% benchmark"
          unit="%">
          <ComparisonBarChart
            data={[
              ...colleges.map((unit) => ({ name: unit.code.replace(/^COL-/, ''), score: unit.performanceScore, target: 85 })),
              ...directorates.map((unit) => ({ name: unit.code.replace(/^DIR-/, ''), score: unit.performanceScore, target: 85 })),
            ]}
            xKey="name"
            bars={[
              { key: 'score', name: 'Actual Score (%)', color: '#1166A5' },
              { key: 'target', name: 'Target (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="KPI Target vs Actual"
          subtitle="Current actuals against annual targets for key institutional KPIs"
          unit="Value">
          <ComparisonBarChart
            data={kpis.slice(0, 6).map((kpi) => ({
              name: kpi.code,
              target: kpi.annualTarget,
              actual: kpi.currentActual,
            }))}
            xKey="name"
            bars={[
              { key: 'target', name: 'Annual Target', color: '#94A3B8' },
              { key: 'actual', name: 'Current Actual', color: '#1166A5' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Annual Performance Trends"
          subtitle="KPI achievement by reporting period"
          unit="%">
          <TrendLineChart
            data={analytics.annualTrends.map((trend) => ({
              period: trend.period,
              achievement: trend.kpiAchievement,
            }))}
            xKey="period"
            lines={[{ key: 'achievement', name: 'KPI Achievement (%)', color: '#16A36A' }]}
          />
        </ChartCard>
        <div className="lg:col-span-2">
          <ChartCard
            title="Donor Project Performance"
            subtitle="Physical implementation against approved targets"
            unit="%">
            <ComparisonBarChart
              data={donorProjects.map((project) => ({
                name: project.code,
                actual: project.physicalActualPercent,
                target: project.physicalTargetPercent,
              }))}
              xKey="name"
              bars={[
                { key: 'actual', name: 'Physical Actual (%)', color: '#1166A5' },
                { key: 'target', name: 'Physical Target (%)', color: '#E99A21' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Critical Institutional Alerts</h3>
                <p className="text-xs text-[#64748B]">
                  KPI deviations, underperforming objectives, overdue action plans and donor project risks
                </p>
              </div>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-[#DC4652]">
                {alerts.length} alerts
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {alerts.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-[#64748B]">
                  No active institutional alerts for the selected scope.
                </p>
              )}
              {alerts.slice(0, 6).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => navigate(alertDestination(alert))}
                  className="flex w-full flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-left transition hover:border-[#1166A5]/40 hover:bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          alert.severity === 'critical'
                            ? 'bg-rose-100 text-rose-700'
                            : alert.severity === 'high'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {alert.severity}
                      </span>
                      <span className="text-[11px] font-semibold text-[#1166A5]">{alert.type.replace(/_/g, ' ')}</span>
                    </div>
                    <span className="text-[11px] text-[#64748B]">{alert.orgUnitName}</span>
                  </div>
                  <p className="text-sm font-bold text-[#12324D]">{alert.title}</p>
                  <p className="text-xs leading-relaxed text-[#64748B]">{alert.description}</p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#12324D]">
                    {alert.value !== null && <span>Actual: {alert.value}%</span>}
                    {alert.threshold !== null && <span>Threshold: {alert.threshold}%</span>}
                    <span className="inline-flex items-center gap-1 text-[#1166A5]">
                      Review <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Underperforming Objectives</h3>
                  <p className="text-xs text-[#64748B]">Objectives below the 85% on-track threshold</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                  {underperformingObjectives.length}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {underperformingObjectives.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    All objectives are on or above track.
                  </p>
                )}
                {underperformingObjectives.map((objective) => (
                  <button
                    key={objective.id}
                    type="button"
                    onClick={() => navigate('/executive/objectives')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1166A5]">{objective.code}</span>
                      <StatusBadge status={objective.status} />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12324D]">{objective.title}</p>
                    <p className="text-[11px] text-[#64748B]">{objective.assignedUnitName}</p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${objective.achievementPercent < 60 ? 'bg-[#DC4652]' : 'bg-[#E99A21]'}`}
                        style={{ width: `${Math.max(0, Math.min(100, objective.achievementPercent))}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{objective.achievementPercent}% achieved</span>
                      <span>Target {objective.targetPercent}%</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Overdue Action Plans</h3>
                  <p className="text-xs text-[#64748B]">Institutional initiatives past their planned end date</p>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                  {overduePlans.length}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {overduePlans.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No overdue action plans for the selected scope.
                  </p>
                )}
                {overduePlans.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => navigate('/executive/objective-achievement')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1166A5]">{plan.periodType}</span>
                      <StatusBadge status="overdue" />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12324D]">{plan.title}</p>
                    <p className="text-[11px] text-[#64748B]">{plan.orgUnitName}</p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#DC4652]"
                        style={{ width: `${Math.max(0, Math.min(100, plan.completionPercent))}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{plan.completionPercent}% complete</span>
                      <span>Due {plan.endDate || '—'}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Executive Decision Summary</h3>
                <p className="text-xs text-[#64748B]">Pending briefs and recently recorded directives</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/executive/decision/history')}
                className="text-xs font-semibold text-[#1166A5] hover:underline"
              >
                View all
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {decisions.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                  No decision briefs recorded yet.
                </p>
              )}
              {decisions.slice(0, 4).map((decision) => (
                <button
                  key={decision.id}
                  type="button"
                  onClick={() => navigate('/executive/decision/history')}
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#64748B]">
                      {decision.isAiAssisted ? 'AI-Assisted Synthesis' : 'Verified Fact'}
                    </span>
                    <StatusBadge status={decision.status} />
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#12324D]">{decision.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">Assigned to: {decision.assignedUnitName}</p>
                  {decision.decisionNote && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-emerald-700">Directive: {decision.decisionNote}</p>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Recently Approved Reports</h3>
                <p className="text-xs text-[#64748B]">Finalized institutional and unit performance reports</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/executive/reports/historical')}
                className="text-xs font-semibold text-[#1166A5] hover:underline"
              >
                Archive
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {approvedReports.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                  No approved reports for the selected scope yet.
                </p>
              )}
              {approvedReports.slice(0, 5).map((report) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => navigate('/executive/reports/historical')}
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#1166A5]">{report.code}</span>
                    <StatusBadge status="approved" />
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#12324D]">{report.title}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {report.orgUnitName} · {report.reportingPeriod}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#12324D]">
                    <span>{report.achievementPercent}% achievement</span>
                    <span className="inline-flex items-center gap-1 text-[#1166A5]">
                      Review <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <QuickActionsCard
            title="Executive Decision Actions"
            subtitle="High-value governance and oversight actions"
            actions={[
              { title: 'Decision Insights', subtitle: 'Review gaps and AI summaries', icon: Lightbulb, color: 'blue', onClick: () => navigate('/executive/decision/insights') },
              { title: 'University Plan', subtitle: 'Inspect 2025–2030 roadmap', icon: Compass, color: 'emerald', onClick: () => navigate('/executive/strategic-plan') },
              { title: 'Donor Risks', subtitle: 'Monitor delayed projects', icon: AlertTriangle, color: 'orange', onClick: () => navigate('/executive/donor/risks') },
              { title: 'Post Announcement', subtitle: 'Broadcast university notice', icon: Megaphone, color: 'purple', onClick: () => navigate('/executive/announcements') },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TopUnitsCard
            title="Top Performing Colleges & Directorates"
            subtitle="Based on verified KPI and approved report performance"
            onViewAll={() => navigate('/executive/colleges')}
            units={[...colleges, ...directorates]
              .sort((a, b) => b.performanceScore - a.performanceScore)
              .slice(0, 4)
              .map((unit, index) => ({
                code: unit.code.split('-')[1] || 'HU',
                name: unit.name,
                meta: unit.headName || `${unit.kpiCount} KPIs`,
                delta: `${unit.approvedReportCount} approved reports`,
                score: `${unit.performanceScore}%`,
                statusLabel: unit.type || 'Unit',
                tone: index === 0 ? 'amber' : index === 1 ? 'blue' : index === 2 ? 'orange' : 'slate',
              }))}
          />
        </div>
        <div className="lg:col-span-5">
          <PendingActionsCard
            title="Critical Institutional Alerts & Executive Approvals"
            items={[
              {
                title: 'Underperforming Objectives',
                description: 'Strategic objectives below the Q2 trajectory',
                count: underperformingObjectives.length,
                buttonLabel: 'Inspect Gaps',
                tone: 'amber',
                icon: Target,
                onClick: () => navigate('/executive/variance'),
              },
              {
                title: 'Pending Executive Decisions',
                description: 'Action briefs awaiting leadership directive',
                count: pendingDecisions.length,
                buttonLabel: 'Review Briefs',
                tone: 'blue',
                icon: Lightbulb,
                onClick: () => navigate('/executive/decision/insights'),
              },
              {
                title: 'Overdue Action Plans',
                description: 'Institutional initiatives past deadline',
                count: overduePlans.length,
                buttonLabel: 'View Overdue',
                tone: 'rose',
                icon: AlertTriangle,
                onClick: () => navigate('/executive/objective-achievement'),
              },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[11px] text-[#64748B]">
        <span>
          Showing {objectives.length} objectives · {kpis.length} KPIs · {actionPlans.length} action plans ·{' '}
          {colleges.length + directorates.length} organizational units for the selected scope.
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-[#1166A5]">
          <Calendar className="h-3.5 w-3.5" />
          Data refreshed {new Date(analytics.generatedAt).toLocaleTimeString()}
        </span>
      </div>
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
  const { store, filters, setFilters, isLoading, error, refetch } = useFilteredDashboardData();

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load SPDO operational workspace." onRetry={() => refetch()} />;

  const todayIso = new Date().toISOString().slice(0, 10);
  const daysUntil = (date: string): number => {
    const start = new Date(`${todayIso}T00:00:00Z`).getTime();
    const end = new Date(`${date}T00:00:00Z`).getTime();
    if (Number.isNaN(end)) return 0;
    return Math.round((end - start) / 86400000);
  };
  const average = (values: number[]): number =>
    values.length
      ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
      : 0;

  const childrenByParent = new Map<string, string[]>();
  store.orgUnits.forEach((unit) => {
    if (!unit.parentId) return;
    childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
  });
  const scopeIds: Set<string> | null =
    filters.orgUnitId === 'all'
      ? null
      : (() => {
          const ids = new Set<string>([filters.orgUnitId]);
          const queue = [filters.orgUnitId];
          while (queue.length) {
            const current = queue.pop() as string;
            for (const child of childrenByParent.get(current) || []) {
              if (!ids.has(child)) {
                ids.add(child);
                queue.push(child);
              }
            }
          }
          return ids;
        })();
  const inScope = (unitId: string): boolean => !scopeIds || scopeIds.has(unitId);
  const yearOk = (report: PerformanceReport): boolean =>
    filters.academicYear === 'all' || report.academicYear === filters.academicYear;
  const periodOk = (periodType: string): boolean =>
    filters.periodType === 'all' || periodType === filters.periodType;

  const scopedReports = store.reports.filter(
    (report) => inScope(report.orgUnitId) && yearOk(report) && periodOk(report.reportType)
  );
  const scopedKpis = store.kpis.filter((kpi) => inScope(kpi.orgUnitId));
  const scopedPlans = store.actionPlans.filter(
    (plan) => inScope(plan.orgUnitId) && periodOk(plan.periodType)
  );
  const scopedObjectives = store.objectives.filter((objective) => inScope(objective.assignedUnitId));
  const visiblePillarIds = new Set(scopedObjectives.map((objective) => objective.pillarId));
  const scopedPillars = store.pillars.filter((pillar) => !scopeIds || visiblePillarIds.has(pillar.id));
  const scopedActivities = store.activities.filter((activity) => inScope(activity.orgUnitId));
  const scopedProjects = store.donorProjects.filter((project) => inScope(project.orgUnitId));
  const scopedCycles = store.reportingCycles.filter(
    (cycle) => filters.periodType === 'all' || cycle.periodType === filters.periodType
  );

  const effectiveActivityStatus = (activity: (typeof store.activities)[number]) =>
    activity.status !== 'completed' && activity.dueDate && activity.dueDate < todayIso
      ? 'overdue'
      : activity.status;
  const overdueActivities = scopedActivities.filter(
    (activity) => effectiveActivityStatus(activity) === 'overdue'
  );
  const pendingVerificationActivities = scopedActivities.filter(
    (activity) => activity.status === 'completed' && !activity.verifiedBy
  );

  const avgKpi = average(scopedKpis.map((kpi) => Number(kpi.achievementPercent || 0)));
  const avgObjective = average(scopedObjectives.map((objective) => Number(objective.achievementPercent || 0)));
  const avgPlanCompletion = average(scopedPlans.map((plan) => Number(plan.completionPercent || 0)));
  const pillarWeightTotal = scopedPillars.reduce((sum, pillar) => sum + Number(pillar.weightPercent || 0), 0);
  const weightedPillar = pillarWeightTotal
    ? Number(
        (
          scopedPillars.reduce(
            (sum, pillar) => sum + Number(pillar.achievementPercent || 0) * Number(pillar.weightPercent || 0),
            0
          ) / pillarWeightTotal
        ).toFixed(1)
      )
    : avgKpi;

  const publishedPlans = store.strategicPlans.filter((plan) => plan.status === 'published').length;
  const approvedPlans = store.strategicPlans.filter((plan) => plan.status === 'approved').length;
  const underReviewPlans = store.strategicPlans.filter((plan) => plan.status === 'under_review').length;
  const returnedPlans = store.strategicPlans.filter((plan) => plan.status === 'returned').length;
  const draftPlans = store.strategicPlans.filter((plan) => plan.status === 'draft').length;
  const activePlans = store.strategicPlans.filter(
    (plan) => plan.status === 'published' || plan.status === 'approved'
  ).length;

  const submittedReports = scopedReports.filter((report) => report.status === 'submitted');
  const underReviewReports = scopedReports.filter((report) => report.status === 'under_review');
  const returnedReports = scopedReports.filter((report) => report.status === 'returned');
  const approvedReports = scopedReports.filter((report) => report.status === 'approved');
  const draftReports = scopedReports.filter((report) => report.status === 'draft');
  const pendingReviewReports = [...submittedReports, ...underReviewReports];
  const approvalRate = scopedReports.length
    ? Number(((approvedReports.length / scopedReports.length) * 100).toFixed(1))
    : 0;

  const underperformingKpis = scopedKpis
    .filter((kpi) => kpi.achievementPercent < 80)
    .sort((a, b) => a.achievementPercent - b.achievementPercent);
  const criticalKpis = scopedKpis.filter((kpi) => kpi.achievementPercent < 60);
  const overduePlanCount = scopedPlans.filter((plan) => plan.status === 'overdue').length;

  const expectedUnits = store.orgUnits.filter(
    (unit) => unit.type === 'college' || unit.type === 'directorate' || unit.type === 'department'
  );
  const cycleProgressRows = scopedCycles.map((cycle) => {
    const matching = store.reports.filter(
      (report) =>
        report.reportingPeriod === cycle.name ||
        cycle.name.includes(report.reportingPeriod) ||
        report.reportingPeriod.includes(cycle.name)
    );
    const submittedUnitIds = new Set(matching.map((report) => report.orgUnitId));
    const expected = Math.max(expectedUnits.length, submittedUnitIds.size, 1);
    const completion = Math.min(100, Math.round((submittedUnitIds.size / expected) * 100));
    return {
      cycle,
      completion,
      submittedUnits: submittedUnitIds.size,
      expected,
      countdownDays: daysUntil(cycle.submissionDeadline),
    };
  });
  const openCycleRows = cycleProgressRows.filter((row) => row.cycle.status === 'open');
  const cycleCompletion = average(openCycleRows.map((row) => row.completion));
  const upcomingDeadlineRows = [...cycleProgressRows]
    .filter((row) => row.cycle.status !== 'closed')
    .sort((a, b) => a.cycle.submissionDeadline.localeCompare(b.cycle.submissionDeadline));

  const totalBudget = scopedProjects.reduce((sum, project) => sum + Number(project.approvedBudgetEtb || 0), 0);
  const totalExpenditure = scopedProjects.reduce((sum, project) => sum + Number(project.expenditureEtb || 0), 0);
  const budgetUtilization = totalBudget
    ? Number(((totalExpenditure / totalBudget) * 100).toFixed(1))
    : 0;
  const delayedProjects = scopedProjects.filter((project) => project.status === 'delayed').length;

  const pendingEvidence = store.evidence.filter((item) => item.verificationStatus === 'pending').length;
  const verifiedEvidence = store.evidence.filter((item) => item.verificationStatus === 'verified').length;

  const periodSeries = Array.from(new Set(scopedReports.map((report) => report.reportingPeriod)))
    .sort()
    .map((period) => {
      const items = scopedReports.filter((report) => report.reportingPeriod === period);
      const approved = items.filter((report) => report.status === 'approved').length;
      return {
        period: period.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
        achievement: average(items.map((report) => report.achievementPercent)),
        approval: items.length ? Number(((approved / items.length) * 100).toFixed(1)) : 0,
      };
    });

  const reportStatusData = [
    { name: 'Draft', value: draftReports.length },
    { name: 'Submitted', value: submittedReports.length },
    { name: 'Under Review', value: underReviewReports.length },
    { name: 'Returned', value: returnedReports.length },
    { name: 'Approved', value: approvedReports.length },
  ].filter((item) => item.value > 0);

  const unitPerformance = store.orgUnits
    .filter((unit) => unit.type !== 'university' && inScope(unit.id))
    .map((unit) => {
      const unitKpis = store.kpis.filter((kpi) => kpi.orgUnitId === unit.id);
      const unitReports = store.reports.filter((report) => report.orgUnitId === unit.id);
      const approved = unitReports
        .filter((report) => report.status === 'approved')
        .sort((a, b) => a.reportingPeriod.localeCompare(b.reportingPeriod));
      const trendDelta =
        approved.length >= 2
          ? Number(
              (
                approved[approved.length - 1].achievementPercent -
                approved[approved.length - 2].achievementPercent
              ).toFixed(1)
            )
          : Number((unit.performanceScore - 85).toFixed(1));
      return { unit, kpiCount: unitKpis.length, reportCount: unitReports.length, trendDelta };
    })
    .sort((a, b) => b.unit.performanceScore - a.unit.performanceScore);
  const collegeDirectorateUnits = unitPerformance.filter(
    (item) => item.unit.type === 'college' || item.unit.type === 'directorate'
  );

  const alerts: Array<{
    id: string;
    severity: 'critical' | 'high' | 'medium';
    type: string;
    title: string;
    description: string;
    orgUnitName: string;
    destination: string;
  }> = [];
  criticalKpis.slice(0, 3).forEach((kpi) => {
    alerts.push({
      id: `kpi-${kpi.id}`,
      severity: 'critical',
      type: 'KPI_DEVIATION',
      title: `${kpi.code}: ${kpi.title}`,
      description: `Achievement of ${kpi.achievementPercent}% is below the 60% critical threshold.`,
      orgUnitName: kpi.orgUnitName,
      destination: '/planning/monitoring/gaps',
    });
  });
  returnedReports.slice(0, 2).forEach((report) => {
    alerts.push({
      id: `report-${report.id}`,
      severity: 'high',
      type: 'RETURNED_REPORT',
      title: report.title,
      description: `Returned to ${report.orgUnitName} for correction (${report.reportingPeriod}).`,
      orgUnitName: report.orgUnitName,
      destination: '/planning/reports/returned',
    });
  });
  overdueActivities.slice(0, 3).forEach((activity) => {
    alerts.push({
      id: `activity-${activity.id}`,
      severity: 'high',
      type: 'OVERDUE_ACTIVITY',
      title: activity.title,
      description: `Milestone "${activity.milestone}" was due ${activity.dueDate} and is ${activity.progressPercent ?? 0}% complete.`,
      orgUnitName: activity.orgUnitName,
      destination: '/planning/action-plans/overdue',
    });
  });
  openCycleRows
    .filter((row) => row.countdownDays < 0)
    .forEach((row) => {
      alerts.push({
        id: `cycle-${row.cycle.id}`,
        severity: 'high',
        type: 'DEADLINE_OVERDUE',
        title: row.cycle.name,
        description: `Submission deadline ${row.cycle.submissionDeadline} passed with ${row.completion}% unit submission.`,
        orgUnitName: 'Institution-wide',
        destination: '/planning/cycles/deadlines',
      });
    });
  store.strategicPlans
    .filter((plan) => plan.status === 'returned')
    .slice(0, 2)
    .forEach((plan) => {
    alerts.push({
      id: `plan-${plan.id}`,
      severity: 'medium',
      type: 'RETURNED_PLAN',
      title: `${plan.code}: ${plan.title}`,
      description: `Strategic plan was returned for revision${plan.reviewComment ? `: ${plan.reviewComment}` : '.'}`,
      orgUnitName: plan.ownerUnit,
      destination: '/planning/plans/drafts',
    });
  });
  const severityRank = { critical: 0, high: 1, medium: 2 } as const;
  alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  const exportSummary = () => {
    exportToCsv('hu-spdo-planning-summary', [
      ...scopedPillars.map((pillar) => ({
        RecordType: 'Pillar',
        Code: pillar.code,
        Name: pillar.title,
        Actual: `${pillar.achievementPercent}%`,
        Target: '100%',
        Status:
          pillar.achievementPercent >= 80
            ? 'On Track'
            : pillar.achievementPercent >= 60
              ? 'Watch'
              : 'Needs Focus',
      })),
      ...scopedObjectives.map((objective) => ({
        RecordType: 'Objective',
        Code: objective.code,
        Name: objective.title,
        Actual: `${objective.achievementPercent}%`,
        Target: `${objective.targetPercent}%`,
        Status: objective.status,
      })),
      ...scopedKpis.map((kpi) => ({
        RecordType: 'KPI',
        Code: kpi.code,
        Name: kpi.title,
        Actual: `${kpi.currentActual} ${kpi.unitLabel}`,
        Target: `${kpi.annualTarget} ${kpi.unitLabel}`,
        Status: `${kpi.achievementPercent}%`,
      })),
      ...scopedReports.map((report) => ({
        RecordType: 'Report',
        Code: report.code,
        Name: report.title,
        Actual: `${report.achievementPercent}%`,
        Target: `${report.plannedTarget}`,
        Status: report.status,
      })),
    ]);
    notify({
      type: 'success',
      title: 'SPDO Planning Summary Exported',
      message: 'Pillars, objectives, KPIs and reports exported to CSV.',
    });
  };

  return (
    <div className="space-y-6">
      <DashboardFilterBar filters={filters} onChange={setFilters} orgUnits={store.orgUnits} />

      <WelcomeBanner
        title={`Welcome back, ${user?.fullName}`}
        subtitle="Central Strategic Planning, KPI Governance, Consolidation & Reporting Workspace"
        periodBadge={`${store.settings.currentAcademicYear} · ${store.settings.currentQuarter}`}
        onExport={exportSummary}
        onRefresh={() => refetch()}
        metrics={[
          {
            label: 'STRATEGIC PLANS',
            value: `${publishedPlans}/${store.strategicPlans.length}`,
            delta: `${underReviewPlans} under review · ${returnedPlans} returned`,
            icon: Compass,
          },
          {
            label: 'KPI ACHIEVEMENT',
            value: `${avgKpi}%`,
            delta: `${scopedKpis.length} tracked KPIs · ${underperformingKpis.length} below 80%`,
            icon: Gauge,
          },
          {
            label: 'REPORTS IN SCOPE',
            value: scopedReports.length,
            delta: `${approvedReports.length} approved · ${pendingReviewReports.length} awaiting review`,
            icon: FileText,
          },
          {
            label: 'STRATEGIC IMPLEMENTATION',
            value: `${weightedPillar}%`,
            delta: `${scopedPillars.length} pillars · ${scopedObjectives.length} objectives`,
            icon: Target,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Strategic Plans',
            value: store.strategicPlans.length,
            sublabel: `${activePlans} approved/published · ${draftPlans} draft · ${underReviewPlans} under review`,
            trend: returnedPlans ? `${returnedPlans} returned for revision` : `${publishedPlans} published`,
            trendPositive: returnedPlans === 0,
            progressPercent: store.strategicPlans.length
              ? Math.round((activePlans / store.strategicPlans.length) * 100)
              : 0,
            targetLabel: 'Approved & published plans',
            icon: Compass,
            accent: 'blue',
            onClick: () => navigate('/planning/plans'),
          }}
        />
        <StatCard
          item={{
            label: 'Strategic Objectives',
            value: scopedObjectives.length,
            sublabel: `${scopedObjectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length} on track · ${scopedObjectives.filter((o) => o.status === 'at_risk' || o.status === 'delayed').length} at risk`,
            trend: `${avgObjective}% average achievement`,
            trendPositive: avgObjective >= 70,
            progressPercent: Math.round(avgObjective),
            targetLabel: 'Objective achievement',
            icon: Target,
            accent: 'emerald',
            onClick: () => navigate('/planning/objectives/progress'),
          }}
        />
        <StatCard
          item={{
            label: 'KPI Performance',
            value: `${avgKpi}%`,
            sublabel: `${scopedKpis.length} KPIs · ${underperformingKpis.length} below 80% threshold`,
            trend: underperformingKpis.length ? 'Needs attention' : 'Healthy',
            trendPositive: underperformingKpis.length === 0,
            progressPercent: Math.round(avgKpi),
            targetLabel: '80% minimum threshold',
            icon: Gauge,
            accent: 'amber',
            onClick: () => navigate('/planning/kpis'),
          }}
        />
        <StatCard
          item={{
            label: 'Action Plan Progress',
            value: `${avgPlanCompletion}%`,
            sublabel: `${scopedPlans.length} plans · ${overdueActivities.length} overdue activities`,
            trend: overdueActivities.length ? 'Overdue items' : 'On schedule',
            trendPositive: overdueActivities.length === 0,
            progressPercent: Math.round(avgPlanCompletion),
            targetLabel: '100% completion',
            icon: ClipboardList,
            accent: 'purple',
            onClick: () => navigate('/planning/action-plans/status'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          item={{
            label: 'Reports Pending Review',
            value: pendingReviewReports.length,
            sublabel: `${submittedReports.length} submitted · ${underReviewReports.length} under review · ${returnedReports.length} returned`,
            trend: `${approvalRate}% approved`,
            trendPositive: approvalRate >= 60,
            progressPercent: Math.round(approvalRate),
            targetLabel: 'Approval rate',
            icon: FileCheck2,
            accent: 'blue',
            onClick: () => navigate('/planning/reports/pending'),
          }}
        />
        <StatCard
          item={{
            label: 'Reporting Cycle Completion',
            value: `${cycleCompletion}%`,
            sublabel: `${openCycleRows.length} open cycle(s) · ${scopedCycles.length} configured periods`,
            trend: upcomingDeadlineRows[0]
              ? `Next deadline ${upcomingDeadlineRows[0].cycle.submissionDeadline}`
              : 'No active deadlines',
            progressPercent: Math.round(cycleCompletion),
            targetLabel: 'Unit submission rate',
            icon: CalendarClock,
            accent: 'emerald',
            onClick: () => navigate('/planning/cycles/progress'),
          }}
        />
        <StatCard
          item={{
            label: 'Donor Project Portfolio',
            value: scopedProjects.length,
            sublabel: `${delayedProjects} delayed · ${budgetUtilization}% budget utilized`,
            trend: delayedProjects ? 'Monitoring required' : 'Portfolio healthy',
            trendPositive: delayedProjects === 0,
            progressPercent: Math.round(budgetUtilization),
            targetLabel: 'Budget utilization',
            icon: Briefcase,
            accent: 'amber',
            onClick: () => navigate('/planning/donor/projects'),
          }}
        />
        <StatCard
          item={{
            label: 'Evidence & Verification',
            value: pendingEvidence,
            sublabel: `${verifiedEvidence} verified · ${pendingVerificationActivities.length} activity completion(s) pending verification`,
            trend: pendingEvidence ? 'Pending verification' : 'All verified',
            trendPositive: pendingEvidence === 0,
            progressPercent:
              pendingEvidence + verifiedEvidence
                ? Math.round((verifiedEvidence / (pendingEvidence + verifiedEvidence)) * 100)
                : 0,
            targetLabel: 'Verified evidence',
            icon: FolderCheck,
            accent: 'purple',
            onClick: () => navigate('/planning/action-plans/milestones'),
          }}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HorizontalAnalyticsCard
            title="Strategic Performance Analytics"
            subtitle="Pillar achievement & reporting cycle completion for the selected scope"
            quarterRows={scopedPillars.map((pillar) => ({
              label: `${pillar.code} · ${pillar.title}`,
              targetText: `Weight ${pillar.weightPercent}%`,
              deltaText:
                pillar.achievementPercent >= 80
                  ? 'On Track'
                  : pillar.achievementPercent >= 60
                    ? 'Watch'
                    : 'Needs Focus',
              actualText: `${pillar.achievementPercent}% achieved`,
              percent: pillar.achievementPercent,
            }))}
            yearRows={cycleProgressRows.slice(0, 5).map((row) => ({
              label: row.cycle.name,
              targetText: `Due ${row.cycle.submissionDeadline}`,
              deltaText: row.cycle.status.toUpperCase(),
              actualText: `${row.completion}% complete (${row.submittedUnits}/${row.expected} units)`,
              percent: row.completion,
            }))}
            footerTiles={[
              { label: 'Active Plans', value: activePlans, tone: 'blue' },
              { label: 'Avg KPI Score', value: `${avgKpi}%`, tone: 'emerald' },
              { label: 'Total KPIs', value: scopedKpis.length, tone: 'purple' },
              { label: 'Overdue Items', value: overdueActivities.length + overduePlanCount, tone: 'amber' },
            ]}
          />
        </div>
        <div className="lg:col-span-4">
          <ActivityFeedCard
            title="Recent Submissions & Reviews"
            subtitle="Latest unit report activity in the selected scope"
            onViewAll={() => navigate('/planning/reports')}
            items={scopedReports.slice(0, 5).map((report) => ({
              id: report.id,
              actor: report.submittedBy,
              action: `updated ${report.code} (${report.orgUnitName})`,
              badgeText: report.status.toUpperCase(),
              timeLabel: report.reportingPeriod,
              icon: FileText,
              tone:
                report.status === 'approved'
                  ? ('emerald' as const)
                  : report.status === 'returned'
                    ? ('rose' as const)
                    : ('blue' as const),
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title="Strategic Pillar Achievement"
          subtitle="Weighted pillar achievement against the 100% institutional target"
          unit="%"
        >
          <ComparisonBarChart
            data={scopedPillars.map((pillar) => ({
              name: pillar.code,
              achievement: pillar.achievementPercent,
              target: 100,
            }))}
            xKey="name"
            bars={[
              { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
              { key: 'target', name: 'Target (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="KPI Target vs Actual"
          subtitle="Current actual values against annual targets for monitored KPIs"
          unit="Value"
        >
          <ComparisonBarChart
            data={scopedKpis.slice(0, 8).map((kpi) => ({
              name: kpi.code,
              target: kpi.annualTarget,
              actual: kpi.currentActual,
            }))}
            xKey="name"
            bars={[
              { key: 'target', name: 'Annual Target', color: '#94A3B8' },
              { key: 'actual', name: 'Current Actual', color: '#1166A5' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="College & Directorate Performance"
          subtitle="Unit performance scores against the 85% institutional benchmark"
          unit="%"
        >
          <ComparisonBarChart
            data={collegeDirectorateUnits.map((item) => ({
              name: item.unit.code.replace(/^(COL|DIR)-/, ''),
              score: item.unit.performanceScore,
              target: 85,
            }))}
            xKey="name"
            bars={[
              { key: 'score', name: 'Actual Score (%)', color: '#1166A5' },
              { key: 'target', name: 'Benchmark (85%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Quarterly & Annual Performance Trend"
          subtitle="Average report achievement and approval rate across reporting periods"
          unit="%"
        >
          <TrendLineChart
            data={periodSeries}
            xKey="period"
            lines={[
              { key: 'achievement', name: 'Average Achievement (%)', color: '#1166A5' },
              { key: 'approval', name: 'Approval Rate (%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Reporting Completion by Cycle"
          subtitle="Unit submission completion for configured reporting periods"
          unit="%"
        >
          <ComparisonBarChart
            data={cycleProgressRows.map((row) => ({
              name: row.cycle.name.replace('FY 2026/27 ', ''),
              completion: row.completion,
              target: 100,
            }))}
            xKey="name"
            bars={[
              { key: 'completion', name: 'Completion (%)', color: '#1166A5' },
              { key: 'target', name: 'Target (100%)', color: '#16A36A' },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Report Status Distribution"
          subtitle="Review workflow status of reports in the selected scope"
        >
          <DistributionPieChart data={reportStatusData} height={240} />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Upcoming Reporting Deadlines</h3>
                  <p className="text-xs text-[#64748B]">Open and upcoming reporting cycles by submission deadline</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/planning/cycles/deadlines')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1166A5] hover:underline"
                >
                  Manage <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {upcomingDeadlineRows.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No open or upcoming reporting deadlines for the selected filter.
                  </p>
                )}
                {upcomingDeadlineRows.slice(0, 5).map((row) => (
                  <button
                    key={row.cycle.id}
                    type="button"
                    onClick={() => navigate('/planning/cycles/deadlines')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#12324D]">{row.cycle.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.countdownDays < 0
                            ? 'bg-rose-100 text-rose-700'
                            : row.countdownDays <= 14
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {row.countdownDays < 0
                          ? `${Math.abs(row.countdownDays)} day(s) overdue`
                          : row.countdownDays === 0
                            ? 'Due today'
                            : `${row.countdownDays} day(s) left`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      {row.cycle.periodType.toUpperCase()} · Deadline {row.cycle.submissionDeadline} · {row.cycle.status.toUpperCase()}
                    </p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${row.completion >= 80 ? 'bg-[#16A36A]' : row.completion >= 50 ? 'bg-amber-500' : 'bg-[#DC4652]'}`}
                        style={{ width: `${row.completion}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{row.completion}% units submitted</span>
                      <span>{row.submittedUnits}/{row.expected} units</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Reports Requiring Review</h3>
                  <p className="text-xs text-[#64748B]">Submitted and under-review unit reports awaiting SPDO action</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/planning/reports/pending')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1166A5] hover:underline"
                >
                  Review <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {pendingReviewReports.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No reports are awaiting review for the selected scope.
                  </p>
                )}
                {pendingReviewReports.slice(0, 5).map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => navigate('/planning/reports/pending')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1166A5]">{report.code}</span>
                      <StatusBadge status={report.status} />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12324D]">{report.title}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {report.orgUnitName} · {report.reportingPeriod} · Submitted by {report.submittedBy}
                    </p>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{report.achievementPercent}% achievement</span>
                      <span>Target {report.plannedTarget}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Underperforming KPIs</h3>
                  <p className="text-xs text-[#64748B]">Indicators below the 80% achievement threshold</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                  {underperformingKpis.length}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {underperformingKpis.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    All KPIs in scope are at or above the 80% threshold.
                  </p>
                )}
                {underperformingKpis.slice(0, 5).map((kpi) => (
                  <button
                    key={kpi.id}
                    type="button"
                    onClick={() => navigate('/planning/monitoring/gaps')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1166A5]">{kpi.code}</span>
                      <StatusBadge status={kpi.status} />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12324D]">{kpi.title}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {kpi.orgUnitName} · {(kpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better'}
                    </p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${kpi.achievementPercent < 60 ? 'bg-[#DC4652]' : 'bg-[#E99A21]'}`}
                        style={{ width: `${Math.max(0, Math.min(100, kpi.achievementPercent))}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{kpi.achievementPercent}% achieved</span>
                      <span>Actual {kpi.currentActual} {kpi.unitLabel} / Target {kpi.q2Target} {kpi.unitLabel}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Overdue Activities & Milestones</h3>
                  <p className="text-xs text-[#64748B]">Activities past their due date and not yet completed</p>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                  {overdueActivities.length}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {overdueActivities.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No overdue activities for the selected scope.
                  </p>
                )}
                {overdueActivities.slice(0, 5).map((activity) => (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => navigate('/planning/action-plans/overdue')}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#1166A5]">{activity.orgUnitName}</span>
                      <StatusBadge status="overdue" />
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12324D]">{activity.title}</p>
                    <p className="text-[11px] text-[#64748B]">
                      Milestone: {activity.milestone} · Due {activity.dueDate}
                    </p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#DC4652]"
                        style={{ width: `${Math.max(0, Math.min(100, activity.progressPercent ?? 0))}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-semibold text-[#12324D]">
                      <span>{activity.progressPercent ?? 0}% progress</span>
                      <span>Owner: {activity.ownerName}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Institutional Alerts</h3>
                <p className="text-xs text-[#64748B]">KPI deviations, returned reports, overdue activities and deadlines</p>
              </div>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-[#DC4652]">
                {alerts.length} alerts
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {alerts.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                  No active alerts for the selected scope.
                </p>
              )}
              {alerts.slice(0, 6).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => navigate(alert.destination)}
                  className="flex w-full flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        alert.severity === 'critical'
                          ? 'bg-rose-100 text-rose-700'
                          : alert.severity === 'high'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[10px] font-semibold text-[#1166A5]">{alert.type.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-xs font-bold text-[#12324D]">{alert.title}</p>
                  <p className="text-[11px] leading-relaxed text-[#64748B]">{alert.description}</p>
                  <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>{alert.orgUnitName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1166A5]">
                      Review <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <h3 className="text-base font-bold text-[#12324D]">Strategic Plan Lifecycle</h3>
            <p className="text-xs text-[#64748B]">Institutional strategic plans by workflow stage</p>
            <div className="mt-4 space-y-2.5">
              {[
                { label: 'Draft', value: draftPlans, tone: 'bg-slate-400', path: '/planning/plans/drafts' },
                { label: 'Under Review', value: underReviewPlans, tone: 'bg-amber-500', path: '/planning/plans/review' },
                { label: 'Approved', value: approvedPlans, tone: 'bg-[#1166A5]', path: '/planning/plans/approved' },
                { label: 'Published', value: publishedPlans, tone: 'bg-[#16A36A]', path: '/planning/plans/published' },
                {
                  label: 'Archived',
                  value: store.strategicPlans.filter((plan) => plan.status === 'archived').length,
                  tone: 'bg-slate-300',
                  path: '/planning/plans/archived',
                },
              ].map((row) => (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2 font-semibold text-[#12324D]">
                    <span className={`h-2 w-2 rounded-full ${row.tone}`} />
                    {row.label}
                  </span>
                  <span className="font-bold text-[#1166A5]">{row.value}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Strategic Management Actions"
            subtitle="Frequently used SPDO planning and reporting tools"
            actions={[
              {
                title: 'Create Strategic Plan',
                subtitle: 'Author new institutional roadmap',
                icon: Compass,
                color: 'blue',
                onClick: () => navigate('/planning/plans/create'),
              },
              {
                title: 'Register KPI',
                subtitle: 'Define targets & baselines',
                icon: Gauge,
                color: 'emerald',
                onClick: () => navigate('/planning/kpis/create'),
              },
              {
                title: 'Generate Reports',
                subtitle: 'Quarterly, midterm & annual PDF/Excel',
                icon: BarChart3,
                color: 'orange',
                onClick: () => navigate('/planning/generate/quarterly'),
              },
              {
                title: 'Manage Cycles',
                subtitle: 'Set reporting deadlines & reminders',
                icon: CalendarClock,
                color: 'purple',
                onClick: () => navigate('/planning/cycles'),
              },
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <TopUnitsCard
            title="Top Performing Units"
            subtitle="Ranked by actual implementation score in the selected scope"
            onViewAll={() => navigate('/planning/monitoring/institutional')}
            units={unitPerformance.slice(0, 4).map((item, idx) => ({
              code: item.unit.code.split('-')[1] || 'HU',
              name: item.unit.name,
              meta: `${item.kpiCount} KPIs · ${item.reportCount} reports`,
              delta: `${item.trendDelta >= 0 ? '+' : ''}${item.trendDelta}%`,
              score: `${item.unit.performanceScore}%`,
              statusLabel: item.unit.type,
              tone: idx === 0 ? 'amber' : idx === 1 ? 'blue' : idx === 2 ? 'orange' : 'slate',
            }))}
          />
        </div>
      </div>

      <PendingActionsCard
        title="Pending Reports and Approvals"
        subtitle="Items requiring immediate SPDO attention in the selected scope"
        items={[
          {
            title: 'Reports Requiring Review',
            description: 'Submitted and under-review unit reports awaiting SPDO review and approval',
            count: pendingReviewReports.length,
            buttonLabel: 'Review now',
            tone: 'amber',
            icon: ClipboardCheck,
            onClick: () => navigate('/planning/reports/pending'),
          },
          {
            title: 'Underperforming KPIs',
            description: 'Indicators below the 80% threshold requiring corrective intervention',
            count: underperformingKpis.length,
            buttonLabel: 'Inspect KPIs',
            tone: 'blue',
            icon: Gauge,
            onClick: () => navigate('/planning/monitoring/gaps'),
          },
          {
            title: 'Returned & Overdue Items',
            description: 'Returned reports, overdue plans and overdue implementation activities',
            count: returnedReports.length + overduePlanCount + overdueActivities.length,
            buttonLabel: 'View issues',
            tone: 'rose',
            icon: AlertTriangle,
            onClick: () => navigate('/planning/action-plans/overdue'),
          },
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
