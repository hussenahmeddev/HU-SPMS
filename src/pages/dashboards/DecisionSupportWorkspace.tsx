import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
  UserPlus,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart, TrendLineChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { useSpmsData } from '@/hooks/useSpmsData';
import { buildExecutiveAnalyticsFallback, spmsService } from '@/services/spmsService';
import { DecisionItem, OrgUnit } from '@/types/domain';
import { exportToCsv } from '@/utils/export';

interface GapItem {
  id: string;
  severity: 'critical' | 'high' | 'medium';
  type: string;
  title: string;
  description: string;
  orgUnitId: string;
  orgUnitName: string;
  suggestedAction: string;
}

interface DecisionSupportWorkspaceProps {
  mode?: 'insights' | 'trends' | 'ai-summaries' | 'history';
}

export const DecisionSupportWorkspace: React.FC<DecisionSupportWorkspaceProps> = ({ mode: initialMode = 'insights' }) => {
  const { user, hasPermission } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const analyticsQuery = useQuery({
    queryKey: ['executive-analytics'],
    queryFn: () => spmsService.getExecutiveAnalytics(),
    staleTime: 30000,
  });
  const analytics = useMemo(() => {
    if (!store) return undefined;
    if (analyticsQuery.data) return analyticsQuery.data;
    if (analyticsQuery.error) return buildExecutiveAnalyticsFallback(store);
    return undefined;
  }, [analyticsQuery.data, analyticsQuery.error, store]);

  const [mode, setMode] = useState<'insights' | 'trends' | 'ai-summaries' | 'history'>(initialMode);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [briefOpen, setBriefOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [recordStatus, setRecordStatus] = useState<DecisionItem['status']>('decided');
  const [recordNote, setRecordNote] = useState('');
  const [recordMeetingRef, setRecordMeetingRef] = useState('');
  const [recordAction, setRecordAction] = useState('');
  const [recordDueDate, setRecordDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DecisionItem['category']>('risk_mitigation');
  const [summary, setSummary] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [assignedUnitId, setAssignedUnitId] = useState('');
  const [isAiAssisted, setIsAiAssisted] = useState(false);
  const [briefMeetingRef, setBriefMeetingRef] = useState('');
  const [briefAction, setBriefAction] = useState('');
  const [briefDueDate, setBriefDueDate] = useState('');

  const units: OrgUnit[] = store ? store.orgUnits.filter((unit) => unit.type !== 'university') : [];
  const decisions: DecisionItem[] = store?.decisions || [];

  const gaps = useMemo<GapItem[]>(() => {
    if (!store) return [];
    const result: GapItem[] = [];
    store.objectives
      .filter((objective) => objective.status === 'at_risk' || objective.status === 'delayed')
      .forEach((objective) => {
        result.push({
          id: `objective-${objective.id}`,
          severity: objective.status === 'delayed' ? 'critical' : 'high',
          type: 'Underperforming objective',
          title: `${objective.code} is ${objective.status.replace('_', ' ')}`,
          description: `${objective.title} is at ${objective.achievementPercent}% against a ${objective.targetPercent}% target in ${objective.assignedUnitName}.`,
          orgUnitId: objective.assignedUnitId,
          orgUnitName: objective.assignedUnitName,
          suggestedAction: 'Revisit milestones, reallocate contingency and require a 30-day corrective action plan.',
        });
      });
    store.kpis
      .filter((kpi) => kpi.achievementPercent < 80)
      .forEach((kpi) => {
        result.push({
          id: `kpi-${kpi.id}`,
          severity: kpi.achievementPercent < 60 ? 'critical' : 'high',
          type: 'KPI deviation',
          title: `${kpi.code} missed its institutional target`,
          description: `${kpi.title} is at ${kpi.achievementPercent}% against an annual target of ${kpi.annualTarget}.`,
          orgUnitId: kpi.orgUnitId,
          orgUnitName: kpi.orgUnitName,
          suggestedAction: 'Assign a focal owner, validate data quality and schedule a follow-up review.',
        });
      });
    store.actionPlans
      .filter((plan) => plan.status === 'overdue')
      .forEach((plan) => {
        result.push({
          id: `plan-${plan.id}`,
          severity: 'high',
          type: 'Overdue action plan',
          title: `Overdue action plan: ${plan.title}`,
          description: `The plan for ${plan.orgUnitName} stands at ${plan.completionPercent}% completion.`,
          orgUnitId: plan.orgUnitId,
          orgUnitName: plan.orgUnitName,
          suggestedAction: 'Confirm the revised end date, re-baseline the plan and escalate to the responsible executive.',
        });
      });
    store.donorProjects.forEach((project) => {
      const atRisk =
        project.status === 'delayed' ||
        project.status === 'suspended' ||
        project.physicalActualPercent < project.physicalTargetPercent ||
        project.expenditureEtb > project.approvedBudgetEtb;
      if (atRisk) {
        result.push({
          id: `donor-${project.id}`,
          severity: project.expenditureEtb > project.approvedBudgetEtb ? 'critical' : 'high',
          type: 'Donor project risk',
          title: `Donor project risk: ${project.code}`,
          description: `${project.title} is at ${project.physicalActualPercent}% physical completion against ${project.physicalTargetPercent}% target, with ${Math.round((project.expenditureEtb / project.approvedBudgetEtb) * 100)}% budget utilization.`,
          orgUnitId: project.orgUnitId,
          orgUnitName: project.orgUnitName,
          suggestedAction: 'Coordinate with the donor, review the budget variance and document a recovery milestone.',
        });
      }
    });
    if (analytics) {
      (analytics.alerts as Array<Record<string, unknown>>).forEach((alert) => {
        if (!String(alert.type).startsWith('BUDGET')) return;
        result.push({
          id: `budget-${alert.id}`,
          severity: alert.severity === 'critical' ? 'critical' : 'high',
          type: 'Budget warning',
          title: String(alert.title),
          description: String(alert.description),
          orgUnitId: String(alert.orgUnitId || ''),
          orgUnitName: String(alert.orgUnitName || 'Haramaya University'),
          suggestedAction: 'Review expenditure commitments and require budget variance reports from each recipient.',
        });
      });
    }
    const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2 };
    return result.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  }, [store, analytics]);

  const opportunities = useMemo(() => {
    if (!store) return [];
    return [
      ...store.objectives
        .filter((objective) => objective.status === 'completed' || objective.achievementPercent >= 100)
        .map((objective) => ({
          id: `obj-${objective.id}`,
          title: `${objective.code} delivered`,
          description: `${objective.title} reached ${objective.achievementPercent}% achievement in ${objective.assignedUnitName}.`,
          orgUnitName: objective.assignedUnitName,
        })),
      ...store.kpis
        .filter((kpi) => kpi.achievementPercent >= 100)
        .map((kpi) => ({
          id: `kpi-${kpi.id}`,
          title: `${kpi.code} exceeds target`,
          description: `${kpi.title} reached ${kpi.achievementPercent}% against an annual target of ${kpi.annualTarget}.`,
          orgUnitName: kpi.orgUnitName,
        })),
    ].slice(0, 8);
  }, [store]);

  const trends = useMemo(() => {
    if (!analytics) return [] as Array<{ period: string; kpiAchievement: number; measurementCount: number }>;
    if (analytics.annualTrends && analytics.annualTrends.length) return analytics.annualTrends;
    const map = new Map<string, number[]>();
    store?.kpiMeasurements.forEach((measurement) => {
      map.set(measurement.periodLabel, [...(map.get(measurement.periodLabel) || []), measurement.achievementPercent]);
    });
    return Array.from(map.entries()).map(([period, values]) => ({
      period,
      kpiAchievement: Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)),
      measurementCount: values.length,
    }));
  }, [analytics, store]);

  const aiSummary = useMemo(() => {
    if (!store || !analytics) return '';
    const avgKpi = analytics.metrics.kpiAchievementRate;
    const underKpis = analytics.metrics.underperformingKpis;
    const onTrack = analytics.metrics.strategicObjectivesOnTrack;
    const totalObjectives = analytics.metrics.strategicObjectivesTotal;
    const planProgress = analytics.metrics.annualActionPlanProgress;
    const overduePlans = analytics.metrics.overdueActionPlans;
    const budgetUtil = analytics.metrics.budgetUtilizationPercent;
    const donorRisks = analytics.alerts.filter((alert) => String(alert.type) === 'DONOR_PROJECT_RISK').length;
    const periods = analytics.annualTrends.map((trend) => trend.period).join(', ') || 'current reporting period';
    return [
      `AI-assisted synthesis of verified institutional data for ${store.settings.currentAcademicYear}.`,
      `KPI achievement is ${avgKpi}% across ${analytics.metrics.totalKpis} KPIs, with ${underKpis} KPIs below the 80% threshold.`,
      `${onTrack} of ${totalObjectives} strategic objectives are on track or completed; ${Math.max(0, totalObjectives - onTrack)} require attention.`,
      `Annual action plan progress is ${planProgress}% across ${analytics.metrics.actionPlansTotal} plans, with ${overduePlans} overdue.`,
      `Donor portfolio budget utilization is ${budgetUtil}% across ${analytics.metrics.donorProjectsTotal} projects; ${donorRisks} donor risk alerts are active.`,
      `Source periods: ${periods}. Figures are derived from verified KPI, objective, action plan and donor records.`,
      'This is an AI-assisted synthesis for executive review. It does not create an institutional decision or approval.',
    ].join('\n');
  }, [store, analytics]);

  const filteredDecisions = useMemo(() => {
    return decisions.filter((decision) => {
      if (statusFilter !== 'all' && decision.status !== statusFilter) return false;
      if (search.trim()) {
        const haystack = `${decision.title} ${decision.summary} ${decision.recommendation} ${decision.assignedUnitName}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [decisions, statusFilter, search]);

  const openDecision = (decision: DecisionItem) => {
    setDetailId(decision.id);
    setRecordStatus(decision.status === 'pending_review' ? 'decided' : decision.status);
    setRecordMeetingRef(decision.meetingReference || '');
    setRecordAction(decision.assignedAction || '');
    setRecordDueDate(decision.dueDate || '');
    setRecordNote('');
    setCommentText('');
  };

  const openBrief = (gap?: GapItem) => {
    setTitle(gap ? `Follow-up: ${gap.title}` : 'Executive decision brief');
    setCategory(gap?.type.includes('Donor') ? 'risk_mitigation' : 'risk_mitigation');
    setSummary(gap?.description || '');
    setRecommendation(gap?.suggestedAction || '');
    setAssignedUnitId(gap?.orgUnitId || units[0]?.id || '');
    setIsAiAssisted(false);
    setBriefMeetingRef('');
    setBriefAction('');
    setBriefDueDate('');
    setBriefOpen(true);
  };

  const openAiBrief = () => {
    setTitle('AI-assisted executive decision brief');
    setCategory('risk_mitigation');
    setSummary(aiSummary);
    setRecommendation('Review the synthesized gaps, approve or amend the recommended corrective actions, and assign responsible units.');
    setAssignedUnitId(units[0]?.id || '');
    setIsAiAssisted(true);
    setBriefMeetingRef('');
    setBriefAction('');
    setBriefDueDate('');
    setBriefOpen(true);
  };

  const submitBrief = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !summary.trim() || !recommendation.trim() || !assignedUnitId || saving) return;
    setSaving(true);
    try {
      const created = await spmsService.createExecutiveDecision({
        title: title.trim(),
        category,
        summary: summary.trim(),
        recommendation: recommendation.trim(),
        assignedUnitId,
        isAiAssisted,
        status: 'pending_review',
        meetingReference: briefMeetingRef.trim() || undefined,
        assignedAction: briefAction.trim() || undefined,
        dueDate: briefDueDate || undefined,
      });
      await refetch();
      notify({ type: 'success', title: 'Decision Brief Created', message: created.title });
      setBriefOpen(false);
    } catch (err) {
      notify({ type: 'error', title: 'Unable to Create Brief', message: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const submitComment = async (decisionId: string) => {
    if (!commentText.trim() || saving) return;
    setSaving(true);
    try {
      await spmsService.commentExecutiveDecision(decisionId, commentText.trim());
      setCommentText('');
      await refetch();
      notify({ type: 'success', title: 'Comment Recorded', message: 'The comment was appended to the decision record.' });
    } catch (err) {
      notify({ type: 'error', title: 'Unable to Add Comment', message: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const submitDecision = async (decisionId: string) => {
    if (!recordNote.trim() || saving) return;
    setSaving(true);
    try {
      await spmsService.recordExecutiveDecision(
        decisionId,
        recordStatus,
        recordNote.trim(),
        user?.fullName || 'Executive',
        {
          meetingReference: recordMeetingRef,
          assignedAction: recordAction,
          dueDate: recordDueDate,
        }
      );
      setRecordNote('');
      await refetch();
      notify({ type: 'success', title: 'Decision Recorded', message: 'The executive decision, follow-up action and rationale were saved.' });
    } catch (err) {
      notify({ type: 'error', title: 'Unable to Record Decision', message: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const exportInsights = () => {
    exportToCsv(
      'hu-decision-insights',
      gaps.map((gap) => ({
        ID: gap.id,
        Type: gap.type,
        Severity: gap.severity,
        Title: gap.title,
        Description: gap.description,
        Unit: gap.orgUnitName,
        SuggestedAction: gap.suggestedAction,
      }))
    );
    notify({ type: 'success', title: 'Decision Insights Exported', message: 'Gap register CSV generated.' });
  };

  if (isLoading || !store || !analytics) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Unable to load executive decision support." onRetry={() => refetch()} />;

  const detail = decisions.find((decision) => decision.id === detailId) || null;

  const columns: TableColumn<DecisionItem>[] = [
    { key: 'title', header: 'Decision Brief', accessor: (d) => `${d.title} ${d.category}`, render: (d) => (
      <div>
        <p className="font-semibold text-[#12324D]">{d.title}</p>
        <p className="text-[11px] text-[#64748B]">{d.category.replace(/_/g, ' ')}{d.isAiAssisted ? ' · AI-assisted' : ''}</p>
      </div>
    ) },
    { key: 'assignedUnitName', header: 'Responsible Unit', accessor: (d) => d.assignedUnitName },
    {
      key: 'assignedAction',
      header: 'Assigned Action & Deadline',
      accessor: (d) => `${d.assignedAction || ''} ${d.dueDate || ''}`,
      render: (d) => (
        <div className="text-[11px]">
          <p className="font-medium text-[#12324D]">{d.assignedAction || 'No follow-up action recorded'}</p>
          <p className="text-[#64748B]">
            {d.dueDate ? `Due ${d.dueDate}` : 'No deadline'}
            {d.dueDate && d.status !== 'closed' && d.dueDate < new Date().toISOString().slice(0, 10) && (
              <span className="ml-1 font-semibold text-[#DC4652]">· Overdue</span>
            )}
          </p>
        </div>
      ),
    },
    { key: 'meetingReference', header: 'Meeting Reference', accessor: (d) => d.meetingReference || '', render: (d) => d.meetingReference || <span className="text-[11px] text-[#64748B]">—</span> },
    { key: 'status', header: 'Status', accessor: (d) => d.status, render: (d) => <StatusBadge status={d.status} /> },
    {
      key: 'decidedBy',
      header: 'Decided By',
      accessor: (d) => `${d.decidedBy || ''} ${d.decidedAt || ''}`,
      render: (d) =>
        d.decidedBy ? (
          <div className="text-[11px]">
            <p className="font-medium text-[#12324D]">{d.decidedBy}</p>
            <p className="text-[#64748B]">{d.decidedAt || ''}</p>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">Pending review</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (d) => d.id,
      render: (d) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openDecision(d);
          }}
          className="rounded-lg bg-[#1166A5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#07518C]"
        >
          Open
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Executive Decision Support</h2>
          <p className="text-xs text-[#64748B]">
            Performance insights, strategic trends, AI-assisted summaries and a traceable decision history.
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
            onClick={exportInsights}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            Export Insights
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['insights', 'Performance Insights'],
            ['trends', 'Strategic Trends'],
            ['ai-summaries', 'AI-Assisted Summaries'],
            ['history', 'Decision History'],
          ] as Array<[typeof mode, string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              mode === value ? 'bg-[#1166A5] text-white shadow-sm' : 'border border-slate-200 bg-white text-[#12324D] hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'insights' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Performance Gaps & Risks</h3>
                  <p className="text-xs text-[#64748B]">Prioritized from verified institutional records</p>
                </div>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">{gaps.length} items</span>
              </div>
              <div className="mt-4 space-y-3">
                {gaps.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-[#64748B]">
                    No performance gaps detected for the current data set.
                  </p>
                )}
                {gaps.map((gap) => (
                  <div key={gap.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={gap.severity} />
                        <span className="text-[11px] font-semibold text-[#1166A5]">{gap.type}</span>
                      </div>
                      <span className="text-[11px] text-[#64748B]">{gap.orgUnitName}</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#12324D]">{gap.title}</p>
                    <p className="text-xs leading-relaxed text-[#64748B]">{gap.description}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-emerald-700">
                        <Target className="mr-1 inline h-3 w-3" />
                        {gap.suggestedAction}
                      </p>
                      <button
                        type="button"
                        onClick={() => openBrief(gap)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1166A5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                      >
                        <UserPlus className="h-3 w-3" /> Create Brief
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Opportunities & Delivery Signals</h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {opportunities.length === 0 && (
                  <p className="col-span-full rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No delivery opportunities in the current data set.
                  </p>
                )}
                {opportunities.map((item) => (
                  <div key={item.id} className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#16A36A]" />
                      <p className="text-xs font-bold text-[#12324D]">{item.title}</p>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">{item.description}</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#16A36A]">{item.orgUnitName}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-4 lg:col-span-4">
            <ChartCard title="KPI Target vs Actual" subtitle="Institutional KPIs requiring executive attention">
              <ComparisonBarChart
                data={store.kpis.slice(0, 8).map((kpi) => ({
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
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Decision Queue</h3>
              <div className="mt-4 space-y-3">
                {decisions.filter((decision) => decision.status === 'pending_review').length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                    No briefs awaiting review.
                  </p>
                )}
                {decisions
                  .filter((decision) => decision.status === 'pending_review')
                  .slice(0, 5)
                  .map((decision) => (
                    <button
                      key={decision.id}
                      type="button"
                      onClick={() => setDetailId(decision.id)}
                      className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-[#1166A5]/40 hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#1166A5]">{decision.category.replace(/_/g, ' ')}</span>
                        <StatusBadge status={decision.status} />
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#12324D]">{decision.title}</p>
                      <p className="text-[11px] text-[#64748B]">Assigned to {decision.assignedUnitName}</p>
                    </button>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => setMode('history')}
                className="mt-4 w-full rounded-xl border border-slate-200 py-2 text-center text-xs font-semibold text-[#1166A5] hover:bg-sky-50"
              >
                Open Decision History <ArrowRight className="ml-1 inline h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'trends' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ChartCard title="Strategic Performance Trend" subtitle="KPI achievement by reporting period" unit="%">
            <TrendLineChart
              data={trends.map((trend) => ({ period: trend.period, achievement: trend.kpiAchievement }))}
              xKey="period"
              lines={[{ key: 'achievement', name: 'KPI Achievement (%)', color: '#16A36A' }]}
            />
          </ChartCard>
          <ChartCard title="Institutional KPI Trend" subtitle="Recent KPI performance snapshot" unit="%">
            <ComparisonBarChart
              data={store.kpis.slice(0, 10).map((kpi) => ({
                name: kpi.code,
                achievement: kpi.achievementPercent,
                target: 100,
              }))}
              xKey="name"
              bars={[
                { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                { key: 'target', name: 'Target (%)', color: '#16A36A' },
              ]}
            />
          </ChartCard>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card lg:col-span-2">
            <h3 className="text-base font-bold text-[#12324D]">Trend Observations</h3>
            <ul className="mt-3 space-y-2 text-xs text-[#64748B]">
              <li className="flex items-start gap-2">
                <TrendingDown className="mt-0.5 h-3.5 w-3.5 text-amber-600" />
                Periods with achievement below 80% are flagged for corrective action; trends are derived from recorded KPI measurements.
              </li>
              <li className="flex items-start gap-2">
                <TrendingDown className="mt-0.5 h-3.5 w-3.5 text-[#1166A5]" />
                Historical periods are preserved from the KPI measurement ledger; no values are estimated or extrapolated.
              </li>
              <li className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 text-[#1166A5]" />
                Emerging patterns should be reviewed against action plan progress before the next executive session.
              </li>
            </ul>
          </div>
        </div>
      )}

      {mode === 'ai-summaries' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">AI-Assisted Executive Summary</h3>
                  <p className="text-xs text-[#64748B]">
                    Deterministic synthesis of authorized records. No institutional facts are invented and no decision is made.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">
                  <Sparkles className="h-3 w-3" /> AI-Assisted
                </span>
              </div>
              <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-[#12324D]">
                {aiSummary || 'No summary available.'}
              </pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openAiBrief}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Create AI-Assisted Brief
                </button>
                <button
                  type="button"
                  onClick={() => setMode('history')}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                >
                  View Decision History
                </button>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Summary Source Register</h3>
              <div className="mt-4 overflow-x-auto">
                <DataTable
                  data={[
                    { source: 'KPI measurements', record: `${analytics.metrics.totalKpis} KPIs`, period: analytics.annualTrends.map((t) => t.period).join(', ') || 'Current' },
                    { source: 'Strategic objectives', record: `${analytics.metrics.strategicObjectivesTotal} objectives`, period: store.settings.currentAcademicYear },
                    { source: 'Action plans', record: `${analytics.metrics.actionPlansTotal} plans`, period: 'Current cycle' },
                    { source: 'Donor projects', record: `${analytics.metrics.donorProjectsTotal} projects`, period: 'Current financial cycle' },
                    { source: 'Risk alerts', record: `${analytics.alerts.length} active alerts`, period: 'Live derivation' },
                  ]}
                  columns={[
                    { key: 'source', header: 'Source', accessor: (row) => row.source },
                    { key: 'record', header: 'Records Used', accessor: (row) => row.record },
                    { key: 'period', header: 'Source Period', accessor: (row) => row.period },
                  ]}
                  rowKey={(row) => row.source}
                  searchPlaceholder="Search data sources..."
                  canExportData={false}
                />
              </div>
            </div>
          </div>
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">AI Usage Controls</h3>
              <ul className="mt-3 space-y-2 text-[11px] text-[#64748B]">
                <li>• Summaries use only records visible to the signed-in executive role.</li>
                <li>• Every figure links to a source period and a metric in the register.</li>
                <li>• AI-generated briefs are marked as AI-assisted and still require executive review.</li>
                <li>• The system cannot approve decisions, modify finalized reports or fabricate data.</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Recommendation</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                Use the summary to prepare for the next executive session. Convert the highest-severity gaps into decision briefs
                and assign follow-up owners with due dates.
              </p>
              <button
                type="button"
                onClick={() => openBrief()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
              >
                <Lightbulb className="h-3.5 w-3.5" /> Create Decision Brief
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'history' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#12324D]">Decision History</h3>
                  <p className="text-xs text-[#64748B]">Record every decision, reviewer, timestamp, comment and implementation status.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending_review">Pending Review</option>
                    <option value="decided">Decided</option>
                    <option value="in_execution">In Execution</option>
                    <option value="closed">Closed</option>
                  </select>
                  <input
                    aria-label="Search decisions"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search decisions..."
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="mt-4">
                <DataTable
                  data={filteredDecisions}
                  columns={columns}
                  rowKey={(decision) => decision.id}
                  exportFilename="hu-decision-history"
                  searchPlaceholder="Search decision briefs..."
                />
              </div>
            </div>
          </div>
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Record a Decision</h3>
              <p className="mt-1 text-xs text-[#64748B]">Select a brief and record the executive decision, meeting reference, assigned action and deadline.</p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Decision Brief *</label>
                  <select
                    aria-label="Select decision to record"
                    value={detailId || ''}
                    onChange={(event) => {
                      const next = decisions.find((decision) => decision.id === event.target.value);
                      if (next) openDecision(next);
                      else setDetailId(null);
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">Select a decision</option>
                    {decisions.map((decision) => (
                      <option key={decision.id} value={decision.id}>
                        {decision.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Status *</label>
                  <select
                    value={recordStatus}
                    onChange={(event) => setRecordStatus(event.target.value as DecisionItem['status'])}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="decided">Decided</option>
                    <option value="in_execution">In Execution</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Meeting Reference</label>
                    <input
                      value={recordMeetingRef}
                      onChange={(event) => setRecordMeetingRef(event.target.value)}
                      placeholder="e.g. Senate Executive Committee — 12 Dec 2026"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Deadline</label>
                    <input
                      type="date"
                      value={recordDueDate}
                      onChange={(event) => setRecordDueDate(event.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Assigned Action</label>
                  <textarea
                    rows={2}
                    value={recordAction}
                    onChange={(event) => setRecordAction(event.target.value)}
                    placeholder="Specific action assigned to the responsible unit..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Decision Rationale / Comment *</label>
                  <textarea
                    rows={3}
                    value={recordNote}
                    onChange={(event) => setRecordNote(event.target.value)}
                    placeholder="Record the executive rationale, conditions and follow-up expectations..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={!detail || !recordNote.trim() || saving || !hasPermission('decision_support', 'approve')}
                  onClick={() => detail && submitDecision(detail.id)}
                  className="w-full rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Record Decision'}
                </button>
                {!hasPermission('decision_support', 'approve') && (
                  <p className="text-[11px] text-amber-700">Approval permission is required to record a decision.</p>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
              <h3 className="text-base font-bold text-[#12324D]">Add Comment</h3>
              <p className="mt-1 text-xs text-[#64748B]">Comments append to the selected decision's audit trail with your name and timestamp.</p>
              <div className="mt-4 space-y-3">
                <select
                  aria-label="Select decision"
                  value={detailId || ''}
                  onChange={(event) => {
                    const next = decisions.find((decision) => decision.id === event.target.value);
                    if (next) openDecision(next);
                    else setDetailId(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="">Select a decision</option>
                  {decisions.map((decision) => (
                    <option key={decision.id} value={decision.id}>
                      {decision.title}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  placeholder="Observation, consultation note or implementation status..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={!detailId || !commentText.trim() || saving}
                  onClick={() => detailId && submitComment(detailId)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#1166A5]/30 bg-sky-50 px-3 py-2 text-xs font-semibold text-[#1166A5] disabled:opacity-50"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Add Comment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
        title={isAiAssisted ? 'Create AI-Assisted Decision Brief' : 'Create Executive Decision Brief'}
        subtitle="Briefs require executive review before execution"
        size="lg"
      >
        <form onSubmit={submitBrief} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Title *</label>
              <input required value={title} onChange={(event) => setTitle(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Category *</label>
              <select value={category} onChange={(event) => setCategory(event.target.value as DecisionItem['category'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="risk_mitigation">Risk Mitigation</option>
                <option value="gap_remediation">Gap Remediation</option>
                <option value="budget_reallocation">Budget Reallocation</option>
                <option value="strategic_shift">Strategic Shift</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Verified Evidence / Summary *</label>
            <textarea required rows={3} value={summary} onChange={(event) => setSummary(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Recommended Action *</label>
            <textarea required rows={3} value={recommendation} onChange={(event) => setRecommendation(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Responsible Unit *</label>
              <select required value={assignedUnitId} onChange={(event) => setAssignedUnitId(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="">Select a unit</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={isAiAssisted}
                  onChange={(event) => setIsAiAssisted(event.target.checked)}
                  className="h-3.5 w-3.5"
                />
                AI-assisted synthesis
              </label>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Meeting Reference</label>
              <input value={briefMeetingRef} onChange={(event) => setBriefMeetingRef(event.target.value)} placeholder="e.g. Senate Executive Committee — 12 Dec 2026" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deadline</label>
              <input type="date" value={briefDueDate} onChange={(event) => setBriefDueDate(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Assigned Action</label>
            <textarea rows={2} value={briefAction} onChange={(event) => setBriefAction(event.target.value)} placeholder="Specific follow-up action the responsible unit must implement..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBriefOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving...' : 'Create Brief'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetailId(null)}
        title="Decision Details & Audit Trail"
        subtitle={detail?.assignedUnitName}
        size="lg"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={detail.status} />
                <span className="text-[11px] font-semibold text-[#1166A5]">{detail.category.replace(/_/g, ' ')}</span>
                {detail.isAiAssisted && <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700">AI-Assisted</span>}
              </div>
              <span className="text-[11px] text-[#64748B]">Priority: {detail.priority}</span>
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#12324D]">{detail.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{detail.summary}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-[#12324D]">Recommended action</p>
              <p className="mt-1 text-[#64748B]">{detail.recommendation}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <p>
                <span className="font-semibold text-[#64748B]">Decided by:</span> {detail.decidedBy || 'Pending review'}
              </p>
              <p>
                <span className="font-semibold text-[#64748B]">Decided at:</span> {detail.decidedAt || '—'}
              </p>
              <p>
                <span className="font-semibold text-[#64748B]">Assigned unit:</span> {detail.assignedUnitName}
              </p>
              <p>
                <span className="font-semibold text-[#64748B]">Status:</span> {detail.status.replace(/_/g, ' ')}
              </p>
              <p>
                <span className="font-semibold text-[#64748B]">Meeting reference:</span> {detail.meetingReference || 'Not recorded'}
              </p>
              <p>
                <span className="font-semibold text-[#64748B]">Deadline:</span> {detail.dueDate || 'Not set'}
                {detail.dueDate && detail.status !== 'closed' && detail.dueDate < new Date().toISOString().slice(0, 10) && (
                  <span className="ml-1 font-semibold text-[#DC4652]">· Outstanding / overdue</span>
                )}
              </p>
            </div>
            {detail.assignedAction && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-[#12324D]">
                <p className="font-bold">Assigned action</p>
                <p className="mt-1">{detail.assignedAction}</p>
              </div>
            )}
            {detail.decisionNote && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">Decision record / comments</p>
                <p className="mt-1 whitespace-pre-wrap">{detail.decisionNote}</p>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Add Comment</label>
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={!commentText.trim() || saving}
                  onClick={() => submitComment(detail.id)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#1166A5]/30 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-[#1166A5] disabled:opacity-50"
                >
                  <MessageSquare className="h-3 w-3" /> Add
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Record Decision</label>
                <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={recordMeetingRef}
                    onChange={(event) => setRecordMeetingRef(event.target.value)}
                    placeholder="Meeting reference"
                    className="rounded-xl border border-slate-200 px-2 py-1.5 text-[11px]"
                  />
                  <input
                    type="date"
                    value={recordDueDate}
                    onChange={(event) => setRecordDueDate(event.target.value)}
                    aria-label="Deadline"
                    className="rounded-xl border border-slate-200 px-2 py-1.5 text-[11px]"
                  />
                </div>
                <input
                  value={recordAction}
                  onChange={(event) => setRecordAction(event.target.value)}
                  placeholder="Assigned action"
                  className="mb-2 w-full rounded-xl border border-slate-200 px-2 py-1.5 text-[11px]"
                />
                <textarea
                  rows={2}
                  value={recordNote}
                  onChange={(event) => setRecordNote(event.target.value)}
                  placeholder="Decision rationale / comment..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="mt-2 flex gap-2">
                  <select
                    value={recordStatus}
                    onChange={(event) => setRecordStatus(event.target.value as DecisionItem['status'])}
                    className="rounded-xl border border-slate-200 px-2 py-1.5 text-[11px]"
                  >
                    <option value="decided">Decided</option>
                    <option value="in_execution">In Execution</option>
                    <option value="closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    disabled={!recordNote.trim() || saving || !hasPermission('decision_support', 'approve')}
                    onClick={() => submitDecision(detail.id)}
                    className="flex-1 rounded-lg bg-[#1166A5] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Record'}
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => navigate('/executive/decision/history')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold"
              >
                Open History <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

