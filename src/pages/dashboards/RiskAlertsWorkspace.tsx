import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, DistributionPieChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { useSpmsData } from '@/hooks/useSpmsData';
import {
  buildExecutiveAnalyticsFallback,
  spmsService,
} from '@/services/spmsService';
import type { ExecutiveAnalyticsPayload } from '@/services/spmsService';
import { exportToCsv } from '@/utils/export';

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

export const RiskAlertsWorkspace: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const analyticsQuery = useQuery({
    queryKey: ['executive-analytics'],
    queryFn: () => spmsService.getExecutiveAnalytics(),
    staleTime: 30000,
  });

  const analytics = useMemo<ExecutiveAnalyticsPayload | undefined>(() => {
    if (!store) return undefined;
    if (analyticsQuery.data) return analyticsQuery.data;
    if (analyticsQuery.error) return buildExecutiveAnalyticsFallback(store);
    return undefined;
  }, [analyticsQuery.data, analyticsQuery.error, store]);

  const [orgUnitId, setOrgUnitId] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [type, setType] = useState('all');
  const [selected, setSelected] = useState<ExecutiveAlertRow | null>(null);
  const [modal, setModal] = useState<'follow-up' | 'comment' | null>(null);
  const [assignedUnitId, setAssignedUnitId] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [directive, setDirective] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const alerts = useMemo(() => {
    if (!analytics) return [];
    const all = analytics.alerts as unknown as ExecutiveAlertRow[];
    return all.filter((alert) => {
      if (orgUnitId !== 'all' && alert.orgUnitId !== orgUnitId) return false;
      if (severity !== 'all' && alert.severity !== severity) return false;
      if (type !== 'all' && alert.type !== type) return false;
      return true;
    });
  }, [analytics, orgUnitId, severity, type]);

  const units = store ? store.orgUnits.filter((unit) => unit.type !== 'university') : [];
  const decisions = store?.decisions || [];
  const linkedDecisions = useMemo(() => {
    if (!store) return [];
    return decisions.filter((decision) =>
      alerts.some((alert) => decision.summary?.includes(alert.id))
    );
  }, [decisions, alerts]);

  const severityCounts = useMemo(
    () => ({
      critical: alerts.filter((alert) => alert.severity === 'critical').length,
      high: alerts.filter((alert) => alert.severity === 'high').length,
      medium: alerts.filter((alert) => alert.severity === 'medium').length,
      low: alerts.filter((alert) => alert.severity === 'low').length,
    }),
    [alerts]
  );

  const openFollowUp = (alert: ExecutiveAlertRow) => {
    setSelected(alert);
    setModal('follow-up');
    setAssignedUnitId(alert.orgUnitId || units[0]?.id || '');
    setOwnerName('');
    setDueDate('');
    setDirective('');
  };

  const openComment = (alert: ExecutiveAlertRow) => {
    setSelected(alert);
    setModal('comment');
    setComment('');
  };

  const handleFollowUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || saving) return;
    if (!assignedUnitId || !ownerName.trim() || !dueDate || !directive.trim()) {
      notify({
        type: 'error',
        title: 'Follow-up Incomplete',
        message: 'Assign a unit, owner, due date and directive before submitting.',
      });
      return;
    }
    setSaving(true);
    try {
      const updated = await spmsService.createExecutiveDecision({
        title: `Follow-up: ${selected.title}`,
        category:
          selected.type === 'DONOR_PROJECT_RISK'
            ? 'DONOR_RISK'
            : selected.type === 'BUDGET_WARNING'
              ? 'BUDGET'
              : 'RISK_MITIGATION',
        summary: `Risk alert ${selected.id} — ${selected.description}`,
        recommendation: directive.trim(),
        assignedUnitId,
        isAiAssisted: false,
        status: 'pending_review',
        assignedAction: `${directive.trim()} (Owner: ${ownerName.trim()})`,
        dueDate,
      });
      await queryClient.invalidateQueries({ queryKey: ['executive-analytics'] });
      await queryClient.invalidateQueries({ queryKey: ['hu-spms-store'] });
      notify({
        type: 'success',
        title: 'Follow-up Assigned',
        message: `${updated.title} assigned to ${updated.assignedUnitName}.`,
      });
      setSelected(null);
      setModal(null);
      setOwnerName('');
      setDueDate('');
      setDirective('');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Assign Follow-up',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || saving) return;
    if (!comment.trim()) {
      notify({ type: 'error', title: 'Comment Required', message: 'Write a comment before submitting.' });
      return;
    }
    setSaving(true);
    try {
      const decision = linkedDecisions.find((item) => item.summary?.includes(selected.id));
      if (decision) {
        await spmsService.commentExecutiveDecision(decision.id, comment.trim());
      } else {
        notify({
          type: 'error',
          title: 'No Follow-up Found',
          message: 'Assign a follow-up action first, then add the comment.',
        });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['hu-spms-store'] });
      notify({ type: 'success', title: 'Comment Recorded', message: 'Your comment was appended to the follow-up decision.' });
      setSelected(null);
      setModal(null);
      setComment('');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Add Comment',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const exportAlerts = () => {
    exportToCsv(
      'hu-risk-alerts',
      alerts.map((alert) => ({
        ID: alert.id,
        Type: alert.type,
        Severity: alert.severity,
        Title: alert.title,
        Description: alert.description,
        Unit: alert.orgUnitName,
        Actual: alert.value ?? '',
        Threshold: alert.threshold ?? '',
        Status: alert.status,
      }))
    );
    notify({ type: 'success', title: 'Risk Register Exported', message: 'Alerts CSV generated.' });
  };

  if (isLoading || !store || !analytics) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Unable to load the institutional risk and alerts workspace." onRetry={() => refetch()} />;

  const columns: TableColumn<ExecutiveAlertRow>[] = [
    { key: 'severity', header: 'Severity', accessor: (alert) => alert.severity, render: (alert) => <StatusBadge status={alert.severity} /> },
    { key: 'type', header: 'Risk Type', accessor: (alert) => alert.type, render: (alert) => alert.type.replace(/_/g, ' ') },
    { key: 'title', header: 'Alert', accessor: (alert) => alert.title, render: (alert) => <span className="font-semibold text-[#12324D]">{alert.title}</span> },
    { key: 'description', header: 'Description', accessor: (alert) => alert.description, render: (alert) => <span className="text-xs text-[#64748B]">{alert.description}</span> },
    { key: 'orgUnitName', header: 'Unit', accessor: (alert) => alert.orgUnitName },
    {
      key: 'value',
      header: 'Actual / Threshold',
      accessor: (alert) => alert.value ?? 0,
      render: (alert) => `${alert.value ?? '—'}% / ${alert.threshold ?? '—'}%`,
    },
    { key: 'status', header: 'Status', accessor: () => 'open', render: () => <StatusBadge status="open" /> },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (alert) => alert.id,
      render: (alert) => (
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => openFollowUp(alert)}
            className="rounded-lg bg-[#1166A5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#07518C]"
          >
            Follow up
          </button>
          <button
            type="button"
            onClick={() => openComment(alert)}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
          >
            Comment
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Risk & Alerts</h2>
          <p className="text-xs text-[#64748B]">
            Central institutional risk workspace generated from configurable thresholds. Alerts auto-clear when the underlying condition resolves.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={exportAlerts}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            Export Register
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Critical Alerts', value: severityCounts.critical, tone: 'text-[#DC4652]', icon: ShieldAlert },
          { label: 'High-Severity Alerts', value: severityCounts.high, tone: 'text-amber-700', icon: AlertTriangle },
          { label: 'Active Follow-ups', value: linkedDecisions.length, tone: 'text-[#1166A5]', icon: UserPlus },
          { label: 'Units Under Review', value: new Set(alerts.map((alert) => alert.orgUnitId)).size, tone: 'text-purple-700', icon: Target },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <div key={tile.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">{tile.label}</p>
                <Icon className={`h-4 w-4 ${tile.tone}`} />
              </div>
              <p className={`mt-1.5 text-2xl font-bold ${tile.tone}`}>{tile.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <ChartCard title="Alert Severity Distribution" subtitle="Current open alerts by severity">
            <DistributionPieChart
              data={[
                { name: 'Critical', value: severityCounts.critical },
                { name: 'High', value: severityCounts.high },
                { name: 'Medium', value: severityCounts.medium },
                { name: 'Low', value: severityCounts.low },
              ]}
            />
          </ChartCard>
        </div>
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Risk Register</h3>
                <p className="text-xs text-[#64748B]">
                  {alerts.length} active alerts · {linkedDecisions.length} with follow-up actions
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by unit"
                  value={orgUnitId}
                  onChange={(event) => setOrgUnitId(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="all">All Units</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by severity"
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <select
                  aria-label="Filter by risk type"
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <option value="all">All Types</option>
                  <option value="KPI_DEVIATION">KPI Deviation</option>
                  <option value="UNDERPERFORMING_OBJECTIVE">Underperforming Objective</option>
                  <option value="OVERDUE_ACTION_PLAN">Overdue Action Plan</option>
                  <option value="DONOR_PROJECT_RISK">Donor Project Risk</option>
                  <option value="BUDGET_WARNING">Budget Warning</option>
                </select>
              </div>
            </div>
            <div className="mt-4">
              {alerts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-[#64748B]">
                  No active alerts match the selected filters.
                </p>
              ) : (
                <DataTable
                  data={alerts}
                  columns={columns}
                  rowKey={(alert) => alert.id}
                  exportFilename="hu-risk-alerts"
                  searchPlaceholder="Search alerts, units or descriptions..."
                />
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#12324D]">Follow-up Decisions</h3>
                <p className="text-xs text-[#64748B]">Executive directives linked to risk alerts</p>
              </div>
              <Sparkles className="h-4 w-4 text-[#1166A5]" />
            </div>
            <div className="mt-4 space-y-3">
              {linkedDecisions.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                  No follow-up decisions linked to active alerts.
                </p>
              )}
              {linkedDecisions.slice(0, 5).map((decision) => (
                <button
                  key={decision.id}
                  type="button"
                  onClick={() => navigate('/executive/decision/history')}
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#1166A5]">{decision.category.replace(/_/g, ' ')}</span>
                    <StatusBadge status={decision.status} />
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#12324D]">{decision.title}</p>
                  <p className="text-[11px] text-[#64748B]">
                    Assigned to {decision.assignedUnitName} · {decision.decidedAt || 'Pending directive'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[11px] text-[#64748B]">
        <span>
          Alerts are generated from verified KPI, objective, action plan and donor records using institutional thresholds
          (KPI {'<'} 80%, objective {'<'} 85%, overdue plans, budget {'>'} 90% or physical variance).
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-[#1166A5]">
          <Calendar className="h-3.5 w-3.5" /> Last refresh {new Date(analytics.generatedAt).toLocaleTimeString()}
        </span>
      </div>

      <Modal
        open={modal === 'follow-up' && Boolean(selected)}
        onClose={() => setModal(null)}
        title="Assign Follow-up Action"
        subtitle={selected?.title}
        size="md"
      >
        <form onSubmit={handleFollowUp} className="space-y-4">
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#12324D]">
            {selected?.description}
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold">Responsible Organizational Unit *</label>
            <select
              required
              value={assignedUnitId}
              onChange={(event) => setAssignedUnitId(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Select a unit</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Follow-up Owner *</label>
            <input
              required
              value={ownerName}
              onChange={(event) => setOwnerName(event.target.value)}
              placeholder="Name and title"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Due Date *</label>
              <input
                required
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-end">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Review required before execution
              </span>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Directive / Corrective Action *</label>
            <textarea
              required
              rows={3}
              value={directive}
              onChange={(event) => setDirective(event.target.value)}
              placeholder="Define the corrective action, owner responsibility and review cadence..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Assign Follow-up'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'comment' && Boolean(selected)} onClose={() => setModal(null)} title="Add Risk Comment" subtitle={selected?.title} size="md">
        <form onSubmit={handleComment} className="space-y-4">
          <textarea
            rows={4}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Record observation, corrective action status or consultation notes..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Add Comment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};