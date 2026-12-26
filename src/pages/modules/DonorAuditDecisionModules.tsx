import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  Bell,
  Bot,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  Eye,
  KeyRound,
  Lightbulb,
  Lock,
  Megaphone,
  MessageSquarePlus,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCircle,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ACTOR_ROLES } from '@/constants/roles';
import { SPMS_QUERY_KEY, useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import {
  AppNotification,
  AuditFinding,
  AuditTrailEntry,
  CorrectiveAction,
  DecisionItem,
  DonorOrganization,
  DonorProject,
  Announcement,
  EngagementActivity,
  IntegrationSyncLog,
  IntegrationSystem,
  LoginHistoryEntry,
  NotificationPreferences,
  SecurityEventEntry,
  StudentSuggestion,
  StudentSurvey,
  SurveyResultsPayload,
} from '@/types/domain';
import { exportToCsv } from '@/utils/export';

// ------------------------------------------------------------------
// DONOR PROJECT MONITORING WORKSPACE (Requirement 8)
// ------------------------------------------------------------------
export const DonorProjectsWorkspace: React.FC<{
  mode?: 'projects' | 'register' | 'donors' | 'add-donor' | 'budget' | 'physical' | 'risks' | 'reports';
}> = ({ mode = 'projects' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate, canApprove, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [projectModal, setProjectModal] = useState(mode === 'register');
  const [donorModal, setDonorModal] = useState(mode === 'add-donor');
  const [expModalProject, setExpModalProject] = useState<DonorProject | null>(null);
  const [physModalProject, setPhysModalProject] = useState<DonorProject | null>(null);
  const [detailProject, setDetailProject] = useState<DonorProject | null>(null);
  const [projectSaving, setProjectSaving] = useState(false);
  const [donorSaving, setDonorSaving] = useState(false);
  const [expSaving, setExpSaving] = useState(false);
  const [physSaving, setPhysSaving] = useState(false);

  // Project form state
  const [pCode, setPCode] = useState('DP-2026-05');
  const [pTitle, setPTitle] = useState('');
  const [pDonorId, setPDonorId] = useState('');
  const [pUnitId, setPUnitId] = useState('');
  const [pBudget, setPBudget] = useState(25000000);

  useEffect(() => {
    if (store?.donors.length && !store.donors.some((d) => d.id === pDonorId)) {
      setPDonorId(store.donors[0].id);
    }
    if (store?.orgUnits.length && !store.orgUnits.some((u) => u.id === pUnitId)) {
      setPUnitId(store.orgUnits[0].id);
    }
  }, [store?.donors, store?.orgUnits, pDonorId, pUnitId]);

  // Donor form state
  const [dName, setDName] = useState('');
  const [dCode, setDCode] = useState('');
  const [dCountry, setDCountry] = useState('');
  const [dContact, setDContact] = useState('');
  const [dEmail, setDEmail] = useState('');

  // Expenditure / physical form state
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('Equipment & Supplies');
  const [expDesc, setExpDesc] = useState('');
  const [physPct, setPhysPct] = useState(75);
  const [physMilestones, setPhysMilestones] = useState(8);

  if (error) return <ErrorState message="Failed to load donor projects." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  type ProjectRisk = {
    riskLevel: 'high' | 'medium' | 'low';
    budgetUtilization: number;
    absorptionGap: number;
    scheduleGap: number;
    budgetVariance: number;
    remainingBudget: number;
    reasons: string[];
  };

  const assessRisk = (p: DonorProject): ProjectRisk => {
    const budgetUtilization = Number(
      ((p.expenditureEtb / Math.max(1, p.approvedBudgetEtb)) * 100).toFixed(1)
    );
    const absorptionGap = Number((budgetUtilization - p.physicalActualPercent).toFixed(1));
    const scheduleGap = Number((p.physicalTargetPercent - p.physicalActualPercent).toFixed(1));
    const budgetVariance = Number((p.approvedBudgetEtb - p.expenditureEtb).toFixed(0));
    const remainingBudget = Number((p.allocatedBudgetEtb - p.expenditureEtb).toFixed(0));
    let riskLevel: ProjectRisk['riskLevel'] = 'low';
    const reasons: string[] = [];
    const escalate = (level: ProjectRisk['riskLevel']) => {
      if (level === 'high' || (level === 'medium' && riskLevel === 'low')) riskLevel = level;
    };
    if (p.status === 'delayed') {
      escalate('high');
      reasons.push('Project implementation status is delayed.');
    } else if (p.status === 'suspended') {
      escalate('high');
      reasons.push('Project is currently suspended.');
    }
    if (absorptionGap > 15) {
      escalate('high');
      reasons.push(`Financial absorption exceeds physical progress by ${absorptionGap} percentage points.`);
    } else if (absorptionGap > 5) {
      escalate('medium');
      reasons.push(`Financial absorption leads physical progress by ${absorptionGap} percentage points.`);
    }
    if (scheduleGap > 15) {
      escalate('high');
      reasons.push(`Physical implementation is ${scheduleGap} percentage points behind target.`);
    } else if (scheduleGap > 5) {
      escalate('medium');
      reasons.push(`Physical implementation is ${scheduleGap} percentage points behind target.`);
    }
    if (budgetUtilization > 90) {
      escalate('medium');
      reasons.push(`Budget utilization is ${budgetUtilization}% of the approved budget.`);
    }
    if (p.endDate && new Date(p.endDate).getTime() < Date.now() && p.status !== 'completed') {
      escalate('high');
      reasons.push('Project end date has passed while implementation is not completed.');
    }
    if (reasons.length === 0) reasons.push('No material implementation or funding risk detected.');
    return { riskLevel, budgetUtilization, absorptionGap, scheduleGap, budgetVariance, remainingBudget, reasons };
  };

  const allProjects = store.donorProjects;
  const projects = allProjects.filter((p) => {
    if (mode === 'risks') return assessRisk(p).riskLevel !== 'low';
    return true;
  });

  const statusOptions = Array.from(new Set(allProjects.map((p) => p.status))).map((s) => ({
    value: s,
    label: s.replace(/\b\w/g, (c) => c.toUpperCase()),
  }));
  const projectFilters = [
    {
      key: 'status',
      label: 'Implementation Status',
      options: statusOptions,
      predicate: (p: DonorProject, v: string) => p.status === v,
    },
    {
      key: 'risk',
      label: 'Risk Level',
      options: [
        { value: 'high', label: 'High Risk' },
        { value: 'medium', label: 'Medium Risk' },
        { value: 'low', label: 'Low Risk' },
      ],
      predicate: (p: DonorProject, v: string) => assessRisk(p).riskLevel === v,
    },
    {
      key: 'donor',
      label: 'Donor Partner',
      options: Array.from(new Map(allProjects.map((p) => [p.donorId, p.donorName])).entries()).map(
        ([value, label]) => ({ value, label }),
      ),
      predicate: (p: DonorProject, v: string) => p.donorId === v,
    },
  ];

  const riskBadge = (level: ProjectRisk['riskLevel']) => {
    const styles =
      level === 'high'
        ? 'bg-rose-50 text-[#DC4652] border-rose-200'
        : level === 'medium'
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-emerald-50 text-[#16A36A] border-emerald-200';
    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${styles}`}>
        {level} risk
      </span>
    );
  };

  const viewButton = (r: DonorProject) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setDetailProject(r);
      }}
      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
    >
      <Eye className="h-3 w-3" /> View
    </button>
  );

  const manageButtons = (r: DonorProject) =>
    canUpdate('donor_projects') ? (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpModalProject(r);
          }}
          className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
        >
          + Expense
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPhysModalProject(r);
            setPhysPct(r.physicalActualPercent);
            setPhysMilestones(r.milestonesCompleted);
          }}
          className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A]"
        >
          Physical %
        </button>
      </>
    ) : null;

  const riskColumn: TableColumn<DonorProject> = {
    key: 'risk',
    header: 'Funding / Implementation Risk',
    accessor: (r) => assessRisk(r).riskLevel,
    render: (r) => {
      const risk = assessRisk(r);
      return (
        <div className="space-y-1">
          {riskBadge(risk.riskLevel)}
          <p className="max-w-56 text-[10px] leading-snug text-[#64748B]">{risk.reasons[0]}</p>
        </div>
      );
    },
  };

  const actionsColumn = (includeManage: boolean): TableColumn<DonorProject> => ({
    key: 'actions',
    header: 'Actions',
    sortable: false,
    accessor: (r) => r.id,
    render: (r) => (
      <div className="flex flex-wrap gap-1.5">
        {viewButton(r)}
        {includeManage && manageButtons(r)}
      </div>
    ),
  });

  const projectColumns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project Title & Donor',
      accessor: (r) => `${r.title} ${r.donorName} ${r.orgUnitName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · {r.orgUnitName}</p>
        </div>
      ),
    },
    {
      key: 'budget',
      header: 'Budget Utilization',
      accessor: (r) => assessRisk(r).budgetUtilization,
      render: (r) => {
        const risk = assessRisk(r);
        return (
          <div className="text-xs">
            <p className="font-semibold text-[#12324D]">
              {(r.expenditureEtb / 1_000_000).toFixed(1)}M / {(r.approvedBudgetEtb / 1_000_000).toFixed(1)}M ETB
            </p>
            <p className="text-[11px] text-[#64748B]">{risk.budgetUtilization}% spent</p>
          </div>
        );
      },
    },
    {
      key: 'comparison',
      header: 'Planned vs Actual Implementation',
      accessor: (r) => r.physicalActualPercent,
      render: (r) => (
        <div className="min-w-44 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Planned: <strong>{r.physicalTargetPercent}%</strong></span>
            <span>Actual: <strong className={r.physicalActualPercent < r.physicalTargetPercent ? 'text-[#DC4652]' : 'text-[#16A36A]'}>{r.physicalActualPercent}%</strong></span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${r.physicalActualPercent < r.physicalTargetPercent - 10 ? 'bg-[#DC4652]' : 'bg-[#16A36A]'}`}
              style={{ width: `${Math.min(100, r.physicalActualPercent)}%` }}
            />
          </div>
          <p className="text-[10px] text-[#64748B]">Milestones: {r.milestonesCompleted}/{r.totalMilestones}</p>
        </div>
      ),
    },
    riskColumn,
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    actionsColumn(true),
  ];

  const budgetColumns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project & Donor',
      accessor: (r) => `${r.title} ${r.donorName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · {r.orgUnitName}</p>
        </div>
      ),
    },
    {
      key: 'approvedBudget',
      header: 'Approved Budget (ETB)',
      accessor: (r) => r.approvedBudgetEtb,
      align: 'right',
      render: (r) => <span className="font-semibold text-[#12324D]">{r.approvedBudgetEtb.toLocaleString()}</span>,
    },
    {
      key: 'allocatedBudget',
      header: 'Allocated (ETB)',
      accessor: (r) => r.allocatedBudgetEtb,
      align: 'right',
      render: (r) => r.allocatedBudgetEtb.toLocaleString(),
    },
    {
      key: 'expenditure',
      header: 'Expenditure (ETB)',
      accessor: (r) => r.expenditureEtb,
      align: 'right',
      render: (r) => <span className="font-semibold text-[#1166A5]">{r.expenditureEtb.toLocaleString()}</span>,
    },
    {
      key: 'utilization',
      header: 'Utilization / Absorption',
      accessor: (r) => assessRisk(r).budgetUtilization,
      align: 'right',
      render: (r) => {
        const risk = assessRisk(r);
        return (
          <div className="text-right">
            <p className="font-bold text-[#12324D]">{risk.budgetUtilization}%</p>
            <p className={`text-[10px] font-semibold ${risk.absorptionGap > 15 ? 'text-[#DC4652]' : risk.absorptionGap > 5 ? 'text-amber-600' : 'text-[#16A36A]'}`}>
              {risk.absorptionGap >= 0 ? '+' : ''}{risk.absorptionGap}pp vs physical
            </p>
          </div>
        );
      },
    },
    {
      key: 'variance',
      header: 'Budget Variance (ETB)',
      accessor: (r) => assessRisk(r).budgetVariance,
      align: 'right',
      render: (r) => {
        const risk = assessRisk(r);
        return (
          <div className="text-right">
            <p className="font-semibold text-[#12324D]">{risk.budgetVariance.toLocaleString()}</p>
            <p className={`text-[10px] ${risk.remainingBudget < 0 ? 'text-[#DC4652]' : 'text-[#64748B]'}`}>
              {risk.remainingBudget < 0 ? `Over-allocated by ${Math.abs(risk.remainingBudget).toLocaleString()}` : `${risk.remainingBudget.toLocaleString()} unspent allocation`}
            </p>
          </div>
        );
      },
    },
    riskColumn,
    actionsColumn(true),
  ];

  const physicalColumns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project & Implementing Unit',
      accessor: (r) => `${r.title} ${r.orgUnitName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.orgUnitName} · {r.coordinatorName}</p>
        </div>
      ),
    },
    {
      key: 'planned',
      header: 'Planned (%)',
      accessor: (r) => r.physicalTargetPercent,
      align: 'right',
      render: (r) => `${r.physicalTargetPercent}%`,
    },
    {
      key: 'actual',
      header: 'Actual (%)',
      accessor: (r) => r.physicalActualPercent,
      align: 'right',
      render: (r) => (
        <span className={`font-bold ${r.physicalActualPercent < r.physicalTargetPercent ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>
          {r.physicalActualPercent}%
        </span>
      ),
    },
    {
      key: 'scheduleGap',
      header: 'Schedule Variance',
      accessor: (r) => assessRisk(r).scheduleGap,
      align: 'right',
      render: (r) => {
        const gap = assessRisk(r).scheduleGap;
        return (
          <span className={`font-semibold ${gap > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>
            {gap > 0 ? `${gap}pp behind` : gap < 0 ? `${Math.abs(gap)}pp ahead` : 'On schedule'}
          </span>
        );
      },
    },
    {
      key: 'milestones',
      header: 'Milestones',
      accessor: (r) => r.milestonesCompleted,
      align: 'right',
      render: (r) => (
        <div className="min-w-32 space-y-1">
          <p className="text-[11px] font-semibold text-[#12324D]">
            {r.milestonesCompleted}/{r.totalMilestones} completed
          </p>
          <div className="h-1.5 w-full rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#1166A5]"
              style={{ width: `${Math.min(100, (r.milestonesCompleted / Math.max(1, r.totalMilestones)) * 100)}%` }}
            />
          </div>
        </div>
      ),
    },
    { key: 'endDate', header: 'End Date', accessor: (r) => r.endDate },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    actionsColumn(true),
  ];

  const riskColumns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project & Donor',
      accessor: (r) => `${r.title} ${r.donorName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · {r.orgUnitName}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'scheduleGap',
      header: 'Physical Gap',
      accessor: (r) => assessRisk(r).scheduleGap,
      align: 'right',
      render: (r) => {
        const gap = assessRisk(r).scheduleGap;
        return <span className={`font-semibold ${gap > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}`}>{gap}pp</span>;
      },
    },
    {
      key: 'absorptionGap',
      header: 'Absorption Gap',
      accessor: (r) => assessRisk(r).absorptionGap,
      align: 'right',
      render: (r) => {
        const gap = assessRisk(r).absorptionGap;
        return <span className={`font-semibold ${gap > 15 ? 'text-[#DC4652]' : gap > 5 ? 'text-amber-600' : 'text-[#16A36A]'}`}>{gap}pp</span>;
      },
    },
    {
      key: 'variance',
      header: 'Budget Variance (ETB)',
      accessor: (r) => assessRisk(r).budgetVariance,
      align: 'right',
      render: (r) => assessRisk(r).budgetVariance.toLocaleString(),
    },
    {
      key: 'risk',
      header: 'Risk Level & Findings',
      accessor: (r) => assessRisk(r).riskLevel,
      render: (r) => {
        const risk = assessRisk(r);
        return (
          <div className="space-y-1">
            {riskBadge(risk.riskLevel)}
            <ul className="max-w-64 list-disc space-y-0.5 pl-3 text-[10px] leading-snug text-[#64748B]">
              {risk.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        );
      },
    },
    actionsColumn(true),
  ];

  const projectReportNarrative = (p: DonorProject): { readiness: 'ready' | 'attention' | 'overdue'; summary: string; nextStep: string } => {
    const risk = assessRisk(p);
    const latestExp = store.donorExpenditures
      .filter((e) => e.projectId === p.id)
      .sort((a, b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''))[0];
    const budgetPct = risk.budgetUtilization;
    const milestonePct = p.totalMilestones ? Math.round((p.milestonesCompleted / p.totalMilestones) * 100) : 0;
    const base = `${p.title} (${p.code}) is implemented by ${p.orgUnitName} with ${p.donorName} funding. Physical accomplishment stands at ${p.physicalActualPercent}% against a ${p.physicalTargetPercent}% target, ${p.milestonesCompleted}/${p.totalMilestones} milestones (${milestonePct}%) are complete, and financial expenditure is ${budgetPct}% of the approved ${(p.approvedBudgetEtb / 1_000_000).toFixed(1)}M ETB budget (${(p.expenditureEtb / 1_000_000).toFixed(1)}M ETB spent).`;
    if (risk.riskLevel === 'high') {
      return {
        readiness: 'overdue',
        summary: `${base} The project is flagged high risk: ${risk.reasons[0]}`,
        nextStep: `Submit a revised implementation and budget absorption plan for ${p.code} within 14 days; latest expenditure record: ${latestExp ? `${latestExp.periodLabel} (${latestExp.category})` : 'none logged'}.`,
      };
    }
    if (risk.riskLevel === 'medium' || p.status === 'completed') {
      return {
        readiness: p.status === 'completed' ? 'ready' : 'attention',
        summary: `${base} ${p.status === 'completed' ? 'The project is completed and the final narrative report can be compiled.' : `Attention is required: ${risk.reasons[0]}`}`,
        nextStep: p.status === 'completed'
          ? 'Archive final project report with verified completion evidence.'
          : `Provide a brief variance explanation and corrective action in the next progress report; latest expenditure record: ${latestExp ? latestExp.periodLabel : 'none logged'}.`,
      };
    }
    return {
      readiness: 'ready',
      summary: `${base} Implementation is on track with no material schedule or absorption variance.`,
      nextStep: `Consolidate verified milestone evidence for the next donor progress report; latest expenditure record: ${latestExp ? latestExp.periodLabel : 'none logged'}.`,
    };
  };

  const exportProjectReport = (p: DonorProject) => {
    const narrative = projectReportNarrative(p);
    const risk = assessRisk(p);
    exportToCsv(`hu-donor-project-report-${p.code}`, [
      {
        Project_Code: p.code,
        Project_Title: p.title,
        Donor: p.donorName,
        Implementing_Unit: p.orgUnitName,
        Coordinator: p.coordinatorName,
        Status: p.status,
        Start_Date: p.startDate,
        End_Date: p.endDate,
        Approved_Budget_ETB: p.approvedBudgetEtb,
        Expenditure_ETB: p.expenditureEtb,
        Budget_Utilization_Percent: risk.budgetUtilization,
        Physical_Target_Percent: p.physicalTargetPercent,
        Physical_Actual_Percent: p.physicalActualPercent,
        Milestones: `${p.milestonesCompleted}/${p.totalMilestones}`,
        Risk_Level: risk.riskLevel,
        Report_Readiness: narrative.readiness,
        Narrative_Summary: narrative.summary,
        Recommended_Next_Step: narrative.nextStep,
        Generated_At: new Date().toISOString(),
      },
    ]);
    notify({ type: 'success', title: 'Project Report Exported', message: `${p.code} report narrative exported to CSV.` });
  };

  const reportReadinessBadge = (readiness: 'ready' | 'attention' | 'overdue') => {
    const styles =
      readiness === 'ready'
        ? 'bg-emerald-50 text-[#16A36A] border-emerald-200'
        : readiness === 'attention'
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-rose-50 text-[#DC4652] border-rose-200';
    const label = readiness === 'ready' ? 'Report ready' : readiness === 'attention' ? 'Needs explanation' : 'Action required';
    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${styles}`}>
        {label}
      </span>
    );
  };

  const reportColumns: TableColumn<DonorProject>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'title',
      header: 'Project & Donor',
      accessor: (r) => `${r.title} ${r.donorName}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.title}</p>
          <p className="text-[11px] text-[#64748B]">{r.donorName} · {r.orgUnitName}</p>
        </div>
      ),
    },
    {
      key: 'readiness',
      header: 'Report Readiness',
      accessor: (r) => projectReportNarrative(r).readiness,
      render: (r) => {
        const narrative = projectReportNarrative(r);
        return (
          <div className="space-y-1">
            {reportReadinessBadge(narrative.readiness)}
            <p className="max-w-64 text-[10px] leading-snug text-[#64748B]">{narrative.nextStep}</p>
          </div>
        );
      },
    },
    {
      key: 'narrative',
      header: 'Progress Narrative',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <p className="max-w-80 text-[11px] leading-relaxed text-[#12324D]">{projectReportNarrative(r).summary}</p>
      ),
    },
    {
      key: 'physical',
      header: 'Physical vs Financial',
      accessor: (r) => r.physicalActualPercent,
      render: (r) => {
        const risk = assessRisk(r);
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">Physical {r.physicalActualPercent}% / Target {r.physicalTargetPercent}%</p>
            <p className="text-[#64748B]">Financial {risk.budgetUtilization}% · {r.milestonesCompleted}/{r.totalMilestones} milestones</p>
          </div>
        );
      },
    },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {viewButton(r)}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              exportProjectReport(r);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <Download className="h-3 w-3" /> Report CSV
          </button>
        </div>
      ),
    },
  ];

  const donorColumns: TableColumn<DonorOrganization>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    { key: 'name', header: 'Donor Organization', accessor: (r) => r.name, render: (r) => <span className="font-bold text-[#12324D]">{r.name}</span> },
    { key: 'country', header: 'Origin', accessor: (r) => r.country },
    { key: 'focusArea', header: 'Focus Area', accessor: (r) => r.focusArea },
    { key: 'contact', header: 'Contact', accessor: (r) => `${r.contactPerson} (${r.email})` },
    { key: 'committed', header: 'Committed (ETB)', accessor: (r) => `${(r.totalCommittedEtb / 1_000_000).toFixed(1)}M ETB`, align: 'right' },
  ];

  const isDonorMode = mode === 'donors' || mode === 'add-donor';
  const heading =
    isDonorMode
      ? 'Donor Partner Directory'
      : mode === 'budget'
        ? 'Donor Project Budget Utilization & Financial Absorption'
        : mode === 'physical'
          ? 'Donor Project Physical Implementation & Milestones'
          : mode === 'risks'
            ? 'Donor Project Funding & Implementation Risks'
            : mode === 'reports'
              ? 'Donor Project Progress Reports & Reporting Readiness'
              : 'Donor-Funded Project Monitoring (Planned vs Actual Implementation)';
  const description =
    mode === 'budget'
      ? 'Approved budgets, allocations, expenditures, absorption rates and budget variances computed from verified project expenditure records.'
      : mode === 'physical'
        ? 'Planned versus actual physical implementation, schedule variance and milestone completion across donor-funded projects.'
        : mode === 'risks'
          ? 'Delayed projects, financial absorption gaps, schedule slippage and funding risks requiring executive follow-up.'
          : mode === 'reports'
            ? 'Auto-compiled project progress narratives combining physical accomplishments, budget absorption, milestones, risks and recommended next steps for donor reporting.'
            : 'Side-by-side tracking of physical deliverables, milestones, approved budgets & expenditures. Financial spend is tracked independently from physical progress.';

  const activeProjects =
    mode === 'budget' ? [...projects].sort((a, b) => assessRisk(b).budgetUtilization - assessRisk(a).budgetUtilization) : projects;

  const detailRisk = detailProject ? assessRisk(detailProject) : null;
  const detailDonor = detailProject ? store.donors.find((d) => d.id === detailProject.donorId) : undefined;
  const detailExpenditures = detailProject
    ? store.donorExpenditures.filter((e) => e.projectId === detailProject.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading}</h2>
          <p className="text-xs text-[#64748B]">{description}</p>
        </div>
        {mode === 'reports' && (
          <button
            type="button"
            onClick={() => {
              const rows = activeProjects.map((p) => {
                const risk = assessRisk(p);
                const narrative = projectReportNarrative(p);
                return {
                  Project_Code: p.code,
                  Project_Title: p.title,
                  Donor: p.donorName,
                  Implementing_Unit: p.orgUnitName,
                  Status: p.status,
                  Approved_Budget_ETB: p.approvedBudgetEtb,
                  Expenditure_ETB: p.expenditureEtb,
                  Budget_Utilization_Percent: risk.budgetUtilization,
                  Physical_Target_Percent: p.physicalTargetPercent,
                  Physical_Actual_Percent: p.physicalActualPercent,
                  Milestones: `${p.milestonesCompleted}/${p.totalMilestones}`,
                  Risk_Level: risk.riskLevel,
                  Report_Readiness: narrative.readiness,
                  Narrative_Summary: narrative.summary,
                  Recommended_Next_Step: narrative.nextStep,
                };
              });
              if (!rows.length) {
                notify({ type: 'warning', title: 'Nothing to Export', message: 'No donor projects match the current view.' });
                return;
              }
              exportToCsv('hu-donor-portfolio-progress-report', rows);
              notify({ type: 'success', title: 'Portfolio Report Exported', message: `${rows.length} project report(s) exported to CSV.` });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#1166A5]" /> Export Portfolio Report
          </button>
        )}
        {canCreate('donor_projects') && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setDonorModal(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#1166A5] px-3.5 py-2 text-xs font-semibold text-[#1166A5]">
              <Plus className="h-4 w-4" /> Add Donor
            </button>
            <button type="button" onClick={() => setProjectModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
              <Plus className="h-4 w-4" /> Register Project
            </button>
          </div>
        )}
      </div>

      {isDonorMode ? (
        <DataTable data={store.donors} columns={donorColumns} rowKey={(r) => r.id} exportFilename="hu-donors" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Projects in View</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{activeProjects.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Approved Budget</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">
                {(activeProjects.reduce((sum, p) => sum + p.approvedBudgetEtb, 0) / 1_000_000).toFixed(1)}M
              </p>
              <p className="text-[10px] text-[#64748B]">ETB total</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Total Expenditure</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">
                {(activeProjects.reduce((sum, p) => sum + p.expenditureEtb, 0) / 1_000_000).toFixed(1)}M
              </p>
              <p className="text-[10px] text-[#64748B]">ETB disbursed</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">High-Risk Projects</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">
                {allProjects.filter((p) => assessRisk(p).riskLevel === 'high').length}
              </p>
              <p className="text-[10px] text-[#64748B]">Require follow-up</p>
            </div>
          </div>

          <ChartCard
            title={
              mode === 'budget'
                ? 'Budget Utilization & Financial Absorption'
                : mode === 'physical'
                  ? 'Planned vs Actual Physical Implementation'
                  : 'Planned vs Actual Implementation & Financial Absorption'
            }
            subtitle="Comparing physical accomplishment against financial expenditure"
            unit="%"
          >
            <ComparisonBarChart
              data={activeProjects.map((p) => {
                const risk = assessRisk(p);
                return {
                  code: p.code,
                  planned: p.physicalTargetPercent,
                  actual: p.physicalActualPercent,
                  spent: Math.round(risk.budgetUtilization),
                };
              })}
              xKey="code"
              bars={[
                { key: 'planned', name: 'Planned Physical (%)', color: '#94A3B8' },
                { key: 'actual', name: 'Actual Physical (%)', color: '#16A36A' },
                { key: 'spent', name: 'Financial Spent (%)', color: '#1166A5' },
              ]}
            />
          </ChartCard>

          <DataTable
            data={activeProjects}
            columns={
              mode === 'budget'
                ? budgetColumns
                : mode === 'physical'
                  ? physicalColumns
                  : mode === 'risks'
                    ? riskColumns
                    : mode === 'reports'
                      ? reportColumns
                      : projectColumns
            }
            rowKey={(r) => r.id}
            filters={projectFilters}
            searchPlaceholder="Search projects by code, title, donor, unit..."
            exportFilename={`hu-donor-projects-${mode}`}
            canExportData={canExport('donor_projects') || canCreate('donor_projects')}
            onRowClick={(r) => setDetailProject(r)}
          />
        </>
      )}

      {/* Project Detail Modal */}
      <Modal
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        title={detailProject ? detailProject.title : 'Donor Project'}
        subtitle={detailProject ? `${detailProject.code} · ${detailProject.donorName} · ${detailProject.orgUnitName}` : undefined}
        size="xl"
      >
        {detailProject && detailRisk && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detailProject.status} />
                {riskBadge(detailRisk.riskLevel)}
                <span className="text-[11px] text-[#64748B]">
                  {detailProject.startDate} → {detailProject.endDate}
                </span>
              </div>
              {canUpdate('donor_projects') && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailProject;
                      setDetailProject(null);
                      setExpModalProject(target);
                    }}
                    className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5]"
                  >
                    + Record Expenditure
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailProject;
                      setDetailProject(null);
                      setPhysModalProject(target);
                      setPhysPct(target.physicalActualPercent);
                      setPhysMilestones(target.milestonesCompleted);
                    }}
                    className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]"
                  >
                    Update Physical %
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Approved Budget</p>
                <p className="text-base font-bold text-[#12324D]">{detailProject.approvedBudgetEtb.toLocaleString()} ETB</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Allocated Budget</p>
                <p className="text-base font-bold text-[#12324D]">{detailProject.allocatedBudgetEtb.toLocaleString()} ETB</p>
              </div>
              <div className="rounded-xl bg-sky-50 p-3">
                <p className="text-[11px] text-[#64748B]">Expenditure</p>
                <p className="text-base font-bold text-[#1166A5]">{detailProject.expenditureEtb.toLocaleString()} ETB</p>
                <p className="text-[10px] text-[#64748B]">{detailRisk.budgetUtilization}% utilized</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-[#64748B]">Budget Variance</p>
                <p className={`text-base font-bold ${detailRisk.budgetVariance >= 0 ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                  {detailRisk.budgetVariance.toLocaleString()} ETB
                </p>
                <p className="text-[10px] text-[#64748B]">Unspent approved budget</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Physical Implementation</h4>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Planned target</span>
                    <strong className="text-[#12324D]">{detailProject.physicalTargetPercent}%</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Actual accomplishment</span>
                    <strong className={detailRisk.scheduleGap > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}>
                      {detailProject.physicalActualPercent}%
                    </strong>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${detailRisk.scheduleGap > 10 ? 'bg-[#DC4652]' : 'bg-[#16A36A]'}`}
                      style={{ width: `${Math.min(100, detailProject.physicalActualPercent)}%` }}
                    />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Schedule variance</span>
                    <strong className={detailRisk.scheduleGap > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]'}>
                      {detailRisk.scheduleGap > 0 ? `${detailRisk.scheduleGap}pp behind` : detailRisk.scheduleGap < 0 ? `${Math.abs(detailRisk.scheduleGap)}pp ahead` : 'On schedule'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Milestones completed</span>
                    <strong className="text-[#12324D]">{detailProject.milestonesCompleted} / {detailProject.totalMilestones}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Absorption gap (financial vs physical)</span>
                    <strong className={detailRisk.absorptionGap > 15 ? 'text-[#DC4652]' : detailRisk.absorptionGap > 5 ? 'text-amber-600' : 'text-[#16A36A]'}>
                      {detailRisk.absorptionGap >= 0 ? '+' : ''}{detailRisk.absorptionGap}pp
                    </strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Donor & Project Governance</h4>
                <div className="mt-3 space-y-2 text-xs">
                  <p><span className="text-[#64748B]">Donor:</span> <strong className="text-[#12324D]">{detailProject.donorName}</strong></p>
                  {detailDonor && (
                    <>
                      <p><span className="text-[#64748B]">Origin / Focus:</span> {detailDonor.country} · {detailDonor.focusArea}</p>
                      <p><span className="text-[#64748B]">Donor Contact:</span> {detailDonor.contactPerson} ({detailDonor.email})</p>
                    </>
                  )}
                  <p><span className="text-[#64748B]">Implementing Unit:</span> {detailProject.orgUnitName}</p>
                  <p><span className="text-[#64748B]">Project Coordinator:</span> {detailProject.coordinatorName}</p>
                  <div>
                    <p className="text-[#64748B]">Deliverables & Objectives:</p>
                    <p className="mt-1 rounded-lg bg-slate-50 p-2 text-[#12324D]">{detailProject.deliverablesSummary}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Risk Assessment — {detailRisk.riskLevel.toUpperCase()} RISK
              </h4>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">
                {detailRisk.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Project Progress Report Narrative</h4>
                <div className="flex items-center gap-2">
                  {reportReadinessBadge(projectReportNarrative(detailProject).readiness)}
                  <button
                    type="button"
                    onClick={() => exportProjectReport(detailProject)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
                  >
                    <Download className="h-3 w-3" /> Export Report CSV
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#12324D]">{projectReportNarrative(detailProject).summary}</p>
              <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-[#64748B]">
                <strong className="text-[#12324D]">Recommended next step:</strong> {projectReportNarrative(detailProject).nextStep}
              </p>
            </div>

            {user?.role !== 'DONOR_COORDINATOR' && (canApprove('donor_projects') || canReview('donor_projects')) && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1166A5]">
                  Institutional Governance & Approval Actions
                </h4>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {detailProject.status === 'pending_approval' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await spmsService.approveDonorProject(
                              detailProject.id,
                              'APPROVED',
                              'Approved by institutional authority.'
                            );
                            await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                            setDetailProject((prev) => (prev ? { ...prev, status: 'approved' } : prev));
                            notify({ type: 'success', title: 'Project Approved', message: `${detailProject.code} approved.` });
                          } catch (err) {
                            notify({ type: 'error', title: 'Approval Failed', message: (err as Error).message });
                          }
                        }}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Approve Registration & Budget
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await spmsService.approveDonorProject(
                              detailProject.id,
                              'RETURNED',
                              'Returned to coordinator for clarification.'
                            );
                            await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                            setDetailProject((prev) => (prev ? { ...prev, status: 'draft' } : prev));
                            notify({ type: 'info', title: 'Returned to Draft', message: `${detailProject.code} returned.` });
                          } catch (err) {
                            notify({ type: 'error', title: 'Action Failed', message: (err as Error).message });
                          }
                        }}
                        className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800"
                      >
                        Return to Draft
                      </button>
                    </>
                  )}
                  {detailProject.closureRequestedAt && detailProject.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await spmsService.approveProjectClosure(
                            detailProject.id,
                            'CLOSED',
                            'Institutional closure approved after final deliverables and audit checks.'
                          );
                          await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                          setDetailProject((prev) => (prev ? { ...prev, status: 'closed' } : prev));
                          notify({ type: 'success', title: 'Project Closed', message: `${detailProject.code} formally closed.` });
                        } catch (err) {
                          notify({ type: 'error', title: 'Closure Failed', message: (err as Error).message });
                        }
                      }}
                      className="rounded-xl bg-[#1166A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D4D82]"
                    >
                      Approve Formal Project Closure
                    </button>
                  )}
                  {(store.projectBudgetRevisions || [])
                    .filter((rev) => rev.projectId === detailProject.id && rev.status === 'pending_approval')
                    .map((rev) => (
                      <button
                        key={rev.id}
                        type="button"
                        onClick={async () => {
                          try {
                            await spmsService.reviewBudgetRevision(
                              rev.id,
                              'APPROVED',
                              'Budget revision approved by institutional leadership.'
                            );
                            await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                            notify({ type: 'success', title: 'Budget Revision Approved', message: rev.reason });
                          } catch (err) {
                            notify({ type: 'error', title: 'Revision Failed', message: (err as Error).message });
                          }
                        }}
                        className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Approve Revision ({rev.amount.toLocaleString()} {rev.currency})
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Expenditure Log ({detailExpenditures.length})
              </h4>
              {detailExpenditures.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-[#64748B]">
                  No expenditure records have been logged against this project yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2">Period</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Description</th>
                        <th className="px-3 py-2 text-right">Amount (ETB)</th>
                        <th className="px-3 py-2">Recorded By</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailExpenditures.map((exp) => (
                        <tr key={exp.id} className="border-t border-slate-100">
                          <td className="px-3 py-2">{exp.periodLabel}</td>
                          <td className="px-3 py-2 font-semibold text-[#12324D]">{exp.category}</td>
                          <td className="px-3 py-2 text-[#64748B]">{exp.description}</td>
                          <td className="px-3 py-2 text-right font-semibold text-[#1166A5]">{exp.amountEtb.toLocaleString()}</td>
                          <td className="px-3 py-2">{exp.recordedBy}</td>
                          <td className="px-3 py-2">{exp.recordedAt}</td>
                          <td className="px-3 py-2">
                            {exp.verificationStatus === 'pending' && user?.role !== 'DONOR_COORDINATOR' && (canApprove('donor_projects') || canReview('donor_projects')) ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await spmsService.verifyDonorExpenditure(
                                      exp.id,
                                      'VERIFIED',
                                      'Verified against project receipt.'
                                    );
                                    await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                                    notify({ type: 'success', title: 'Expenditure Verified', message: exp.category });
                                  } catch (err) {
                                    notify({ type: 'error', title: 'Verification Failed', message: (err as Error).message });
                                  }
                                }}
                                className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                              >
                                Verify
                              </button>
                            ) : (
                              <StatusBadge status={exp.verificationStatus || 'verified'} />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                        <td className="px-3 py-2" colSpan={3}>Total logged expenditure</td>
                        <td className="px-3 py-2 text-right text-[#1166A5]">
                          {detailExpenditures.reduce((sum, e) => sum + e.amountEtb, 0).toLocaleString()}
                        </td>
                        <td className="px-3 py-2" colSpan={3} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Register Project Modal */}
      <Modal open={projectModal} onClose={() => setProjectModal(false)} title="Register Donor-Funded Project">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (projectSaving) return;
            setProjectSaving(true);
            try {
              const donor = store.donors.find((d) => d.id === pDonorId);
              const unit = store.orgUnits.find((u) => u.id === pUnitId);
              await spmsService.createDonorProject({
                code: pCode.trim(),
                title: pTitle.trim(),
                donorId: pDonorId,
                donorName: donor?.name || 'Donor Partner',
                orgUnitId: pUnitId,
                orgUnitName: unit?.name || 'Haramaya University',
                coordinatorName: user?.fullName || 'Donor Coordinator',
                status: 'active',
                approvedBudgetEtb: Math.max(0, Number(pBudget) || 0),
                allocatedBudgetEtb: Math.max(0, Number(pBudget) || 0),
                expenditureEtb: 0,
                physicalTargetPercent: 25,
                physicalActualPercent: 0,
                startDate: '2026-12-01',
                endDate: '2028-12-01',
                milestonesCompleted: 0,
                totalMilestones: 8,
                deliverablesSummary: 'Newly registered donor project awaiting Q3 milestone baseline.',
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Project Registered', message: pTitle });
              setPTitle('');
              setProjectModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Register Project',
                message: err instanceof Error ? err.message : 'Check the project details and try again.',
              });
            } finally {
              setProjectSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Project Code *</label>
              <input required value={pCode} onChange={(e) => setPCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Approved Budget (ETB)</label>
              <input type="number" value={pBudget} onChange={(e) => setPBudget(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Project Title *</label>
            <input required value={pTitle} onChange={(e) => setPTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Donor Organization</label>
              <select value={pDonorId} onChange={(e) => setPDonorId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.donors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Implementing Unit</label>
              <select value={pUnitId} onChange={(e) => setPUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProjectModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={projectSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {projectSaving ? 'Registering...' : 'Register Project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Donor Modal */}
      <Modal open={donorModal} onClose={() => setDonorModal(false)} title="Add Donor Partner">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (donorSaving) return;
            setDonorSaving(true);
            try {
              await spmsService.createDonor({
                name: dName.trim(),
                code: dCode.trim(),
                country: dCountry.trim() || 'International',
                contactPerson: dContact.trim() || 'Program Officer',
                email: dEmail.trim() || 'grants@partner.org',
                focusArea: 'Research & Academic Capacity Building',
                totalCommittedEtb: 20000000,
                activeProjectsCount: 0,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Donor Partner Added', message: dName });
              setDName('');
              setDCode('');
              setDonorModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Add Donor',
                message: err instanceof Error ? err.message : 'Check the donor details and try again.',
              });
            } finally {
              setDonorSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Donor Name *</label>
              <input required value={dName} onChange={(e) => setDName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Short Code *</label>
              <input required value={dCode} onChange={(e) => setDCode(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Country / Origin</label>
              <input value={dCountry} onChange={(e) => setDCountry(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Contact Email</label>
              <input type="email" value={dEmail} onChange={(e) => setDEmail(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Contact Person</label>
            <input value={dContact} onChange={(e) => setDContact(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDonorModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={donorSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {donorSaving ? 'Saving...' : 'Save Donor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Expenditure Modal */}
      <Modal open={Boolean(expModalProject)} onClose={() => setExpModalProject(null)} title={`Record Expenditure — ${expModalProject?.code}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!expModalProject || expSaving) return;
            const amount = Number(expAmount);
            if (!Number.isFinite(amount) || amount <= 0) {
              notify({ type: 'error', title: 'Invalid Amount', message: 'Enter an expenditure amount greater than zero.' });
              return;
            }
            setExpSaving(true);
            try {
              await spmsService.recordDonorExpenditure({
                projectId: expModalProject.id,
                periodLabel: 'FY 2026/27 Q2',
                category: expCategory.trim() || 'General',
                amountEtb: amount,
                description: expDesc.trim(),
                recordedBy: user?.fullName || 'Coordinator',
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Expenditure Logged' });
              setExpAmount('');
              setExpDesc('');
              setExpModalProject(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Log Expenditure',
                message: err instanceof Error ? err.message : 'Check the amount and try again.',
              });
            } finally {
              setExpSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Category</label>
            <input value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Amount (ETB) *</label>
            <input type="number" required value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Description *</label>
            <textarea required rows={2} value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpModalProject(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={expSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {expSaving ? 'Saving...' : 'Save Expenditure'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Physical Progress Modal */}
      <Modal open={Boolean(physModalProject)} onClose={() => setPhysModalProject(null)} title={`Update Physical Accomplishment — ${physModalProject?.code}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!physModalProject || physSaving) return;
            const pct = Math.min(100, Math.max(0, Number(physPct) || 0));
            const milestones = Math.min(
              physModalProject.totalMilestones,
              Math.max(0, Math.round(Number(physMilestones) || 0))
            );
            setPhysSaving(true);
            try {
              await spmsService.updateProjectPhysicalProgress(physModalProject.id, pct, milestones);
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Physical Progress Updated' });
              setPhysModalProject(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Update Progress',
                message: err instanceof Error ? err.message : 'Check the progress values and try again.',
              });
            } finally {
              setPhysSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Physical Accomplishment (%)</label>
            <input type="number" min={0} max={100} value={physPct} onChange={(e) => setPhysPct(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Milestones Completed (of {physModalProject?.totalMilestones})</label>
            <input type="number" min={0} max={physModalProject?.totalMilestones || 20} value={physMilestones} onChange={(e) => setPhysMilestones(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPhysModalProject(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={physSaving} className="rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {physSaving ? 'Updating...' : 'Update Physical %'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// AUDIT & EVALUATION WORKSPACE
// ------------------------------------------------------------------
export const AuditWorkspace: React.FC<{
  mode?:
    | 'findings'
    | 'create-finding'
    | 'critical'
    | 'resolved'
    | 'corrective'
    | 'pending-corrective'
    | 'overdue-corrective'
    | 'completed-corrective'
    | 'trail'
    | 'logs'
    | 'logins'
    | 'security';
}> = ({ mode = 'findings' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canApprove } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [findingModal, setFindingModal] = useState(mode === 'create-finding');
  const [findingSaving, setFindingSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [verifyBusyId, setVerifyBusyId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [orgUnitId, setOrgUnitId] = useState('');
  const [severity, setSeverity] = useState<AuditFinding['severity']>('high');

  useEffect(() => {
    if (store?.orgUnits.length && !store.orgUnits.some((u) => u.id === orgUnitId)) {
      setOrgUnitId(store.orgUnits[0].id);
    }
  }, [store?.orgUnits, orgUnitId]);
  const [description, setDescription] = useState('');
  const [recommendation, setRecommendation] = useState('');

  // Filters & detail inspection state for logs / logins / security
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [eventFilter, setEventFilter] = useState('all');
  const [inspectedLog, setInspectedLog] = useState<AuditTrailEntry | null>(null);
  const [inspectedSecurity, setInspectedSecurity] = useState<SecurityEventEntry | null>(null);

  const {
    data: securityEvents = [],
    refetch: refetchSecurity,
    isLoading: securityLoading,
    isError: securityError,
  } = useQuery({
    queryKey: ['admin-security-events'],
    queryFn: () => spmsService.getSecurityEvents(),
    enabled: mode === 'security' || mode === 'logs' || mode === 'trail',
  });

  const refreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([refetch(), refetchSecurity()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (error) {
    return <ErrorState message="Unable to load audit and evaluation records." onRetry={() => refetch()} />;
  }
  if (isLoading || !store) return <DashboardSkeleton />;

  if (mode === 'trail' || mode === 'logs') {
    const uniqueActors = Array.from(new Set(store.auditTrail.map((a) => a.actorName)));
    const uniqueActions = Array.from(new Set(store.auditTrail.map((a) => a.action)));
    const filteredLogs = store.auditTrail.filter((r) => {
      if (actorFilter !== 'all' && r.actorName !== actorFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (eventFilter !== 'all' && r.action !== eventFilter) return false;
      if (dateFrom && r.timestamp.slice(0, 10) < dateFrom) return false;
      if (dateTo && r.timestamp.slice(0, 10) > dateTo) return false;
      return true;
    });

    const trailCols: TableColumn<AuditTrailEntry>[] = [
      {
        key: 'timestamp',
        header: 'Timestamp',
        accessor: (r) => r.timestamp.slice(0, 19).replace('T', ' '),
      },
      {
        key: 'actorName',
        header: 'Actor',
        accessor: (r) => `${r.actorName} (${r.actorRole})`,
      },
      { key: 'action', header: 'Event Type', accessor: (r) => r.action },
      { key: 'entityType', header: 'Resource', accessor: (r) => `${r.entityType} (${r.entityId || '—'})` },
      { key: 'summary', header: 'Summary', accessor: (r) => r.summary },
      {
        key: 'severity',
        header: 'Severity',
        accessor: (r) => r.severity,
        render: (r) => <StatusBadge status={r.severity} />,
      },
      {
        key: 'inspect',
        header: 'Inspect',
        sortable: false,
        accessor: (r) => r.id,
        render: (r) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setInspectedLog(r);
            }}
            className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200"
            title="Inspect Event Details"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        ),
      },
    ];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Immutable System Audit Logs</h2>
            <p className="text-xs text-[#64748B]">
              Append-only system log capturing CRUD, approvals, role changes, authentication & configuration updates.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => refreshAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Logs'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">From Date</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">To Date</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Actor / User</label>
            <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="all">All Actors</option>
              {uniqueActors.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Event Type</label>
            <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="all">All Events</option>
              {uniqueActions.map((act) => (
                <option key={act} value={act}>{act}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#64748B]">Severity</label>
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs">
              <option value="all">All Severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="security">Security</option>
            </select>
          </div>
        </div>

        <DataTable
          data={filteredLogs}
          columns={trailCols}
          rowKey={(r) => r.id}
          exportFilename="hu-audit-logs"
          onRowClick={(r) => setInspectedLog(r)}
        />

        <Modal
          open={Boolean(inspectedLog)}
          onClose={() => setInspectedLog(null)}
          title="Audit Event Inspection"
          subtitle={inspectedLog?.action || ''}
          size="md"
        >
          {inspectedLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                <div><span className="text-[#64748B]">Event ID</span><p className="font-mono text-[#12324D]">{inspectedLog.id}</p></div>
                <div><span className="text-[#64748B]">Timestamp</span><p className="font-semibold text-[#12324D]">{inspectedLog.timestamp}</p></div>
                <div><span className="text-[#64748B]">Actor</span><p className="font-semibold text-[#12324D]">{inspectedLog.actorName}</p></div>
                <div><span className="text-[#64748B]">IP Address</span><p className="font-semibold text-[#12324D]">{inspectedLog.ipAddress}</p></div>
                <div><span className="text-[#64748B]">Resource</span><p className="font-semibold text-[#12324D]">{inspectedLog.entityType} ({inspectedLog.entityId})</p></div>
                <div><span className="text-[#64748B]">Severity</span><div className="mt-0.5"><StatusBadge status={inspectedLog.severity} /></div></div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <span className="text-[#64748B]">Event Summary</span>
                <p className="mt-1 font-medium text-[#12324D]">{inspectedLog.summary}</p>
              </div>
              <p className="text-[11px] text-[#64748B]">Tamper-resistant append-only log: records cannot be altered or deleted via administrative UI.</p>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  if (mode === 'logins') {
    const filteredLogins = store.loginHistory.filter((r) => {
      if (dateFrom && r.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && r.createdAt.slice(0, 10) > dateTo) return false;
      return true;
    });
    const loginCols: TableColumn<LoginHistoryEntry>[] = [
      { key: 'createdAt', header: 'Timestamp', accessor: (r) => r.createdAt.slice(0, 19).replace('T', ' ') },
      { key: 'email', header: 'Email Account', accessor: (r) => r.email, render: (r) => <span className="font-bold text-[#12324D]">{r.email}</span> },
      {
        key: 'success',
        header: 'Outcome',
        accessor: (r) => (r.success ? 'Success' : 'Failed'),
        render: (r) => <StatusBadge status={r.success ? 'active' : 'critical'} />,
      },
      { key: 'ipAddress', header: 'IP Address', accessor: (r) => r.ipAddress || 'Unknown' },
      { key: 'userAgent', header: 'Client / Agent', accessor: (r) => r.userAgent || '—' },
      { key: 'failureReason', header: 'Reason / Notes', accessor: (r) => r.failureReason || 'Verified JWT session issued' },
    ];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Authentication & Login History</h2>
            <p className="text-xs text-[#64748B]">Track successful sign-ins, failed credential attempts, IP addresses & user agents.</p>
          </div>
          <div className="flex items-center gap-2">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs" />
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs" />
          </div>
        </div>
        <DataTable
          data={filteredLogins}
          columns={loginCols}
          rowKey={(r) => r.id}
          exportFilename="hu-login-history"
          filters={[
            {
              key: 'outcome',
              label: 'Outcome',
              options: [
                { label: 'Successful', value: 'true' },
                { label: 'Failed', value: 'false' },
              ],
              predicate: (r, val) => String(r.success) === val,
            },
          ]}
        />
      </div>
    );
  }

  if (mode === 'security') {
    const filteredSec = securityEvents.filter((s) => {
      if (severityFilter !== 'all' && s.severity !== severityFilter) return false;
      if (dateFrom && s.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && s.createdAt.slice(0, 10) > dateTo) return false;
      return true;
    });
    const secCols: TableColumn<SecurityEventEntry>[] = [
      { key: 'createdAt', header: 'Timestamp', accessor: (r) => r.createdAt.slice(0, 19).replace('T', ' ') },
      { key: 'source', header: 'Source', accessor: (r) => r.source },
      { key: 'eventType', header: 'Security Event', accessor: (r) => r.eventType },
      { key: 'actorName', header: 'Actor / Account', accessor: (r) => r.actorName },
      { key: 'summary', header: 'Details', accessor: (r) => r.summary },
      {
        key: 'severity',
        header: 'Severity',
        accessor: (r) => r.severity,
        render: (r) => (
          <StatusBadge
            status={r.severity === 'CRITICAL' ? 'critical' : r.severity === 'WARNING' ? 'warning' : 'info'}
          />
        ),
      },
    ];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Security Events & Policy Alerts</h2>
            <p className="text-xs text-[#64748B]">Privileged role updates, password resets, account suspensions & failed sign-ins.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            >
              <option value="all">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="WARNING">Warning</option>
              <option value="INFO">Info</option>
            </select>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => refreshAll()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>
        {securityError ? (
          <ErrorState
            message="Unable to load security events and policy alerts."
            onRetry={() => refetchSecurity()}
          />
        ) : securityLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-[#64748B]">
            Loading security events...
          </div>
        ) : (
          <DataTable
            data={filteredSec}
            columns={secCols}
            rowKey={(r) => `${r.source}-${r.id}`}
            exportFilename="hu-security-events"
            onRowClick={(r) => setInspectedSecurity(r)}
          />
        )}
        <Modal
          open={Boolean(inspectedSecurity)}
          onClose={() => setInspectedSecurity(null)}
          title="Security Event Detail"
          subtitle={inspectedSecurity?.eventType || ''}
          size="md"
        >
          {inspectedSecurity && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                <div><span className="text-[#64748B]">Source</span><p className="font-semibold text-[#12324D]">{inspectedSecurity.source}</p></div>
                <div><span className="text-[#64748B]">Severity</span><p className="font-semibold text-[#12324D]">{inspectedSecurity.severity}</p></div>
                <div><span className="text-[#64748B]">Actor</span><p className="font-semibold text-[#12324D]">{inspectedSecurity.actorName}</p></div>
                <div><span className="text-[#64748B]">IP Address</span><p className="font-semibold text-[#12324D]">{inspectedSecurity.ipAddress}</p></div>
              </div>
              <p className="rounded-xl border border-slate-200 p-3 text-[#12324D]">{inspectedSecurity.summary}</p>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  if (mode.includes('corrective')) {
    const actions = store.correctiveActions.filter((a) => {
      if (mode === 'pending-corrective') return a.status === 'pending' || a.status === 'in_progress';
      if (mode === 'overdue-corrective') return a.status === 'overdue';
      if (mode === 'completed-corrective') return a.status === 'completed' || a.status === 'verified';
      return true;
    });
    const caCols: TableColumn<CorrectiveAction>[] = [
      { key: 'title', header: 'Corrective Action', accessor: (r) => r.title, render: (r) => <span className="font-bold text-[#12324D]">{r.title}</span> },
      { key: 'orgUnitName', header: 'Responsible Unit', accessor: (r) => r.orgUnitName },
      { key: 'assignedTo', header: 'Assigned To', accessor: (r) => r.assignedTo },
      { key: 'dueDate', header: 'Due Date', accessor: (r) => r.dueDate },
      { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
      {
        key: 'actions',
        header: 'Evaluation',
        sortable: false,
        accessor: (r) => r.id,
        render: (r) =>
          canApprove('corrective_actions') && r.status !== 'verified' ? (
            <button
              type="button"
              disabled={Boolean(verifyBusyId)}
              onClick={async () => {
                if (verifyBusyId) return;
                setVerifyBusyId(r.id);
                try {
                  await spmsService.updateCorrectiveActionStatus(r.id, 'verified', 'Verified by Internal Audit');
                  await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                  notify({ type: 'success', title: 'Corrective Action Verified & Closed', message: r.title });
                } catch (err) {
                  notify({
                    type: 'error',
                    title: 'Verification Failed',
                    message: err instanceof Error ? err.message : 'Unable to verify corrective action.',
                  });
                } finally {
                  setVerifyBusyId(null);
                }
              }}
              className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] disabled:opacity-50"
            >
              {verifyBusyId === r.id ? 'Verifying...' : 'Verify & Close'}
            </button>
          ) : null,
      },
    ];
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Corrective Actions Tracking</h2>
          <p className="text-xs text-[#64748B]">Monitor unit remediation measures and auditor closure verification.</p>
        </div>
        <DataTable data={actions} columns={caCols} rowKey={(r) => r.id} exportFilename="hu-corrective-actions" />
      </div>
    );
  }

  const findings = store.auditFindings.filter((f) => {
    if (mode === 'critical') return f.severity === 'critical' || f.severity === 'high';
    if (mode === 'resolved') return f.status === 'resolved';
    return true;
  });

  const findingCols: TableColumn<AuditFinding>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    { key: 'title', header: 'Audit Finding', accessor: (r) => r.title, render: (r) => <div><p className="font-bold text-[#12324D]">{r.title}</p><p className="text-[11px] text-[#64748B]">{r.description}</p></div> },
    { key: 'orgUnitName', header: 'Unit', accessor: (r) => r.orgUnitName },
    { key: 'severity', header: 'Severity', accessor: (r) => r.severity, render: (r) => <StatusBadge status={r.severity} /> },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Audit Findings & Compliance</h2>
          <p className="text-xs text-[#64748B]">Independent audit findings. Auditors inspect records without modifying original unit submissions.</p>
        </div>
        {canCreate('audit_findings') && (
          <button type="button" onClick={() => setFindingModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white">
            <Plus className="h-4 w-4" /> Create Finding
          </button>
        )}
      </div>

      <DataTable data={findings} columns={findingCols} rowKey={(r) => r.id} exportFilename="hu-audit-findings" />

      <Modal open={findingModal} onClose={() => setFindingModal(false)} title="Create Audit Finding">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (findingSaving) return;
            setFindingSaving(true);
            try {
              const unit = store.orgUnits.find((u) => u.id === orgUnitId);
              await spmsService.createAuditFinding({
                title,
                orgUnitId,
                orgUnitName: unit?.name || 'Haramaya University',
                severity,
                status: 'open',
                findingType: 'compliance',
                description,
                recommendation,
                auditorName: user?.fullName || 'Internal Auditor',
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Audit Finding Recorded', message: title });
              setTitle('');
              setDescription('');
              setRecommendation('');
              setFindingModal(false);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Log Finding',
                message: err instanceof Error ? err.message : 'Check the finding details and try again.',
              });
            } finally {
              setFindingSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Organizational Unit</label>
              <select value={orgUnitId} onChange={(e) => setOrgUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Severity</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as AuditFinding['severity'])} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Finding Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Observation Details *</label>
            <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Audit Recommendation *</label>
            <textarea required rows={2} value={recommendation} onChange={(e) => setRecommendation(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFindingModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={findingSaving} className="rounded-xl bg-[#DC4652] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {findingSaving ? 'Logging...' : 'Log Finding'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// EXECUTIVE DECISION SUPPORT WORKSPACE (Requirement 6)
// ------------------------------------------------------------------
export const DecisionSupportWorkspace: React.FC<{
  mode?: 'insights' | 'trends' | 'ai-summaries' | 'history';
}> = ({ mode = 'insights' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canApprove } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [selectedDecision, setSelectedDecision] = useState<DecisionItem | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [decisionSaving, setDecisionSaving] = useState(false);

  if (error) return <ErrorState message="Unable to load executive decision support data." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  const items = store.decisions.filter((d) => {
    if (mode === 'ai-summaries') return d.isAiAssisted;
    if (mode === 'history') return d.status === 'decided' || d.status === 'in_execution' || d.status === 'closed';
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">Executive Decision Support Workspace</h2>
        <p className="text-xs text-[#64748B]">
          Evidence-backed institutional recommendations, risk briefs & follow-up directives. AI-assisted synthesis is explicitly distinguished from verified institutional facts.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-[#64748B]">
          No decision briefs match this view.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map((item) => (
          <div key={item.id} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge status={item.priority} />
                  {item.isAiAssisted ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-700">
                      <Bot className="h-3 w-3" /> AI-Assisted Synthesis
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A36A]">
                      <ShieldCheck className="h-3 w-3" /> Verified Institutional Fact
                    </span>
                  )}
                </div>
                <StatusBadge status={item.status} />
              </div>

              <h3 className="mt-3 text-sm font-bold text-[#12324D]">{item.title}</h3>
              <p className="mt-1.5 text-xs text-[#64748B]">
                <strong className="text-[#12324D]">Verified Evidence:</strong> {item.summary}
              </p>
              <div className="mt-3 rounded-xl bg-sky-50/70 p-3 text-xs text-[#12324D]">
                <p className="font-semibold text-[#1166A5]">Recommended Action ({item.assignedUnitName}):</p>
                <p className="mt-0.5">{item.recommendation}</p>
              </div>
              {item.decisionNote && (
                <p className="mt-2.5 text-xs text-emerald-700">
                  <strong>Executive Directive ({item.decidedBy}):</strong> {item.decisionNote}
                </p>
              )}
            </div>

            {canApprove('decision_support') && item.status === 'pending_review' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDecision(item);
                  setDecisionNote('');
                }}
                className="mt-4 w-full rounded-xl bg-[#1166A5] py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
              >
                Record Executive Decision & Assign Follow-up
              </button>
            )}
          </div>
        ))}
        </div>
      )}

      <Modal open={Boolean(selectedDecision)} onClose={() => setSelectedDecision(null)} title="Record Management Decision" subtitle={selectedDecision?.title} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!selectedDecision || decisionSaving) return;
            if (!decisionNote.trim()) {
              notify({ type: 'error', title: 'Directive Required', message: 'Enter the executive decision directive before saving.' });
              return;
            }
            setDecisionSaving(true);
            try {
              await spmsService.recordExecutiveDecision(
                selectedDecision.id,
                'decided',
                decisionNote.trim(),
                user?.fullName || 'University President'
              );
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Executive Decision Recorded', message: `Assigned to ${selectedDecision.assignedUnitName}` });
              setDecisionNote('');
              setSelectedDecision(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Record Decision',
                message: err instanceof Error ? err.message : 'Please try again.',
              });
            } finally {
              setDecisionSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Decision Directive & Follow-up Instructions *</label>
            <textarea required rows={3} value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Approve contingency reallocation and mandate weekly progress review..." />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSelectedDecision(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={decisionSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {decisionSaving ? 'Saving...' : 'Save Decision'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// SYSTEM INTEGRATIONS WORKSPACE (Requirement 5)
// ------------------------------------------------------------------
export const IntegrationsWorkspace: React.FC<{
  mode?: 'overview' | 'systems' | 'api' | 'import' | 'export' | 'history' | 'logs' | 'failed';
}> = ({ mode = 'overview' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [configSystem, setConfigSystem] = useState<IntegrationSystem | null>(null);
  const [endpointUrl, setEndpointUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const canEdit = canUpdate('integrations');

  if (error) {
    return <ErrorState message="Unable to load institutional system integrations." onRetry={() => refetch()} />;
  }
  if (isLoading || !store) return <DashboardSkeleton />;

  const allLogs = [...store.integrationLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const failedCount = allLogs.filter((l) => l.status === 'failed').length;
  const configuredCount = store.integrations.filter((s) => Boolean(s.endpointUrl)).length;
  const pausedCount = store.integrations.filter((s) => s.status === 'paused').length;

  const logs: IntegrationSyncLog[] =
    mode === 'import'
      ? allLogs.filter((l) => l.direction === 'import')
      : mode === 'export'
        ? allLogs.filter((l) => l.direction === 'export')
        : mode === 'failed'
          ? allLogs.filter((l) => l.status === 'failed')
          : mode === 'overview'
            ? allLogs.slice(0, 5)
            : allLogs;

  const showSystems = mode === 'overview' || mode === 'systems' || mode === 'api';
  const showLogs = mode !== 'systems' && mode !== 'api';
  const meta: Record<string, { title: string; subtitle: string; tableTitle: string }> = {
    overview: {
      title: 'Institutional System Integration Overview',
      subtitle:
        'Configurable adapter interfaces for HRIS, Student Information System (SIS), Financial Management (IFMIS), and LMS. Live sync requires backend API attachment (`VITE_API_BASE_URL`).',
      tableTitle: 'Recent Synchronization Activity',
    },
    systems: {
      title: 'Connected Institutional Systems & Adapters',
      subtitle: 'Registered external systems, adapter keys, and synchronization status.',
      tableTitle: 'Synchronization Logs',
    },
    api: {
      title: 'API & Adapter Endpoint Configuration',
      subtitle: 'Review and update backend adapter endpoint URLs for each institutional system.',
      tableTitle: 'Synchronization Logs',
    },
    import: {
      title: 'Data Import History',
      subtitle: 'Synchronization runs that imported records from external systems into the SPMS.',
      tableTitle: 'Import Synchronization Runs',
    },
    export: {
      title: 'Data Export History',
      subtitle: 'Synchronization runs that exported SPMS records to external systems.',
      tableTitle: 'Export Synchronization Runs',
    },
    history: {
      title: 'Integration Synchronization History',
      subtitle: 'Complete chronological record of adapter synchronization runs.',
      tableTitle: 'All Synchronization Runs',
    },
    logs: {
      title: 'Integration Synchronization Logs',
      subtitle: 'Detailed adapter execution logs including processed record counts and errors.',
      tableTitle: 'Synchronization Logs',
    },
    failed: {
      title: 'Failed Synchronization Attempts',
      subtitle: 'Runs that failed due to missing endpoints, connectivity issues, or adapter errors.',
      tableTitle: 'Failed Synchronization Runs',
    },
  };
  const currentMeta = meta[mode] || meta.overview;

  const logCols: TableColumn<IntegrationSyncLog>[] = [
    { key: 'timestamp', header: 'Timestamp', accessor: (r) => r.timestamp.slice(0, 19).replace('T', ' ') },
    { key: 'systemName', header: 'System', accessor: (r) => r.systemName },
    { key: 'direction', header: 'Direction', accessor: (r) => r.direction },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    { key: 'errorMessage', header: 'Details / Error', accessor: (r) => r.errorMessage || `${r.recordsProcessed} records` },
  ];

  const stats = [
    { label: 'Configured Adapters', value: `${configuredCount}/${store.integrations.length}`, tone: 'text-[#1166A5]' },
    { label: 'Paused Adapters', value: String(pausedCount), tone: 'text-[#E99A21]' },
    { label: 'Total Sync Runs', value: String(allLogs.length), tone: 'text-[#12324D]' },
    { label: 'Failed Sync Runs', value: String(failedCount), tone: failedCount > 0 ? 'text-[#DC4652]' : 'text-[#16A36A]' },
  ];

  const handleSync = async (sys: IntegrationSystem) => {
    if (syncingId) return;
    setSyncingId(sys.id);
    try {
      await spmsService.attemptIntegrationSync(sys.id);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({ type: 'success', title: 'Sync Triggered', message: `${sys.name} synchronization completed.` });
    } catch (err) {
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'error',
        title: 'Synchronization Deferred',
        message: err instanceof Error ? err.message : 'Backend endpoint unavailable.',
      });
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">{currentMeta.title}</h2>
        <p className="text-xs text-[#64748B]">{currentMeta.subtitle}</p>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-[#9A5B00]">
          Read-only: your role does not include permission to modify integration adapters.
        </div>
      )}

      {(mode === 'overview' || mode === 'systems' || mode === 'api' || mode === 'failed') && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">{stat.label}</p>
              <p className={`mt-1.5 text-2xl font-bold ${stat.tone}`}>{stat.value}</p>
            </div>
          ))}
        </div>
      )}

      {showSystems && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-[#12324D]">
            {mode === 'api' ? 'Adapter Endpoint Registry' : 'Institutional Systems & Adapters'}
          </h3>
          {store.integrations.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-[#64748B]">
              No external systems registered.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {store.integrations.map((sys) => (
                <div key={sys.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#1166A5]">
                        <Plug className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#12324D]">{sys.name}</h3>
                        <p className="text-[11px] text-[#64748B]">Adapter: {sys.adapterKey} · Type: {sys.systemType}</p>
                      </div>
                    </div>
                    <StatusBadge status={sys.status} />
                  </div>

                  <p className="mt-3 text-xs text-[#64748B]">{sys.notes || 'No integration notes recorded.'}</p>
                  <p className="mt-2 truncate rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-[#12324D]">
                    Endpoint: {sys.endpointUrl || 'Not configured'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#64748B]">
                    Last sync: {sys.lastSyncAt ? new Date(sys.lastSyncAt).toLocaleString() : 'Never'} ·{' '}
                    {sys.recordsSynced} records synced
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!canEdit || savingConfig}
                      onClick={() => {
                        setConfigSystem(sys);
                        setEndpointUrl(sys.endpointUrl);
                        setNotes(sys.notes);
                      }}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Configure API
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit || Boolean(syncingId)}
                      onClick={() => handleSync(sys)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#07518C] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncingId === sys.id ? 'animate-spin' : ''}`} />
                      {syncingId === sys.id ? 'Syncing...' : 'Test / Retry Sync'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showLogs && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#12324D]">{currentMeta.tableTitle}</h3>
            <span className="text-[11px] text-[#64748B]">
              Showing {logs.length} of {allLogs.length} sync runs
              {mode === 'failed' && failedCount > 0 ? ` · ${failedCount} failed` : ''}
            </span>
          </div>
          {logs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-[#64748B]">
              {mode === 'import'
                ? 'No import synchronization runs recorded yet.'
                : mode === 'export'
                  ? 'No export synchronization runs recorded yet.'
                  : mode === 'failed'
                    ? 'No failed synchronization attempts recorded. All adapters are healthy.'
                    : 'No synchronization logs recorded yet.'}
            </div>
          ) : (
            <DataTable
              data={logs}
              columns={logCols}
              rowKey={(r) => r.id}
              exportFilename={`hu-integration-${mode}-logs`}
            />
          )}
        </div>
      )}

      <Modal open={Boolean(configSystem)} onClose={() => setConfigSystem(null)} title={`Configure Adapter — ${configSystem?.systemType}`} size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!configSystem || savingConfig) return;
            setSavingConfig(true);
            try {
              await spmsService.updateIntegrationEndpoint(configSystem.id, endpointUrl.trim(), notes.trim());
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({
                type: 'success',
                title: 'Adapter Configuration Saved',
                message: `${configSystem.name} endpoint ${endpointUrl.trim() ? 'registered' : 'cleared'}.`,
              });
              setConfigSystem(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Save Failed',
                message: err instanceof Error ? err.message : 'Unable to save adapter configuration.',
              });
            } finally {
              setSavingConfig(false);
            }
          }}
          className="space-y-4"
        >
          {configSystem && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#12324D]">
              <strong>{configSystem.name}</strong> · Adapter key: <span className="font-mono">{configSystem.adapterKey}</span>
            </p>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">Backend Adapter Endpoint URL</label>
            <input
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder="https://api.haramaya.edu.et/adapters/hris"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <p className="mt-1 text-[11px] text-[#64748B]">
              Leave blank to mark the adapter as not configured. Saving an endpoint moves the adapter to Paused until synced.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Integration Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfigSystem(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={savingConfig} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {savingConfig ? 'Saving...' : 'Save Adapter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// STUDENT ENGAGEMENT, SURVEYS, SUGGESTIONS & ANNOUNCEMENTS
// ------------------------------------------------------------------
type AnnouncementForm = {
  title: string;
  content: string;
  audience: Announcement['audience'];
  category: string;
  isPinned: boolean;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';
  scheduledAt: string;
};

const emptyAnnouncementForm = (): AnnouncementForm => ({
  title: '',
  content: '',
  audience: 'all',
  category: 'Strategic Update',
  isPinned: false,
  status: 'DRAFT',
  scheduledAt: '',
});

const formatAnnouncementDate = (value?: string | null) => {
  if (!value) return 'Not published';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not published' : date.toLocaleString();
};

export const StudentEngagementWorkspace: React.FC<{
  mode: 'surveys' | 'survey-results' | 'suggestions' | 'submit-suggestion' | 'consultations' | 'announcements';
}> = ({ mode }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user, canCreate, canUpdate, canReview } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [sugTitle, setSugTitle] = useState('');
  const [sugCategory, setSugCategory] = useState<StudentSuggestion['category']>('Academic Quality');
  const [sugDesc, setSugDesc] = useState('');
  const [respondTarget, setRespondTarget] = useState<StudentSuggestion | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [annOpen, setAnnOpen] = useState(false);
  const [annEditingId, setAnnEditingId] = useState<string | null>(null);
  const [annForm, setAnnForm] = useState<AnnouncementForm>(emptyAnnouncementForm);
  const [annSaving, setAnnSaving] = useState(false);
  const [annActionId, setAnnActionId] = useState<string | null>(null);
  const [surveyBusyId, setSurveyBusyId] = useState<string | null>(null);
  const [sugSaving, setSugSaving] = useState(false);
  const [responseSaving, setResponseSaving] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [surveySaving, setSurveySaving] = useState(false);
  const [surveyError, setSurveyError] = useState('');
  const [surveyForm, setSurveyForm] = useState<{
    title: string;
    description: string;
    reportingPeriod: string;
    deadline: string;
    questions: Array<{ prompt: string; type: 'rating' | 'text' }>;
  }>({ title: '', description: '', reportingPeriod: '', deadline: '', questions: [{ prompt: '', type: 'rating' }] });
  const [resultsSurvey, setResultsSurvey] = useState<StudentSurvey | null>(null);
  const [resultsPayload, setResultsPayload] = useState<SurveyResultsPayload | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState('');
  const [suggestionStatusFilter, setSuggestionStatusFilter] = useState<'all' | StudentSuggestion['status']>('all');
  const [suggestionBusyId, setSuggestionBusyId] = useState<string | null>(null);
  const [workflowTarget, setWorkflowTarget] = useState<StudentSuggestion | null>(null);
  const [workflowStatus, setWorkflowStatus] = useState<StudentSuggestion['status']>('under_review');
  const [workflowOrgId, setWorkflowOrgId] = useState('');
  const [workflowNote, setWorkflowNote] = useState('');
  const [workflowOutcome, setWorkflowOutcome] = useState('');
  const [workflowSaving, setWorkflowSaving] = useState(false);

  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityTypeFilter, setActivityTypeFilter] = useState<'all' | EngagementActivity['activityType']>('all');
  const [activityForm, setActivityForm] = useState<{
    title: string;
    activityType: EngagementActivity['activityType'];
    description: string;
    purpose: string;
    organizerName: string;
    organizerUnitId: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    venue: string;
    onlineLink: string;
    instructions: string;
    requirements: string;
    registrationRequired: boolean;
    maxCapacity: string;
    status: EngagementActivity['status'];
  }>({
    title: '',
    activityType: 'consultation',
    description: '',
    purpose: '',
    organizerName: '',
    organizerUnitId: '',
    eventDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
    startTime: '14:00',
    endTime: '16:00',
    venue: '',
    onlineLink: '',
    instructions: '',
    requirements: '',
    registrationRequired: true,
    maxCapacity: '200',
    status: 'published',
  });

  const {
    data: managedActivities = [],
    isLoading: managedActivitiesLoading,
    refetch: refetchManagedActivities,
  } = useQuery({
    queryKey: ['managed-engagement-activities', mode],
    queryFn: () => spmsService.listManagedEngagement(),
    enabled: mode === 'consultations',
  });

  if (error) return <ErrorState message="Unable to load student engagement records." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  if (mode === 'surveys' || mode === 'survey-results') {
    const canManageSurveys = canCreate('surveys');
    const isResultsMode = mode === 'survey-results';
    const todayIso = new Date().toISOString().slice(0, 10);
    const surveys = [...store.surveys].sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
    const totalResponses = surveys.reduce((sum, srv) => sum + srv.totalResponses, 0);
    const activeSurveys = surveys.filter((srv) => srv.status === 'active');
    const closedSurveys = surveys.filter((srv) => srv.status === 'closed');
    const avgResponses = surveys.length ? Math.round(totalResponses / surveys.length) : 0;

    const openSurveyCreate = () => {
      setSurveyError('');
      setSurveyForm({
        title: '',
        description: '',
        reportingPeriod: store.settings.currentAcademicYear || '',
        deadline: '',
        questions: [{ prompt: '', type: 'rating' }],
      });
      setSurveyOpen(true);
    };

    const submitSurvey = async (event: React.FormEvent) => {
      event.preventDefault();
      if (surveySaving) return;
      const title = surveyForm.title.trim();
      const description = surveyForm.description.trim();
      const reportingPeriod = surveyForm.reportingPeriod.trim();
      const deadline = surveyForm.deadline.trim();
      const questions = surveyForm.questions
        .map((question) => ({ prompt: question.prompt.trim(), type: question.type }))
        .filter((question) => question.prompt.length > 0);
      if (title.length < 5) {
        setSurveyError('Survey title must be at least 5 characters.');
        return;
      }
      if (description.length < 10) {
        setSurveyError('Survey description must be at least 10 characters.');
        return;
      }
      if (!reportingPeriod) {
        setSurveyError('Reporting period is required.');
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
        setSurveyError('Choose a valid survey deadline.');
        return;
      }
      if (questions.length === 0) {
        setSurveyError('Add at least one survey question.');
        return;
      }
      if (questions.some((question) => question.prompt.length < 5)) {
        setSurveyError('Each survey question must be at least 5 characters.');
        return;
      }
      if (store.surveys.some((srv) => srv.title === title && srv.reportingPeriod === reportingPeriod)) {
        setSurveyError('A survey with this title already exists for the selected reporting period.');
        return;
      }
      setSurveySaving(true);
      setSurveyError('');
      try {
        await spmsService.createSurvey({
          title,
          description,
          reportingPeriod,
          deadline,
          status: 'active',
          questions,
        });
        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
        notify({ type: 'success', title: 'Survey Published', message: title });
        setSurveyOpen(false);
      } catch (err) {
        setSurveyError(err instanceof Error ? err.message : 'Unable to create survey.');
      } finally {
        setSurveySaving(false);
      }
    };

    const toggleSurveyStatus = async (srv: StudentSurvey) => {
      if (surveyBusyId) return;
      const nextStatus: StudentSurvey['status'] = srv.status === 'active' ? 'closed' : 'active';
      const confirmed = window.confirm(
        nextStatus === 'closed'
          ? `Close "${srv.title}"? Students will no longer be able to submit responses.`
          : `Reopen "${srv.title}" for student responses?`
      );
      if (!confirmed) return;
      setSurveyBusyId(srv.id);
      try {
        await spmsService.updateSurveyStatus(srv.id, nextStatus);
        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
        notify({
          type: 'success',
          title: nextStatus === 'closed' ? 'Survey Closed' : 'Survey Reopened',
          message: srv.title,
        });
      } catch (err) {
        notify({
          type: 'error',
          title: 'Unable to Update Survey',
          message: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        setSurveyBusyId(null);
      }
    };

    const openSurveyResults = async (srv: StudentSurvey) => {
      setResultsSurvey(srv);
      setResultsPayload(null);
      setResultsError('');
      setResultsLoading(true);
      try {
        setResultsPayload(await spmsService.getSurveyResults(srv.id));
      } catch (err) {
        setResultsError(err instanceof Error ? err.message : 'Unable to load survey results.');
      } finally {
        setResultsLoading(false);
      }
    };

    const exportSurveyResults = () => {
      if (!resultsPayload) return;
      const rows: Record<string, unknown>[] = resultsPayload.questions.flatMap((question): Record<string, unknown>[] =>
        question.type === 'rating'
          ? Object.entries(question.distribution || {}).map(([rating, count]) => ({
              Survey: resultsPayload.title,
              Question: question.prompt,
              Question_Type: 'Rating',
              Response_Count: question.responseCount,
              Average_Rating: question.averageRating ?? '',
              Rating_Value: rating,
              Rating_Count: count,
            }))
          : [
              {
                Survey: resultsPayload.title,
                Question: question.prompt,
                Question_Type: 'Text',
                Response_Count: question.responseCount,
                Average_Rating: '',
                Rating_Value: '',
                Rating_Count: '',
              },
            ]
      );
      if (!rows.length) {
        notify({ type: 'warning', title: 'No Results to Export', message: 'This survey has no questions to export.' });
        return;
      }
      exportToCsv(`hu-survey-results-${resultsPayload.surveyId}`, rows);
      notify({ type: 'success', title: 'Survey Results Exported', message: 'Anonymised aggregate results exported to CSV.' });
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">
              {isResultsMode ? 'Student Survey Results & Participation Analytics' : 'Student Engagement Surveys'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {isResultsMode
                ? 'Analyse response volumes, participation rates and per-question results. Responses are reported in aggregate only.'
                : 'Collect structured student feedback on strategic priorities and campus services.'}
            </p>
          </div>
          {canManageSurveys && (
            <button
              type="button"
              onClick={openSurveyCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Plus className="h-4 w-4" /> New Survey
            </button>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-[11px] text-[#12324D]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1166A5]" />
          <p>
            <strong>Privacy notice:</strong> student identities are never attached to survey results. SPDO only sees aggregate
            participation counts and anonymised per-question summaries; free-text comments are displayed without respondent
            details.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Total Surveys</p>
            <p className="mt-1 text-2xl font-bold text-[#12324D]">{surveys.length}</p>
            <p className="text-[10px] text-[#64748B]">{closedSurveys.length} closed</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Active Surveys</p>
            <p className="mt-1 text-2xl font-bold text-[#16A36A]">{activeSurveys.length}</p>
            <p className="text-[10px] text-[#64748B]">Accepting responses</p>
          </div>
          <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Total Responses</p>
            <p className="mt-1 text-2xl font-bold text-[#1166A5]">{totalResponses}</p>
            <p className="text-[10px] text-[#64748B]">Anonymised submissions</p>
          </div>
          <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">Avg Responses / Survey</p>
            <p className="mt-1 text-2xl font-bold text-violet-700">{avgResponses}</p>
            <p className="text-[10px] text-[#64748B]">Participation benchmark</p>
          </div>
        </div>

        {isResultsMode && (
          <ChartCard
            title="Survey Participation"
            subtitle="Number of anonymised responses received per survey"
            unit="Responses"
          >
            <ComparisonBarChart
              data={surveys.map((srv) => ({
                name: srv.title.length > 28 ? `${srv.title.slice(0, 26)}…` : srv.title,
                responses: srv.totalResponses,
              }))}
              xKey="name"
              bars={[{ key: 'responses', name: 'Responses', color: '#1166A5' }]}
              height={240}
            />
          </ChartCard>
        )}

        {surveys.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
            <p className="text-sm font-semibold text-[#12324D]">No surveys available</p>
            <p className="mt-1 text-xs text-[#64748B]">
              {canManageSurveys ? 'Create a survey to start collecting student feedback.' : 'Check back soon for new surveys.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {surveys.map((srv) => {
              const deadlinePassed = Boolean(srv.deadline) && srv.deadline < todayIso;
              return (
                <div key={srv.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1166A5]">{srv.reportingPeriod}</span>
                    <div className="flex items-center gap-2">
                      {deadlinePassed && srv.status === 'active' && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">Deadline passed</span>
                      )}
                      <StatusBadge status={srv.status === 'active' ? 'active' : 'closed'} />
                    </div>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-[#12324D]">{srv.title}</h3>
                  <p className="mt-1 text-xs text-[#64748B]">{srv.description}</p>
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                    {srv.questions.map((q) => (
                      <p key={q.id} className="text-[#12324D]">
                        • {q.prompt}{' '}
                        <span className="text-[10px] uppercase text-[#64748B]">({q.type})</span>
                      </p>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#64748B]">
                      {srv.totalResponses} responses · Closes {srv.deadline || '—'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openSurveyResults(srv)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                      >
                        View Results
                      </button>
                      {canManageSurveys && (
                        <button
                          type="button"
                          disabled={surveyBusyId === srv.id}
                          onClick={() => void toggleSurveyStatus(srv)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                            srv.status === 'active'
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {surveyBusyId === srv.id ? 'Updating...' : srv.status === 'active' ? 'Close Survey' : 'Reopen Survey'}
                        </button>
                      )}
                      {user?.role === 'STUDENT' && srv.status === 'active' && !srv.userResponded && (
                        <button
                          type="button"
                          disabled={Boolean(surveyBusyId)}
                          onClick={async () => {
                            if (surveyBusyId) return;
                            setSurveyBusyId(srv.id);
                            try {
                              await spmsService.submitSurveyResponse(srv.id);
                              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
                              notify({ type: 'success', title: 'Survey Response Submitted', message: 'Thank you for participating!' });
                            } catch (err) {
                              notify({
                                type: 'error',
                                title: 'Unable to Submit Response',
                                message: err instanceof Error ? err.message : 'Please try again.',
                              });
                            } finally {
                              setSurveyBusyId(null);
                            }
                          }}
                          className="rounded-xl bg-[#1166A5] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                        >
                          {surveyBusyId === srv.id ? 'Submitting...' : 'Submit Feedback'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Modal
          open={surveyOpen}
          onClose={() => {
            if (surveySaving) return;
            setSurveyOpen(false);
            setSurveyError('');
          }}
          title="Create Student Engagement Survey"
          subtitle="Published surveys are immediately visible to students until their deadline."
          size="lg"
        >
          <form onSubmit={submitSurvey} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Survey Title *</label>
              <input
                value={surveyForm.title}
                onChange={(e) => setSurveyForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. FY 2026/27 Student Services Feedback Survey"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Description *</label>
              <textarea
                rows={2}
                value={surveyForm.description}
                onChange={(e) => setSurveyForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Purpose of the survey and how results will be used..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Reporting Period *</label>
                <select
                  value={surveyForm.reportingPeriod}
                  onChange={(e) => setSurveyForm((prev) => ({ ...prev, reportingPeriod: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="">Select reporting period...</option>
                  {Array.from(new Set(store.reportingCycles.map((cycle) => cycle.name))).map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Response Deadline *</label>
                <input
                  type="date"
                  value={surveyForm.deadline}
                  onChange={(e) => setSurveyForm((prev) => ({ ...prev, deadline: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-semibold">Survey Questions *</label>
                <button
                  type="button"
                  onClick={() =>
                    setSurveyForm((prev) => ({
                      ...prev,
                      questions: [...prev.questions, { prompt: '', type: 'rating' }],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Question
                </button>
              </div>
              <div className="space-y-2">
                {surveyForm.questions.map((question, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2">
                    <span className="text-[11px] font-bold text-[#64748B]">Q{index + 1}</span>
                    <input
                      value={question.prompt}
                      onChange={(e) =>
                        setSurveyForm((prev) => ({
                          ...prev,
                          questions: prev.questions.map((q, idx) => (idx === index ? { ...q, prompt: e.target.value } : q)),
                        }))
                      }
                      placeholder="Enter question text..."
                      className="min-w-48 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={question.type}
                      onChange={(e) =>
                        setSurveyForm((prev) => ({
                          ...prev,
                          questions: prev.questions.map((q, idx) =>
                            idx === index ? { ...q, type: e.target.value as 'rating' | 'text' } : q
                          ),
                        }))
                      }
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                    >
                      <option value="rating">Rating (1–5)</option>
                      <option value="text">Open text</option>
                    </select>
                    <button
                      type="button"
                      disabled={surveyForm.questions.length <= 1}
                      onClick={() =>
                        setSurveyForm((prev) => ({
                          ...prev,
                          questions: prev.questions.filter((_, idx) => idx !== index),
                        }))
                      }
                      className="rounded-lg border border-rose-200 px-2 py-1.5 text-[11px] font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
            {surveyError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
                {surveyError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={surveySaving}
                onClick={() => {
                  setSurveyOpen(false);
                  setSurveyError('');
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={surveySaving}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {surveySaving ? 'Publishing...' : 'Publish Survey'}
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(resultsSurvey)}
          onClose={() => {
            setResultsSurvey(null);
            setResultsPayload(null);
            setResultsError('');
          }}
          title={resultsSurvey ? `Survey Results — ${resultsSurvey.title}` : 'Survey Results'}
          subtitle={resultsSurvey ? `${resultsSurvey.reportingPeriod} · Deadline ${resultsSurvey.deadline} · Aggregate & anonymised` : undefined}
          size="xl"
        >
          {resultsLoading && (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
              Loading anonymised survey results...
            </p>
          )}
          {resultsError && (
            <div className="space-y-3">
              <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-[#DC4652]">{resultsError}</p>
              <button
                type="button"
                onClick={() => resultsSurvey && void openSurveyResults(resultsSurvey)}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          )}
          {resultsPayload && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap gap-4 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-[#64748B]">Total Responses</p>
                    <p className="text-lg font-bold text-[#1166A5]">{resultsPayload.totalResponses}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#64748B]">Status</p>
                    <p className="mt-1"><StatusBadge status={resultsPayload.status === 'active' ? 'active' : 'closed'} /></p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#64748B]">Generated</p>
                    <p className="mt-1 text-xs font-semibold text-[#12324D]">{new Date(resultsPayload.generatedAt).toLocaleString()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={exportSurveyResults}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#1166A5]" /> Export Results CSV
                </button>
              </div>

              {resultsPayload.questions.map((question, index) => (
                <div key={question.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#12324D]">
                      Q{index + 1}. {question.prompt}
                    </p>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                      {question.responseCount} response(s)
                    </span>
                  </div>
                  {question.type === 'rating' ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-[#64748B]">
                        Average rating:{' '}
                        <strong className="text-[#1166A5]">{question.averageRating ?? 0} / 5</strong>
                      </p>
                      {['5', '4', '3', '2', '1'].map((rating) => {
                        const count = Number(question.distribution?.[rating] || 0);
                        const pct = question.responseCount ? Math.round((count / question.responseCount) * 100) : 0;
                        return (
                          <div key={rating} className="flex items-center gap-2 text-[11px]">
                            <span className="w-8 font-semibold text-[#12324D]">{rating}★</span>
                            <div className="h-2 flex-1 rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-[#1166A5]" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-20 text-right text-[#64748B]">{count} ({pct}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3">
                      {question.textResponses && question.textResponses.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-[#12324D]">
                          {question.textResponses.map((response, idx) => (
                            <li key={idx} className="rounded-lg bg-slate-50 px-3 py-2">
                              “{response}” <span className="text-[10px] text-[#64748B]">— Anonymous respondent</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-[11px] text-[#64748B]">
                          Open-text responses are collected anonymously and summarised qualitatively. No respondent
                          identities are stored or displayed.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  if (mode === 'consultations') {
    const canManageConsultations = canCreate('consultations') || canCreate('announcements');
    const filteredActivities =
      activityTypeFilter === 'all'
        ? managedActivities
        : managedActivities.filter((a) => a.activityType === activityTypeFilter);

    const submitActivity = async (event: React.FormEvent) => {
      event.preventDefault();
      if (activitySaving) return;
      if (!activityForm.title.trim() || !activityForm.description.trim() || !activityForm.eventDate) {
        notify({
          type: 'error',
          title: 'Missing Required Fields',
          message: 'Title, description, and event date are required.',
        });
        return;
      }
      setActivitySaving(true);
      try {
        await spmsService.createEngagementActivity({
          title: activityForm.title.trim(),
          activityType: activityForm.activityType,
          description: activityForm.description.trim(),
          purpose: activityForm.purpose.trim() || undefined,
          organizerName: activityForm.organizerName.trim() || user?.fullName || 'Strategic Planning & Development Office',
          organizerUnitId: activityForm.organizerUnitId || user?.orgUnitId || undefined,
          eventDate: activityForm.eventDate,
          startTime: activityForm.startTime || '14:00',
          endTime: activityForm.endTime || undefined,
          venue: activityForm.venue.trim() || undefined,
          onlineLink: activityForm.onlineLink.trim() || undefined,
          instructions: activityForm.instructions.trim() || undefined,
          requirements: activityForm.requirements.trim() || undefined,
          registrationRequired: activityForm.registrationRequired,
          maxCapacity: activityForm.maxCapacity ? Number(activityForm.maxCapacity) : null,
          status: activityForm.status,
        });
        await refetchManagedActivities();
        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
        notify({
          type: 'success',
          title: 'Engagement Activity Saved',
          message: `${activityForm.title.trim()} is now recorded in the institutional engagement schedule.`,
        });
        setActivityModalOpen(false);
      } catch (err) {
        notify({
          type: 'error',
          title: 'Unable to Save Activity',
          message: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        setActivitySaving(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">University Consultations & Community Activities</h2>
            <p className="text-xs text-[#64748B]">
              Coordinate student town-halls, community engagement initiatives and university events across offices.
            </p>
          </div>
          {canManageConsultations && (
            <button
              type="button"
              onClick={() => {
                setActivityForm((prev) => ({
                  ...prev,
                  organizerName: prev.organizerName || user?.fullName || 'SPDO',
                  organizerUnitId: prev.organizerUnitId || user?.orgUnitId || store.orgUnits[0]?.id || '',
                }));
                setActivityModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Plus className="h-4 w-4" /> New Consultation / Event
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'all', label: `All (${managedActivities.length})` },
              { key: 'consultation', label: 'Consultations' },
              { key: 'community_activity', label: 'Community Activities' },
              { key: 'event', label: 'Upcoming Events' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActivityTypeFilter(tab.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                activityTypeFilter === tab.key
                  ? 'bg-[#1166A5] text-white'
                  : 'bg-white text-[#64748B] hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {managedActivitiesLoading ? (
          <DashboardSkeleton />
        ) : filteredActivities.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
            <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-[#12324D]">No consultation or community activities yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Create a published consultation, community activity, or event to make it visible to students.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredActivities.map((act) => (
              <div key={act.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#1166A5]">
                    {act.activityType.replace(/_/g, ' ').toUpperCase()}
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={act.status} />
                    {act.status === 'draft' && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        Hidden from Students
                      </span>
                    )}
                  </div>
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{act.title}</h3>
                <p className="mt-1 text-xs text-[#64748B]">{act.description}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                  <div>
                    <strong className="text-[#12324D]">Date:</strong> {act.eventDate} {act.startTime ? `· ${act.startTime}` : ''}
                  </div>
                  <div>
                    <strong className="text-[#12324D]">Venue:</strong> {act.venue || 'Online / TBA'}
                  </div>
                  <div>
                    <strong className="text-[#12324D]">Organizer:</strong> {act.organizerName || 'HU'}
                  </div>
                  <div>
                    <strong className="text-[#12324D]">Registrations:</strong>{' '}
                    {act.registeredCount ?? 0}
                    {act.maxCapacity ? ` / ${act.maxCapacity}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Modal
          open={activityModalOpen}
          onClose={() => !activitySaving && setActivityModalOpen(false)}
          title="Schedule Consultation, Activity, or Event"
          size="lg"
        >
          <form onSubmit={submitActivity} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Title *</label>
                <input
                  required
                  value={activityForm.title}
                  onChange={(e) => setActivityForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  placeholder="e.g. Student Town-Hall on Strategic Plan 2025–2030"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Activity Type *</label>
                <select
                  value={activityForm.activityType}
                  onChange={(e) =>
                    setActivityForm((p) => ({
                      ...p,
                      activityType: e.target.value as EngagementActivity['activityType'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="consultation">University Consultation</option>
                  <option value="community_activity">Community Activity</option>
                  <option value="event">Upcoming Event</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Publication Status</label>
                <select
                  value={activityForm.status}
                  onChange={(e) =>
                    setActivityForm((p) => ({
                      ...p,
                      status: e.target.value as EngagementActivity['status'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="published">Published (Visible to Students)</option>
                  <option value="draft">Draft (Internal)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Date *</label>
                <input
                  required
                  type="date"
                  value={activityForm.eventDate}
                  onChange={(e) => setActivityForm((p) => ({ ...p, eventDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Start Time</label>
                  <input
                    type="time"
                    value={activityForm.startTime}
                    onChange={(e) => setActivityForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">End Time</label>
                  <input
                    type="time"
                    value={activityForm.endTime}
                    onChange={(e) => setActivityForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Organizer / Responsible Office</label>
                <input
                  value={activityForm.organizerName}
                  onChange={(e) => setActivityForm((p) => ({ ...p, organizerName: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Responsible Unit</label>
                <select
                  value={activityForm.organizerUnitId}
                  onChange={(e) => setActivityForm((p) => ({ ...p, organizerUnitId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="">All University</option>
                  {store.orgUnits.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Campus Venue</label>
                <input
                  value={activityForm.venue}
                  onChange={(e) => setActivityForm((p) => ({ ...p, venue: e.target.value }))}
                  placeholder="e.g. Afran Qallo Hall"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Max Capacity</label>
                <input
                  type="number"
                  min={1}
                  value={activityForm.maxCapacity}
                  onChange={(e) => setActivityForm((p) => ({ ...p, maxCapacity: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Description *</label>
              <textarea
                required
                rows={3}
                value={activityForm.description}
                onChange={(e) => setActivityForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#12324D]">
              <input
                type="checkbox"
                checked={activityForm.registrationRequired}
                onChange={(e) => setActivityForm((p) => ({ ...p, registrationRequired: e.target.checked }))}
                className="h-3.5 w-3.5 accent-[#1166A5]"
              />
              Require student registration with duplicate & capacity enforcement
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={activitySaving}
                onClick={() => setActivityModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={activitySaving}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {activitySaving ? 'Saving...' : 'Create Activity'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (mode === 'announcements') {
    const isEditor = canUpdate('announcements');
    const visibleAnnouncements = store.announcements
      .filter((announcement) => {
        if (announcement.audience === 'students' && user?.role !== 'STUDENT') return false;
        if (announcement.audience === 'staff' && user?.role === 'STUDENT') return false;
        if (
          announcement.audience === 'executives' &&
          user?.role !== 'PRESIDENT' &&
          user?.role !== 'SPDO'
        ) {
          return false;
        }
        if (isEditor) return true;
        if (announcement.status === 'DRAFT' || announcement.status === 'ARCHIVED') return false;
        if (announcement.status === 'SCHEDULED') {
          return Boolean(
            announcement.scheduledAt && new Date(announcement.scheduledAt).getTime() <= Date.now(),
          );
        }
        return announcement.status === 'PUBLISHED';
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        const aTime = new Date(a.scheduledAt || a.publishedAt || a.createdAt || 0).getTime();
        const bTime = new Date(b.scheduledAt || b.publishedAt || b.createdAt || 0).getTime();
        return bTime - aTime;
      });

    const updateForm = (patch: Partial<AnnouncementForm>) =>
      setAnnForm((previous) => ({ ...previous, ...patch }));

    const openCreateAnnouncement = () => {
      setAnnEditingId(null);
      setAnnForm(emptyAnnouncementForm());
      setAnnOpen(true);
    };

    const openEditAnnouncement = (announcement: Announcement) => {
      setAnnEditingId(announcement.id);
      setAnnForm({
        title: announcement.title,
        content: announcement.content,
        audience: announcement.audience,
        category: announcement.category,
        isPinned: announcement.isPinned,
        status:
          announcement.status === 'DRAFT'
            ? 'DRAFT'
            : announcement.status === 'SCHEDULED'
              ? 'SCHEDULED'
              : 'PUBLISHED',
        scheduledAt: announcement.scheduledAt
          ? new Date(announcement.scheduledAt).toISOString().slice(0, 16)
          : '',
      });
      setAnnOpen(true);
    };

    const submitAnnouncement = async (event: React.FormEvent) => {
      event.preventDefault();
      if (annSaving) return;
      if (!annForm.title.trim() || !annForm.content.trim() || !annForm.category.trim()) {
        notify({
          type: 'error',
          title: 'Incomplete Announcement',
          message: 'Title, category and message are required.',
        });
        return;
      }
      if (annForm.status === 'SCHEDULED' && !annForm.scheduledAt) {
        notify({
          type: 'error',
          title: 'Scheduled Date Required',
          message: 'Choose a date and time to schedule this announcement.',
        });
        return;
      }

      setAnnSaving(true);
      try {
        if (annEditingId) {
          await spmsService.updateAnnouncement(annEditingId, {
            title: annForm.title.trim(),
            audience: annForm.audience,
            category: annForm.category.trim(),
            content: annForm.content.trim(),
            isPinned: annForm.isPinned,
          });
          notify({ type: 'success', title: 'Announcement Updated' });
        } else if (annForm.status === 'DRAFT') {
          await spmsService.createAnnouncement({
            title: annForm.title.trim(),
            audience: annForm.audience,
            category: annForm.category.trim(),
            content: annForm.content.trim(),
            isPinned: annForm.isPinned,
            status: 'DRAFT',
            scheduledAt: null,
          });
          notify({ type: 'success', title: 'Draft Saved' });
        } else if (annForm.status === 'SCHEDULED') {
          await spmsService.createAnnouncement({
            title: annForm.title.trim(),
            audience: annForm.audience,
            category: annForm.category.trim(),
            content: annForm.content.trim(),
            isPinned: annForm.isPinned,
            status: 'SCHEDULED',
            scheduledAt: new Date(annForm.scheduledAt).toISOString(),
          });
          notify({ type: 'success', title: 'Announcement Scheduled' });
        } else {
          await spmsService.createAnnouncement({
            title: annForm.title.trim(),
            audience: annForm.audience,
            category: annForm.category.trim(),
            content: annForm.content.trim(),
            isPinned: annForm.isPinned,
            status: 'PUBLISHED',
          });
          notify({ type: 'success', title: 'Announcement Published' });
        }
        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
        setAnnOpen(false);
        setAnnEditingId(null);
        setAnnForm(emptyAnnouncementForm());
      } catch (err) {
        notify({
          type: 'error',
          title: annEditingId ? 'Unable to Update Announcement' : 'Unable to Save Announcement',
          message: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        setAnnSaving(false);
      }
    };

    const runAnnouncementAction = async (id: string, action: 'publish' | 'schedule' | 'archive') => {
      let scheduledValue: string | null = null;
      if (action === 'schedule') {
        const value = window.prompt('Schedule announcement (YYYY-MM-DDTHH:mm, local time):', '');
        if (!value) return;
        if (Number.isNaN(new Date(value).getTime())) {
          notify({ type: 'error', title: 'Invalid Date', message: 'Enter a valid date and time.' });
          return;
        }
        scheduledValue = value;
      }
      if (
        action === 'archive' &&
        !window.confirm('Archive this announcement? It will be hidden from public lists.')
      ) {
        return;
      }

      setAnnActionId(id);
      try {
        if (action === 'publish') await spmsService.publishAnnouncement(id);
        else if (action === 'schedule') {
          await spmsService.scheduleAnnouncement(id, new Date(scheduledValue as string).toISOString());
        } else await spmsService.archiveAnnouncement(id);
        await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
        notify({
          type: 'success',
          title:
            action === 'publish'
              ? 'Announcement Published'
              : action === 'schedule'
                ? 'Announcement Scheduled'
                : 'Announcement Archived',
        });
      } catch (err) {
        notify({
          type: 'error',
          title: 'Unable to Update Announcement',
          message: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        setAnnActionId(null);
      }
    };

    const audienceLabel = (audience: Announcement['audience']) => {
      if (audience === 'students') return 'Students';
      if (audience === 'staff') return 'Staff';
      if (audience === 'executives') return 'Executives';
      return 'Everyone';
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Institutional Announcements</h2>
            <p className="text-xs text-[#64748B]">
              Official notices, town-halls & strategic engagement updates. Drafts remain private until published or scheduled.
            </p>
          </div>
          {canCreate('announcements') && (
            <button
              type="button"
              onClick={openCreateAnnouncement}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
            >
              <Megaphone className="h-4 w-4" /> New Announcement
            </button>
          )}
        </div>

        {visibleAnnouncements.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-card">
            <Megaphone className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-[#12324D]">No announcements to display</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Published and due-scheduled notices appear here. Drafts are only visible to authorized editors.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAnnouncements.map((announcement) => (
              <article key={announcement.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#1166A5]">
                      {announcement.category}
                    </span>
                    <StatusBadge status={announcement.status} />
                    {announcement.isPinned && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 border border-amber-200">
                        Pinned
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#64748B]">
                    {announcement.status === 'SCHEDULED'
                      ? `Scheduled ${formatAnnouncementDate(announcement.scheduledAt)}`
                      : announcement.status === 'PUBLISHED'
                        ? `Published ${formatAnnouncementDate(announcement.publishedAt)}`
                        : formatAnnouncementDate(announcement.publishedAt)}
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{announcement.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{announcement.content}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#1166A5]">
                  <span>Published by: {announcement.publishedBy}</span>
                  <span>Audience: {audienceLabel(announcement.audience)}</span>
                </div>

                {canUpdate('announcements') && announcement.status !== 'ARCHIVED' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditAnnouncement(announcement)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D]"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    {announcement.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={annActionId === announcement.id}
                        onClick={() => runAnnouncementAction(announcement.id, 'publish')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 disabled:opacity-60"
                      >
                        {annActionId === announcement.id ? 'Working...' : 'Publish'}
                      </button>
                    )}
                    {announcement.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={annActionId === announcement.id}
                        onClick={() => runAnnouncementAction(announcement.id, 'schedule')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#12324D] disabled:opacity-60"
                      >
                        <CalendarDays className="h-3.5 w-3.5" /> Schedule
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={annActionId === announcement.id}
                      onClick={() => runAnnouncementAction(announcement.id, 'archive')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
                    >
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        <Modal
          open={annOpen}
          onClose={() => {
            if (annSaving) return;
            setAnnOpen(false);
            setAnnEditingId(null);
            setAnnForm(emptyAnnouncementForm());
          }}
          title={annEditingId ? 'Edit Announcement' : 'New Announcement'}
          size="md"
        >
          <form onSubmit={submitAnnouncement} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Title *</label>
              <input
                required
                value={annForm.title}
                onChange={(event) => updateForm({ title: event.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Audience *</label>
                <select
                  required
                  value={annForm.audience}
                  onChange={(event) => updateForm({ audience: event.target.value as Announcement['audience'] })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="all">Everyone</option>
                  <option value="students">Students</option>
                  <option value="staff">Staff</option>
                  <option value="executives">Executives</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Category *</label>
                <input
                  required
                  value={annForm.category}
                  onChange={(event) => updateForm({ category: event.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Message *</label>
              <textarea
                required
                rows={4}
                value={annForm.content}
                onChange={(event) => updateForm({ content: event.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#12324D]">
              <input
                type="checkbox"
                checked={annForm.isPinned}
                onChange={(event) => updateForm({ isPinned: event.target.checked })}
                className="h-3.5 w-3.5 accent-[#1166A5]"
              />
              Pin to the top of the announcement list
            </label>

            {!annEditingId && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Status</label>
                  <select
                    value={annForm.status}
                    onChange={(event) =>
                      updateForm({ status: event.target.value as AnnouncementForm['status'] })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="DRAFT">Save as draft (private)</option>
                    <option value="PUBLISHED">Publish now</option>
                    <option value="SCHEDULED">Schedule for later</option>
                  </select>
                </div>
                {annForm.status === 'SCHEDULED' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Schedule date and time *</label>
                    <input
                      required
                      type="datetime-local"
                      value={annForm.scheduledAt}
                      onChange={(event) => updateForm({ scheduledAt: event.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAnnOpen(false);
                  setAnnEditingId(null);
                  setAnnForm(emptyAnnouncementForm());
                }}
                disabled={annSaving}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={annSaving}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {annSaving
                  ? 'Saving...'
                  : annEditingId
                    ? 'Save Changes'
                    : annForm.status === 'DRAFT'
                      ? 'Save Draft'
                      : annForm.status === 'SCHEDULED'
                        ? 'Schedule'
                        : 'Publish Now'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  const suggestionStatuses: StudentSuggestion['status'][] = ['submitted', 'under_review', 'responded', 'implemented'];
  const visibleSuggestions =
    suggestionStatusFilter === 'all'
      ? store.suggestions
      : store.suggestions.filter((suggestion) => suggestion.status === suggestionStatusFilter);
  const changeSuggestionStatus = async (suggestion: StudentSuggestion, status: StudentSuggestion['status']) => {
    if (suggestionBusyId) return;
    if (
      status === 'implemented' &&
      !window.confirm(`Mark "${suggestion.title}" as implemented? Students will see it as completed.`)
    ) {
      return;
    }
    setSuggestionBusyId(suggestion.id);
    try {
      await spmsService.updateSuggestionStatus(
        suggestion.id,
        status,
        suggestion.officialResponse ?? undefined,
        user?.fullName || 'SPDO'
      );
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: 'Suggestion Updated',
        message: `Status changed to ${status.replace(/_/g, ' ')}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Update Suggestion',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSuggestionBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">Student Suggestions & Institutional Responses</h2>
        <p className="text-xs text-[#64748B]">
          {canReview('suggestions')
            ? 'Review student suggestions, track response status and publish official institutional responses.'
            : 'Submit campus suggestions and track official review status.'}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {suggestionStatuses.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setSuggestionStatusFilter(status)}
            className={`rounded-2xl border p-4 text-left shadow-card transition ${
              suggestionStatusFilter === status ? 'border-[#1166A5] bg-sky-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              {status.replace(/_/g, ' ')}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#12324D]">
              {store.suggestions.filter((suggestion) => suggestion.status === status).length}
            </p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSuggestionStatusFilter('all')}
          className={`rounded-xl px-3 py-1.5 ${
            suggestionStatusFilter === 'all' ? 'bg-[#1166A5] text-white' : 'bg-white text-[#64748B] hover:bg-slate-100'
          }`}
        >
          All ({store.suggestions.length})
        </button>
        {suggestionStatuses.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setSuggestionStatusFilter(status)}
            className={`rounded-xl px-3 py-1.5 ${
              suggestionStatusFilter === status ? 'bg-[#1166A5] text-white' : 'bg-white text-[#64748B] hover:bg-slate-100'
            }`}
          >
            {status.replace(/_/g, ' ')} ({store.suggestions.filter((suggestion) => suggestion.status === status).length})
          </button>
        ))}
      </div>

      {canCreate('suggestions') && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (sugSaving) return;
            setSugSaving(true);
            try {
              await spmsService.createSuggestion({
                title: sugTitle.trim(),
                category: sugCategory,
                description: sugDesc.trim(),
                submittedBy: user?.fullName || 'Student',
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Suggestion Submitted', message: sugTitle });
              setSugTitle('');
              setSugDesc('');
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Submit Suggestion',
                message: err instanceof Error ? err.message : 'Please try again.',
              });
            } finally {
              setSugSaving(false);
            }
          }}
          className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card"
        >
          <h3 className="text-sm font-bold text-[#12324D]">Submit New Suggestion</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              value={sugTitle}
              onChange={(e) => setSugTitle(e.target.value)}
              placeholder="Suggestion title..."
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              value={sugCategory}
              onChange={(e) => setSugCategory(e.target.value as StudentSuggestion['category'])}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="Academic Quality">Academic Quality</option>
              <option value="Campus Infrastructure">Campus Infrastructure</option>
              <option value="Digital Services">Digital Services</option>
              <option value="Research & Labs">Research & Labs</option>
              <option value="Student Welfare">Student Welfare</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={sugDesc}
            onChange={(e) => setSugDesc(e.target.value)}
            placeholder="Describe your suggestion..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <button type="submit" disabled={sugSaving} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
            <MessageSquarePlus className="h-4 w-4" /> {sugSaving ? 'Submitting...' : 'Submit Suggestion'}
          </button>
        </form>
      )}

      <div className="space-y-3">
        {visibleSuggestions.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-[#64748B]">
            No suggestions match the selected status filter.
          </p>
        )}
        {visibleSuggestions.map((s) => (
          <div key={s.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1166A5]">{s.category}</span>
              <StatusBadge status={s.status} />
            </div>
            <h4 className="mt-1.5 text-sm font-bold text-[#12324D]">{s.title}</h4>
            <p className="mt-1 text-xs text-[#64748B]">{s.description}</p>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Submitted by <strong className="text-[#12324D]">{s.submittedBy}</strong> on {s.submittedAt}
            </p>
            {s.officialResponse && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-[#12324D]">
                <strong className="text-[#16A36A]">Official Response ({s.respondedBy}):</strong> {s.officialResponse}
              </div>
            )}
            {canReview('suggestions') && s.status !== 'implemented' && s.status !== 'closed' && (
              <div className="mt-3 flex flex-wrap gap-2">
                {s.status === 'submitted' && (
                  <button
                    type="button"
                    disabled={suggestionBusyId === s.id}
                    onClick={() => void changeSuggestionStatus(s, 'under_review')}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                  >
                    {suggestionBusyId === s.id ? 'Updating...' : 'Start Review'}
                  </button>
                )}
                {s.status !== 'responded' && (
                  <button
                    type="button"
                    onClick={() => {
                      setResponseNote(s.officialResponse || '');
                      setRespondTarget(s);
                    }}
                    className="rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#1166A5]"
                  >
                    {s.status === 'under_review' ? 'Respond to Student' : 'Record Response'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setWorkflowTarget(s);
                    setWorkflowStatus(s.status === 'submitted' ? 'forwarded_to_responsible_office' : s.status);
                    setWorkflowOrgId(s.assignedUnitId || store.orgUnits[0]?.id || '');
                    setWorkflowNote(s.officialResponse || '');
                    setWorkflowOutcome(s.decisionOutcome || '');
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                >
                  Assign Office & Workflow
                </button>
                {(s.status === 'responded' || (s.status === 'under_review' && s.officialResponse)) && (
                  <button
                    type="button"
                    disabled={suggestionBusyId === s.id}
                    onClick={() => void changeSuggestionStatus(s, 'implemented')}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    {suggestionBusyId === s.id ? 'Updating...' : 'Mark Implemented'}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(workflowTarget)}
        onClose={() => !workflowSaving && setWorkflowTarget(null)}
        title="Suggestion Workflow & Responsible Office Routing"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!workflowTarget || workflowSaving) return;
            setWorkflowSaving(true);
            try {
              await spmsService.advanceSuggestionWorkflow(workflowTarget.id, {
                status: workflowStatus,
                assignedUnitId: workflowOrgId || undefined,
                officialResponse: workflowNote.trim() || undefined,
                decisionOutcome: workflowOutcome.trim() || undefined,
              });
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({
                type: 'success',
                title: 'Suggestion Workflow Updated',
                message: `Status updated to ${workflowStatus.replace(/_/g, ' ')}.`,
              });
              setWorkflowTarget(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Workflow Update Failed',
                message: err instanceof Error ? err.message : 'Please try again.',
              });
            } finally {
              setWorkflowSaving(false);
            }
          }}
          className="space-y-4"
        >
          <p className="text-xs font-semibold text-[#12324D]">{workflowTarget?.title}</p>
          <div>
            <label className="mb-1 block text-xs font-semibold">Workflow Stage</label>
            <select
              value={workflowStatus}
              onChange={(e) => setWorkflowStatus(e.target.value as StudentSuggestion['status'])}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="received">Received</option>
              <option value="under_review">Under Review</option>
              <option value="forwarded_to_responsible_office">Forwarded to Responsible Office</option>
              <option value="response_pending">Response Pending</option>
              <option value="responded">Responded</option>
              <option value="accepted_for_consideration">Accepted for Consideration</option>
              <option value="in_progress">In Progress</option>
              <option value="implemented">Implemented</option>
              <option value="declined">Declined</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Assign Responsible Office / Unit</label>
            <select
              value={workflowOrgId}
              onChange={(e) => setWorkflowOrgId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Unassigned / General Administration</option>
              {store.orgUnits.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.type})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Decision / Outcome Summary</label>
            <input
              value={workflowOutcome}
              onChange={(e) => setWorkflowOutcome(e.target.value)}
              placeholder="e.g. Approved for inclusion in Q3 facility upgrade"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Institutional Note / Response</label>
            <textarea
              rows={3}
              value={workflowNote}
              onChange={(e) => setWorkflowNote(e.target.value)}
              placeholder="Enter institutional update or response for the student..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWorkflowTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={workflowSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {workflowSaving ? 'Saving...' : 'Update Workflow'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(respondTarget)} onClose={() => setRespondTarget(null)} title="Respond to Student Suggestion" size="md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!respondTarget || responseSaving) return;
            if (responseNote.trim().length < 10) {
              notify({
                type: 'error',
                title: 'Response Too Short',
                message: 'Official responses must be at least 10 characters.',
              });
              return;
            }
            setResponseSaving(true);
            try {
              await spmsService.respondToSuggestion(respondTarget.id, responseNote.trim(), user?.fullName || 'SPDO');
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Response Recorded' });
              setResponseNote('');
              setRespondTarget(null);
            } catch (err) {
              notify({
                type: 'error',
                title: 'Unable to Record Response',
                message: err instanceof Error ? err.message : 'Please try again.',
              });
            } finally {
              setResponseSaving(false);
            }
          }}
          className="space-y-4"
        >
          <p className="text-xs font-semibold text-[#12324D]">{respondTarget?.title}</p>
          <textarea required rows={3} value={responseNote} onChange={(e) => setResponseNote(e.target.value)} placeholder="Enter official institutional response..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRespondTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={responseSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {responseSaving ? 'Sending...' : 'Send Response'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ------------------------------------------------------------------
// SHARED NOTIFICATIONS & PROFILE WORKSPACES
// ------------------------------------------------------------------
export const NotificationsWorkspace: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const [tab, setTab] = useState<'all' | 'unread' | 'preferences'>('all');
  const [selectedNotif, setSelectedNotif] = useState<AppNotification | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [notifSearch, setNotifSearch] = useState('');
  const [notifType, setNotifType] = useState<'all' | AppNotification['type']>('all');

  const {
    data: prefs,
    isLoading: prefsLoading,
    isError: prefsError,
    refetch: refetchPrefs,
  } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () => spmsService.getNotificationPreferences(),
  });
  const [prefState, setPrefState] = useState<NotificationPreferences>({
    deadlineAlerts: true,
    reportSubmissions: true,
    securityAlerts: true,
    systemEvents: true,
    emailDigest: false,
  });

  useEffect(() => {
    if (prefs) setPrefState(prefs);
  }, [prefs]);

  if (error) {
    return <ErrorState message="Unable to load notifications." onRetry={() => refetch()} />;
  }
  if (isLoading || !store || !user) return <DashboardSkeleton />;

  const roleBasePath: Partial<Record<typeof user.role, string>> = {
    SPDO: '/planning',
    PRESIDENT: '/executive',
    DEAN: '/dean',
    DEPARTMENT_HEAD: '/department',
    DONOR_COORDINATOR: '/donor',
    AUDITOR: '/audit',
    STUDENT: '/student',
    SYSTEM_ADMIN: '/admin',
  };
  const resolveNotificationPath = (notification: AppNotification): string | null => {
    const link = (notification.linkPath || '').trim();
    if (!link) return null;
    const base = roleBasePath[user.role];
    if (!base) return null;
    if (link === base || link.startsWith(`${base}/`)) return link;
    if (user.role === 'SPDO') {
      const lower = link.toLowerCase();
      if (lower.includes('report')) {
        if (lower.includes('returned')) return '/planning/reports/returned';
        if (lower.includes('pending') || lower.includes('review')) return '/planning/reports/pending';
        if (lower.includes('approved')) return '/planning/reports/approved';
        return '/planning/reports';
      }
      if (lower.includes('cycle') || lower.includes('period') || lower.includes('deadline')) return '/planning/cycles';
      if (lower.includes('survey') || lower.includes('engagement')) return '/planning/engagement/surveys';
      if (lower.includes('suggestion')) return '/planning/engagement/suggestions';
      if (lower.includes('donor')) return '/planning/donor/projects';
      if (lower.includes('kpi') || lower.includes('analytics') || lower.includes('decision')) return '/planning/analytics/kpis';
      if (lower.includes('plan')) return '/planning/plans';
      if (lower.includes('objective')) return '/planning/objectives';
    }
    return null;
  };
  const openNotificationTarget = (notification: AppNotification) => {
    const target = resolveNotificationPath(notification);
    if (!target) {
      notify({
        type: 'info',
        title: 'No Linked Page in Your Workspace',
        message: 'This alert belongs to another actor workspace and has no direct equivalent page here.',
      });
      return;
    }
    setSelectedNotif(null);
    navigate(target);
  };

  const myNotifs = store.notifications.filter((n) => n.targetRoles.includes(user.role));
  const unreadNotifs = myNotifs.filter((n) => !n.isRead);
  const notifTypeOptions: Array<{ value: 'all' | AppNotification['type']; label: string }> = [
    { value: 'all', label: 'All Types' },
    { value: 'action_required', label: 'Action Required' },
    { value: 'warning', label: 'Warnings' },
    { value: 'info', label: 'Information' },
    { value: 'success', label: 'Success' },
  ];
  const visibleNotifs = myNotifs
    .filter((n) => (tab === 'unread' ? !n.isRead : true))
    .filter((n) => (notifType === 'all' ? true : n.type === notifType))
    .filter((n) => {
      const query = notifSearch.trim().toLowerCase();
      if (!query) return true;
      return `${n.title} ${n.message} ${n.type}`.toLowerCase().includes(query);
    });

  const exportNotifications = () => {
    if (!visibleNotifs.length) {
      notify({ type: 'warning', title: 'Nothing to Export', message: 'No notifications match the current filters.' });
      return;
    }
    exportToCsv('hu-notifications-history', visibleNotifs.map((n) => ({
      Title: n.title,
      Type: n.type,
      Message: n.message,
      Status: n.isRead ? 'Read' : 'Unread',
      Created_At: n.createdAt,
      Linked_Page: n.linkPath || '',
    })));
    notify({ type: 'success', title: 'Notification History Exported', message: `${visibleNotifs.length} notification(s) exported to CSV.` });
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadNotifs.length === 0) return;
    setMarkingAll(true);
    try {
      await spmsService.markAllNotificationsRead(user.role);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({ type: 'success', title: 'All Notifications Marked Read' });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Mark Notifications Read',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleMarkRead = async (notification: AppNotification) => {
    if (notification.isRead || markingId) return;
    setMarkingId(notification.id);
    try {
      await spmsService.markNotificationRead(notification.id);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Mark Notification Read',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Notification Center</h2>
          <p className="text-xs text-[#64748B]">
            Real-time alerts tailored for {ACTOR_ROLES[user.role].label} ({unreadNotifs.length} unread).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportNotifications}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
          >
            Export History
          </button>
          <button
            type="button"
            disabled={markingAll || unreadNotifs.length === 0}
            onClick={handleMarkAllRead}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#1166A5] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {markingAll ? 'Marking...' : 'Mark All Read'}
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2 text-xs font-semibold">
        {[
          { key: 'all', label: `All (${myNotifs.length})` },
          { key: 'unread', label: `Unread (${unreadNotifs.length})` },
          { key: 'preferences', label: 'Preferences' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`rounded-xl px-3.5 py-2 ${
              tab === t.key ? 'bg-[#1166A5] text-white' : 'bg-white text-[#64748B] hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'preferences' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={notifSearch}
            onChange={(e) => setNotifSearch(e.target.value)}
            placeholder="Search notifications by title or message..."
            className="min-w-56 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={notifType}
            onChange={(e) => setNotifType(e.target.value as typeof notifType)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            {notifTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          {(notifSearch || notifType !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setNotifSearch('');
                setNotifType('all');
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:bg-slate-50"
            >
              Clear Filters
            </button>
          )}
        </div>
      )}

      {tab === 'preferences' ? (
        prefsError ? (
          <ErrorState
            message="Unable to load your notification preferences."
            onRetry={() => refetchPrefs()}
          />
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingPrefs) return;
              setSavingPrefs(true);
              try {
                await spmsService.updateNotificationPreferences(prefState);
                await queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
                notify({ type: 'success', title: 'Notification Preferences Saved' });
              } catch (err) {
                notify({
                  type: 'error',
                  title: 'Unable to Save Preferences',
                  message: err instanceof Error ? err.message : 'Please try again.',
                });
              } finally {
                setSavingPrefs(false);
              }
            }}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
          >
            <div>
              <h3 className="text-sm font-bold text-[#12324D]">Alert Subscription Preferences</h3>
              {prefsLoading && <p className="mt-1 text-[11px] text-[#64748B]">Loading saved preferences...</p>}
            </div>
            {(
            [
              ['deadlineAlerts', 'Reporting cycle opening & submission deadline reminders'],
              ['reportSubmissions', 'Performance report submissions & approval workflow alerts'],
              ['securityAlerts', 'Security events, password resets & failed sign-in alerts'],
              ['systemEvents', 'Organizational structure & system maintenance notifications'],
              ['emailDigest', 'Receive daily institutional email digest summaries'],
            ] as Array<[keyof NotificationPreferences, string]>
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2.5 text-xs text-[#12324D]">
              <input
                type="checkbox"
                checked={prefState[k]}
                onChange={(e) => setPrefState({ ...prefState, [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPrefs || prefsLoading}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
          </form>
        )
      ) : visibleNotifs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-[#64748B]">
          No notifications in this view.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleNotifs.map((n) => (
            <div
              key={n.id}
              onClick={async () => {
                await handleMarkRead(n);
                setSelectedNotif(n);
              }}
              className={`cursor-pointer rounded-2xl border p-4 shadow-card transition ${
                n.isRead ? 'border-slate-200 bg-white' : 'border-sky-200 bg-sky-50/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Bell className="h-4 w-4 text-[#1166A5]" />
                  <p className="text-sm font-bold text-[#12324D]">{n.title}</p>
                  <StatusBadge status={n.type} />
                </div>
                <StatusBadge status={n.isRead ? 'closed' : 'open'} />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">{n.message}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400">{n.createdAt}</p>
                {resolveNotificationPath(n) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleMarkRead(n).then(() => openNotificationTarget(n));
                    }}
                    className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
                  >
                    Open Related Page
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedNotif)}
        onClose={() => setSelectedNotif(null)}
        title={selectedNotif?.title || 'Notification Details'}
        size="md"
      >
        {selectedNotif && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selectedNotif.type} />
              <span className="text-[#64748B]">{selectedNotif.createdAt}</span>
            </div>
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-[#12324D]">{selectedNotif.message}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#64748B]">
                {resolveNotificationPath(selectedNotif)
                  ? `Linked page: ${resolveNotificationPath(selectedNotif)}`
                  : 'No linked page in your workspace for this alert.'}
              </span>
              <div className="flex gap-2">
                {!selectedNotif.isRead && (
                  <button
                    type="button"
                    disabled={markingId === selectedNotif.id}
                    onClick={() => void handleMarkRead(selectedNotif)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-60"
                  >
                    {markingId === selectedNotif.id ? 'Marking...' : 'Mark as Read'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openNotificationTarget(selectedNotif)}
                  className="rounded-xl bg-[#1166A5] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                >
                  Open Related Page
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const ProfileWorkspace: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [title, setTitle] = useState(user?.title || '');
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setTitle(user.title || '');
      setProfileImage(user.profileImage || '');
    }
  }, [user]);

  const {
    data: recentActivity = [],
    isLoading: activityLoading,
    isError: activityError,
    refetch: refetchActivity,
  } = useQuery({
    queryKey: ['my-account-activity', user?.id],
    queryFn: () => spmsService.getMyActivity(),
    enabled: Boolean(user),
  });

  if (!user) return null;
  const roleInfo = ACTOR_ROLES[user.role];

  const handleProfileImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      notify({
        type: 'error',
        title: 'Unsupported Image',
        message: 'Upload a PNG, JPEG, WEBP or GIF image file.',
      });
      return;
    }
    if (file.size > 500 * 1024) {
      notify({
        type: 'error',
        title: 'Image Too Large',
        message: 'Profile pictures must be 500 KB or smaller.',
      });
      return;
    }
    setUploadingImage(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(result)) {
        notify({
          type: 'error',
          title: 'Invalid Image',
          message: 'Unable to read the selected image file.',
        });
      } else {
        setProfileImage(result);
        notify({
          type: 'success',
          title: 'Picture Ready',
          message: 'Selected image loaded. Choose "Save Profile" to persist it.',
        });
      }
      setUploadingImage(false);
    };
    reader.onerror = () => {
      setUploadingImage(false);
      notify({
        type: 'error',
        title: 'Image Read Failed',
        message: 'Unable to read the selected image file.',
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="flex items-center gap-4">
          {profileImage ? (
            <img
              src={profileImage}
              alt={user.fullName}
              className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1166A5] text-xl font-bold text-white">
              {user.avatarInitials}
            </div>
          )}
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">{user.fullName}</h2>
            <p className="text-xs text-[#64748B]">
              {user.email} · {user.orgUnitName}
              {user.employeeOrStudentId ? ` · ID: ${user.employeeOrStudentId}` : ''}
            </p>
            <span className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleInfo.badgeColor}`}>
              {roleInfo.label}
            </span>
          </div>
        </div>
        <div className="text-right text-xs text-[#64748B]">
          <p>Account Status: <strong className="text-[#16A36A] uppercase">{user.status}</strong></p>
          <p className="mt-1">Last Login: {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Active Session'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingProfile || uploadingImage) return;
            if (fullName.trim().length < 2) {
              notify({ type: 'error', title: 'Invalid Name', message: 'Full name must be at least 2 characters.' });
              return;
            }
            const trimmedImage = profileImage.trim();
            if (trimmedImage) {
              const isHttpUrl = /^https?:\/\/[^\s]+$/i.test(trimmedImage) && trimmedImage.length <= 2048;
              const isLocalPath = /^\/[^\s]+$/.test(trimmedImage) && trimmedImage.length <= 512;
              const isDataUrl =
                /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmedImage) &&
                trimmedImage.length <= 700000;
              if (!isHttpUrl && !isLocalPath && !isDataUrl) {
                notify({
                  type: 'error',
                  title: 'Invalid Profile Picture',
                  message:
                    'Enter an http(s) image URL, a /local-image-path, or upload a PNG/JPEG/WEBP/GIF image up to 500 KB.',
                });
                return;
              }
            }
            setSavingProfile(true);
            try {
              await spmsService.updateProfile({
                fullName: fullName.trim(),
                phone: phone.trim(),
                title: title.trim(),
                profileImage: profileImage.trim(),
              });
              await refreshUser();
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              refetchActivity();
              notify({ type: 'success', title: 'Profile Updated', message: 'Personal details persisted.' });
            } catch (err) {
              notify({ type: 'error', title: 'Update Failed', message: err instanceof Error ? err.message : 'Unable to save profile.' });
            } finally {
              setSavingProfile(false);
            }
          }}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-2">
            <UserCircle className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Personal Information & Picture</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Official Title</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Phone Number</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Employee / Student ID</label>
                <input
                  value={user.employeeOrStudentId || ''}
                  readOnly
                  placeholder="Not assigned"
                  title="Employee / Student ID is managed by the system administrator"
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#64748B]"
                />
                <p className="mt-1 text-[10px] text-[#64748B]">Administrator-managed identifier (read-only).</p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Avatar / Photo URL</label>
                <input value={profileImage.startsWith('data:') ? '' : profileImage} onChange={(e) => setProfileImage(e.target.value)} placeholder="/hu-logo.jpg or https://... or upload below" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50 ${uploadingImage ? 'pointer-events-none opacity-60' : ''}`}>
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? 'Reading Image...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={handleProfileImageUpload}
                    />
                  </label>
                  {profileImage && (
                    <button
                      type="button"
                      onClick={() => setProfileImage('')}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#64748B] hover:bg-slate-50"
                    >
                      Remove Picture
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[10px] text-[#64748B]">
                  {profileImage.startsWith('data:')
                    ? 'Uploaded image selected. Save Profile to persist it.'
                    : 'Use an http(s) URL, a /local-path, or upload a PNG/JPEG/WEBP/GIF up to 500 KB.'}
                </p>
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingProfile || uploadingImage} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60">
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (changingPassword) return;
            if (newPassword.length < 8) {
              notify({ type: 'error', title: 'Password Too Short', message: 'New password must be at least 8 characters.' });
              return;
            }
            if (newPassword !== confirmPassword) {
              notify({ type: 'error', title: 'Password Mismatch', message: 'New password and confirmation do not match.' });
              return;
            }
            setChangingPassword(true);
            try {
              await spmsService.changePassword(currentPassword, newPassword);
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              refetchActivity();
              notify({ type: 'success', title: 'Password Changed', message: 'Your credentials were securely updated.' });
            } catch (err) {
              notify({ type: 'error', title: 'Verification Failed', message: err instanceof Error ? err.message : 'Unable to change password.' });
            } finally {
              setChangingPassword(false);
            }
          }}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Change Account Password</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Current Password *</label>
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">New Password (min 8 chars) *</label>
              <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Confirm New Password *</label>
              <input type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={changingPassword} className="inline-flex items-center gap-1.5 rounded-xl bg-[#07518C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#12324D] disabled:opacity-60">
              <Lock className="h-3.5 w-3.5" />
              {changingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Assigned Roles & Workspace Access</h3>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <div>
                <p className="font-semibold text-[#12324D]">{roleInfo.label}</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{roleInfo.description}</p>
              </div>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleInfo.badgeColor}`}>
                {roleInfo.shortLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Role code: <strong className="text-[#12324D]">{user.role}</strong> · Base workspace:{' '}
              <strong className="text-[#12324D]">{roleInfo.basePath}</strong>
            </p>
            <p className="text-[11px] text-[#64748B]">
              Role assignments and permission changes are administered by the System Administrator and recorded in the audit trail.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Institutional Assignment</h3>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-[#64748B]">Organizational Unit</p>
              <p className="font-semibold text-[#12324D]">{user.orgUnitName || 'Unassigned'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-[#64748B]">Official Title</p>
              <p className="font-semibold text-[#12324D]">{user.title || 'Not specified'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-[#64748B]">Employee / Student ID</p>
              <p className="font-semibold text-[#12324D]">{user.employeeOrStudentId || 'Not assigned'}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-[#64748B]">Account Status</p>
              <p className="font-semibold capitalize text-[#12324D]">{user.status}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Recent Account Activity</h3>
          </div>
          <span className="text-[11px] text-[#64748B]">Assigned Unit: {user.orgUnitName}</span>
        </div>
        {activityError ? (
          <ErrorState
            message="Unable to load recent account activity."
            onRetry={() => refetchActivity()}
          />
        ) : activityLoading ? (
          <p className="text-xs text-[#64748B]">Loading recent account activity...</p>
        ) : recentActivity.length === 0 ? (
          <p className="text-xs text-[#64748B]">No recent activity recorded for this account.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {recentActivity.slice(0, 10).map((act) => (
              <div key={act.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-semibold text-[#12324D]">{act.action}</span>{' '}
                  <span className="text-[#64748B]">— {act.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {act.timestamp ? act.timestamp.slice(0, 19).replace('T', ' ') : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
