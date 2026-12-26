import { mockDb, MockStoreState } from '@/adapters/mockDatabase';
import { apiClient, setStoredToken } from '@/api/client';
import { ENV } from '@/config/env';
import { DEFAULT_PERMISSION_MATRIX } from '@/constants/roles';
import { exportToCsv, exportToExcel, triggerDownload } from '@/utils/export';
import { buildSimplePdfBlob } from '@/utils/pdf';
import {
  AcademicYear,
  ActionPlan,
  ActorRole,
  Announcement,
  AppNotification,
  AuditAssignment,
  AuditFinding,
  AuditReport,
  AuditReportStatus,
  AuditReportVersion,
  AuditSchedule,
  AuditScope,
  AuditTrailEntry,
  CorrectiveAction,
  DecisionItem,
  DonorExpenditure,
  DonorOrganization,
  DonorProject,
  DonorProjectStatus,
  EngagementActivity,
  EvidenceDocument,
  EvidenceVerificationRecord,
  IntegrationSyncLog,
  IntegrationSystem,
  KPIDefinition,
  KPIMeasurement,
  LoginHistoryEntry,
  NotificationPreferences,
  OrgUnit,
  PerformanceEvaluation,
  PerformanceReport,
  PlanActivity,
  ProjectActivity,
  ProjectBudgetAllocation,
  ProjectBudgetRevision,
  ProjectDeliverable,
  ProjectIndicator,
  ProjectMilestone,
  ProjectPhysicalAccomplishment,
  ProjectWorkPackage,
  ReportHistoryPayload,
  ReportInspection,
  ReportingCycle,
  ResourceType,
  PermissionAction,
  RolePermissionMatrix,
  SecurityEventEntry,
  StrategicObjective,
  StrategicPeriod,
  StrategicPillar,
  StrategicPlan,
  StrategicPlanVersion,
  StudentProfilePayload,
  StudentSuggestion,
  StudentSurvey,
  SurveyResultsPayload,
  SystemHealthMetrics,
  SystemSettings,
  UserAccount,
} from '@/types/domain';

export interface AuthSessionPayload {
  token: string;
  user: UserAccount;
  permissions: RolePermissionMatrix;
}

const SESSION_STORAGE_KEY = 'hu_spms_session_user_v1';

const FRONTEND_TO_BACKEND_ROLE: Record<ActorRole, string> = {
  SYSTEM_ADMIN: 'SYSTEM_ADMINISTRATOR',
  PRESIDENT: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
  SPDO: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
  DEAN: 'COLLEGE_DEAN_DIRECTORATE_HEAD',
  DEPARTMENT_HEAD: 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON',
  DONOR_COORDINATOR: 'DONOR_PROJECT_COORDINATOR',
  AUDITOR: 'INTERNAL_AUDITOR_EVALUATOR',
  STUDENT: 'STUDENT',
};

const BACKEND_TO_FRONTEND_ROLE: Record<string, ActorRole> = Object.entries(
  FRONTEND_TO_BACKEND_ROLE
).reduce<Record<string, ActorRole>>((acc, [fe, be]) => {
  acc[be] = fe as ActorRole;
  acc[fe] = fe as ActorRole;
  return acc;
}, {});

function toFrontendRole(role?: string): ActorRole {
  return (role && BACKEND_TO_FRONTEND_ROLE[role]) || 'STUDENT';
}

function toBackendRole(role: ActorRole): string {
  return FRONTEND_TO_BACKEND_ROLE[role] || role;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function assertIsoDate(value: string | undefined, fieldLabel: string): string {
  const trimmed = (value || '').trim();
  if (!ISO_DATE_PATTERN.test(trimmed)) {
    throw new Error(`${fieldLabel} must be a valid date in YYYY-MM-DD format.`);
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${fieldLabel} is not a valid calendar date.`);
  }
  return trimmed;
}

function assertValidProfileImage(image: string): string {
  const trimmed = image.trim();
  if (!trimmed) return '';
  const isHttpUrl = /^https?:\/\/[^\s]+$/i.test(trimmed) && trimmed.length <= 2048;
  const isLocalPath = /^\/[^\s]+$/.test(trimmed) && trimmed.length <= 512;
  const isImageDataUrl =
    /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed) &&
    trimmed.length <= 700000;
  if (!isHttpUrl && !isLocalPath && !isImageDataUrl) {
    throw new Error(
      'Profile picture must be an http(s) image URL, a local /path, or an uploaded PNG/JPEG/WEBP/GIF image.'
    );
  }
  return trimmed;
}

let mockIdSequence = 0;
function nextMockId(prefix: string): string {
  mockIdSequence += 1;
  return `${prefix}-${Date.now()}-${mockIdSequence}`;
}

function normalizeUser(raw: Record<string, unknown>): UserAccount {
  const fullName = String(raw.fullName || 'HU User');
  const initials = fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return {
    id: String(raw.id || ''),
    fullName,
    email: String(raw.email || ''),
    employeeOrStudentId: String(raw.employeeOrStudentId || ''),
    role: toFrontendRole(String(raw.role || (Array.isArray(raw.roles) ? raw.roles[0] : 'STUDENT'))),
    status: String(raw.status || 'active').toLowerCase() as UserAccount['status'],
    orgUnitId: String(raw.orgUnitId || ''),
    orgUnitName: String(raw.orgUnitName || 'Haramaya University'),
    title: String(raw.title || ''),
    phone: String(raw.phone || ''),
    profileImage: String(raw.profileImage || ''),
    avatarInitials: initials || 'HU',
    lastLoginAt: String(raw.lastLoginAt || ''),
    createdAt: String(raw.createdAt || new Date().toISOString()),
  };
}

function normalizeOrgUnit(raw: Record<string, unknown>): OrgUnit {
  return {
    id: String(raw.id || ''),
    code: String(raw.code || ''),
    name: String(raw.name || ''),
    type: String(raw.type || 'department').toLowerCase() as OrgUnit['type'],
    parentId: (raw.parentId as string) || null,
    headName: String(raw.headName || ''),
    staffCount: Number(raw.staffCount || 0),
    status: raw.isActive === false || raw.status === 'inactive' ? 'inactive' : 'active',
    performanceScore: Number(raw.performanceScore || 85),
    activePlansCount: Number(raw.activePlansCount || 0),
  };
}

const MOCK_ORG_PARENT_TYPES: Record<OrgUnit['type'], OrgUnit['type'][]> = {
  university: [],
  college: ['university'],
  directorate: ['university'],
  department: ['college', 'directorate'],
  office: ['university', 'college', 'directorate', 'department'],
};

function validateMockOrgUnitPlacement(
  input: { code: string; name: string; type: OrgUnit['type']; parentId: string | null },
  units: OrgUnit[],
  editingId?: string
): void {
  const code = input.code.trim().toUpperCase();
  if (!code) throw new Error('Unit code is required.');
  if (!input.name.trim()) throw new Error('Unit name is required.');
  if (units.some((u) => u.id !== editingId && u.code.toUpperCase() === code)) {
    throw new Error(`Organizational unit code ${code} already exists.`);
  }
  if (input.type === 'university') {
    if (units.some((u) => u.id !== editingId && u.type === 'university')) {
      throw new Error('A university root already exists. Only one university root is allowed.');
    }
    if (input.parentId) throw new Error('The university is the root unit and cannot have a parent.');
    return;
  }
  if (editingId && input.parentId === editingId) {
    throw new Error('An organizational unit cannot be its own parent.');
  }
  const allowed = MOCK_ORG_PARENT_TYPES[input.type];
  if (!input.parentId) {
    throw new Error(`A parent unit (${allowed.join(' or ')}) is required for this ${input.type}.`);
  }
  const parent = units.find((u) => u.id === input.parentId);
  if (!parent) throw new Error('Parent organizational unit not found.');
  if (editingId) {
    const byId = new Map(units.map((u) => [u.id, u]));
    let cursor: string | null = parent.parentId || null;
    while (cursor) {
      if (cursor === editingId) throw new Error('Cannot move a unit under one of its own descendants.');
      cursor = byId.get(cursor)?.parentId || null;
    }
  }
  if (!allowed.includes(parent.type)) {
    throw new Error(`Cannot place a ${input.type} unit under a ${parent.type} unit.`);
  }
}

function normalizeReportingCycle(raw: Record<string, unknown>): ReportingCycle {
  return {
    id: String(raw.id || ''),
    academicYear: String(raw.academicYear || raw.academicYearId || '2026/27 (2019 E.C.)'),
    name: String(raw.name || ''),
    periodType: String(raw.periodType || 'quarterly').toLowerCase() as ReportingCycle['periodType'],
    startDate: String(raw.startDate || '').slice(0, 10),
    endDate: String(raw.endDate || '').slice(0, 10),
    submissionDeadline: String(raw.submissionDeadline || '').slice(0, 10),
    status: String(raw.status || 'open').toLowerCase() as ReportingCycle['status'],
    completionRate: Number(raw.completionRate || 0),
  };
}

function mergeSystemSettings(base: SystemSettings, raw: Record<string, unknown>): SystemSettings {
  const text = (key: keyof SystemSettings, fallback: string | undefined): string | undefined => {
    const value = raw[key as string];
    if (value === undefined || value === null) return fallback;
    return String(value);
  };
  const bool = (key: keyof SystemSettings, fallback: boolean): boolean => {
    const value = raw[key as string];
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    return String(value).toLowerCase() === 'true' || String(value) === '1';
  };
  const num = (key: keyof SystemSettings, fallback: number): number => {
    const value = Number(raw[key as string]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  const digest = String(raw.digestFrequency || base.digestFrequency || 'daily');
  return {
    universityName: text('universityName', base.universityName) || base.universityName,
    shortName: text('shortName', base.shortName) || base.shortName,
    motto: text('motto', base.motto) || base.motto,
    universityCode: text('universityCode', base.universityCode),
    address: text('address', base.address),
    website: text('website', base.website),
    contactEmail: text('contactEmail', base.contactEmail),
    contactPhone: text('contactPhone', base.contactPhone),
    logoUrl: text('logoUrl', base.logoUrl),
    accentColor: text('accentColor', base.accentColor),
    footerText: text('footerText', base.footerText),
    currentAcademicYear: text('currentAcademicYear', base.currentAcademicYear) || base.currentAcademicYear,
    currentQuarter: (['Q1', 'Q2', 'Q3', 'Q4'].includes(String(raw.currentQuarter))
      ? String(raw.currentQuarter)
      : base.currentQuarter) as SystemSettings['currentQuarter'],
    primaryColor: text('primaryColor', base.primaryColor) || base.primaryColor,
    emailNotificationsEnabled: bool('emailNotificationsEnabled', base.emailNotificationsEnabled),
    autoLockAfterDeadline: bool('autoLockAfterDeadline', base.autoLockAfterDeadline),
    sessionTimeoutMinutes: num('sessionTimeoutMinutes', base.sessionTimeoutMinutes),
    requireEvidenceOnSubmit: bool('requireEvidenceOnSubmit', base.requireEvidenceOnSubmit),
    passwordMinLength: num('passwordMinLength', base.passwordMinLength ?? 8),
    maxFailedLoginAttempts: num('maxFailedLoginAttempts', base.maxFailedLoginAttempts ?? 5),
    requireMfaForAdmins: bool('requireMfaForAdmins', base.requireMfaForAdmins ?? false),
    auditRetentionDays: num('auditRetentionDays', base.auditRetentionDays ?? 365),
    deadlineReminderDays: num('deadlineReminderDays', base.deadlineReminderDays ?? 7),
    digestFrequency: (['immediate', 'daily', 'weekly'].includes(digest)
      ? digest
      : 'daily') as SystemSettings['digestFrequency'],
  };
}

const ALLOWED_SETTING_KEYS: Array<keyof SystemSettings> = [
  'universityName',
  'shortName',
  'motto',
  'universityCode',
  'address',
  'website',
  'contactEmail',
  'contactPhone',
  'logoUrl',
  'accentColor',
  'footerText',
  'currentAcademicYear',
  'currentQuarter',
  'primaryColor',
  'emailNotificationsEnabled',
  'autoLockAfterDeadline',
  'sessionTimeoutMinutes',
  'requireEvidenceOnSubmit',
  'passwordMinLength',
  'maxFailedLoginAttempts',
  'requireMfaForAdmins',
  'auditRetentionDays',
  'deadlineReminderDays',
  'digestFrequency',
];

function sanitizeSettingsPatch(patch: Partial<SystemSettings>): Record<string, string | number | boolean> {
  const payload: Record<string, string | number | boolean> = {};
  for (const key of ALLOWED_SETTING_KEYS) {
    const value = patch[key];
    if (value === undefined || value === null) continue;
    payload[key] = value as string | number | boolean;
  }
  return payload;
}

async function resolveLiveAcademicYearId(label?: string): Promise<string | undefined> {
  let years: Array<Record<string, unknown>>;
  try {
    years = await apiClient.get<Array<Record<string, unknown>>>('/api/v1/academic-years');
  } catch {
    return undefined;
  }
  if (!Array.isArray(years) || years.length === 0) return undefined;
  if (label && label.trim()) {
    const wanted = label.trim().toLowerCase();
    const match = years.find(
      (y) => String(y.label || '').trim().toLowerCase() === wanted || String(y.id) === label
    );
    if (match) return String(match.id);
    throw new Error(`Academic year "${label.trim()}" is not configured.`);
  }
  const current = years.find((y) => y.isCurrent === true || y.isCurrent === 'true');
  return String((current || years[0]).id);
}

function applyAcademicYearLabels(
  cycles: ReportingCycle[],
  academicYears: Array<Record<string, unknown>>
): void {
  const labelEntries: Array<[string, string]> = academicYears
    .map((a): [string, string] => [String(a.id), String(a.label || '').trim()])
    .filter(([, label]) => Boolean(label));
  const labelById = new Map<string, string>(labelEntries);
  cycles.forEach((cycle) => {
    const label = labelById.get(cycle.academicYear);
    if (label) cycle.academicYear = label;
  });
}

function currentActorInfo(): { id: string; name: string; role: ActorRole; email: string; orgUnitId: string } {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserAccount;
      return {
        id: parsed.id,
        name: parsed.fullName,
        role: parsed.role,
        email: parsed.email || '',
        orgUnitId: parsed.orgUnitId || '',
      };
    }
  } catch {
    // ignore
  }
  return {
    id: 'usr-admin',
    name: 'System Administrator',
    role: 'SYSTEM_ADMIN',
    email: 'admin@haramaya.edu.et',
    orgUnitId: '',
  };
}

const liveMutationListeners = new Set<() => void>();

export function subscribeLiveMutations(fn: () => void) {
  liveMutationListeners.add(fn);
  return () => {
    liveMutationListeners.delete(fn);
  };
}

function notifyLiveMutation() {
  liveMutationListeners.forEach((fn) => fn());
}

export interface ExecutiveAnalyticsPayload {
  generatedAt: string;
  metrics: Record<string, number>;
  pillars: Array<Record<string, unknown>>;
  objectives: Array<Record<string, unknown>>;
  colleges: Array<Record<string, unknown>>;
  directorates: Array<Record<string, unknown>>;
  departments: Array<Record<string, unknown>>;
  kpis: KPIDefinition[];
  actionPlans: ActionPlan[];
  reports: PerformanceReport[];
  strategicPlans: StrategicPlan[];
  annualTrends: Array<{ period: string; kpiAchievement: number; measurementCount: number }>;
  donorProjects: DonorProject[];
  alerts: Array<Record<string, unknown>>;
  decisionSummary: { pending: DecisionItem[]; recent: DecisionItem[] };
  recentlyApprovedReports: PerformanceReport[];
}

export function buildExecutiveAnalyticsFallback(store: MockStoreState): ExecutiveAnalyticsPayload {
  const num = (value: unknown): number => Number(value || 0);
  const avg = (values: number[]): number =>
    values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)) : 0;
  const round1 = (value: number): number => Number(value.toFixed(1));
  const orgName = (id: string): string => store.orgUnits.find((u) => u.id === id)?.name || 'Haramaya University';

  const childrenByParent = new Map<string, string[]>();
  store.orgUnits.forEach((unit) => {
    if (unit.parentId) childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
  });
  const unitAndDescendants = (rootId: string): Set<string> => {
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
  const orgDetails = (unitId: string) => {
    const ids = unitAndDescendants(unitId);
    const unitKpis = store.kpis.filter((kpi) => ids.has(kpi.orgUnitId));
    const unitReports = store.reports.filter((r) => ids.has(r.orgUnitId) && r.status === 'approved');
    const unitPlans = store.actionPlans.filter((plan) => ids.has(plan.orgUnitId));
    const score = unitKpis.length
      ? avg(unitKpis.map((kpi) => kpi.achievementPercent))
      : unitReports.length
        ? avg(unitReports.map((report) => report.achievementPercent))
        : 0;
    return {
      performanceScore: round1(score),
      kpiCount: unitKpis.length,
      reportCount: unitReports.length,
      approvedReportCount: unitReports.length,
      actionPlanCount: unitPlans.length,
      actionPlanProgress: unitPlans.length ? avg(unitPlans.map((plan) => plan.completionPercent)) : 0,
    };
  };

  const colleges = store.orgUnits
    .filter((u) => u.type === 'college')
    .map((u) => ({ id: u.id, code: u.code, name: u.name, headName: u.headName, ...orgDetails(u.id) }));
  const directorates = store.orgUnits
    .filter((u) => u.type === 'directorate')
    .map((u) => ({ id: u.id, code: u.code, name: u.name, headName: u.headName, ...orgDetails(u.id) }));
  const departments = store.orgUnits
    .filter((u) => u.type === 'department')
    .map((u) => ({ id: u.id, code: u.code, name: u.name, headName: u.headName, ...orgDetails(u.id) }));

  const totalBudget = store.donorProjects.reduce((sum, p) => sum + p.approvedBudgetEtb, 0);
  const totalExpenditure = store.donorProjects.reduce((sum, p) => sum + p.expenditureEtb, 0);
  const budgetUtilization = totalBudget ? round1((totalExpenditure / totalBudget) * 100) : 0;

  const alerts: Array<Record<string, unknown>> = [];
  store.kpis.forEach((kpi) => {
    if (kpi.achievementPercent < 80) {
      alerts.push({
        id: `kpi-${kpi.id}`,
        type: 'KPI_DEVIATION',
        severity: kpi.achievementPercent < 60 ? 'critical' : 'high',
        title: `${kpi.code} missed its institutional target`,
        description: `${kpi.title} is at ${round1(kpi.achievementPercent)}% achievement against a target of ${kpi.annualTarget}.`,
        entityType: 'kpi',
        entityId: kpi.id,
        orgUnitId: kpi.orgUnitId,
        orgUnitName: kpi.orgUnitName,
        value: kpi.achievementPercent,
        threshold: 80,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
  });
  store.objectives.forEach((objective) => {
    if (objective.status === 'at_risk' || objective.status === 'delayed') {
      alerts.push({
        id: `objective-${objective.id}`,
        type: 'UNDERPERFORMING_OBJECTIVE',
        severity: objective.status === 'delayed' ? 'critical' : 'high',
        title: `${objective.code} is ${objective.status.replace('_', ' ')}`,
        description: `${objective.title} is at ${round1(objective.achievementPercent)}% against a target of ${objective.targetPercent}% in ${objective.assignedUnitName}.`,
        entityType: 'objective',
        entityId: objective.id,
        orgUnitId: objective.assignedUnitId,
        orgUnitName: objective.assignedUnitName,
        value: objective.achievementPercent,
        threshold: objective.targetPercent,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
  });
  store.actionPlans.forEach((plan) => {
    if (plan.status === 'overdue') {
      alerts.push({
        id: `action-plan-${plan.id}`,
        type: 'OVERDUE_ACTION_PLAN',
        severity: 'high',
        title: `Overdue action plan: ${plan.title}`,
        description: `The plan for ${plan.orgUnitName} is past its planned end date and stands at ${round1(plan.completionPercent)}% completion.`,
        entityType: 'action_plan',
        entityId: plan.id,
        orgUnitId: plan.orgUnitId,
        orgUnitName: plan.orgUnitName,
        value: plan.completionPercent,
        threshold: 100,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
  });
  store.donorProjects.forEach((project) => {
    const atRisk =
      project.status === 'delayed' ||
      project.status === 'suspended' ||
      project.physicalActualPercent < project.physicalTargetPercent ||
      project.expenditureEtb > project.approvedBudgetEtb;
    if (atRisk) {
      alerts.push({
        id: `donor-${project.id}`,
        type: 'DONOR_PROJECT_RISK',
        severity: project.expenditureEtb > project.approvedBudgetEtb ? 'critical' : 'high',
        title: `Donor project risk: ${project.code}`,
        description: `${project.title} is at ${round1(project.physicalActualPercent)}% physical completion against a ${round1(project.physicalTargetPercent)}% target, with ${round1((project.expenditureEtb / project.approvedBudgetEtb) * 100)}% budget utilization.`,
        entityType: 'donor_project',
        entityId: project.id,
        orgUnitId: project.orgUnitId,
        orgUnitName: project.orgUnitName,
        value: project.physicalActualPercent,
        threshold: project.physicalTargetPercent,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
  });
  if (totalBudget > 0 && budgetUtilization > 90) {
    alerts.push({
      id: 'budget-portfolio',
      type: 'BUDGET_WARNING',
      severity: 'high',
      title: 'Donor portfolio budget utilization is above 90%',
      description: `Total expenditure of ${totalExpenditure.toLocaleString()} ETB against ${totalBudget.toLocaleString()} ETB approved budget (${budgetUtilization}%).`,
      entityType: 'portfolio',
      entityId: 'portfolio',
      orgUnitId: '',
      orgUnitName: 'Haramaya University',
      value: budgetUtilization,
      threshold: 90,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
  }
  alerts.sort((a, b) => String(a.severity).localeCompare(String(b.severity)));

  const trendsMap = new Map<string, number[]>();
  store.kpiMeasurements.forEach((measurement) => {
    trendsMap.set(measurement.periodLabel, [...(trendsMap.get(measurement.periodLabel) || []), measurement.achievementPercent]);
  });
  const annualTrends = Array.from(trendsMap.entries()).map(([period, values]) => ({
    period,
    kpiAchievement: avg(values),
    measurementCount: values.length,
  }));

  return {
    generatedAt: new Date().toISOString(),
    metrics: {
      institutionalPerformancePercent: avg(store.kpis.map((kpi) => kpi.achievementPercent)),
      strategicObjectivesTotal: store.objectives.length,
      strategicObjectivesOnTrack: store.objectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length,
      kpiAchievementRate: avg(store.kpis.map((kpi) => kpi.achievementPercent)),
      totalKpis: store.kpis.length,
      underperformingKpis: store.kpis.filter((kpi) => kpi.achievementPercent < 80).length,
      annualActionPlanProgress: avg(store.actionPlans.map((plan) => plan.completionPercent)),
      actionPlansTotal: store.actionPlans.length,
      overdueActionPlans: store.actionPlans.filter((plan) => plan.status === 'overdue').length,
      collegePerformanceAverage: avg(colleges.map((college) => Number(college.performanceScore))),
      directoratePerformanceAverage: avg(directorates.map((dir) => Number(dir.performanceScore))),
      departmentPerformanceAverage: avg(departments.map((dept) => Number(dept.performanceScore))),
      budgetUtilizationPercent: budgetUtilization,
      approvedBudgetEtb: totalBudget,
      expenditureEtb: totalExpenditure,
      donorProjectsTotal: store.donorProjects.length,
      delayedDonorProjects: store.donorProjects.filter((project) => project.status !== 'completed').length,
      approvedReportsCount: store.reports.filter((report) => report.status === 'approved').length,
      pendingDecisionsCount: store.decisions.filter((decision) => decision.status === 'pending_review').length,
      totalStrategicPlans: store.strategicPlans.length,
    },
    pillars: store.pillars as unknown as Array<Record<string, unknown>>,
    objectives: store.objectives as unknown as Array<Record<string, unknown>>,
    colleges,
    directorates,
    departments,
    kpis: store.kpis,
    actionPlans: store.actionPlans.map((plan) => ({
      ...plan,
      status: plan.status.toLowerCase() as ActionPlan['status'],
    })),
    reports: store.reports,
    strategicPlans: store.strategicPlans,
    annualTrends,
    donorProjects: store.donorProjects,
    alerts,
    decisionSummary: {
      pending: store.decisions.filter((decision) => decision.status === 'pending_review'),
      recent: store.decisions.slice(0, 10),
    },
    recentlyApprovedReports: store.reports.filter((report) => report.status === 'approved').slice(0, 10),
  };
}

function normalizeAnnouncementResponse(
  raw: Record<string, unknown>,
  fallbackAuthor = 'Administration',
): Announcement {
  return {
    id: String(raw.id),
    title: String(raw.title || ''),
    audience: String(raw.audience || 'all').toLowerCase() as Announcement['audience'],
    category: String(raw.category || ''),
    content: String(raw.content || ''),
    publishedBy: String(raw.publishedBy || fallbackAuthor),
    publishedAt: raw.publishedAt ? new Date(String(raw.publishedAt)).toISOString() : '',
    isPinned: Boolean(raw.isPinned),
    status: String(raw.status || 'PUBLISHED').toUpperCase() as Announcement['status'],
    scheduledAt: raw.scheduledAt ? new Date(String(raw.scheduledAt)).toISOString() : null,
    createdAt: raw.createdAt ? new Date(String(raw.createdAt)).toISOString() : undefined,
  };
}

function announcementAudienceRoles(audience: Announcement['audience']): ActorRole[] {
  const allRoles: ActorRole[] = [
    'SYSTEM_ADMIN',
    'PRESIDENT',
    'SPDO',
    'DEAN',
    'DEPARTMENT_HEAD',
    'DONOR_COORDINATOR',
    'AUDITOR',
    'STUDENT',
  ];
  if (audience === 'students') return ['STUDENT'];
  if (audience === 'staff') return allRoles.filter((role) => role !== 'STUDENT');
  if (audience === 'executives') return ['PRESIDENT', 'SPDO', 'DEAN', 'DEPARTMENT_HEAD'];
  return allRoles;
}

function pushAnnouncementNotification(
  draft: MockStoreState,
  announcement: Announcement,
  action: 'PUBLISHED' | 'SCHEDULED',
) {
  const title =
    announcement.title.length > 180 ? `${announcement.title.slice(0, 177)}...` : announcement.title;
  const message =
    action === 'SCHEDULED'
      ? `“${announcement.title}” is scheduled for ${new Date(announcement.scheduledAt || Date.now()).toLocaleString()}.`
      : `“${announcement.title}” has been published.`;
  draft.notifications.unshift({
    id: nextMockId('not'),
    targetRoles: announcementAudienceRoles(announcement.audience),
    title,
    message,
    type: 'info',
    createdAt: new Date().toISOString(),
    isRead: false,
    linkPath: announcement.audience === 'students' ? '/student/announcements' : '/executive/announcements',
  });
}

const DEPT_EVIDENCE_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'png'];
const MAX_EVIDENCE_SIZE_KB = 10 * 1024;
const MOCK_ACTIVITY_STATUSES = ['pending', 'in_progress', 'completed', 'overdue', 'delayed', 'cancelled'] as const;
const MOCK_REPORT_PERFORMANCE_STATUSES = ['exceeded', 'on_track', 'at_risk', 'off_track', 'critical'];

function normalizePeriodKey(value: string): string {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeMockActivityStatus(status?: string): PlanActivity['status'] {
  const normalized = String(status || '').trim().toLowerCase().replace(/\s+/g, '_');
  const mapped = normalized === 'not_started' ? 'pending' : normalized;
  if (!(MOCK_ACTIVITY_STATUSES as readonly string[]).includes(mapped)) {
    throw new Error('Activity status must be Not Started, In Progress, Completed, Delayed, Overdue or Cancelled.');
  }
  return mapped as PlanActivity['status'];
}

function assertIsoDateString(value: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
    throw new Error(`${label} must be a valid date (YYYY-MM-DD).`);
  }
}

function deriveMockPerformanceStatus(achievementPercent: number): string {
  if (achievementPercent >= 100) return 'exceeded';
  if (achievementPercent >= 85) return 'on_track';
  if (achievementPercent >= 70) return 'at_risk';
  return 'off_track';
}

function validateMockEvidenceFile(fileName: string, fileSizeKb: number) {
  const name = String(fileName || '').trim();
  if (!name) throw new Error('Evidence file name is required.');
  const ext = name.toLowerCase().split('.').pop() || '';
  if (!DEPT_EVIDENCE_EXTENSIONS.includes(ext)) {
    throw new Error('Unsupported evidence file type. Allowed formats: PDF, DOCX, XLSX, JPG and PNG.');
  }
  if (!Number.isFinite(Number(fileSizeKb)) || Number(fileSizeKb) <= 0) {
    throw new Error('Evidence file size must be greater than zero.');
  }
  if (Number(fileSizeKb) > MAX_EVIDENCE_SIZE_KB) {
    throw new Error('Evidence files must not exceed 10 MB.');
  }
}

function assertMockEvidenceIds(
  draft: { evidence: EvidenceDocument[] },
  evidenceIds: string[] | undefined,
  orgUnitId: string
) {
  for (const evidenceId of evidenceIds || []) {
    const doc = draft.evidence.find((e) => e.id === evidenceId);
    if (!doc) throw new Error(`Evidence document ${evidenceId} was not found.`);
    if (doc.orgUnitId !== orgUnitId) {
      throw new Error('Evidence documents must belong to the same department as the record.');
    }
    if (doc.verificationStatus === 'rejected') {
      throw new Error(`Evidence document "${doc.title}" was rejected and cannot be linked.`);
    }
  }
}

function assertMockActivityCompletion(params: {
  completionNotes?: string;
  evidenceIds?: string[];
  actualValue?: string;
}) {
  if ((params.completionNotes || '').trim().length < 5) {
    throw new Error('Completion notes (at least 5 characters) are required before marking an activity as completed.');
  }
  if (!params.evidenceIds || params.evidenceIds.filter(Boolean).length === 0) {
    throw new Error('At least one supporting evidence document must be linked before marking an activity as completed.');
  }
  const actual = String(params.actualValue ?? '').trim();
  if (!actual || actual === '0') {
    throw new Error('The actual achievement value is required before marking an activity as completed.');
  }
}

function syncMockPlanProgress(draft: { activities: PlanActivity[]; actionPlans: ActionPlan[] }, planId: string) {
  const siblings = draft.activities.filter((a) => a.actionPlanId === planId);
  if (!siblings.length) return;
  const avg = Number((siblings.reduce((sum, a) => sum + Number(a.progressPercent || 0), 0) / siblings.length).toFixed(2));
  const plan = draft.actionPlans.find((p) => p.id === planId);
  if (!plan) return;
  plan.completionPercent = avg;
  if (siblings.every((a) => a.status === 'completed' || a.status === 'cancelled')) {
    plan.status = 'completed';
  } else if (siblings.some((a) => a.status === 'overdue')) {
    plan.status = 'overdue';
  } else if (plan.status !== 'draft') {
    plan.status = 'active';
  }
}

export const spmsService = {
  // ---------------- AUTH ----------------
  async login(email: string, _password: string): Promise<AuthSessionPayload> {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<{
        token: string;
        user: Record<string, unknown>;
        permissions: RolePermissionMatrix;
      }>('/api/v1/auth/login', {
        email,
        password: _password,
      });
      const user = normalizeUser(raw.user);
      const permissions =
        raw.permissions && Object.keys(raw.permissions).length > 0
          ? raw.permissions
          : DEFAULT_PERMISSION_MATRIX[user.role];
      setStoredToken(raw.token);
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      return { token: raw.token, user, permissions };
    }

    const user = mockDb
      .getState()
      .users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());

    if (!user) {
      throw new Error('Invalid Haramaya University email or password.');
    }

    const token = `dev-mock-jwt-${user.id}-${Date.now()}`;
    setStoredToken(token);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));

    const permissions =
      mockDb.getState().rolePermissions[user.role] || DEFAULT_PERMISSION_MATRIX[user.role];

    mockDb.addAuditLog({
      actorName: user.fullName,
      actorRole: user.role,
      action: 'USER_LOGIN',
      entityType: 'AuthSession',
      entityId: user.id,
      summary: `${user.fullName} signed in as ${user.role}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });

    return { token, user, permissions };
  },

  async loginAsRole(role: ActorRole): Promise<AuthSessionPayload> {
    const user = mockDb.getState().users.find((u) => u.role === role && u.status === 'active');
    if (!user) {
      throw new Error(`No active user found for role ${role}`);
    }
    return this.login(user.email, 'demo-pass');
  },

  async restoreSession(): Promise<AuthSessionPayload | null> {
    const token = localStorage.getItem('hu_spms_auth_token');
    if (!token) return null;

    if (!ENV.USE_MOCK_API) {
      const me = await apiClient.get<Record<string, unknown>>('/api/v1/auth/me');
      const rawUser =
        me.user && typeof me.user === 'object'
          ? (me.user as Record<string, unknown>)
          : me;
      const user = normalizeUser(rawUser);
      const permissions =
        ((me.permissions || rawUser.permissions) as RolePermissionMatrix) ||
        DEFAULT_PERMISSION_MATRIX[user.role];
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      return { token, user, permissions };
    }

    try {
      const rawUser = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!rawUser) return null;
      const parsed = JSON.parse(rawUser) as UserAccount;
      const freshUser = mockDb.getState().users.find((u) => u.id === parsed.id) || parsed;
      const permissions =
        mockDb.getState().rolePermissions[freshUser.role] ||
        DEFAULT_PERMISSION_MATRIX[freshUser.role];
      return { token, user: freshUser, permissions };
    } catch {
      return null;
    }
  },

  async logout(): Promise<void> {
    if (!ENV.USE_MOCK_API) {
      await apiClient.post('/api/v1/auth/logout');
    }
    setStoredToken(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.post('/api/v1/auth/forgot-password', { email });
    }
    return {
      message: `Password reset instructions prepared for ${email}. Connect backend SMTP service to dispatch email.`,
    };
  },

  // ---------------- SNAPSHOT ----------------
  async getStoreSnapshot(): Promise<MockStoreState> {
    if (!ENV.USE_MOCK_API) {
      const boot = await apiClient.get<Record<string, unknown>>('/api/v1/dashboard/bootstrap');
      const base = structuredClone(mockDb.getState());
      const actor = currentActorInfo();

      let orgUnits = Array.isArray(boot.orgUnits)
        ? boot.orgUnits.map((o) => normalizeOrgUnit(o as Record<string, unknown>))
        : [];
      const orgNameById = new Map(orgUnits.map((o) => [o.id, o.name]));
      const userNamesById = (boot.userNamesById as Record<string, string>) || {};

      const reportingCycles = Array.isArray(boot.reportingCycles)
        ? boot.reportingCycles.map((r) => normalizeReportingCycle(r as Record<string, unknown>))
        : [];

      const strategicPlans: StrategicPlan[] = Array.isArray(boot.strategicPlans)
        ? boot.strategicPlans.map((p: Record<string, unknown>) => ({
            id: String(p.id),
            code: String(p.code),
            title: String(p.title),
            periodLabel: String(p.periodLabel || '2025–2030'),
            startYear: Number(p.startYear || 2025),
            endYear: Number(p.endYear || 2030),
            status: String(p.status || 'draft').toLowerCase() as StrategicPlan['status'],
            version: String(p.versionLabel || 'v1.0'),
            ownerUnit: orgNameById.get(String(p.ownerUnitId || '')) || 'Strategic Planning & Development Office',
            progressPercent: Number(p.progressPercent || 65),
            summary: String(p.summary || ''),
            vision: p.vision ? String(p.vision) : undefined,
            mission: p.mission ? String(p.mission) : undefined,
            goals: Array.isArray(p.goals) ? (p.goals as string[]) : undefined,
            reviewComment: p.reviewComment ? String(p.reviewComment) : undefined,
            submittedAt: p.submittedAt ? String(p.submittedAt).slice(0, 10) : undefined,
            publishedAt: p.publishedAt ? String(p.publishedAt).slice(0, 10) : undefined,
            priorities: [],
            outcomes: [],
            createdAt: String(p.createdAt || '').slice(0, 10),
            updatedAt: String(p.updatedAt || '').slice(0, 10),
            approvedBy: p.approvedById ? userNamesById[String(p.approvedById)] : undefined,
          }))
        : [];

      let pillars: StrategicPillar[] = Array.isArray(boot.pillars)
        ? boot.pillars.map((p: Record<string, unknown>) => ({
            id: String(p.id),
            planId: String(p.strategicPlanId || ''),
            code: String(p.code),
            title: String(p.title),
            description: String(p.description || ''),
            weightPercent: Number(p.weightPercent || 25),
            achievementPercent: 0,
            leadUnitName: orgNameById.get(String(p.leadUnitId || '')) || 'Haramaya University',
          }))
        : [];

      let objectives: StrategicObjective[] = Array.isArray(boot.objectives)
        ? boot.objectives.map((o: Record<string, unknown>) => ({
            id: String(o.id),
            planId: String(o.strategicPlanId || ''),
            pillarId: String(o.pillarId || ''),
            code: String(o.code),
            title: String(o.title),
            description: String(o.description || ''),
            expectedOutcome: String(o.expectedOutcome || ''),
            assignedUnitId: String(o.assignedUnitId || ''),
            assignedUnitName: orgNameById.get(String(o.assignedUnitId || '')) || 'Haramaya University',
            baselinePercent: o.baselinePercent !== undefined && o.baselinePercent !== null ? Number(o.baselinePercent) : undefined,
            deadline: o.deadline ? String(o.deadline).slice(0, 10) : undefined,
            targetPercent: Number(o.targetPercent || 85),
            achievementPercent: o.achievementPercent !== null && o.achievementPercent !== undefined ? Number(o.achievementPercent) : 0,
            status: (['on_track', 'at_risk', 'delayed', 'completed'].includes(String(o.progressStatus || '').toLowerCase())
              ? String(o.progressStatus).toLowerCase()
              : 'delayed') as StrategicObjective['status'],
            managementComment: o.managementComment ? String(o.managementComment) : undefined,
            progressUpdatedBy: o.progressUpdatedById ? userNamesById[String(o.progressUpdatedById)] : undefined,
            progressUpdatedAt: o.progressUpdatedAt ? String(o.progressUpdatedAt).slice(0, 10) : undefined,
          }))
        : [];

      const cycleNameById = new Map(reportingCycles.map((c) => [c.id, c.name]));

      const actionPlans: ActionPlan[] = Array.isArray(boot.actionPlans)
        ? boot.actionPlans.map((ap: Record<string, unknown>) => ({
            id: String(ap.id),
            objectiveId: String(ap.objectiveId || ''),
            orgUnitId: String(ap.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(ap.orgUnitId || '')) || 'Haramaya University',
            title: String(ap.title),
            periodType: String(ap.periodType || 'quarterly').toLowerCase() as ActionPlan['periodType'],
            reportingPeriod: cycleNameById.get(String(ap.reportingPeriodId || '')) || String(ap.reportingPeriodId || 'FY 2026/27'),
            status: String(ap.status || 'active').toLowerCase() as ActionPlan['status'],
            completionPercent: Number(ap.progressPercent || 0),
            budgetAllocatedEtb: Number(ap.budgetAllocatedEtb || 0),
            startDate: String(ap.plannedStart || '').slice(0, 10),
            endDate: String(ap.plannedEnd || '').slice(0, 10),
          }))
        : [];

      const activities: PlanActivity[] = Array.isArray(boot.activities)
        ? boot.activities.map((a: Record<string, unknown>) => ({
            id: String(a.id),
            actionPlanId: String(a.actionPlanId || ''),
            orgUnitId: String(a.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(a.orgUnitId || '')) || 'Haramaya University',
            title: String(a.title),
            milestone: String(a.milestone || ''),
            deliverable: String(a.deliverable || ''),
            targetValue: String(a.targetValue || ''),
            actualValue: String(a.actualValue || '0'),
            startDate: a.startDate ? String(a.startDate).slice(0, 10) : undefined,
            dueDate: String(a.dueDate || '').slice(0, 10),
            status: String(a.status || 'in_progress').toLowerCase() as PlanActivity['status'],
            ownerName: userNamesById[String(a.responsibleUserId || '')] || 'Unit Focal Person',
            responsibleUserId: a.responsibleUserId ? String(a.responsibleUserId) : undefined,
            completionNotes: a.completionNotes ? String(a.completionNotes) : undefined,
            completedAt: a.completedAt ? String(a.completedAt).slice(0, 10) : undefined,
            progressPercent: a.progressPercent !== undefined && a.progressPercent !== null ? Number(a.progressPercent) : undefined,
            evidenceIds: Array.isArray(a.evidenceJson) ? (a.evidenceJson as string[]) : undefined,
            verifiedBy: a.verifiedById ? userNamesById[String(a.verifiedById)] : undefined,
            verifiedAt: a.verifiedAt ? String(a.verifiedAt).slice(0, 10) : undefined,
            challenges: a.challenges ? String(a.challenges) : undefined,
            correctiveActions: a.correctiveActions ? String(a.correctiveActions) : undefined,
            managerComment: a.managerComment ? String(a.managerComment) : undefined,
            feedbackType: a.feedbackType ? String(a.feedbackType) : undefined,
            feedbackAt: a.feedbackAt ? String(a.feedbackAt).slice(0, 10) : undefined,
            feedbackBy: a.feedbackById ? userNamesById[String(a.feedbackById)] : undefined,
          }))
        : [];

      const kpis: KPIDefinition[] = Array.isArray(boot.kpis)
        ? boot.kpis.map((k: Record<string, unknown>) => {
            const pct = Number(k.achievementPercent || 0);
            return {
              id: String(k.id),
              code: String(k.code),
              title: String(k.name || k.title || ''),
              description: k.description ? String(k.description) : undefined,
              category: 'Institutional Governance',
              objectiveId: String(k.objectiveId || ''),
              orgUnitId: String(k.orgUnitId || ''),
              orgUnitName: orgNameById.get(String(k.orgUnitId || '')) || 'Haramaya University',
              unitType: String(k.measurementType || 'number').toLowerCase() as KPIDefinition['unitType'],
              unitLabel: String(k.measurementUnit || ''),
              direction: String(k.direction || 'higher_is_better').toLowerCase() as KPIDefinition['direction'],
              isActive: k.isActive === undefined ? true : Boolean(k.isActive),
              baselineValue: Number(k.baselineValue || 0),
              annualTarget: Number(k.annualTarget || 0),
              q1Target: Number(k.q1Target || 0),
              q2Target: Number(k.q2Target || 0),
              q3Target: Number(k.q3Target || 0),
              q4Target: Number(k.q4Target || 0),
              currentActual: Number(k.currentActual || 0),
              achievementPercent: pct,
              status: pct >= 100 ? 'exceeding' : pct >= 80 ? 'on_track' : pct >= 60 ? 'warning' : 'critical',
              lastMeasuredAt: String(k.updatedAt || '').slice(0, 10),
            };
          })
        : [];

      const averageValue = (values: number[]): number =>
        values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)) : 0;
      const kpisByObjective = new Map<string, KPIDefinition[]>();
      kpis.forEach((kpi) => {
        const related = kpisByObjective.get(kpi.objectiveId) || [];
        related.push(kpi);
        kpisByObjective.set(kpi.objectiveId, related);
      });
      objectives = objectives.map((objective) => {
        const relatedKpis = kpisByObjective.get(objective.id) || [];
        // Authorised progress recorded by a Dean/manager is authoritative; otherwise derive from linked KPIs.
        if (objective.progressUpdatedAt || objective.achievementPercent > 0) return objective;
        const achievementPercent = averageValue(relatedKpis.map((kpi) => kpi.achievementPercent));
        const status: StrategicObjective['status'] =
          achievementPercent >= 100
            ? 'completed'
            : achievementPercent >= 85
              ? 'on_track'
              : achievementPercent >= 70
                ? 'at_risk'
                : 'delayed';
        return { ...objective, achievementPercent, status };
      });
      pillars = pillars.map((pillar) => {
        const relatedObjectives = objectives.filter((objective) => objective.pillarId === pillar.id);
        const achievementPercent = averageValue(relatedObjectives.map((objective) => objective.achievementPercent));
        return { ...pillar, achievementPercent };
      });

      const kpiMeasurements: KPIMeasurement[] = Array.isArray(boot.kpiMeasurements)
        ? boot.kpiMeasurements.map((m: Record<string, unknown>) => ({
            id: String(m.id),
            kpiId: String(m.kpiId || ''),
            periodLabel: String(m.periodLabel || ''),
            recordedValue: Number(m.recordedValue || 0),
            targetValue: Number(m.targetValue || 0),
            achievementPercent: Number(m.achievementPercent || 0),
            recordedBy: userNamesById[String(m.recordedById || '')] || 'Focal Person',
            recordedAt: String(m.recordedAt || '').slice(0, 10),
            notes: String(m.notes || ''),
            verificationStatus: (String(m.verificationStatus || 'pending').toLowerCase() as KPIMeasurement['verificationStatus']),
            verifiedBy: m.verifiedById ? userNamesById[String(m.verifiedById)] : undefined,
            verifiedAt: m.verifiedAt ? String(m.verifiedAt).slice(0, 10) : undefined,
            reviewComment: m.reviewComment ? String(m.reviewComment) : undefined,
            evidenceId: m.evidenceId ? String(m.evidenceId) : undefined,
            supersedesId: m.supersedesId ? String(m.supersedesId) : undefined,
          }))
        : [];

      let reports: PerformanceReport[] = Array.isArray(boot.reports)
        ? boot.reports.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            code: String(r.code),
            title: String(r.title),
            reportType: String(r.reportType || 'quarterly').toLowerCase() as PerformanceReport['reportType'],
            reportingPeriod: String(r.reportingPeriodLabel || ''),
            academicYear: base.settings.currentAcademicYear,
            orgUnitId: String(r.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(r.orgUnitId || '')) || 'Haramaya University',
            objectiveId: String(r.objectiveId || ''),
            kpiId: String(r.kpiId || ''),
            plannedTarget: Number(r.plannedTarget || 0),
            actualAchievement: Number(r.actualAchievement || 0),
            achievementPercent: Number(r.achievementPercent || 0),
            activitiesCompleted: String(r.activitiesCompleted || ''),
            challenges: String(r.challenges || ''),
            gapReasons: String(r.gapReasons || ''),
            correctiveMeasures: String(r.correctiveMeasures || ''),
            narrativeSummary: String(r.narrativeSummary || ''),
            status: String(r.status || 'draft').toLowerCase() as PerformanceReport['status'],
            submittedBy: userNamesById[String(r.preparedById || '')] || 'Staff',
            submittedAt: String(r.submittedAt || r.createdAt || ''),
            reviewedBy: r.reviewedById ? userNamesById[String(r.reviewedById)] : undefined,
            reviewedAt: r.reviewedAt ? String(r.reviewedAt) : undefined,
            reviewerComment: r.reviewerComment ? String(r.reviewerComment) : undefined,
            projectId: r.projectId ? String(r.projectId) : undefined,
            donorReportCategory: r.donorReportCategory
              ? (String(r.donorReportCategory).toLowerCase() as PerformanceReport['donorReportCategory'])
              : undefined,
            financialSummary: (r.financialSummaryJson as Record<string, unknown>) || undefined,
            physicalSummary: (r.physicalSummaryJson as Record<string, unknown>) || undefined,
            riskAssessment: r.riskAssessment ? String(r.riskAssessment) : undefined,
            lessonsLearned: r.lessonsLearned ? String(r.lessonsLearned) : undefined,
            recommendations: r.recommendations ? String(r.recommendations) : undefined,
            expectedRemainingOutputs: r.expectedRemainingOutputs ? String(r.expectedRemainingOutputs) : undefined,
            milestoneProgress: r.milestoneProgress ? String(r.milestoneProgress) : undefined,
            deliverableStatus: r.deliverableStatus ? String(r.deliverableStatus) : undefined,
            donorTemplateRef: r.donorTemplateRef ? String(r.donorTemplateRef) : undefined,
            evidenceIds: [],
            version: Number(r.versionNumber || 1),
            consolidatedFrom: Array.isArray(r.consolidatedFrom) ? (r.consolidatedFrom as string[]) : undefined,
            finalized: ['approved'].includes(String(r.status || '').toLowerCase()),
            reportingOfficer: r.reportingOfficer ? String(r.reportingOfficer) : undefined,
            reportingDate: r.reportingDate ? String(r.reportingDate).slice(0, 10) : undefined,
            baselineValue: r.baselineValue !== undefined && r.baselineValue !== null ? Number(r.baselineValue) : undefined,
            previousAchievement: r.previousAchievement !== undefined && r.previousAchievement !== null ? Number(r.previousAchievement) : undefined,
            performanceStatus: r.performanceStatus ? String(r.performanceStatus) : undefined,
            implementationProgress: r.implementationProgress !== undefined && r.implementationProgress !== null ? Number(r.implementationProgress) : undefined,
            evidenceRefs: Array.isArray(r.evidenceRefs) ? (r.evidenceRefs as string[]) : undefined,
            remarks: r.remarks ? String(r.remarks) : undefined,
          }))
        : [];

      const evidence: EvidenceDocument[] = Array.isArray(boot.evidence)
        ? boot.evidence.map((d: Record<string, unknown>) => ({
            id: String(d.id),
            title: String(d.title),
            fileName: String(d.originalFilename || d.fileName || ''),
            fileType: String(d.mimeType || 'PDF'),
            fileSizeKb: Math.max(1, Math.round(Number(d.sizeBytes || 0) / 1024)),
            orgUnitId: String(d.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(d.orgUnitId || '')) || 'Haramaya University',
            reportId: d.reportId ? String(d.reportId) : undefined,
            projectId: d.projectId ? String(d.projectId) : undefined,
            donorId: d.donorId ? String(d.donorId) : undefined,
            category: d.category ? String(d.category) : undefined,
            isConfidential: Boolean(d.isConfidential),
            uploadedBy: userNamesById[String(d.uploadedById || '')] || 'Staff',
            uploadedAt: String(d.uploadedAt || '').slice(0, 10),
            verificationStatus: String(d.verificationStatus || 'pending').toLowerCase() as EvidenceDocument['verificationStatus'],
            verifiedBy: d.verifiedById ? userNamesById[String(d.verifiedById)] : undefined,
            verifiedAt: d.verifiedAt ? String(d.verifiedAt).slice(0, 10) : undefined,
            reviewComment: d.reviewComment ? String(d.reviewComment) : undefined,
            notes: d.notes ? String(d.notes) : undefined,
            objectiveId: d.objectiveId ? String(d.objectiveId) : undefined,
            kpiId: d.kpiId ? String(d.kpiId) : undefined,
            activityId: d.activityId ? String(d.activityId) : undefined,
            milestone: d.milestone ? String(d.milestone) : undefined,
            periodLabel: d.periodLabel ? String(d.periodLabel) : undefined,
            description: d.description ? String(d.description) : undefined,
            version: d.version !== undefined && d.version !== null ? Number(d.version) : 1,
            versionHistory: Array.isArray(d.versionHistory)
              ? (d.versionHistory as EvidenceDocument['versionHistory'])
              : undefined,
          }))
        : [];

      const evidenceByReport = new Map<string, string[]>();
      evidence.forEach((document) => {
        if (!document.reportId) return;
        const related = evidenceByReport.get(document.reportId) || [];
        related.push(document.id);
        evidenceByReport.set(document.reportId, related);
      });
      reports = reports.map((report) => ({
        ...report,
        evidenceIds: evidenceByReport.get(report.id) || [],
      }));

      const rawProjects = Array.isArray(boot.donorProjects)
        ? (boot.donorProjects as Array<Record<string, unknown>>)
        : [];
      const donors: DonorOrganization[] = Array.isArray(boot.donors)
        ? boot.donors.map((d: Record<string, unknown>) => ({
            id: String(d.id),
            code: String(d.code),
            name: String(d.name),
            category: d.category ? String(d.category) : 'Multilateral',
            country: String(d.country),
            contactPerson: String(d.contactPerson),
            email: String(d.contactEmail || ''),
            phone: d.phone ? String(d.phone) : undefined,
            address: d.address ? String(d.address) : undefined,
            website: d.website ? String(d.website) : undefined,
            focusArea: String(d.focusArea),
            agreementReference: d.agreementReference ? String(d.agreementReference) : undefined,
            agreementStartDate: d.agreementStartDate ? String(d.agreementStartDate).slice(0, 10) : undefined,
            agreementEndDate: d.agreementEndDate ? String(d.agreementEndDate).slice(0, 10) : undefined,
            reportingRequirements: d.reportingRequirements ? String(d.reportingRequirements) : undefined,
            communicationNotes: d.communicationNotes ? String(d.communicationNotes) : undefined,
            currency: d.currency ? String(d.currency) : 'ETB',
            totalCommittedEtb: Number(d.totalCommittedEtb || 0),
            activeProjectsCount: rawProjects.filter((p) => String(p.donorId) === String(d.id)).length,
            status: (String(d.status || 'active').toLowerCase() === 'inactive' ? 'inactive' : 'active'),
            createdById: d.createdById ? String(d.createdById) : undefined,
          }))
        : [];
      const donorNameById = new Map(donors.map((d) => [d.id, d.name]));

      const donorProjects: DonorProject[] = rawProjects.map((p: Record<string, unknown>) => ({
        id: String(p.id),
        code: String(p.code),
        title: String(p.title),
        deliverablesSummary: String(p.description || 'Verified milestone deliverables'),
        objectives: p.objectives ? String(p.objectives) : undefined,
        expectedOutcomes: p.expectedOutcomes ? String(p.expectedOutcomes) : undefined,
        location: p.location ? String(p.location) : undefined,
        agreementReference: p.agreementReference ? String(p.agreementReference) : undefined,
        donorId: String(p.donorId || ''),
        donorName: donorNameById.get(String(p.donorId || '')) || 'Partner Donor',
        orgUnitId: String(p.orgUnitId || ''),
        orgUnitName: orgNameById.get(String(p.orgUnitId || '')) || 'Haramaya University',
        strategicObjectiveId: p.strategicObjectiveId ? String(p.strategicObjectiveId) : undefined,
        coordinatorId: p.coordinatorId ? String(p.coordinatorId) : undefined,
        coordinatorName: userNamesById[String(p.coordinatorId || '')] || 'Project Coordinator',
        status: String(p.status || 'active').toLowerCase() as DonorProjectStatus,
        currency: p.currency ? String(p.currency) : 'ETB',
        exchangeRateToEtb: Number(p.exchangeRateToEtb || 1),
        approvedBudgetNative: Number(p.approvedBudgetNative || p.approvedBudgetEtb || 0),
        fundingReceivedNative: Number(p.fundingReceivedNative || p.fundingReceivedEtb || 0),
        approvedBudgetEtb: Number(p.approvedBudgetEtb || 0),
        fundingReceivedEtb: Number(p.fundingReceivedEtb || 0),
        allocatedBudgetEtb: Number(p.allocatedBudgetEtb || 0),
        committedAmountEtb: Number(p.committedAmountEtb || 0),
        expenditureEtb: Number(p.expenditureEtb || 0),
        fundingPeriod: p.fundingPeriod ? String(p.fundingPeriod) : undefined,
        physicalTargetPercent: Number(p.physicalTargetPercent || 100),
        physicalActualPercent: Number(p.physicalActualPercent || 0),
        milestonesCompleted: Number(p.milestonesCompleted || 0),
        totalMilestones: Number(p.totalMilestones || 1),
        startDate: String(p.startDate || '').slice(0, 10),
        endDate: String(p.endDate || '').slice(0, 10),
        approvedBy: p.approvedById ? userNamesById[String(p.approvedById)] : undefined,
        approvedAt: p.approvedAt ? String(p.approvedAt).slice(0, 10) : undefined,
        approvalComment: p.approvalComment ? String(p.approvalComment) : undefined,
        closureRequestedAt: p.closureRequestedAt ? String(p.closureRequestedAt).slice(0, 10) : undefined,
        closedBy: p.closedById ? userNamesById[String(p.closedById)] : undefined,
        closedAt: p.closedAt ? String(p.closedAt).slice(0, 10) : undefined,
        closureNotes: p.closureNotes ? String(p.closureNotes) : undefined,
      }));

      const donorExpenditures: DonorExpenditure[] = Array.isArray(boot.donorExpenditures)
        ? boot.donorExpenditures.map((e: Record<string, unknown>) => ({
            id: String(e.id),
            projectId: String(e.projectId || ''),
            allocationId: e.allocationId ? String(e.allocationId) : undefined,
            activityId: e.activityId ? String(e.activityId) : undefined,
            periodLabel: String(e.periodLabel || ''),
            category: String(e.category || ''),
            transactionDate: e.transactionDate ? String(e.transactionDate).slice(0, 10) : String(e.recordedAt || '').slice(0, 10),
            referenceNumber: e.referenceNumber ? String(e.referenceNumber) : undefined,
            currency: e.currency ? String(e.currency) : 'ETB',
            originalAmount: e.originalAmount !== undefined && e.originalAmount !== null ? Number(e.originalAmount) : Number(e.amountEtb || 0),
            exchangeRate: Number(e.exchangeRate || 1),
            reportingCurrency: e.reportingCurrency ? String(e.reportingCurrency) : 'ETB',
            amountEtb: Number(e.amountEtb || 0),
            description: String(e.description || ''),
            documentId: e.documentId ? String(e.documentId) : undefined,
            verificationStatus: String(e.verificationStatus || 'pending').toLowerCase() as DonorExpenditure['verificationStatus'],
            verifiedBy: e.verifiedById ? userNamesById[String(e.verifiedById)] : undefined,
            verifiedAt: e.verifiedAt ? String(e.verifiedAt).slice(0, 10) : undefined,
            verificationComment: e.verificationComment ? String(e.verificationComment) : undefined,
            isAdjustment: Boolean(e.isAdjustment),
            adjustsExpenditureId: e.adjustsExpenditureId ? String(e.adjustsExpenditureId) : undefined,
            recordedAt: String(e.recordedAt || '').slice(0, 10),
            recordedBy: userNamesById[String(e.recordedById || '')] || 'Coordinator',
          }))
        : [];

      const projectWorkPackages: ProjectWorkPackage[] = Array.isArray(boot.projectWorkPackages)
        ? boot.projectWorkPackages.map((w: Record<string, unknown>) => ({
            id: String(w.id),
            projectId: String(w.projectId || ''),
            code: String(w.code || ''),
            title: String(w.title || ''),
            objectives: String(w.objectives || ''),
            outputLink: w.outputLink ? String(w.outputLink) : undefined,
            responsiblePerson: String(w.responsiblePerson || ''),
            orgUnitId: w.orgUnitId ? String(w.orgUnitId) : undefined,
            startDate: String(w.startDate || '').slice(0, 10),
            endDate: String(w.endDate || '').slice(0, 10),
            progressPercent: Number(w.progressPercent || 0),
            status: String(w.status || 'active').toLowerCase() as ProjectWorkPackage['status'],
          }))
        : [];

      const projectActivities: ProjectActivity[] = Array.isArray(boot.projectActivities)
        ? boot.projectActivities.map((a: Record<string, unknown>) => ({
            id: String(a.id),
            projectId: String(a.projectId || ''),
            workPackageId: a.workPackageId ? String(a.workPackageId) : undefined,
            orgUnitId: String(a.orgUnitId || ''),
            responsiblePerson: String(a.responsiblePerson || ''),
            responsibleUserId: a.responsibleUserId ? String(a.responsibleUserId) : undefined,
            title: String(a.title || ''),
            description: a.description ? String(a.description) : undefined,
            startDate: String(a.startDate || '').slice(0, 10),
            dueDate: String(a.dueDate || '').slice(0, 10),
            status: String(a.status || 'in_progress').toLowerCase() as ProjectActivity['status'],
            progressPercent: Number(a.progressPercent || 0),
            challenges: a.challenges ? String(a.challenges) : undefined,
            correctiveActions: a.correctiveActions ? String(a.correctiveActions) : undefined,
            evidenceIds: Array.isArray(a.evidenceIdsJson) ? (a.evidenceIdsJson as string[]) : undefined,
            completionNotes: a.completionNotes ? String(a.completionNotes) : undefined,
            completedAt: a.completedAt ? String(a.completedAt).slice(0, 10) : undefined,
            verifiedBy: a.verifiedById ? userNamesById[String(a.verifiedById)] : undefined,
            verifiedAt: a.verifiedAt ? String(a.verifiedAt).slice(0, 10) : undefined,
          }))
        : [];

      const projectMilestones: ProjectMilestone[] = Array.isArray(boot.projectMilestones)
        ? boot.projectMilestones.map((m: Record<string, unknown>) => ({
            id: String(m.id),
            projectId: String(m.projectId || ''),
            workPackageId: m.workPackageId ? String(m.workPackageId) : undefined,
            activityId: m.activityId ? String(m.activityId) : undefined,
            title: String(m.title || ''),
            description: m.description ? String(m.description) : undefined,
            dueDate: String(m.dueDate || '').slice(0, 10),
            responsiblePerson: String(m.responsiblePerson || ''),
            status: String(m.status || 'pending').toLowerCase() as ProjectMilestone['status'],
            achievedAt: m.achievedAt ? String(m.achievedAt).slice(0, 10) : undefined,
            achievementNotes: m.achievementNotes ? String(m.achievementNotes) : undefined,
            evidenceId: m.evidenceId ? String(m.evidenceId) : undefined,
            verifiedBy: m.verifiedById ? userNamesById[String(m.verifiedById)] : undefined,
            verifiedAt: m.verifiedAt ? String(m.verifiedAt).slice(0, 10) : undefined,
          }))
        : [];

      const projectDeliverables: ProjectDeliverable[] = Array.isArray(boot.projectDeliverables)
        ? boot.projectDeliverables.map((d: Record<string, unknown>) => ({
            id: String(d.id),
            projectId: String(d.projectId || ''),
            workPackageId: d.workPackageId ? String(d.workPackageId) : undefined,
            milestoneId: d.milestoneId ? String(d.milestoneId) : undefined,
            title: String(d.title || ''),
            description: String(d.description || ''),
            dueDate: String(d.dueDate || '').slice(0, 10),
            submittedAt: d.submittedAt ? String(d.submittedAt).slice(0, 10) : undefined,
            documentId: d.documentId ? String(d.documentId) : undefined,
            submissionStatus: String(d.submissionStatus || 'pending').toLowerCase() as ProjectDeliverable['submissionStatus'],
            reviewerComment: d.reviewerComment ? String(d.reviewerComment) : undefined,
            verifiedBy: d.verifiedById ? userNamesById[String(d.verifiedById)] : undefined,
            verifiedAt: d.verifiedAt ? String(d.verifiedAt).slice(0, 10) : undefined,
            reviewHistory: Array.isArray(d.reviewHistoryJson)
              ? (d.reviewHistoryJson as ProjectDeliverable['reviewHistory'])
              : undefined,
          }))
        : [];

      const projectBudgetAllocations: ProjectBudgetAllocation[] = Array.isArray(boot.projectBudgetAllocations)
        ? boot.projectBudgetAllocations.map((a: Record<string, unknown>) => ({
            id: String(a.id),
            projectId: String(a.projectId || ''),
            workPackageId: a.workPackageId ? String(a.workPackageId) : undefined,
            activityId: a.activityId ? String(a.activityId) : undefined,
            category: String(a.category || ''),
            allocatedAmount: Number(a.allocatedAmount || 0),
            committedAmount: Number(a.committedAmount || 0),
            currency: String(a.currency || 'ETB'),
            exchangeRateToEtb: Number(a.exchangeRateToEtb || 1),
            notes: a.notes ? String(a.notes) : undefined,
            status: String(a.status || 'pending_approval').toLowerCase() as ProjectBudgetAllocation['status'],
            requestedBy: userNamesById[String(a.requestedById || '')] || 'Coordinator',
            approvedBy: a.approvedById ? userNamesById[String(a.approvedById)] : undefined,
            approvedAt: a.approvedAt ? String(a.approvedAt).slice(0, 10) : undefined,
          }))
        : [];

      const projectBudgetRevisions: ProjectBudgetRevision[] = Array.isArray(boot.projectBudgetRevisions)
        ? boot.projectBudgetRevisions.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            projectId: String(r.projectId || ''),
            revisionType: String(r.revisionType || 'reallocation').toLowerCase() as ProjectBudgetRevision['revisionType'],
            fromCategory: r.fromCategory ? String(r.fromCategory) : undefined,
            toCategory: r.toCategory ? String(r.toCategory) : undefined,
            amount: Number(r.amount || 0),
            currency: String(r.currency || 'ETB'),
            reason: String(r.reason || ''),
            status: String(r.status || 'pending_approval').toLowerCase() as ProjectBudgetRevision['status'],
            requestedBy: userNamesById[String(r.requestedById || '')] || 'Coordinator',
            reviewedBy: r.reviewedById ? userNamesById[String(r.reviewedById)] : undefined,
            reviewedAt: r.reviewedAt ? String(r.reviewedAt).slice(0, 10) : undefined,
            reviewComment: r.reviewComment ? String(r.reviewComment) : undefined,
            createdAt: String(r.createdAt || '').slice(0, 10),
          }))
        : [];

      const projectIndicators: ProjectIndicator[] = Array.isArray(boot.projectIndicators)
        ? boot.projectIndicators.map((i: Record<string, unknown>) => ({
            id: String(i.id),
            projectId: String(i.projectId || ''),
            objectiveId: i.objectiveId ? String(i.objectiveId) : undefined,
            workPackageId: i.workPackageId ? String(i.workPackageId) : undefined,
            code: String(i.code || ''),
            name: String(i.name || ''),
            description: i.description ? String(i.description) : undefined,
            unit: String(i.unit || ''),
            measurementMethod: String(i.measurementMethod || 'number').toLowerCase() as ProjectIndicator['measurementMethod'],
            direction: String(i.direction || 'higher_is_better').toLowerCase() as ProjectIndicator['direction'],
            baselineValue: Number(i.baselineValue || 0),
            targetValue: Number(i.targetValue || 0),
            currentValue: Number(i.currentValue || 0),
            achievementPercent: Number(i.achievementPercent || 0),
            frequency: String(i.frequency || 'QUARTERLY'),
            approvalStatus: String(i.approvalStatus || 'draft').toLowerCase() as ProjectIndicator['approvalStatus'],
            approvedBy: i.approvedById ? userNamesById[String(i.approvedById)] : undefined,
          }))
        : [];

      const projectPhysicalAccomplishments: ProjectPhysicalAccomplishment[] = Array.isArray(
        boot.projectPhysicalAccomplishments
      )
        ? boot.projectPhysicalAccomplishments.map((p: Record<string, unknown>) => ({
            id: String(p.id),
            projectId: String(p.projectId || ''),
            indicatorId: p.indicatorId ? String(p.indicatorId) : undefined,
            workPackageId: p.workPackageId ? String(p.workPackageId) : undefined,
            achievementDate: String(p.achievementDate || p.recordedAt || '').slice(0, 10),
            quantityAchieved:
              p.quantityAchieved !== undefined && p.quantityAchieved !== null
                ? Number(p.quantityAchieved)
                : undefined,
            measurementUnit: p.measurementUnit ? String(p.measurementUnit) : undefined,
            physicalActualPercent: Number(p.physicalActualPercent || 0),
            milestonesCompleted: Number(p.milestonesCompleted || 0),
            deliverablesSummary: String(p.deliverablesSummary || ''),
            explanation: p.explanation ? String(p.explanation) : undefined,
            documentId: p.documentId ? String(p.documentId) : undefined,
            verificationStatus: String(p.verificationStatus || 'pending').toLowerCase() as ProjectPhysicalAccomplishment['verificationStatus'],
            verifiedBy: p.verifiedById ? userNamesById[String(p.verifiedById)] : undefined,
            verifiedAt: p.verifiedAt ? String(p.verifiedAt).slice(0, 10) : undefined,
            reviewComment: p.reviewComment ? String(p.reviewComment) : undefined,
            recordedBy: userNamesById[String(p.recordedById || '')] || 'Coordinator',
            recordedAt: String(p.recordedAt || '').slice(0, 10),
          }))
        : [];

      const auditFindings: AuditFinding[] = Array.isArray(boot.auditFindings)
        ? boot.auditFindings.map((f: Record<string, unknown>) => ({
            id: String(f.id),
            code: String(f.code),
            title: String(f.title),
            assignmentId: f.assignmentId ? String(f.assignmentId) : undefined,
            reportId: f.reportId ? String(f.reportId) : undefined,
            relatedEntityType: f.relatedEntityType ? String(f.relatedEntityType) : undefined,
            relatedEntityId: f.relatedEntityId ? String(f.relatedEntityId) : undefined,
            orgUnitId: String(f.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(f.orgUnitId || '')) || 'Haramaya University',
            responsibleUnitId: f.responsibleUnitId ? String(f.responsibleUnitId) : String(f.orgUnitId || ''),
            responsibleUnitName: orgNameById.get(String(f.responsibleUnitId || f.orgUnitId || '')) || 'Haramaya University',
            assignedPersonId: f.assignedPersonId ? String(f.assignedPersonId) : undefined,
            assignedPersonName: f.assignedPersonName ? String(f.assignedPersonName) : undefined,
            severity: String(f.severity || 'medium').toLowerCase() as AuditFinding['severity'],
            status: String(f.status || 'open').toLowerCase() as AuditFinding['status'],
            findingType: (String(f.findingCategory || 'compliance').toLowerCase() as AuditFinding['findingType']),
            findingCategory: f.findingCategory ? String(f.findingCategory) : 'COMPLIANCE',
            description: String(f.description || ''),
            auditCriteria: f.auditCriteria ? String(f.auditCriteria) : undefined,
            observedCondition: f.observedCondition ? String(f.observedCondition) : undefined,
            supportingEvidenceIds: Array.isArray(f.supportingEvidenceIdsJson) ? (f.supportingEvidenceIdsJson as string[]) : [],
            rootCause: f.rootCause ? String(f.rootCause) : undefined,
            riskImpact: f.riskImpact ? String(f.riskImpact) : undefined,
            recommendation: String(f.recommendation || ''),
            findingDate: f.findingDate ? String(f.findingDate).slice(0, 10) : String(f.createdAt || '').slice(0, 10),
            responseDeadline: f.responseDeadline ? String(f.responseDeadline).slice(0, 10) : undefined,
            managementResponse: f.managementResponse ? String(f.managementResponse) : undefined,
            managementRespondedBy: f.managementRespondedById ? userNamesById[String(f.managementRespondedById)] : undefined,
            managementRespondedAt: f.managementRespondedAt ? String(f.managementRespondedAt).slice(0, 10) : undefined,
            closedBy: f.closedById ? userNamesById[String(f.closedById)] : undefined,
            closedAt: f.closedAt ? String(f.closedAt).slice(0, 10) : undefined,
            history: Array.isArray(f.historyJson) ? (f.historyJson as AuditFinding['history']) : undefined,
            auditorName: userNamesById[String(f.auditorId || '')] || 'Internal Auditor',
            createdAt: String(f.createdAt || '').slice(0, 10),
          }))
        : [];

      const correctiveActions: CorrectiveAction[] = Array.isArray(boot.correctiveActions)
        ? boot.correctiveActions.map((c: Record<string, unknown>) => ({
            id: String(c.id),
            findingId: String(c.findingId || ''),
            orgUnitId: String(c.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(c.orgUnitId || '')) || 'Haramaya University',
            title: String(c.title),
            actionDescription: c.actionDescription ? String(c.actionDescription) : undefined,
            expectedOutcome: c.expectedOutcome ? String(c.expectedOutcome) : undefined,
            assignedTo: String(c.assignedToName || ''),
            assignedToUserId: c.assignedToUserId ? String(c.assignedToUserId) : undefined,
            startDate: c.startDate ? String(c.startDate).slice(0, 10) : undefined,
            dueDate: String(c.dueDate || '').slice(0, 10),
            priority: String(c.priority || 'medium').toLowerCase() as CorrectiveAction['priority'],
            progressPercent: Number(c.progressPercent || 0),
            status: String(c.status || 'pending').toLowerCase() as CorrectiveAction['status'],
            evidenceIds: Array.isArray(c.evidenceIdsJson) ? (c.evidenceIdsJson as string[]) : [],
            evidenceSubmitted: Array.isArray(c.evidenceIdsJson) && c.evidenceIdsJson.length > 0,
            completionNotes: c.completionNotes ? String(c.completionNotes) : undefined,
            submittedBy: c.submittedById ? userNamesById[String(c.submittedById)] : undefined,
            submittedAt: c.submittedAt ? String(c.submittedAt).slice(0, 10) : undefined,
            completionDate: c.completionDate ? String(c.completionDate).slice(0, 10) : undefined,
            verificationStatus: String(c.verificationStatus || 'pending').toLowerCase() as CorrectiveAction['verificationStatus'],
            verifiedBy: c.verifiedById ? userNamesById[String(c.verifiedById)] : undefined,
            verifiedAt: c.verifiedAt ? String(c.verifiedAt).slice(0, 10) : undefined,
            auditorRemarks: c.auditorRemarks ? String(c.auditorRemarks) : undefined,
            history: Array.isArray(c.historyJson) ? (c.historyJson as CorrectiveAction['history']) : undefined,
          }))
        : [];

      const auditSchedules: AuditSchedule[] = Array.isArray(boot.auditSchedules)
        ? boot.auditSchedules.map((s: Record<string, unknown>) => ({
            id: String(s.id),
            code: String(s.code),
            title: String(s.title),
            auditType: String(s.auditType || 'PERFORMANCE'),
            academicYearId: s.academicYearId ? String(s.academicYearId) : undefined,
            strategicPeriodId: s.strategicPeriodId ? String(s.strategicPeriodId) : undefined,
            reportingPeriodId: s.reportingPeriodId ? String(s.reportingPeriodId) : undefined,
            plannedStartDate: String(s.plannedStartDate || '').slice(0, 10),
            plannedEndDate: String(s.plannedEndDate || '').slice(0, 10),
            actualStartDate: s.actualStartDate ? String(s.actualStartDate).slice(0, 10) : undefined,
            actualEndDate: s.actualEndDate ? String(s.actualEndDate).slice(0, 10) : undefined,
            status: String(s.status || 'planned').toLowerCase() as AuditSchedule['status'],
            leadAuditorId: String(s.leadAuditorId || ''),
            leadAuditorName: userNamesById[String(s.leadAuditorId || '')] || 'Internal Auditor',
            description: s.description ? String(s.description) : undefined,
          }))
        : [];

      const auditScopes: AuditScope[] = Array.isArray(boot.auditScopes)
        ? boot.auditScopes.map((sc: Record<string, unknown>) => ({
            id: String(sc.id),
            assignmentId: String(sc.assignmentId || ''),
            objectives: String(sc.objectives || ''),
            organizationalCoverage: Array.isArray(sc.organizationalCoverageJson) ? (sc.organizationalCoverageJson as string[]) : [],
            recordsCovered: String(sc.recordsCovered || ''),
            reportingPeriodLabel: sc.reportingPeriodLabel ? String(sc.reportingPeriodLabel) : undefined,
            auditCriteria: String(sc.auditCriteria || ''),
            evaluationMethods: String(sc.evaluationMethods || ''),
            applicablePolicies: String(sc.applicablePolicies || ''),
            scopeLimitations: sc.scopeLimitations ? String(sc.scopeLimitations) : undefined,
            expectedDeliverables: String(sc.expectedDeliverables || ''),
            approvedBy: sc.approvedById ? userNamesById[String(sc.approvedById)] : undefined,
            approvedAt: sc.approvedAt ? String(sc.approvedAt).slice(0, 10) : undefined,
            createdBy: sc.createdById ? userNamesById[String(sc.createdById)] : undefined,
          }))
        : [];

      const scopeByAssignmentId = new Map(auditScopes.map((sc) => [sc.assignmentId, sc]));
      const auditAssignments: AuditAssignment[] = Array.isArray(boot.auditAssignments)
        ? boot.auditAssignments.map((a: Record<string, unknown>) => {
            const ids = Array.isArray(a.assignedAuditorIdsJson) ? (a.assignedAuditorIdsJson as string[]) : [];
            return {
              id: String(a.id),
              code: String(a.code),
              scheduleId: String(a.scheduleId || ''),
              title: String(a.title),
              orgUnitId: String(a.orgUnitId || ''),
              orgUnitName: orgNameById.get(String(a.orgUnitId || '')) || 'Haramaya University',
              leadAuditorId: String(a.leadAuditorId || ''),
              leadAuditorName: userNamesById[String(a.leadAuditorId || '')] || 'Internal Auditor',
              assignedAuditorIds: ids,
              assignedAuditorNames: ids.map((id) => userNamesById[id] || id),
              reviewerId: a.reviewerId ? String(a.reviewerId) : undefined,
              reviewerName: a.reviewerId ? userNamesById[String(a.reviewerId)] : undefined,
              linkedEntityType: (String(a.linkedEntityType || 'UNIT').toUpperCase() as AuditAssignment['linkedEntityType']),
              linkedEntityId: a.linkedEntityId ? String(a.linkedEntityId) : undefined,
              reportingPeriodId: a.reportingPeriodId ? String(a.reportingPeriodId) : undefined,
              allowConfidential: Boolean(a.allowConfidential),
              allowStudentRecords: Boolean(a.allowStudentRecords),
              status: String(a.status || 'assigned').toLowerCase() as AuditAssignment['status'],
              progressPercent: Number(a.progressPercent || 0),
              dueDate: String(a.dueDate || '').slice(0, 10),
              completedAt: a.completedAt ? String(a.completedAt).slice(0, 10) : undefined,
              notes: a.notes ? String(a.notes) : undefined,
              scope: scopeByAssignmentId.get(String(a.id)) || null,
              history: Array.isArray(a.historyJson) ? (a.historyJson as AuditAssignment['history']) : undefined,
            };
          })
        : [];

      const performanceEvaluations: PerformanceEvaluation[] = Array.isArray(boot.performanceEvaluations)
        ? boot.performanceEvaluations.map((e: Record<string, unknown>) => ({
            id: String(e.id),
            code: String(e.code),
            assignmentId: e.assignmentId ? String(e.assignmentId) : undefined,
            evaluationType: String(e.evaluationType || 'KPI') as PerformanceEvaluation['evaluationType'],
            targetEntityId: String(e.targetEntityId || ''),
            orgUnitId: String(e.orgUnitId || ''),
            orgUnitName: orgNameById.get(String(e.orgUnitId || '')) || 'Haramaya University',
            reportingPeriodLabel: e.reportingPeriodLabel ? String(e.reportingPeriodLabel) : undefined,
            rating: String(e.rating || 'SATISFACTORY') as PerformanceEvaluation['rating'],
            alignmentScore: e.alignmentScore !== undefined && e.alignmentScore !== null ? Number(e.alignmentScore) : undefined,
            verifiedActual: e.verifiedActual ? String(e.verifiedActual) : undefined,
            reportedActual: e.reportedActual ? String(e.reportedActual) : undefined,
            calculationVerified: e.calculationVerified === undefined ? true : Boolean(e.calculationVerified),
            evidenceSufficient: e.evidenceSufficient === undefined ? true : Boolean(e.evidenceSufficient),
            observations: String(e.observations || ''),
            gapsIdentified: e.gapsIdentified ? String(e.gapsIdentified) : undefined,
            recommendations: String(e.recommendations || ''),
            evaluatorName: userNamesById[String(e.evaluatorId || '')] || 'Internal Auditor',
            createdAt: String(e.createdAt || '').slice(0, 10),
          }))
        : [];

      const reportInspections: ReportInspection[] = Array.isArray(boot.reportInspections)
        ? boot.reportInspections.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            reportId: String(r.reportId || ''),
            assignmentId: r.assignmentId ? String(r.assignmentId) : undefined,
            orgUnitId: String(r.orgUnitId || ''),
            inspectionOutcome: String(r.inspectionOutcome || 'VERIFIED_COMPLETE') as ReportInspection['inspectionOutcome'],
            completenessVerified: Boolean(r.completenessVerified),
            periodVerified: Boolean(r.periodVerified),
            sourceConsistencyVerified: Boolean(r.sourceConsistencyVerified),
            observations: String(r.observations || ''),
            inconsistenciesFound: r.inconsistenciesFound ? String(r.inconsistenciesFound) : undefined,
            flaggedForInvestigation: Boolean(r.flaggedForInvestigation),
            inspectorName: userNamesById[String(r.inspectorId || '')] || 'Internal Auditor',
            inspectedAt: String(r.inspectedAt || ''),
            history: Array.isArray(r.historyJson) ? (r.historyJson as ReportInspection['history']) : undefined,
          }))
        : [];

      const evidenceVerifications: EvidenceVerificationRecord[] = Array.isArray(boot.evidenceVerifications)
        ? boot.evidenceVerifications.map((ev: Record<string, unknown>) => ({
            id: String(ev.id),
            documentId: String(ev.documentId || ''),
            linkedRecordType: ev.linkedRecordType ? String(ev.linkedRecordType) : undefined,
            linkedRecordId: ev.linkedRecordId ? String(ev.linkedRecordId) : undefined,
            decision: String(ev.decision || 'pending').toLowerCase() as EvidenceDocument['verificationStatus'],
            auditorName: userNamesById[String(ev.auditorId || '')] || 'Internal Auditor',
            comments: ev.comments ? String(ev.comments) : undefined,
            supportingObservations: ev.supportingObservations ? String(ev.supportingObservations) : undefined,
            verifiedAt: String(ev.verifiedAt || ''),
          }))
        : [];

      const auditReports: AuditReport[] = Array.isArray(boot.auditReports)
        ? boot.auditReports.map((ar: Record<string, unknown>) => ({
            id: String(ar.id),
            code: String(ar.code),
            title: String(ar.title),
            auditType: String(ar.auditType || 'SPECIAL_AUDIT') as AuditReport['auditType'],
            assignmentId: ar.assignmentId ? String(ar.assignmentId) : undefined,
            auditPeriod: String(ar.auditPeriod || ''),
            auditObjectives: String(ar.auditObjectives || ''),
            auditScope: String(ar.auditScope || ''),
            coveredOrgUnitIds: Array.isArray(ar.coveredOrgUnitIdsJson) ? (ar.coveredOrgUnitIdsJson as string[]) : [],
            methodology: String(ar.methodology || ''),
            evaluationCriteria: String(ar.evaluationCriteria || ''),
            inspectedRecordsSummary: String(ar.inspectedRecordsSummary || ''),
            executiveSummary: String(ar.executiveSummary || ''),
            keyObservations: String(ar.keyObservations || ''),
            findingIds: Array.isArray(ar.findingIdsJson) ? (ar.findingIdsJson as string[]) : [],
            severitySummary: (ar.severitySummaryJson as Record<string, number>) || undefined,
            riskImpactAnalysis: String(ar.riskImpactAnalysis || ''),
            recommendations: String(ar.recommendations || ''),
            managementResponsesSummary: ar.managementResponsesSummary ? String(ar.managementResponsesSummary) : undefined,
            correctiveActionSummary: ar.correctiveActionSummary ? String(ar.correctiveActionSummary) : undefined,
            conclusion: String(ar.conclusion || ''),
            supportingEvidenceIds: Array.isArray(ar.supportingEvidenceIdsJson) ? (ar.supportingEvidenceIdsJson as string[]) : [],
            status: String(ar.status || 'draft').toLowerCase() as AuditReportStatus,
            versionNumber: Number(ar.versionNumber || 1),
            preparedBy: userNamesById[String(ar.preparedById || '')] || 'Internal Auditor',
            preparedById: ar.preparedById ? String(ar.preparedById) : undefined,
            submittedAt: ar.submittedAt ? String(ar.submittedAt).slice(0, 10) : undefined,
            reviewedBy: ar.reviewedById ? userNamesById[String(ar.reviewedById)] : undefined,
            reviewedAt: ar.reviewedAt ? String(ar.reviewedAt).slice(0, 10) : undefined,
            reviewComment: ar.reviewComment ? String(ar.reviewComment) : undefined,
            approvedBy: ar.approvedById ? userNamesById[String(ar.approvedById)] : undefined,
            approvedAt: ar.approvedAt ? String(ar.approvedAt).slice(0, 10) : undefined,
            createdAt: String(ar.createdAt || '').slice(0, 10),
          }))
        : [];

      const auditReportVersions: AuditReportVersion[] = Array.isArray(boot.auditReportVersions)
        ? boot.auditReportVersions.map((v: Record<string, unknown>) => ({
            id: String(v.id),
            auditReportId: String(v.auditReportId || ''),
            versionNumber: Number(v.versionNumber || 1),
            status: String(v.status || 'draft').toLowerCase() as AuditReportStatus,
            changedBy: userNamesById[String(v.changedById || '')] || 'Auditor',
            comment: v.comment ? String(v.comment) : undefined,
            createdAt: String(v.createdAt || '').slice(0, 10),
          }))
        : [];

      const decisions: DecisionItem[] = Array.isArray(boot.decisions)
        ? boot.decisions.map((d: Record<string, unknown>) => ({
            id: String(d.id),
            title: String(d.title),
            category: String(d.category || 'gap_remediation').toLowerCase() as DecisionItem['category'],
            summary: String(d.summary || ''),
            recommendation: String(d.recommendation || ''),
            isAiAssisted: Boolean(d.isAiAssisted),
            status: String(d.status || 'pending_review').toLowerCase() as DecisionItem['status'],
            assignedUnitId: String(d.assignedUnitId || ''),
            assignedUnitName: orgNameById.get(String(d.assignedUnitId || '')) || 'Haramaya University',
            decisionNote: d.decisionNote ? String(d.decisionNote) : undefined,
            meetingReference: d.meetingReference ? String(d.meetingReference) : undefined,
            assignedAction: d.assignedAction ? String(d.assignedAction) : undefined,
            dueDate: d.dueDate ? String(d.dueDate).slice(0, 10) : undefined,
            decidedBy: d.decidedById ? userNamesById[String(d.decidedById)] : undefined,
            decidedAt: d.decidedAt ? String(d.decidedAt).slice(0, 10) : undefined,
            priority: String(d.status || '').toLowerCase() === 'pending_review' ? 'high' : 'medium',
          }))
        : [];

      const integrations: IntegrationSystem[] = Array.isArray(boot.integrations)
        ? boot.integrations.map((i: Record<string, unknown>) => ({
            id: String(i.id),
            name: String(i.name),
            systemType: String(i.systemType || 'HRIS') as IntegrationSystem['systemType'],
            adapterKey: String(i.adapterKey || ''),
            endpointUrl: String(i.endpointUrl || ''),
            status: String(i.status || 'not_configured').toLowerCase() as IntegrationSystem['status'],
            lastSyncAt: i.lastSyncAt ? String(i.lastSyncAt) : null,
            recordsSynced: 0,
            notes: String(i.notes || ''),
          }))
        : [];
      const intNameById = new Map(integrations.map((i) => [i.id, i.name]));

      const integrationLogs: IntegrationSyncLog[] = Array.isArray(boot.integrationLogs)
        ? boot.integrationLogs.map((l: Record<string, unknown>) => ({
            id: String(l.id),
            systemId: String(l.sourceId || ''),
            systemName: intNameById.get(String(l.sourceId || '')) || 'External Adapter',
            timestamp: String(l.createdAt || ''),
            direction: String(l.direction || 'import').toLowerCase() as IntegrationSyncLog['direction'],
            status: String(l.status || 'failed').toLowerCase() as IntegrationSyncLog['status'],
            recordsProcessed: Number(l.recordsProcessed || 0),
            errorMessage: l.errorMessage ? String(l.errorMessage) : undefined,
          }))
        : [];

      const surveyQuestions = Array.isArray(boot.surveyQuestions)
        ? (boot.surveyQuestions as Array<Record<string, unknown>>)
        : [];
      const respondedSet = new Set(
        Array.isArray(boot.mySurveyResponseIds) ? (boot.mySurveyResponseIds as string[]) : []
      );
      const surveyResponseCounts =
        boot.surveyResponseCounts && typeof boot.surveyResponseCounts === 'object'
          ? (boot.surveyResponseCounts as Record<string, unknown>)
          : {};
      const surveys: StudentSurvey[] = Array.isArray(boot.surveys)
        ? boot.surveys.map((s: Record<string, unknown>) => ({
            id: String(s.id),
            title: String(s.title),
            description: String(s.description || ''),
            reportingPeriod: String(s.reportingPeriodLabel || ''),
            status: String(s.status || 'active').toLowerCase() as StudentSurvey['status'],
            totalResponses: Number(surveyResponseCounts[String(s.id)] || 0),
            deadline: String(s.deadline || '').slice(0, 10),
            userResponded: respondedSet.has(String(s.id)),
            createdBy: s.createdById ? userNamesById[String(s.createdById)] || undefined : undefined,
            createdAt: s.createdAt ? String(s.createdAt).slice(0, 10) : undefined,
            questions: surveyQuestions
              .filter((q) => String(q.surveyId) === String(s.id))
              .map((q) => ({
                id: String(q.id),
                prompt: String(q.prompt),
                type: (String(q.questionType || 'text').toLowerCase() === 'rating' ? 'rating' : 'text'),
              })),
          }))
        : [];

      const suggestions: StudentSuggestion[] = Array.isArray(boot.suggestions)
        ? boot.suggestions.map((s: Record<string, unknown>) => ({
            id: String(s.id),
            title: String(s.title),
            category: String(s.category || 'Academic Quality') as StudentSuggestion['category'],
            description: String(s.description || ''),
            submittedBy: userNamesById[String(s.studentId || '')] || 'Student',
            submittedAt: String(s.submittedAt || '').slice(0, 10),
            status: String(s.status || 'submitted').toLowerCase() as StudentSuggestion['status'],
            officialResponse: s.officialResponse ? String(s.officialResponse) : undefined,
            respondedBy: s.respondedById ? userNamesById[String(s.respondedById)] : undefined,
          }))
        : [];

      const announcements: Announcement[] = Array.isArray(boot.announcements)
        ? boot.announcements.map((a: Record<string, unknown>) => ({
            id: String(a.id),
            title: String(a.title),
            audience: String(a.audience || 'all').toLowerCase() as Announcement['audience'],
            category: String(a.category || ''),
            content: String(a.content || ''),
            publishedBy: userNamesById[String(a.publishedById || '')] || 'Administration',
            publishedAt: a.publishedAt ? new Date(String(a.publishedAt)).toISOString() : '',
            isPinned: Boolean(a.isPinned),
            status: String(a.status || 'PUBLISHED').toUpperCase() as Announcement['status'],
            scheduledAt: a.scheduledAt ? new Date(String(a.scheduledAt)).toISOString() : null,
            createdAt: a.createdAt ? new Date(String(a.createdAt)).toISOString() : undefined,
          }))
        : [];

      const notifications: AppNotification[] = Array.isArray(boot.notifications)
        ? boot.notifications.map((n: Record<string, unknown>) => ({
            id: String(n.id),
            targetRoles: [toFrontendRole(String(n.targetRole || 'STUDENT'))],
            title: String(n.title),
            message: String(n.message),
            type:
              n.type === 'DEADLINE'
                ? 'action_required'
                : (String(n.type || 'info').toLowerCase() as AppNotification['type']),
            createdAt: String(n.createdAt || ''),
            isRead: Boolean(n.isRead),
            linkPath: String(n.linkPath || '/'),
          }))
        : [];

      let users: UserAccount[] = Array.isArray(boot.users)
        ? (boot.users as Array<Record<string, unknown>>).map(normalizeUser)
        : [];
      let academicYears: AcademicYear[] = Array.isArray(boot.academicYears)
        ? (boot.academicYears as Array<Record<string, unknown>>).map((a) => ({
            id: String(a.id),
            label: String(a.label),
            startDate: String(a.startDate || '').slice(0, 10),
            endDate: String(a.endDate || '').slice(0, 10),
            isCurrent: a.isCurrent === true || String(a.isCurrent) === 'true',
          }))
        : [];
      let strategicPeriods: StrategicPeriod[] = Array.isArray(boot.strategicPeriods)
        ? (boot.strategicPeriods as Array<Record<string, unknown>>).map((s) => ({
            id: String(s.id),
            name: String(s.name),
            startYear: Number(s.startYear),
            endYear: Number(s.endYear),
            status: String(s.status || 'open').toLowerCase() as StrategicPeriod['status'],
          }))
        : [];
      let settings = base.settings;
      let auditTrail: AuditTrailEntry[] = Array.isArray(boot.auditTrail)
        ? (boot.auditTrail as Array<Record<string, unknown>>).map((l) => ({
            id: String(l.id),
            timestamp: String(l.createdAt || ''),
            actorName: String(l.actorName || ''),
            actorRole: 'AUDITOR',
            action: String(l.action || ''),
            entityType: String(l.resourceType || ''),
            entityId: String(l.resourceId || ''),
            summary: String(l.summary || ''),
            previousValues: (l.previousValuesJson as Record<string, unknown>) || null,
            updatedValues: (l.updatedValuesJson as Record<string, unknown>) || null,
            modificationReason: l.modificationReason ? String(l.modificationReason) : undefined,
            ipAddress: String(l.ipAddress || 'Internal'),
            severity: /(FAILED|SUSPEND|SECURITY|REJECT)/i.test(String(l.action || ''))
              ? 'security'
              : /(RETURN|UPDATE|ROLE|SETTINGS)/i.test(String(l.action || ''))
                ? 'warning'
                : 'info',
          }))
        : [];
      let loginHistory: LoginHistoryEntry[] = Array.isArray(boot.loginHistory)
        ? (boot.loginHistory as LoginHistoryEntry[])
        : [];
      let rolePermissions = base.rolePermissions;

      if (actor.role === 'SYSTEM_ADMIN') {
        const [uRes, ayRes, spRes, setRes, logRes, lhRes, permMapRes] = await Promise.allSettled([
          apiClient.get<Array<Record<string, unknown>>>('/api/v1/users'),
          apiClient.get<AcademicYear[]>('/api/v1/academic-years'),
          apiClient.get<Array<Record<string, unknown>>>('/api/v1/strategic-periods'),
          apiClient.get<Record<string, string>>('/api/v1/settings'),
          apiClient.get<Array<Record<string, unknown>>>('/api/v1/audit-logs'),
          apiClient.get<LoginHistoryEntry[]>('/api/v1/login-history'),
          apiClient.get<Record<string, string[]>>('/api/v1/roles/permissions-map'),
        ]);
        if (uRes.status === 'fulfilled') users = uRes.value.map(normalizeUser);
        if (ayRes.status === 'fulfilled') {
          academicYears = ayRes.value.map((a) => ({
            ...a,
            startDate: String(a.startDate || '').slice(0, 10),
            endDate: String(a.endDate || '').slice(0, 10),
            isCurrent: a.isCurrent === true || String(a.isCurrent) === 'true',
          }));
          applyAcademicYearLabels(reportingCycles, ayRes.value as unknown as Array<Record<string, unknown>>);
        }
        if (spRes.status === 'fulfilled') {
          strategicPeriods = spRes.value.map((s) => ({
            id: String(s.id),
            name: String(s.name),
            startYear: Number(s.startYear),
            endYear: Number(s.endYear),
            status: String(s.status || 'open').toLowerCase() as StrategicPeriod['status'],
          }));
        }
        if (setRes.status === 'fulfilled') {
          settings = mergeSystemSettings(base.settings, setRes.value as unknown as Record<string, unknown>);
        }
        if (logRes.status === 'fulfilled') {
          auditTrail = logRes.value.map((l) => ({
            id: String(l.id),
            timestamp: String(l.createdAt || new Date().toISOString()),
            actorName: String(l.actorName || 'System'),
            actorRole: 'SYSTEM_ADMIN',
            action: String(l.action || ''),
            entityType: String(l.resourceType || ''),
            entityId: String(l.resourceId || ''),
            summary: String(l.summary || ''),
            ipAddress: String(l.ipAddress || 'Internal'),
            severity:
              l.severity === 'CRITICAL'
                ? 'security'
                : l.severity === 'WARNING'
                  ? 'warning'
                  : 'info',
          }));
        }
        if (lhRes.status === 'fulfilled') loginHistory = lhRes.value;
        if (permMapRes.status === 'fulfilled') {
          const nextMap = structuredClone(base.rolePermissions);
          for (const [beRole, perms] of Object.entries(permMapRes.value)) {
            const feRole = toFrontendRole(beRole);
            const matrix = { ...nextMap[feRole] };
            (Object.keys(matrix) as ResourceType[]).forEach((res) => {
              matrix[res] = [];
            });
            for (const p of perms) {
              const [res, act] = p.split(':') as [ResourceType, PermissionAction];
              if (matrix[res] && !matrix[res].includes(act)) matrix[res].push(act);
            }
            nextMap[feRole] = matrix;
          }
          rolePermissions = nextMap;
        }
      } else {
        const [setRes, ayRes] = await Promise.allSettled([
          apiClient.get<Record<string, string>>('/api/v1/settings'),
          apiClient.get<Array<Record<string, unknown>>>('/api/v1/academic-years'),
        ]);
        if (setRes.status === 'fulfilled') {
          settings = mergeSystemSettings(base.settings, setRes.value as unknown as Record<string, unknown>);
        }
        if (ayRes.status === 'fulfilled' && Array.isArray(ayRes.value)) {
          applyAcademicYearLabels(reportingCycles, ayRes.value);
        }
        if (actor.role === 'AUDITOR') {
          const logRes = await Promise.allSettled([
            apiClient.get<Array<Record<string, unknown>>>('/api/v1/audit-logs'),
          ]);
          if (logRes[0].status === 'fulfilled') {
            auditTrail = logRes[0].value.map((l) => ({
              id: String(l.id),
              timestamp: String(l.createdAt || ''),
              actorName: String(l.actorName || ''),
              actorRole: 'AUDITOR',
              action: String(l.action || ''),
              entityType: String(l.resourceType || ''),
              entityId: String(l.resourceId || ''),
              summary: String(l.summary || ''),
              ipAddress: String(l.ipAddress || 'Internal'),
              severity: l.severity === 'CRITICAL' ? 'security' : l.severity === 'WARNING' ? 'warning' : 'info',
            }));
          }
        }
      }

      const childrenByParent = new Map<string, string[]>();
      orgUnits.forEach((unit) => {
        if (unit.parentId) {
          childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
        }
      });
      const unitAndDescendants = (rootId: string): Set<string> => {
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
      orgUnits = orgUnits.map((unit) => {
        const relatedIds = unitAndDescendants(unit.id);
        const unitKpis = kpis.filter((kpi) => relatedIds.has(kpi.orgUnitId));
        const unitReports = reports.filter((report) => relatedIds.has(report.orgUnitId) && report.status === 'approved');
        const unitPlans = actionPlans.filter((plan) => relatedIds.has(plan.orgUnitId));
        const score =
          unitKpis.length
            ? unitKpis.reduce((sum, kpi) => sum + kpi.achievementPercent, 0) / unitKpis.length
            : unitReports.length
              ? unitReports.reduce((sum, report) => sum + report.achievementPercent, 0) / unitReports.length
              : 0;
        return {
          ...unit,
          performanceScore: Number(Math.max(0, Math.min(100, score)).toFixed(2)),
          activePlansCount: unitPlans.length,
        };
      });

      return {
        ...base,
        orgUnits,
        reportingCycles,
        strategicPlans,
        pillars,
        objectives,
        actionPlans,
        activities,
        kpis,
        kpiMeasurements,
        reports,
        evidence,
        donors,
        donorProjects,
        donorExpenditures,
        projectWorkPackages,
        projectActivities,
        projectMilestones,
        projectDeliverables,
        projectBudgetAllocations,
        projectBudgetRevisions,
        projectIndicators,
        projectPhysicalAccomplishments,
        auditSchedules,
        auditAssignments,
        auditScopes,
        performanceEvaluations,
        reportInspections,
        evidenceVerifications,
        auditReports,
        auditReportVersions,
        auditFindings,
        correctiveActions,
        decisions,
        integrations,
        integrationLogs,
        surveys,
        suggestions,
        announcements,
        notifications,
        users,
        academicYears,
        strategicPeriods,
        settings,
        auditTrail,
        loginHistory,
        rolePermissions,
      };
    }
    const snapshot = structuredClone(mockDb.getState());
    const actor = currentActorInfo();
    if (actor.role === 'DONOR_COORDINATOR') {
      const myProjects = snapshot.donorProjects.filter(
        (p) => p.coordinatorId === actor.id || p.coordinatorName === actor.name
      );
      const myProjectIds = new Set(myProjects.map((p) => p.id));
      const myDonorIds = new Set(myProjects.map((p) => p.donorId));
      const myDonors = snapshot.donors.filter(
        (d) => myDonorIds.has(d.id) || d.createdById === actor.id
      );
      const allAllowedDonorIds = new Set(myDonors.map((d) => d.id));
      return {
        ...snapshot,
        donorProjects: myProjects,
        donors: myDonors,
        donorExpenditures: snapshot.donorExpenditures.filter((e) => myProjectIds.has(e.projectId)),
        projectWorkPackages: snapshot.projectWorkPackages.filter((w) => myProjectIds.has(w.projectId)),
        projectActivities: snapshot.projectActivities.filter((a) => myProjectIds.has(a.projectId)),
        projectMilestones: snapshot.projectMilestones.filter((m) => myProjectIds.has(m.projectId)),
        projectDeliverables: snapshot.projectDeliverables.filter((d) => myProjectIds.has(d.projectId)),
        projectBudgetAllocations: snapshot.projectBudgetAllocations.filter((a) => myProjectIds.has(a.projectId)),
        projectBudgetRevisions: snapshot.projectBudgetRevisions.filter((r) => myProjectIds.has(r.projectId)),
        projectIndicators: snapshot.projectIndicators.filter((i) => myProjectIds.has(i.projectId)),
        projectPhysicalAccomplishments: snapshot.projectPhysicalAccomplishments.filter((p) =>
          myProjectIds.has(p.projectId)
        ),
        reports: snapshot.reports.filter(
          (r) => Boolean(r.projectId) && myProjectIds.has(r.projectId as string)
        ),
        evidence: snapshot.evidence.filter(
          (e) =>
            (e.projectId && myProjectIds.has(e.projectId)) ||
            (e.donorId && allAllowedDonorIds.has(e.donorId)) ||
            e.uploadedBy === actor.name
        ),
      };
    }
    if (actor.role === 'AUDITOR') {
      const myAssignments = snapshot.auditAssignments.filter(
        (a) =>
          a.leadAuditorId === actor.id ||
          a.reviewerId === actor.id ||
          a.assignedAuditorIds.includes(actor.id)
      );
      const myAssignIds = new Set(myAssignments.map((a) => a.id));
      const myScopes = snapshot.auditScopes.filter((s) => myAssignIds.has(s.assignmentId));
      const seedUnits = new Set<string>();
      myAssignments.forEach((a) => {
        if (a.orgUnitId) seedUnits.add(a.orgUnitId);
      });
      myScopes.forEach((s) => {
        s.organizationalCoverage.forEach((uid) => seedUnits.add(uid));
      });
      const childrenByParent = new Map<string, string[]>();
      snapshot.orgUnits.forEach((u) => {
        if (u.parentId) {
          childrenByParent.set(u.parentId, [...(childrenByParent.get(u.parentId) || []), u.id]);
        }
      });
      const allowedUnits = new Set<string>();
      const queue = Array.from(seedUnits);
      while (queue.length) {
        const id = queue.pop()!;
        if (allowedUnits.has(id)) continue;
        allowedUnits.add(id);
        (childrenByParent.get(id) || []).forEach((cid) => {
          if (!allowedUnits.has(cid)) queue.push(cid);
        });
      }
      const allowConfidential = myAssignments.some((a) => Boolean(a.allowConfidential));
      const allowStudentRecords = myAssignments.some((a) => Boolean(a.allowStudentRecords));
      const scopedProjects = snapshot.donorProjects.filter((p) => allowedUnits.has(p.orgUnitId));
      const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
      const scopedDonorIds = new Set(scopedProjects.map((p) => p.donorId));
      const scopedDocs = snapshot.evidence.filter(
        (e) =>
          allowedUnits.has(e.orgUnitId) &&
          (!e.isConfidential || allowConfidential) &&
          (!e.projectId || scopedProjectIds.has(e.projectId))
      );
      const scopedDocIds = new Set(scopedDocs.map((d) => d.id));
      return {
        ...snapshot,
        orgUnits: snapshot.orgUnits.filter((u) => allowedUnits.has(u.id) || u.type === 'university'),
        objectives: snapshot.objectives.filter((o) => allowedUnits.has(o.assignedUnitId)),
        actionPlans: snapshot.actionPlans.filter((p) => allowedUnits.has(p.orgUnitId)),
        activities: snapshot.activities.filter((a) => allowedUnits.has(a.orgUnitId)),
        kpis: snapshot.kpis.filter((k) => allowedUnits.has(k.orgUnitId)),
        kpiMeasurements: snapshot.kpiMeasurements.filter((m) =>
          snapshot.kpis.some((k) => k.id === m.kpiId && allowedUnits.has(k.orgUnitId))
        ),
        reports: snapshot.reports.filter((r) => allowedUnits.has(r.orgUnitId)),
        evidence: scopedDocs,
        donors: snapshot.donors.filter((d) => scopedDonorIds.has(d.id)),
        donorProjects: scopedProjects,
        donorExpenditures: snapshot.donorExpenditures.filter((e) => scopedProjectIds.has(e.projectId)),
        auditAssignments: myAssignments,
        auditScopes: myScopes,
        performanceEvaluations: snapshot.performanceEvaluations.filter((e) => allowedUnits.has(e.orgUnitId)),
        reportInspections: snapshot.reportInspections.filter((i) => allowedUnits.has(i.orgUnitId)),
        evidenceVerifications: snapshot.evidenceVerifications.filter((ev) => scopedDocIds.has(ev.documentId)),
        auditFindings: snapshot.auditFindings.filter((f) => allowedUnits.has(f.orgUnitId)),
        correctiveActions: snapshot.correctiveActions.filter((c) => allowedUnits.has(c.orgUnitId)),
        auditReports: snapshot.auditReports.filter(
          (r) =>
            r.preparedBy === actor.name ||
            r.preparedById === actor.id ||
            r.coveredOrgUnitIds.some((uid) => allowedUnits.has(uid))
        ),
        surveys: allowStudentRecords ? snapshot.surveys : [],
        suggestions: allowStudentRecords ? snapshot.suggestions : [],
      };
    }
    return snapshot;
  },

  async getExecutiveAnalytics(): Promise<ExecutiveAnalyticsPayload> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<ExecutiveAnalyticsPayload>('/api/v1/dashboard/executive/analytics');
    }
    return buildExecutiveAnalyticsFallback(mockDb.getState());
  },

  async getAdminDashboardMetrics() {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<Record<string, unknown>>('/api/v1/dashboard/admin');
    }
    const s = mockDb.getState();
    const roleCounts = (Object.keys(DEFAULT_PERMISSION_MATRIX) as ActorRole[]).map((role) => ({
      role,
      count: s.users.filter((u) => u.role === role).length,
    }));
    const orgTypes = Array.from(new Set(s.orgUnits.map((o) => o.type)));
    const orgDistribution = orgTypes.map((type) => ({
      type,
      count: s.orgUnits.filter((o) => o.type === type).length,
    }));
    const monthBucket = new Map<string, number>();
    s.users.forEach((u) => {
      const m = u.createdAt.slice(0, 7) || '2026-12';
      monthBucket.set(m, (monthBucket.get(m) || 0) + 1);
    });
    const monthlyRegistrations = Array.from(monthBucket.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));
    const activityBucket = new Map<string, number>();
    s.auditTrail.forEach((l) => {
      const d = l.timestamp.slice(0, 10) || '2026-12-18';
      activityBucket.set(d, (activityBucket.get(d) || 0) + 1);
    });
    const activityTrends = Array.from(activityBucket.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));
    return {
      totalUsers: s.users.length,
      activeUsers: s.users.filter((u) => u.status === 'active').length,
      inactiveUsers: s.users.filter((u) => u.status === 'inactive' || u.status === 'suspended').length,
      pendingApprovals: s.users.filter((u) => u.status === 'pending').length,
      suspendedUsers: s.users.filter((u) => u.status === 'suspended').length,
      orgUnits: s.orgUnits.length,
      activeStrategicPlans: s.strategicPlans.filter((p) => p.status === 'published' || p.status === 'approved').length,
      activeCycles: s.reportingCycles.length,
      assignedRoles: s.users.length,
      securityAlerts: s.auditTrail.filter((a) => a.severity === 'security').length + s.loginHistory.filter((l) => !l.success).length,
      systemHealth: 'Healthy',
      roleDistribution: roleCounts,
      orgDistribution,
      monthlyRegistrations,
      activityTrends,
    };
  },

  // ---------------- USERS & RBAC ----------------
  async createUser(
    input: Omit<UserAccount, 'id' | 'createdAt' | 'lastLoginAt' | 'avatarInitials'> & { password?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>('/api/v1/users', {
        fullName: input.fullName,
        email: input.email,
        password: input.password,
        role: toBackendRole(input.role),
        orgUnitId: input.orgUnitId || undefined,
        employeeOrStudentId: input.employeeOrStudentId || undefined,
        title: input.title || undefined,
        phone: input.phone || undefined,
        status: input.status.toUpperCase(),
      });
      return normalizeUser(raw);
    }
    const existing = mockDb
      .getState()
      .users.find((u) => u.email.toLowerCase() === input.email.trim().toLowerCase());
    if (existing) {
      throw new Error(`A user with email ${input.email} already exists.`);
    }
    const initials = input.fullName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const created: UserAccount = {
      ...input,
      id: nextMockId('usr'),
      avatarInitials: initials || 'HU',
      lastLoginAt: '',
      createdAt: new Date().toISOString(),
    };
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      draft.users.unshift(created);
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'USER_CREATED',
      entityType: 'UserAccount',
      entityId: created.id,
      summary: `Created user ${created.fullName} (${created.role}).`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return created;
  },

  async updateUser(
    userId: string,
    patch: Partial<Pick<UserAccount, 'fullName' | 'email' | 'employeeOrStudentId' | 'orgUnitId' | 'orgUnitName' | 'title' | 'phone' | 'role' | 'status'>>
  ) {
    if (!ENV.USE_MOCK_API) {
      const payload: Record<string, unknown> = { ...patch };
      if (patch.role) payload.role = toBackendRole(patch.role);
      if (patch.status) payload.status = patch.status.toUpperCase();
      delete payload.orgUnitName;
      const raw = await apiClient.patch<Record<string, unknown>>(`/api/v1/users/${userId}`, payload);
      return normalizeUser(raw);
    }
    const actor = currentActorInfo();
    if (userId === actor.id && patch.status && patch.status !== 'active') {
      throw new Error('Administrators cannot deactivate or suspend their own active session.');
    }
    if (patch.email) {
      const dup = mockDb
        .getState()
        .users.find((u) => u.id !== userId && u.email.toLowerCase() === patch.email!.trim().toLowerCase());
      if (dup) throw new Error(`Email ${patch.email} is already assigned to another user.`);
    }
    let updated!: UserAccount;
    mockDb.update((draft) => {
      const target = draft.users.find((u) => u.id === userId);
      if (!target) throw new Error('User not found');
      Object.assign(target, patch);
      if (patch.orgUnitId) {
        target.orgUnitName =
          draft.orgUnits.find((o) => o.id === patch.orgUnitId)?.name || target.orgUnitName;
      }
      if (patch.fullName) {
        target.avatarInitials = patch.fullName
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
      }
      updated = { ...target };
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'USER_UPDATED',
      entityType: 'UserAccount',
      entityId: userId,
      summary: `Updated profile/assignment for ${updated.fullName}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return updated;
  },

  async updateUserStatus(userId: string, status: UserAccount['status']) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch<UserAccount>(`/api/v1/users/${userId}/status`, {
        status: status.toUpperCase(),
      });
    }
    const actor = currentActorInfo();
    if (userId === actor.id && status !== 'active') {
      throw new Error('Administrators cannot suspend or deactivate their own active account.');
    }
    const target = mockDb.getState().users.find((u) => u.id === userId);
    if (!target) throw new Error('User not found.');
    if (target.status === 'pending' && status === 'active') {
      return this.applyMockApprovalDecision(userId, 'approve');
    }
    mockDb.update((draft) => {
      const row = draft.users.find((u) => u.id === userId);
      if (row) row.status = status;
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'USER_STATUS_UPDATED',
      entityType: 'UserAccount',
      entityId: userId,
      summary: `Updated account ${userId} status to ${status}.`,
      ipAddress: '127.0.0.1',
      severity: status === 'suspended' ? 'security' : 'info',
    });
  },

  applyMockApprovalDecision(userId: string, decision: 'approve' | 'reject') {
    const target = mockDb.getState().users.find((u) => u.id === userId);
    if (!target) throw new Error('User not found.');
    if (target.status !== 'pending') {
      throw new Error(
        `Only pending accounts can be ${decision === 'approve' ? 'approved' : 'rejected'} (current status: ${target.status}).`
      );
    }
    const nextStatus: UserAccount['status'] = decision === 'approve' ? 'active' : 'inactive';
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const row = draft.users.find((u) => u.id === userId);
      if (row) row.status = nextStatus;
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: decision === 'approve' ? 'USER_APPROVED' : 'USER_REJECTED',
      entityType: 'UserAccount',
      entityId: userId,
      summary:
        decision === 'approve'
          ? `Approved account registration for ${target.fullName} (${target.email}).`
          : `Rejected account registration for ${target.fullName} (${target.email}).`,
      ipAddress: '127.0.0.1',
      severity: 'security',
    });
    return { id: userId, status: nextStatus };
  },

  async approveUser(userId: string) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>(`/api/v1/users/${userId}/approve`, {});
      return {
        id: String(raw.id || userId),
        status: String(raw.status || 'active').toLowerCase() as UserAccount['status'],
      };
    }
    return this.applyMockApprovalDecision(userId, 'approve');
  },

  async rejectUser(userId: string) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>(`/api/v1/users/${userId}/reject`, {});
      return {
        id: String(raw.id || userId),
        status: String(raw.status || 'inactive').toLowerCase() as UserAccount['status'],
      };
    }
    return this.applyMockApprovalDecision(userId, 'reject');
  },

  async updateUserRole(userId: string, role: ActorRole) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch<UserAccount>(`/api/v1/users/${userId}/role`, {
        role: toBackendRole(role),
      });
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const targetUser = state.users.find((u) => u.id === userId);
    if (targetUser?.role === 'SYSTEM_ADMIN' && role !== 'SYSTEM_ADMIN') {
      const adminCount = state.users.filter((u) => u.role === 'SYSTEM_ADMIN' && u.status === 'active').length;
      if (userId === actor.id || adminCount <= 1) {
        throw new Error('Cannot remove the last effective System Administrator access.');
      }
    }
    mockDb.update((draft) => {
      const target = draft.users.find((u) => u.id === userId);
      if (target) target.role = role;
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ROLE_ASSIGNED',
      entityType: 'UserAccount',
      entityId: userId,
      summary: `Assigned role ${role} to ${targetUser?.fullName || userId}.`,
      ipAddress: '127.0.0.1',
      severity: 'warning',
    });
  },

  async resetUserPassword(userId: string, newPassword: string) {
    if (newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.post(`/api/v1/users/${userId}/reset-password`, { newPassword });
    }
    const actor = currentActorInfo();
    const target = mockDb.getState().users.find((u) => u.id === userId);
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PASSWORD_RESET_BY_ADMIN',
      entityType: 'UserAccount',
      entityId: userId,
      summary: `Administrator reset credentials for ${target?.email || userId}.`,
      ipAddress: '127.0.0.1',
      severity: 'security',
    });
    return { reset: true };
  },

  async toggleRolePermission(role: ActorRole, resource: ResourceType, action: PermissionAction) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch(`/api/v1/roles/${toBackendRole(role)}/permissions`, {
        resource,
        action,
      });
    }
    const protectedPerms = new Set(['users:view', 'users:update', 'users:approve', 'roles:view', 'roles:update']);
    const current = mockDb.getState().rolePermissions[role][resource] || [];
    if (role === 'SYSTEM_ADMIN' && current.includes(action) && protectedPerms.has(`${resource}:${action}`)) {
      throw new Error(
        `Self-lockout protection: cannot revoke core administrative permission ${resource}:${action} from System Administrator.`
      );
    }
    const actor = currentActorInfo();
    let enabled = false;
    mockDb.update((draft) => {
      const list = draft.rolePermissions[role][resource] || [];
      if (list.includes(action)) {
        draft.rolePermissions[role][resource] = list.filter((a) => a !== action);
        enabled = false;
      } else {
        draft.rolePermissions[role][resource] = [...list, action];
        enabled = true;
      }
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: enabled ? 'ROLE_PERMISSION_GRANTED' : 'ROLE_PERMISSION_REVOKED',
      entityType: 'RolePermission',
      entityId: role,
      summary: `${enabled ? 'Granted' : 'Revoked'} ${resource}:${action} on role ${role}.`,
      ipAddress: '127.0.0.1',
      severity: 'warning',
    });
  },

  async getRoleChangeHistory(): Promise<AuditTrailEntry[]> {
    if (!ENV.USE_MOCK_API) {
      const rows = await apiClient.get<Array<Record<string, unknown>>>('/api/v1/roles/history');
      return rows.map((l) => ({
        id: String(l.id),
        timestamp: String(l.createdAt || ''),
        actorName: String(l.actorName || ''),
        actorRole: 'SYSTEM_ADMIN',
        action: String(l.action || ''),
        entityType: String(l.resourceType || ''),
        entityId: String(l.resourceId || ''),
        summary: String(l.summary || ''),
        ipAddress: String(l.ipAddress || 'Internal'),
        severity: 'warning',
      }));
    }
    return mockDb
      .getState()
      .auditTrail.filter((a) =>
        ['ROLE_ASSIGNED', 'ROLE_PERMISSION_GRANTED', 'ROLE_PERMISSION_REVOKED', 'USER_CREATED', 'USER_STATUS_UPDATED', 'USER_APPROVED', 'USER_REJECTED'].includes(
          a.action
        )
      );
  },

  // ---------------- ORG UNITS & CYCLES ----------------
  async createOrgUnit(
    input: Pick<OrgUnit, 'code' | 'name' | 'type' | 'parentId' | 'headName' | 'staffCount'> &
      Partial<Pick<OrgUnit, 'status' | 'performanceScore' | 'activePlansCount'>>
  ) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>('/api/v1/organization/units', {
        code: input.code,
        name: input.name,
        type: input.type.toUpperCase(),
        parentId: input.parentId || undefined,
        headName: input.headName || undefined,
        staffCount: input.staffCount,
      });
      return normalizeOrgUnit(raw);
    }
    const normalizedCode = input.code.trim().toUpperCase();
    const allUnits = mockDb.getState().orgUnits;
    validateMockOrgUnitPlacement(
      {
        code: normalizedCode,
        name: input.name,
        type: input.type,
        parentId: input.parentId || null,
      },
      allUnits
    );
    const actor = currentActorInfo();
    const created: OrgUnit = {
      id: nextMockId('org'),
      code: normalizedCode,
      name: input.name.trim(),
      type: input.type,
      parentId: input.parentId || null,
      headName: input.headName?.trim() || 'Unassigned',
      staffCount: input.staffCount ?? 0,
      status: input.status ?? 'active',
      performanceScore: input.performanceScore ?? 85,
      activePlansCount: input.activePlansCount ?? 0,
    };
    mockDb.update((draft) => {
      draft.orgUnits.push(created);
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ORG_UNIT_CREATED',
      entityType: 'OrgUnit',
      entityId: created.id,
      summary: `Created organizational unit ${created.code} - ${created.name}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return created;
  },

  async updateOrgUnit(unitId: string, patch: Partial<Omit<OrgUnit, 'id'>>) {
    if (!ENV.USE_MOCK_API) {
      const payload: Record<string, unknown> = {};
      if (patch.code !== undefined) payload.code = patch.code;
      if (patch.name !== undefined) payload.name = patch.name;
      if (patch.type !== undefined) payload.type = patch.type.toUpperCase();
      if (patch.parentId !== undefined) payload.parentId = patch.parentId;
      if (patch.headName !== undefined) payload.headName = patch.headName;
      if (patch.staffCount !== undefined) payload.staffCount = patch.staffCount;
      if (patch.status !== undefined) payload.isActive = patch.status === 'active';
      const raw = await apiClient.patch<Record<string, unknown>>(
        `/api/v1/organization/units/${unitId}`,
        payload
      );
      return normalizeOrgUnit(raw);
    }
    const allUnits = mockDb.getState().orgUnits;
    const existing = allUnits.find((u) => u.id === unitId);
    if (!existing) throw new Error('Organizational unit not found.');
    const nextCode = (patch.code ?? existing.code).trim().toUpperCase();
    const nextName = (patch.name ?? existing.name).trim();
    const nextType = patch.type ?? existing.type;
    const nextParentId = patch.parentId !== undefined ? patch.parentId : existing.parentId;
    validateMockOrgUnitPlacement(
      { code: nextCode, name: nextName, type: nextType, parentId: nextParentId },
      allUnits,
      unitId
    );
    const normalizedPatch: Partial<Omit<OrgUnit, 'id'>> = {
      ...patch,
      code: nextCode,
      name: nextName,
      type: nextType,
      parentId: nextParentId,
    };
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const target = draft.orgUnits.find((u) => u.id === unitId);
      if (target) Object.assign(target, normalizedPatch);
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ORG_UNIT_UPDATED',
      entityType: 'OrgUnit',
      entityId: unitId,
      summary: `Updated organizational unit ${normalizedPatch.code || unitId}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
  },

  async createAcademicYear(input: Omit<AcademicYear, 'id'>) {
    const label = (input.label || '').trim();
    if (!label) {
      throw new Error('Academic year label is required.');
    }
    const startDate = assertIsoDate(input.startDate, 'Academic year start date');
    const endDate = assertIsoDate(input.endDate, 'Academic year end date');
    if (endDate <= startDate) {
      throw new Error('Academic year end date must be after start date.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.post<AcademicYear>('/api/v1/academic-years', {
        label,
        startDate,
        endDate,
        isCurrent: input.isCurrent,
      });
    }
    const existing = mockDb.getState().academicYears;
    if (existing.some((a) => a.label.trim().toLowerCase() === label.toLowerCase())) {
      throw new Error(`Academic year ${label} already exists.`);
    }
    const overlap = existing.find((a) => startDate < a.endDate && endDate > a.startDate);
    if (overlap) {
      throw new Error(
        `Academic year dates ${startDate} to ${endDate} overlap "${overlap.label}" (${overlap.startDate} to ${overlap.endDate}).`
      );
    }
    const created: AcademicYear = {
      ...input,
      label,
      startDate,
      endDate,
      id: nextMockId('ay'),
    };
    mockDb.update((draft) => {
      if (created.isCurrent) {
        draft.academicYears.forEach((a) => {
          a.isCurrent = false;
        });
      }
      draft.academicYears.unshift(created);
    });
    return created;
  },

  async updateAcademicYear(id: string, patch: Partial<Omit<AcademicYear, 'id'>>) {
    if (patch.label !== undefined && !patch.label.trim()) {
      throw new Error('Academic year label is required.');
    }
    const payload: Partial<Omit<AcademicYear, 'id'>> = {};
    if (patch.label !== undefined) payload.label = patch.label.trim();
    if (patch.startDate !== undefined) payload.startDate = assertIsoDate(patch.startDate, 'Academic year start date');
    if (patch.endDate !== undefined) payload.endDate = assertIsoDate(patch.endDate, 'Academic year end date');
    if (patch.isCurrent !== undefined) payload.isCurrent = patch.isCurrent;
    if (!ENV.USE_MOCK_API) {
      if (payload.startDate && payload.endDate && payload.endDate <= payload.startDate) {
        throw new Error('Academic year end date must be after start date.');
      }
      return apiClient.patch<AcademicYear>(`/api/v1/academic-years/${id}`, payload);
    }
    const state = mockDb.getState();
    const existingYear = state.academicYears.find((a) => a.id === id);
    if (!existingYear) throw new Error('Academic year not found.');
    const nextLabel = payload.label ?? existingYear.label;
    if (
      state.academicYears.some(
        (a) => a.id !== id && a.label.trim().toLowerCase() === nextLabel.trim().toLowerCase()
      )
    ) {
      throw new Error(`Academic year ${nextLabel} already exists.`);
    }
    const nextStart = payload.startDate ?? existingYear.startDate;
    const nextEnd = payload.endDate ?? existingYear.endDate;
    if (nextEnd <= nextStart) {
      throw new Error('Academic year end date must be after start date.');
    }
    const overlap = state.academicYears.find(
      (a) => a.id !== id && nextStart < a.endDate && nextEnd > a.startDate
    );
    if (overlap) {
      throw new Error(
        `Academic year dates ${nextStart} to ${nextEnd} overlap "${overlap.label}" (${overlap.startDate} to ${overlap.endDate}).`
      );
    }
    const outside = state.reportingCycles.find(
      (c) =>
        c.academicYear === existingYear.label &&
        (c.startDate < nextStart || c.endDate > nextEnd)
    );
    if (outside) {
      throw new Error(
        `Academic year window must contain its reporting period "${outside.name}" (${outside.startDate} to ${outside.endDate}).`
      );
    }
    mockDb.update((draft) => {
      if (payload.isCurrent) {
        draft.academicYears.forEach((a) => {
          a.isCurrent = false;
        });
      }
      const target = draft.academicYears.find((a) => a.id === id);
      if (target) Object.assign(target, payload);
      const renamedLabel = payload.label;
      if (renamedLabel && renamedLabel !== existingYear.label) {
        draft.reportingCycles.forEach((c) => {
          if (c.academicYear === existingYear.label) c.academicYear = renamedLabel;
        });
      }
    });
  },

  async deleteAcademicYear(id: string) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.delete(`/api/v1/academic-years/${id}`);
    }
    const state = mockDb.getState();
    const year = state.academicYears.find((a) => a.id === id);
    if (!year) throw new Error('Academic year not found.');
    if (state.reportingCycles.some((c) => c.academicYear === year.label)) {
      throw new Error('Cannot delete an academic year that has reporting periods.');
    }
    mockDb.update((draft) => {
      draft.academicYears = draft.academicYears.filter((a) => a.id !== id);
    });
  },

  async createStrategicPeriod(input: Omit<StrategicPeriod, 'id'>) {
    const name = (input.name || '').trim();
    if (!name) {
      throw new Error('Strategic period name is required.');
    }
    if (!Number.isInteger(input.startYear) || !Number.isInteger(input.endYear)) {
      throw new Error('Strategic period start and end years must be whole calendar years.');
    }
    if (input.endYear <= input.startYear) {
      throw new Error('Strategic period end year must be greater than start year.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.post<StrategicPeriod>('/api/v1/strategic-periods', {
        name,
        startYear: input.startYear,
        endYear: input.endYear,
        status: input.status.toUpperCase(),
      });
    }
    const all = mockDb.getState().strategicPeriods;
    if (all.some((s) => s.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new Error(`Strategic period ${name} already exists.`);
    }
    const overlap = all.find((s) => s.startYear <= input.endYear && s.endYear >= input.startYear);
    if (overlap) {
      throw new Error(
        `Strategic period years ${input.startYear}-${input.endYear} overlap "${overlap.name}" (${overlap.startYear}-${overlap.endYear}).`
      );
    }
    const created: StrategicPeriod = { ...input, name, id: nextMockId('sp') };
    mockDb.update((draft) => {
      draft.strategicPeriods.unshift(created);
    });
    return created;
  },

  async updateStrategicPeriod(id: string, patch: Partial<Omit<StrategicPeriod, 'id'>>) {
    const payload: Partial<Omit<StrategicPeriod, 'id'>> = {};
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw new Error('Strategic period name is required.');
      payload.name = patch.name.trim();
    }
    if (patch.startYear !== undefined) payload.startYear = patch.startYear;
    if (patch.endYear !== undefined) payload.endYear = patch.endYear;
    if (patch.status !== undefined) payload.status = patch.status;
    if (
      payload.startYear !== undefined &&
      payload.endYear !== undefined &&
      payload.endYear <= payload.startYear
    ) {
      throw new Error('Strategic period end year must be greater than start year.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch(`/api/v1/strategic-periods/${id}`, {
        ...payload,
        ...(payload.status ? { status: payload.status.toUpperCase() } : {}),
      });
    }
    const state = mockDb.getState();
    const existing = state.strategicPeriods.find((s) => s.id === id);
    if (!existing) throw new Error('Strategic period not found.');
    const nextName = payload.name ?? existing.name;
    if (
      state.strategicPeriods.some(
        (s) => s.id !== id && s.name.trim().toLowerCase() === nextName.trim().toLowerCase()
      )
    ) {
      throw new Error(`Strategic period ${nextName} already exists.`);
    }
    const nextStart = payload.startYear ?? existing.startYear;
    const nextEnd = payload.endYear ?? existing.endYear;
    if (nextEnd <= nextStart) {
      throw new Error('Strategic period end year must be greater than start year.');
    }
    const overlap = state.strategicPeriods.find(
      (s) => s.id !== id && s.startYear <= nextEnd && s.endYear >= nextStart
    );
    if (overlap) {
      throw new Error(
        `Strategic period years ${nextStart}-${nextEnd} overlap "${overlap.name}" (${overlap.startYear}-${overlap.endYear}).`
      );
    }
    mockDb.update((draft) => {
      const target = draft.strategicPeriods.find((s) => s.id === id);
      if (target) Object.assign(target, payload);
    });
  },

  async deleteStrategicPeriod(id: string) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.delete(`/api/v1/strategic-periods/${id}`);
    }
    const state = mockDb.getState();
    const existing = state.strategicPeriods.find((s) => s.id === id);
    if (!existing) throw new Error('Strategic period not found.');
    const actor = currentActorInfo();
    const linked = state.reportingCycles.length;
    if (linked > 0) {
      let archivedPeriod: StrategicPeriod | undefined;
      mockDb.update((draft) => {
        const target = draft.strategicPeriods.find((s) => s.id === id);
        if (target) {
          target.status = 'closed';
          archivedPeriod = { ...target };
        }
      });
      mockDb.addAuditLog({
        actorName: actor.name,
        actorRole: actor.role,
        action: 'STRATEGIC_PERIOD_ARCHIVED',
        entityType: 'StrategicPeriod',
        entityId: id,
        summary: `Archived strategic period ${existing.name} (${linked} linked reporting period(s) preserved).`,
        ipAddress: '127.0.0.1',
        severity: 'warning',
      });
      return archivedPeriod ? { archived: true, period: archivedPeriod } : undefined;
    }
    mockDb.update((draft) => {
      draft.strategicPeriods = draft.strategicPeriods.filter((s) => s.id !== id);
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'STRATEGIC_PERIOD_DELETED',
      entityType: 'StrategicPeriod',
      entityId: id,
      summary: `Deleted strategic period ${existing.name}.`,
      ipAddress: '127.0.0.1',
      severity: 'warning',
    });
    return { deleted: true, id };
  },

  async createReportingCycle(input: Omit<ReportingCycle, 'id'>) {
    const name = (input.name || '').trim();
    if (!name) {
      throw new Error('Reporting cycle name is required.');
    }
    if (!input.startDate || !input.endDate || !input.submissionDeadline) {
      throw new Error('Reporting period start date, end date and submission deadline are required.');
    }
    const startDate = assertIsoDate(input.startDate, 'Reporting period start date');
    const endDate = assertIsoDate(input.endDate, 'Reporting period end date');
    const submissionDeadline = assertIsoDate(input.submissionDeadline, 'Submission deadline');
    if (endDate <= startDate) {
      throw new Error('Reporting period end date must be after start date.');
    }
    if (submissionDeadline < startDate) {
      throw new Error('Submission deadline cannot precede period start date.');
    }
    if (!ENV.USE_MOCK_API) {
      const academicYearId = await resolveLiveAcademicYearId(input.academicYear);
      const payload: Record<string, unknown> = {
        name,
        periodType: input.periodType.toUpperCase(),
        startDate,
        endDate,
        submissionDeadline,
        status: input.status.toUpperCase(),
      };
      if (academicYearId) payload.academicYearId = academicYearId;
      const raw = await apiClient.post<Record<string, unknown>>('/api/v1/reporting-cycles', payload);
      const created = normalizeReportingCycle(raw);
      created.academicYear = input.academicYear;
      return created;
    }
    const state = mockDb.getState();
    if (
      state.academicYears.length > 0 &&
      !state.academicYears.some(
        (a) =>
          a.label.trim().toLowerCase() === (input.academicYear || '').trim().toLowerCase() ||
          a.id === input.academicYear
      )
    ) {
      throw new Error(`Academic year "${input.academicYear || ''}" is not configured.`);
    }
    if (
      state.reportingCycles.some(
        (c) =>
          c.periodType === input.periodType &&
          c.name.trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      throw new Error(`A ${input.periodType} cycle named "${name}" already exists.`);
    }
    const overlap = state.reportingCycles.find(
      (c) => c.periodType === input.periodType && startDate <= c.endDate && endDate >= c.startDate
    );
    if (overlap) {
      throw new Error(
        `The ${input.periodType} dates ${startDate} to ${endDate} overlap "${overlap.name}" (${overlap.startDate} to ${overlap.endDate}).`
      );
    }
    const created: ReportingCycle = {
      ...input,
      name,
      startDate,
      endDate,
      submissionDeadline,
      id: nextMockId('cyc'),
    };
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      draft.reportingCycles.unshift(created);
      if (created.status === 'open') {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['SPDO', 'DEAN', 'DEPARTMENT_HEAD'],
          title: `Reporting Window Opened: ${created.name}`,
          message: `Submission deadline is ${created.submissionDeadline}.`,
          type: 'action_required',
          createdAt: new Date().toISOString(),
          isRead: false,
          linkPath: '/department/reports/create',
        });
      }
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'REPORTING_PERIOD_CREATED',
      entityType: 'ReportingCycle',
      entityId: created.id,
      summary: `Created ${created.periodType} period ${created.name} (deadline ${created.submissionDeadline}).`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return created;
  },

  async updateReportingCycle(cycleId: string, patch: Partial<Omit<ReportingCycle, 'id'>>) {
    if (patch.name !== undefined && !patch.name.trim()) {
      throw new Error('Reporting cycle name is required.');
    }
    const payload: Partial<Omit<ReportingCycle, 'id'>> = {};
    if (patch.academicYear !== undefined) {
      if (!patch.academicYear.trim()) {
        throw new Error('Academic year is required for a reporting period.');
      }
      payload.academicYear = patch.academicYear.trim();
    }
    if (patch.name !== undefined) payload.name = patch.name.trim();
    if (patch.periodType !== undefined) payload.periodType = patch.periodType;
    if (patch.startDate !== undefined) {
      payload.startDate = assertIsoDate(patch.startDate, 'Reporting period start date');
    }
    if (patch.endDate !== undefined) {
      payload.endDate = assertIsoDate(patch.endDate, 'Reporting period end date');
    }
    if (patch.submissionDeadline !== undefined) {
      payload.submissionDeadline = assertIsoDate(patch.submissionDeadline, 'Submission deadline');
    }
    if (patch.status !== undefined) payload.status = patch.status;

    if (payload.startDate && payload.endDate && payload.endDate <= payload.startDate) {
      throw new Error('Reporting period end date must be after start date.');
    }
    if (payload.startDate && payload.submissionDeadline && payload.submissionDeadline < payload.startDate) {
      throw new Error('Submission deadline cannot precede period start date.');
    }

    if (!ENV.USE_MOCK_API) {
      const apiPayload: Record<string, unknown> = {};
      if (payload.name !== undefined) apiPayload.name = payload.name;
      if (payload.periodType !== undefined) apiPayload.periodType = payload.periodType.toUpperCase();
      if (payload.startDate !== undefined) apiPayload.startDate = payload.startDate;
      if (payload.endDate !== undefined) apiPayload.endDate = payload.endDate;
      if (payload.submissionDeadline !== undefined) apiPayload.submissionDeadline = payload.submissionDeadline;
      if (payload.status !== undefined) apiPayload.status = payload.status.toUpperCase();
      if (payload.academicYear !== undefined) {
        const academicYearId = await resolveLiveAcademicYearId(payload.academicYear);
        if (academicYearId) apiPayload.academicYearId = academicYearId;
      }
      return apiClient.patch(`/api/v1/reporting-cycles/${cycleId}`, apiPayload);
    }
    const state = mockDb.getState();
    const existing = state.reportingCycles.find((c) => c.id === cycleId);
    if (!existing) throw new Error('Reporting period not found.');
    const next = { ...existing, ...payload };
    if (
      payload.academicYear !== undefined &&
      state.academicYears.length > 0 &&
      !state.academicYears.some(
        (a) =>
          a.label.trim().toLowerCase() === payload.academicYear!.trim().toLowerCase() ||
          a.id === payload.academicYear
      )
    ) {
      throw new Error(`Academic year "${payload.academicYear}" is not configured.`);
    }
    if (next.endDate <= next.startDate) {
      throw new Error('Reporting period end date must be after start date.');
    }
    if (next.submissionDeadline < next.startDate) {
      throw new Error('Submission deadline cannot precede period start date.');
    }
    if (
      state.reportingCycles.some(
        (c) =>
          c.id !== cycleId &&
          c.periodType === next.periodType &&
          c.name.trim().toLowerCase() === next.name.trim().toLowerCase()
      )
    ) {
      throw new Error(`A ${next.periodType} cycle named "${next.name}" already exists.`);
    }
    const overlap = state.reportingCycles.find(
      (c) =>
        c.id !== cycleId &&
        c.periodType === next.periodType &&
        next.startDate <= c.endDate &&
        next.endDate >= c.startDate
    );
    if (overlap) {
      throw new Error(
        `The ${next.periodType} dates ${next.startDate} to ${next.endDate} overlap "${overlap.name}" (${overlap.startDate} to ${overlap.endDate}).`
      );
    }
    const openedNow = next.status === 'open' && existing.status !== 'open';
    const deadlineChangedWhileOpen =
      next.status === 'open' && next.submissionDeadline !== existing.submissionDeadline;
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const cycle = draft.reportingCycles.find((c) => c.id === cycleId);
      if (cycle) Object.assign(cycle, payload);
      if (openedNow || deadlineChangedWhileOpen) {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['SPDO', 'DEAN', 'DEPARTMENT_HEAD'],
          title: openedNow
            ? `Reporting Window Opened: ${next.name}`
            : `Reporting Deadline Updated: ${next.name}`,
          message: `Submission deadline is ${next.submissionDeadline}.`,
          type: 'action_required',
          createdAt: new Date().toISOString(),
          isRead: false,
          linkPath: '/department/reports/create',
        });
      }
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'REPORTING_PERIOD_UPDATED',
      entityType: 'ReportingCycle',
      entityId: cycleId,
      summary: `Updated reporting period ${next.name} (status: ${next.status}, deadline: ${next.submissionDeadline}).`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
  },

  async deleteReportingCycle(cycleId: string) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.delete(`/api/v1/reporting-cycles/${cycleId}`);
    }
    // Mirror live backend semantics: reporting periods are archived (closed), never hard-deleted.
    mockDb.update((draft) => {
      const cycle = draft.reportingCycles.find((c) => c.id === cycleId);
      if (cycle) cycle.status = 'closed';
    });
  },

  async updateCycleStatus(cycleId: string, status: ReportingCycle['status']) {
    return this.updateReportingCycle(cycleId, { status });
  },

  async sendReportingCycleReminder(cycleId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<{ remindersSent?: number }>(
        `/api/v1/reporting-cycles/${cycleId}/remind`
      );
      notifyLiveMutation();
      return res;
    }
    const state = mockDb.getState();
    const cycle = state.reportingCycles.find((c) => c.id === cycleId);
    if (!cycle) throw new Error('Reporting cycle not found.');
    if (cycle.status !== 'open') {
      throw new Error('Reminders can only be sent for open reporting periods.');
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['SPDO', 'DEAN', 'DEPARTMENT_HEAD'],
        title: `Submission Reminder: ${cycle.name}`,
        message: `${cycle.periodType} reporting cycle ${cycle.name} is open. Submissions are due by ${cycle.submissionDeadline}.`,
        type: 'action_required',
        createdAt: new Date().toISOString(),
        isRead: false,
        linkPath: '/department/reports/create',
      });
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'REPORTING_PERIOD_REMINDER_SENT',
      entityType: 'ReportingCycle',
      entityId: cycle.id,
      summary: `Sent submission reminder for ${cycle.name} (deadline ${cycle.submissionDeadline}).`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return { id: cycle.id, name: cycle.name, submissionDeadline: cycle.submissionDeadline, remindersSent: 3 };
  },

  async updateSystemSettings(patch: Partial<SystemSettings>) {
    const payload = sanitizeSettingsPatch(patch);
    if (Object.keys(payload).length === 0) {
      throw new Error('No configurable settings were provided.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch('/api/v1/settings', payload);
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const next = { ...draft.settings } as unknown as Record<string, unknown>;
      Object.entries(payload).forEach(([key, value]) => {
        next[key] = value;
      });
      draft.settings = next as unknown as SystemSettings;
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'SYSTEM_SETTINGS_UPDATED',
      entityType: 'SystemSettings',
      entityId: 'global',
      summary: `Updated institutional settings: ${Object.keys(payload).join(', ')}.`,
      ipAddress: '127.0.0.1',
      severity: 'warning',
    });
  },

  // ---------------- MONITORING, AUDIT & PROFILE ----------------
  async getSystemMonitoring(): Promise<SystemHealthMetrics> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<SystemHealthMetrics>('/api/v1/monitoring/health');
    }
    const state = mockDb.getState();
    const failedLogins = state.loginHistory.filter((l) => !l.success);
    const failedSyncs = state.integrationLogs.filter((l) => l.status === 'failed');
    return {
      checkedAt: new Date().toISOString(),
      api: {
        status: 'UP',
        uptimeSeconds: 14820,
        nodeVersion: 'v22.x (Dev Preview)',
        environment: 'development',
        responseLatencyMs: 14,
        heapUsedMb: 84,
        rssMemoryMb: 142,
        hostTotalMemMb: 16384,
        hostFreeMemMb: 8920,
      },
      database: {
        status: 'CONNECTED',
        engine: 'TiDB Cloud MySQL (Dev Adapter)',
        sslMode: 'REQUIRED (TLS)',
        databaseName: 'hu_spms',
        version: '8.0.11-TiDB-v8.5.3-serverless',
        latencyMs: 42,
        error: null,
      },
      storage: {
        provider: 'local',
        directoryReady: true,
        physicalFileCount: state.evidence.length,
        physicalBytesUsed: state.evidence.length * 428000,
        registeredDocumentsCount: state.evidence.length,
        registeredDocumentBytes: state.evidence.length * 428000,
      },
      errors: {
        failedLoginCount: failedLogins.length,
        failedSyncCount: failedSyncs.length,
        recentFailures: [
          ...failedLogins.map((f) => ({
            id: f.id,
            source: 'Authentication',
            message: f.failureReason || `Failed sign-in for ${f.email}`,
            timestamp: f.createdAt,
          })),
          ...failedSyncs.map((s) => ({
            id: s.id,
            source: 'Integration Sync',
            message: s.errorMessage || `Sync failed for ${s.systemName}`,
            timestamp: s.timestamp,
          })),
        ],
      },
    };
  },

  async getSecurityEvents(): Promise<SecurityEventEntry[]> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<SecurityEventEntry[]>('/api/v1/security-events');
    }
    const state = mockDb.getState();
    const auditSec: SecurityEventEntry[] = state.auditTrail
      .filter((a) => a.severity === 'security' || a.severity === 'warning')
      .map((a) => ({
        id: a.id,
        source: 'AUDIT',
        eventType: a.action,
        severity: a.severity === 'security' ? 'CRITICAL' : 'WARNING',
        actorName: a.actorName,
        ipAddress: a.ipAddress,
        summary: a.summary,
        createdAt: a.timestamp,
      }));
    const authSec: SecurityEventEntry[] = state.loginHistory
      .filter((l) => !l.success)
      .map((l) => ({
        id: l.id,
        source: 'AUTH',
        eventType: 'LOGIN_FAILED',
        severity: 'CRITICAL',
        actorName: l.email,
        ipAddress: l.ipAddress,
        summary: l.failureReason || `Failed login attempt for ${l.email}`,
        createdAt: l.createdAt,
      }));
    return [...auditSec, ...authSec].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async updateProfile(patch: {
    fullName?: string;
    phone?: string;
    title?: string;
    profileImage?: string;
  }) {
    if (patch.fullName !== undefined && patch.fullName.trim().length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    const normalizedProfileImage =
      patch.profileImage !== undefined ? assertValidProfileImage(patch.profileImage) : undefined;
    if (!ENV.USE_MOCK_API) {
      // The live self-service endpoint only accepts these whitelisted fields.
      // employeeOrStudentId is an administrator-managed identifier and is never sent here.
      const payload = {
        fullName: (patch.fullName ?? '').trim(),
        title: (patch.title ?? '').trim(),
        phone: (patch.phone ?? '').trim(),
        ...(normalizedProfileImage !== undefined ? { profileImage: normalizedProfileImage } : {}),
      };
      const updated = await apiClient.post<Record<string, unknown>>('/api/v1/auth/profile', payload);
      const user = normalizeUser(updated);
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
      return user;
    }
    const actor = currentActorInfo();
    let updatedUser!: UserAccount;
    mockDb.update((draft) => {
      const target = draft.users.find((u) => u.id === actor.id);
      if (target) {
        // Only self-service profile fields are accepted; role, department, email and
        // identifiers remain administrator-managed and can never be changed from here.
        const sanitized: Partial<UserAccount> = {};
        if (patch.fullName !== undefined) sanitized.fullName = patch.fullName.trim();
        if (patch.phone !== undefined) sanitized.phone = patch.phone.trim();
        if (patch.title !== undefined) sanitized.title = patch.title.trim();
        if (normalizedProfileImage !== undefined) sanitized.profileImage = normalizedProfileImage;
        Object.assign(target, sanitized);
        if (sanitized.fullName) {
          target.avatarInitials = sanitized.fullName
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
        }
        updatedUser = { ...target };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedUser));
      }
    });
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PROFILE_UPDATED',
      entityType: 'UserAccount',
      entityId: actor.id,
      summary: `${actor.name} updated their account profile.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return updatedUser;
  },

  async changePassword(currentPassword: string, newPassword: string) {
    if (newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    if (!ENV.USE_MOCK_API) {
      return apiClient.post('/api/v1/auth/change-password', { currentPassword, newPassword });
    }
    if (!currentPassword) {
      throw new Error('Current password is required for verification.');
    }
    const actor = currentActorInfo();
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PASSWORD_CHANGED',
      entityType: 'UserAccount',
      entityId: actor.id,
      summary: `${actor.name} changed their account password.`,
      ipAddress: '127.0.0.1',
      severity: 'security',
    });
    return { updated: true };
  },

  async getMyActivity(): Promise<AuditTrailEntry[]> {
    const actor = currentActorInfo();
    if (!ENV.USE_MOCK_API) {
      const rows = await apiClient.get<Array<Record<string, unknown>>>('/api/v1/auth/activity');
      return rows.map((l) => {
        const isAuditEntry = Boolean(l.action);
        const success = l.success === true || String(l.success).toLowerCase() === 'true';
        const ipAddress = String(l.ipAddress || 'Internal');
        if (isAuditEntry) {
          return {
            id: String(l.id),
            timestamp: String(l.createdAt || ''),
            actorName: String(l.actorName || actor.name),
            actorRole: actor.role,
            action: String(l.action || ''),
            entityType: String(l.resourceType || ''),
            entityId: String(l.resourceId || ''),
            summary: String(l.summary || ''),
            ipAddress,
            severity:
              l.severity === 'CRITICAL'
                ? 'security'
                : l.severity === 'WARNING'
                  ? 'warning'
                  : 'info',
          };
        }
        return {
          id: String(l.id),
          timestamp: String(l.createdAt || ''),
          actorName: String(l.email || actor.name),
          actorRole: actor.role,
          action: success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
          entityType: 'AuthSession',
          entityId: String(l.userId || actor.id),
          summary: success
            ? `Successful sign-in from ${ipAddress}`
            : String(l.failureReason || `Failed sign-in attempt from ${ipAddress}`),
          ipAddress,
          severity: success ? 'info' : 'security',
        };
      });
    }
    const state = mockDb.getState();
    const audits = state.auditTrail.filter((a) => a.actorName === actor.name || a.entityId === actor.id);
    const logins: AuditTrailEntry[] = state.loginHistory
      .filter((l) => l.userId === actor.id || (actor.email && l.email === actor.email))
      .map((l) => ({
        id: l.id,
        timestamp: l.createdAt,
        actorName: l.email,
        actorRole: actor.role,
        action: l.success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
        entityType: 'AuthSession',
        entityId: l.userId || actor.id,
        summary: l.success
          ? `Successful sign-in from ${l.ipAddress || 'unknown IP'}`
          : l.failureReason || `Failed sign-in attempt from ${l.ipAddress || 'unknown IP'}`,
        ipAddress: l.ipAddress || 'Internal',
        severity: l.success ? 'info' : 'security',
      }));
    return [...audits, ...logins]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 20);
  },

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<NotificationPreferences>('/api/v1/notifications/preferences');
    }
    return { ...mockDb.getState().notificationPreferences };
  },

  async updateNotificationPreferences(prefs: NotificationPreferences) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.patch<NotificationPreferences>('/api/v1/notifications/preferences', prefs);
    }
    mockDb.update((draft) => {
      draft.notificationPreferences = { ...prefs };
    });
    return prefs;
  },

  // ---------------- STRATEGIC PLANS, PILLARS, OBJECTIVES, ACTION PLANS ----------------
  async createStrategicPlan(input: Omit<StrategicPlan, 'id' | 'createdAt' | 'updatedAt'>) {
    if (!ENV.USE_MOCK_API) {
      const created = await apiClient.post<StrategicPlan>('/api/v1/strategic-plans', {
        code: input.code,
        title: input.title,
        periodLabel: input.periodLabel,
        startYear: input.startYear,
        endYear: input.endYear,
        summary: input.summary,
        vision: input.vision || undefined,
        mission: input.mission || undefined,
        goals: input.goals?.length ? input.goals : undefined,
      });
      notifyLiveMutation();
      return created;
    }
    const existingPlans = mockDb.getState().strategicPlans;
    if (
      existingPlans.some((plan) => plan.code.trim().toLowerCase() === input.code.trim().toLowerCase())
    ) {
      throw new Error('A strategic plan with this code already exists.');
    }
    if (
      existingPlans.some(
        (plan) =>
          plan.title.trim().toLowerCase() === input.title.trim().toLowerCase() &&
          plan.periodLabel.trim().toLowerCase() === input.periodLabel.trim().toLowerCase()
      )
    ) {
      throw new Error('A strategic plan with this title already exists for the selected period.');
    }
    const now = new Date().toISOString().slice(0, 10);
    const created: StrategicPlan = {
      ...input,
      id: nextMockId('plan'),
      status: input.status || 'draft',
      version: input.version || 'v1.0',
      createdAt: now,
      updatedAt: now,
    };
    mockDb.update((draft) => {
      draft.strategicPlans.unshift(created);
      draft.strategicPlanVersions = draft.strategicPlanVersions || [];
      draft.strategicPlanVersions.unshift({
        id: nextMockId('planv'),
        planId: created.id,
        version: created.version,
        status: created.status,
        changedBy: created.ownerUnit || 'SPDO Planner',
        changedAt: now,
        remarks: 'Initial draft created',
        snapshot: {
          title: created.title,
          summary: created.summary,
          priorities: created.priorities || [],
          outcomes: created.outcomes || [],
          vision: created.vision,
          mission: created.mission,
          goals: created.goals,
        },
      });
    });
    return created;
  },

  async updateStrategicPlan(
    planId: string,
    input: Partial<
      Pick<
        StrategicPlan,
        | 'title'
        | 'periodLabel'
        | 'startYear'
        | 'endYear'
        | 'summary'
        | 'vision'
        | 'mission'
        | 'goals'
        | 'priorities'
        | 'outcomes'
      >
    > & { changeSummary?: string },
    changedBy?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<StrategicPlan>(`/api/v1/strategic-plans/${planId}`, {
        title: input.title,
        periodLabel: input.periodLabel,
        startYear: input.startYear,
        endYear: input.endYear,
        summary: input.summary,
        vision: input.vision,
        mission: input.mission,
        goals: input.goals,
        changeSummary: input.changeSummary,
      });
      notifyLiveMutation();
      return res;
    }
    let updated: StrategicPlan | undefined;
    mockDb.update((draft) => {
      const plan = draft.strategicPlans.find((p) => p.id === planId);
      if (!plan) throw new Error('Strategic plan not found.');
      if (plan.status !== 'draft' && plan.status !== 'returned') {
        throw new Error(
          'Only draft or returned strategic plans can be edited. Approved and published plans are locked for version integrity.'
        );
      }
      const nextEnd = input.endYear ?? plan.endYear;
      const nextStart = input.startYear ?? plan.startYear;
      if (nextEnd <= nextStart) throw new Error('End year must be greater than start year.');
      const currentVersion = /^v(\d+)\.(\d+)/i.exec(plan.version || 'v1.0');
      const nextVersion = currentVersion
        ? `v${currentVersion[1]}.${Number(currentVersion[2]) + 1}`
        : 'v1.1';
      Object.assign(plan, {
        title: input.title ?? plan.title,
        periodLabel: input.periodLabel ?? plan.periodLabel,
        startYear: nextStart,
        endYear: nextEnd,
        summary: input.summary ?? plan.summary,
        vision: input.vision ?? plan.vision,
        mission: input.mission ?? plan.mission,
        goals: input.goals ?? plan.goals,
        priorities: input.priorities ?? plan.priorities,
        outcomes: input.outcomes ?? plan.outcomes,
        version: nextVersion,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
      draft.strategicPlanVersions = draft.strategicPlanVersions || [];
      draft.strategicPlanVersions.unshift({
        id: nextMockId('planv'),
        planId: plan.id,
        version: nextVersion,
        status: plan.status,
        changedBy: changedBy || plan.ownerUnit || 'SPDO Planner',
        changedAt: plan.updatedAt,
        remarks: input.changeSummary?.trim() || 'Plan details updated',
        snapshot: {
          title: plan.title,
          summary: plan.summary,
          priorities: plan.priorities,
          outcomes: plan.outcomes,
          vision: plan.vision,
          mission: plan.mission,
          goals: plan.goals,
        },
      });
      updated = { ...plan };
    });
    return updated;
  },

  async listStrategicPlanVersions(planId: string): Promise<StrategicPlanVersion[]> {
    if (!ENV.USE_MOCK_API) {
      const rows = await apiClient.get<Array<Record<string, unknown>>>(
        `/api/v1/strategic-plans/${planId}/versions`
      );
      return rows.map((v) => ({
        id: String(v.id),
        planId: String(v.strategicPlanId || planId),
        version: String(v.versionLabel || 'v1.0'),
        status: String(v.status || 'draft').toLowerCase() as StrategicPlan['status'],
        changedBy: String(v.changedById || 'System'),
        changedAt: String(v.createdAt || '').slice(0, 10),
        remarks: String(v.remarks || ''),
        snapshot: (v.snapshotJson as StrategicPlanVersion['snapshot']) || undefined,
      }));
    }
    return (mockDb.getState().strategicPlanVersions || [])
      .filter((v) => v.planId === planId)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  },

  async updateStrategicPlanStatus(
    planId: string,
    status: StrategicPlan['status'],
    approvedBy?: string,
    remarks?: string,
    changedBy?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/strategic-plans/${planId}/status`, {
        status: status.toUpperCase(),
        remarks: remarks || (approvedBy ? `Updated by ${approvedBy}` : undefined),
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const plan = draft.strategicPlans.find((p) => p.id === planId);
      if (!plan) throw new Error('Strategic plan not found.');
      const allowed: Record<StrategicPlan['status'], StrategicPlan['status'][]> = {
        draft: ['under_review'],
        under_review: ['approved', 'returned'],
        returned: ['under_review'],
        approved: ['published', 'archived'],
        published: ['archived'],
        archived: [],
      };
      if (!allowed[plan.status]?.includes(status)) {
        throw new Error(`Invalid plan transition from ${plan.status} to ${status}.`);
      }
      const note = remarks?.trim();
      if (status === 'returned' && (!note || note.length < 5)) {
        throw new Error('A review comment of at least 5 characters is required to return a plan.');
      }
      const today = new Date().toISOString().slice(0, 10);
      plan.status = status;
      plan.updatedAt = today;
      if (status === 'returned') plan.reviewComment = note;
      if (status === 'under_review') plan.reviewComment = undefined;
      if (status === 'under_review') plan.submittedAt = today;
      if (status === 'approved' && approvedBy) plan.approvedBy = approvedBy;
      if (status === 'published') plan.publishedAt = today;
      draft.strategicPlanVersions = draft.strategicPlanVersions || [];
      draft.strategicPlanVersions.unshift({
        id: nextMockId('planv'),
        planId: plan.id,
        version: plan.version,
        status,
        changedBy: changedBy || approvedBy || plan.ownerUnit || 'SPDO Planner',
        changedAt: today,
        remarks: note || `Transitioned to ${status}`,
        snapshot: {
          title: plan.title,
          summary: plan.summary,
          priorities: plan.priorities,
          outcomes: plan.outcomes,
          vision: plan.vision,
          mission: plan.mission,
          goals: plan.goals,
        },
      });
    });
  },

  async createPillar(input: Omit<StrategicPillar, 'id'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<StrategicPillar>('/api/v1/strategic-pillars', {
        strategicPlanId: input.planId,
        code: input.code,
        title: input.title,
        description: input.description,
        weightPercent: input.weightPercent,
        leadUnitId: input.leadUnitId || undefined,
      });
      notifyLiveMutation();
      return res;
    }
    const created: StrategicPillar = { ...input, id: nextMockId('pil') };
    mockDb.update((draft) => {
      draft.pillars.push(created);
    });
    return created;
  },

  async createObjective(input: Omit<StrategicObjective, 'id'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<StrategicObjective>('/api/v1/strategic-objectives', {
        strategicPlanId: input.planId,
        pillarId: input.pillarId,
        code: input.code,
        title: input.title,
        description: input.description,
        expectedOutcome: input.expectedOutcome,
        assignedUnitId: input.assignedUnitId,
        targetPercent: input.targetPercent,
        baselinePercent: input.baselinePercent,
        deadline: input.deadline,
      });
      notifyLiveMutation();
      return res;
    }
    const created: StrategicObjective = { ...input, id: nextMockId('obj') };
    mockDb.update((draft) => {
      draft.objectives.push(created);
    });
    return created;
  },

  async updateObjectiveProgress(objectiveId: string, progressPercent: number, comment?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/strategic-objectives/${objectiveId}/progress`, {
        progressPercent,
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const objective = draft.objectives.find((o) => o.id === objectiveId);
      if (!objective) throw new Error('Strategic objective not found');
      const pct = Math.max(0, Math.min(100, Number(progressPercent)));
      const trimmed = (comment || '').trim();
      if (trimmed && trimmed.length < 3) throw new Error('Management comment must be at least 3 characters.');
      objective.achievementPercent = pct;
      objective.status = pct >= 100 ? 'completed' : pct >= 85 ? 'on_track' : pct >= 70 ? 'at_risk' : 'delayed';
      if (trimmed) objective.managementComment = trimmed;
      objective.progressUpdatedBy = actor.name;
      objective.progressUpdatedAt = new Date().toISOString().slice(0, 10);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'OBJECTIVE_PROGRESS_UPDATED',
        entityType: 'StrategicObjective',
        entityId: objective.id,
        summary: `Recorded progress ${pct}% for objective ${objective.code}${trimmed ? ` — ${trimmed}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['DEPARTMENT_HEAD'],
        title: 'Objective Progress Updated',
        message: `${actor.name} recorded ${pct}% progress on ${objective.code}: ${objective.title}.`,
        type: 'info',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/department/objectives',
      });
    });
  },

  async createActionPlan(input: Omit<ActionPlan, 'id'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ActionPlan>('/api/v1/action-plans', {
        objectiveId: input.objectiveId,
        orgUnitId: input.orgUnitId,
        title: input.title,
        periodType: input.periodType.toUpperCase(),
        plannedStart: input.startDate,
        plannedEnd: input.endDate,
        budgetAllocatedEtb: input.budgetAllocatedEtb,
      });
      notifyLiveMutation();
      return res;
    }
    const created: ActionPlan = { ...input, id: nextMockId('ap') };
    mockDb.update((draft) => {
      draft.actionPlans.unshift(created);
    });
    return created;
  },

  async createActivity(input: Omit<PlanActivity, 'id'>) {
    if (!ENV.USE_MOCK_API) {
      const statusMap: Record<string, string> = {
        pending: 'PENDING',
        in_progress: 'IN_PROGRESS',
        completed: 'COMPLETED',
        delayed: 'DELAYED',
        overdue: 'OVERDUE',
        cancelled: 'CANCELLED',
      };
      const res = await apiClient.post<PlanActivity>('/api/v1/activities', {
        actionPlanId: input.actionPlanId,
        orgUnitId: input.orgUnitId,
        title: input.title,
        milestone: input.milestone,
        deliverable: input.deliverable,
        targetValue: input.targetValue,
        actualValue: input.actualValue,
        startDate: input.startDate,
        dueDate: input.dueDate,
        status: statusMap[input.status] || String(input.status).toUpperCase(),
        responsibleUserId: input.responsibleUserId,
        progressPercent: input.progressPercent,
        evidenceIds: input.evidenceIds,
        challenges: input.challenges,
        correctiveActions: input.correctiveActions,
        completionNotes: input.completionNotes,
      });
      notifyLiveMutation();
      return res;
    }

    const actor = currentActorInfo();
    const title = (input.title || '').trim();
    const milestone = (input.milestone || '').trim();
    const deliverable = (input.deliverable || '').trim();
    const targetValue = (input.targetValue || '').trim();
    if (title.length < 3) throw new Error('Activity title must be at least 3 characters.');
    if (!milestone) throw new Error('Activity milestone is required.');
    if (!deliverable) throw new Error('Activity deliverable is required.');
    if (!targetValue) throw new Error('Activity target value is required.');
    const status = normalizeMockActivityStatus(
      input.status || (input.progressPercent && input.progressPercent > 0 ? 'in_progress' : 'pending')
    );
    if (!input.dueDate) throw new Error('Due date is required.');
    assertIsoDateString(input.dueDate, 'Due date');
    if (input.startDate) {
      assertIsoDateString(input.startDate, 'Start date');
      if (input.startDate > input.dueDate) throw new Error('Start date cannot be after the due date.');
    }
    const evidenceIds = Array.from(new Set((input.evidenceIds || []).filter(Boolean)));
    let created!: PlanActivity;
    mockDb.update((draft) => {
      const plan = draft.actionPlans.find((ap) => ap.id === input.actionPlanId);
      if (!plan) throw new Error('Action plan not found.');
      const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
      if (isDeptHead) {
        if (actor.orgUnitId && plan.orgUnitId !== actor.orgUnitId) {
          throw new Error('Activity must be created under an action plan of your own department.');
        }
        if (actor.orgUnitId && input.orgUnitId && input.orgUnitId !== actor.orgUnitId) {
          throw new Error('You can only create activities for your own department.');
        }
      }
      assertMockEvidenceIds(draft, evidenceIds, plan.orgUnitId);
      const actualValue = (input.actualValue || '').trim() || '0';
      const completionNotes = (input.completionNotes || '').trim() || undefined;
      if (isDeptHead && status === 'completed') {
        assertMockActivityCompletion({ completionNotes, evidenceIds, actualValue });
      }
      created = {
        ...input,
        id: nextMockId('act'),
        orgUnitId: plan.orgUnitId,
        orgUnitName: plan.orgUnitName,
        title,
        milestone,
        deliverable,
        targetValue,
        actualValue,
        status,
        startDate: input.startDate || plan.startDate,
        ownerName: input.ownerName || actor.name,
        responsibleUserId: input.responsibleUserId,
        progressPercent: input.progressPercent ?? (status === 'completed' ? 100 : 0),
        evidenceIds: evidenceIds.length ? evidenceIds : undefined,
        challenges: input.challenges?.trim() || undefined,
        correctiveActions: input.correctiveActions?.trim() || undefined,
        completionNotes,
        completedAt: status === 'completed' ? new Date().toISOString().slice(0, 10) : undefined,
      };
      draft.activities.unshift(created);
      syncMockPlanProgress(draft, plan.id);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'ACTIVITY_CREATED',
        entityType: 'PlanActivity',
        entityId: created.id,
        summary: `Added activity ${created.title} (${status}) due ${created.dueDate}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async updateActivityStatus(
    activityId: string,
    status: PlanActivity['status'] | undefined,
    actualValue?: string,
    extras?: {
      progressPercent?: number;
      evidenceIds?: string[];
      verified?: boolean;
      verifiedBy?: string;
      title?: string;
      milestone?: string;
      deliverable?: string;
      targetValue?: string;
      startDate?: string;
      dueDate?: string;
      responsibleUserId?: string;
      challenges?: string;
      correctiveActions?: string;
      completionNotes?: string;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const statusMap: Record<string, string> = {
        pending: 'PENDING',
        in_progress: 'IN_PROGRESS',
        completed: 'COMPLETED',
        delayed: 'DELAYED',
        overdue: 'OVERDUE',
        cancelled: 'CANCELLED',
      };
      const res = await apiClient.patch(`/api/v1/activities/${activityId}`, {
        status: status ? statusMap[status] || String(status).toUpperCase() : undefined,
        actualValue,
        progressPercent: extras?.progressPercent,
        evidenceIds: extras?.evidenceIds,
        verified: extras?.verified,
        title: extras?.title,
        milestone: extras?.milestone,
        deliverable: extras?.deliverable,
        targetValue: extras?.targetValue,
        startDate: extras?.startDate,
        dueDate: extras?.dueDate,
        responsibleUserId: extras?.responsibleUserId,
        challenges: extras?.challenges,
        correctiveActions: extras?.correctiveActions,
        completionNotes: extras?.completionNotes,
      });
      notifyLiveMutation();
      return res;
    }

    const actor = currentActorInfo();
    let updated!: PlanActivity;
    mockDb.update((draft) => {
      const act = draft.activities.find((a) => a.id === activityId);
      if (!act) throw new Error('Activity not found.');
      const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
      if (isDeptHead && actor.orgUnitId && act.orgUnitId !== actor.orgUnitId) {
        throw new Error('You can only update activities in your own department.');
      }
      const nextStatus = status ? normalizeMockActivityStatus(status) : normalizeMockActivityStatus(act.status);
      const nextTitle = extras?.title !== undefined ? extras.title.trim() : act.title;
      if (nextTitle.length < 3) throw new Error('Activity title must be at least 3 characters.');
      const nextMilestone = extras?.milestone !== undefined ? extras.milestone.trim() : act.milestone;
      if (!nextMilestone) throw new Error('Activity milestone is required.');
      const nextDeliverable = extras?.deliverable !== undefined ? extras.deliverable.trim() : act.deliverable;
      if (!nextDeliverable) throw new Error('Activity deliverable is required.');
      const nextTarget = extras?.targetValue !== undefined ? extras.targetValue.trim() : act.targetValue;
      if (!nextTarget) throw new Error('Activity target value is required.');
      const nextStart = extras?.startDate !== undefined ? extras.startDate || undefined : act.startDate;
      const nextDue = extras?.dueDate !== undefined ? extras.dueDate : act.dueDate;
      if (nextDue) assertIsoDateString(String(nextDue).slice(0, 10), 'Due date');
      if (nextStart) {
        assertIsoDateString(String(nextStart).slice(0, 10), 'Start date');
        if (nextDue && nextStart > nextDue) throw new Error('Start date cannot be after the due date.');
      }
      const nextEvidence =
        extras?.evidenceIds !== undefined
          ? Array.from(new Set(extras.evidenceIds.filter(Boolean)))
          : [...(act.evidenceIds || [])];
      if (extras?.evidenceIds !== undefined) {
        assertMockEvidenceIds(draft, nextEvidence, act.orgUnitId);
      }
      const nextActual = actualValue !== undefined ? String(actualValue).trim() : String(act.actualValue || '0');
      const nextNotes =
        extras?.completionNotes !== undefined ? extras.completionNotes.trim() : act.completionNotes || '';
      if (isDeptHead && nextStatus === 'completed') {
        assertMockActivityCompletion({
          completionNotes: nextNotes,
          evidenceIds: nextEvidence,
          actualValue: nextActual,
        });
      }
      act.status = nextStatus;
      act.title = nextTitle;
      act.milestone = nextMilestone;
      act.deliverable = nextDeliverable;
      act.targetValue = nextTarget;
      act.actualValue = nextActual || '0';
      act.startDate = nextStart;
      act.dueDate = nextDue;
      if (extras?.responsibleUserId !== undefined) act.responsibleUserId = extras.responsibleUserId;
      if (extras?.challenges !== undefined) act.challenges = extras.challenges.trim() || undefined;
      if (extras?.correctiveActions !== undefined) act.correctiveActions = extras.correctiveActions.trim() || undefined;
      act.completionNotes = nextNotes || undefined;
      act.evidenceIds = nextEvidence.length ? nextEvidence : undefined;
      if (extras?.progressPercent !== undefined) act.progressPercent = extras.progressPercent;
      else if (nextStatus === 'completed') act.progressPercent = 100;
      act.completedAt = nextStatus === 'completed' ? act.completedAt || new Date().toISOString().slice(0, 10) : undefined;
      if (extras?.verified) {
        act.verifiedBy = extras.verifiedBy || 'SPDO Verification';
        act.verifiedAt = new Date().toISOString().slice(0, 10);
      }
      updated = act;
      syncMockPlanProgress(draft, act.actionPlanId);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: extras?.verified
          ? 'ACTIVITY_VERIFIED'
          : nextStatus === 'completed'
            ? 'ACTIVITY_COMPLETED'
            : 'ACTIVITY_UPDATED',
        entityType: 'PlanActivity',
        entityId: act.id,
        summary: `Updated activity ${act.title} (${nextStatus}, ${Number(act.progressPercent || 0)}%)${nextNotes ? ` - ${nextNotes}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return updated;
  },

  async getActivityHistory(activityId: string) {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<Array<{ id: string; action: string; actorName: string; createdAt: string; summary: string }>>(
        `/api/v1/activities/${activityId}/history`
      );
    }
    const state = mockDb.getState();
    const activity = state.activities.find((a) => a.id === activityId);
    if (!activity) throw new Error('Activity not found.');
    const actor = currentActorInfo();
    if (actor.role === 'DEPARTMENT_HEAD' && actor.orgUnitId && activity.orgUnitId !== actor.orgUnitId) {
      throw new Error('You can only view history for activities in your own department.');
    }
    return state.auditTrail
      .filter((entry) => entry.entityType === 'PlanActivity' && entry.entityId === activityId)
      .map((entry) => ({
        id: entry.id,
        action: entry.action,
        actorName: entry.actorName,
        createdAt: entry.timestamp,
        summary: entry.summary,
      }));
  },

  async sendActivityFeedback(activityId: string, type: 'progress_update' | 'corrective_action', comment: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/activities/${activityId}/feedback`, { type, comment });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (comment.trim().length < 5) throw new Error('Feedback comment must be at least 5 characters.');
    mockDb.update((draft) => {
      const activity = draft.activities.find((a) => a.id === activityId);
      if (!activity) throw new Error('Activity not found');
      activity.managerComment = comment.trim();
      activity.feedbackType = type;
      activity.feedbackAt = new Date().toISOString().slice(0, 10);
      activity.feedbackBy = actor.name;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: type === 'corrective_action' ? 'ACTIVITY_CORRECTIVE_ACTION' : 'ACTIVITY_UPDATE_REQUESTED',
        entityType: 'PlanActivity',
        entityId: activity.id,
        summary: `${type === 'corrective_action' ? 'Issued corrective action' : 'Requested progress update'} for ${activity.title}: ${comment.trim()}`,
        ipAddress: '127.0.0.1',
        severity: type === 'corrective_action' ? 'warning' : 'info',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['DEPARTMENT_HEAD'],
        title: type === 'corrective_action' ? 'Corrective Action Required' : 'Progress Update Requested',
        message: `${actor.name} sent feedback on "${activity.title}": ${comment.trim()}`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/department/action-plans/activities',
      });
    });
  },

  // ---------------- KPIS & MEASUREMENTS ----------------
  async createKPI(input: Omit<KPIDefinition, 'id' | 'lastMeasuredAt'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<KPIDefinition>('/api/v1/kpis', {
        code: input.code,
        name: input.title,
        objectiveId: input.objectiveId,
        orgUnitId: input.orgUnitId,
        measurementUnit: input.unitLabel || '%',
        measurementType: input.unitType.toUpperCase(),
        baselineValue: input.baselineValue,
        annualTarget: input.annualTarget,
        q1Target: input.q1Target,
        q2Target: input.q2Target,
        q3Target: input.q3Target,
        q4Target: input.q4Target,
        description: input.description || undefined,
        direction: input.direction || 'higher_is_better',
      });
      notifyLiveMutation();
      return res;
    }
    const created: KPIDefinition = {
      ...input,
      id: nextMockId('kpi'),
      lastMeasuredAt: new Date().toISOString().slice(0, 10),
    };
    mockDb.update((draft) => {
      draft.kpis.unshift(created);
    });
    return created;
  },

  async recordKPIMeasurement(
    kpiId: string,
    measurement: Omit<KPIMeasurement, 'id' | 'kpiId' | 'recordedAt' | 'achievementPercent' | 'supersedesId'> & {
      correctionOfId?: string;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/kpis/${kpiId}/measurements`, {
        periodLabel: measurement.periodLabel,
        recordedValue: measurement.recordedValue,
        targetValue: measurement.targetValue,
        notes: measurement.notes,
        evidenceId: measurement.evidenceId,
        correctionOfId: measurement.correctionOfId,
      });
      notifyLiveMutation();
      return res;
    }

    const actor = currentActorInfo();
    const periodLabel = (measurement.periodLabel || '').trim();
    if (!periodLabel) throw new Error('Reporting period is required.');
    if (!Number.isFinite(Number(measurement.recordedValue)) || Number(measurement.recordedValue) < 0) {
      throw new Error('Recorded value must be a non-negative number.');
    }
    if (!Number.isFinite(Number(measurement.targetValue)) || Number(measurement.targetValue) < 0) {
      throw new Error('Target value must be a non-negative number.');
    }

    mockDb.update((draft) => {
      const kpi = draft.kpis.find((k) => k.id === kpiId);
      if (!kpi) throw new Error('KPI not found.');
      const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
      if (isDeptHead && actor.orgUnitId && kpi.orgUnitId !== actor.orgUnitId) {
        throw new Error('You can only record measurements for KPIs assigned to your own department.');
      }
      const evidenceId = (measurement.evidenceId || '').trim() || undefined;
      if (evidenceId) {
        const doc = draft.evidence.find((e) => e.id === evidenceId);
        if (!doc) throw new Error('Supporting evidence document was not found.');
        if (doc.orgUnitId !== kpi.orgUnitId) {
          throw new Error('Supporting evidence must belong to the same department as the KPI.');
        }
        if (doc.verificationStatus === 'rejected') {
          throw new Error('Rejected evidence cannot be attached to a KPI measurement.');
        }
      }

      // Duplicate guard: a KPI can only have one measurement per reporting period,
      // unless a correction is recorded against a measurement returned for revision.
      const samePeriod = draft.kpiMeasurements.filter(
        (m) => m.kpiId === kpiId && normalizePeriodKey(m.periodLabel) === normalizePeriodKey(periodLabel)
      );
      let correctionOf: KPIMeasurement | undefined;
      if (samePeriod.length) {
        const correctionId = (measurement.correctionOfId || '').trim();
        if (!correctionId) {
          throw new Error(
            `A measurement for ${kpi.code} in "${periodLabel}" already exists. Correct the returned measurement instead of recording a duplicate.`
          );
        }
        correctionOf = samePeriod.find((m) => m.id === correctionId);
        if (!correctionOf) {
          throw new Error('A correction must reference an existing measurement for the same KPI and reporting period.');
        }
        if (correctionOf.verificationStatus !== 'returned') {
          throw new Error('Only a measurement returned for correction can be revised for the same reporting period.');
        }
        if (draft.kpiMeasurements.some((m) => m.supersedesId === correctionOf!.id)) {
          throw new Error('A correction for this returned measurement has already been recorded.');
        }
      } else if (measurement.correctionOfId) {
        throw new Error('The measurement being corrected was not found for this KPI and reporting period.');
      }

      const direction = kpi.direction || 'higher_is_better';
      const measurementType = kpi.unitType || 'number';
      let rawPct = 0;
      if (measurementType === 'binary') {
        rawPct = measurement.recordedValue >= 1 ? 100 : 0;
      } else if (measurementType === 'milestone') {
        rawPct = measurement.targetValue <= 0
          ? (measurement.recordedValue > 0 ? 100 : 0)
          : (measurement.recordedValue / measurement.targetValue) * 100;
      } else if (direction === 'lower_is_better') {
        if (measurement.recordedValue <= measurement.targetValue) {
          rawPct = 100;
        } else if (kpi.baselineValue > measurement.targetValue) {
          const span = kpi.baselineValue - measurement.targetValue;
          rawPct = Math.max(0, ((kpi.baselineValue - measurement.recordedValue) / span) * 100);
        } else {
          rawPct = measurement.targetValue === 0
            ? 0
            : Math.max(0, (measurement.targetValue / measurement.recordedValue) * 100);
        }
      } else if (measurement.targetValue === 0) {
        rawPct = measurement.recordedValue > 0 ? 100 : 0;
      } else {
        rawPct = (measurement.recordedValue / measurement.targetValue) * 100;
      }
      const pct = Number(Math.max(0, Math.min(200, rawPct)).toFixed(2));
      const { correctionOfId: _correctionOfId, ...cleanMeasurement } = measurement;
      const entry: KPIMeasurement = {
        ...cleanMeasurement,
        evidenceId,
        periodLabel,
        id: nextMockId('km'),
        kpiId,
        achievementPercent: pct,
        recordedAt: new Date().toISOString().slice(0, 10),
        recordedBy: measurement.recordedBy || actor.name,
        verificationStatus: 'pending',
        supersedesId: correctionOf?.id,
      };
      draft.kpiMeasurements.unshift(entry);
      kpi.currentActual = measurement.recordedValue;
      kpi.achievementPercent = pct;
      kpi.lastMeasuredAt = entry.recordedAt;
      kpi.status =
        pct >= 100 ? 'exceeding' : pct >= 80 ? 'on_track' : pct >= 60 ? 'warning' : 'critical';
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: correctionOf ? 'KPI_MEASUREMENT_REVISED' : 'KPI_MEASURED',
        entityType: 'KPI',
        entityId: kpi.id,
        summary: `${correctionOf ? 'Recorded revised' : 'Recorded'} ${measurement.recordedValue} (${pct}%) for ${kpi.code} [${periodLabel}]${correctionOf ? ` superseding ${correctionOf.id}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async validateKpiMeasurement(
    kpiId: string,
    decision: 'validated' | 'returned',
    comment?: string,
    measurementId?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/kpis/${kpiId}/validate`, { decision, comment, measurementId });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const trimmed = (comment || '').trim();
    if (decision === 'returned' && trimmed.length < 5) {
      throw new Error('A correction comment (at least 5 characters) is required when returning a KPI actual.');
    }
    mockDb.update((draft) => {
      const kpi = draft.kpis.find((k) => k.id === kpiId);
      if (!kpi) throw new Error('KPI not found');
      const history = draft.kpiMeasurements
        .filter((m) => m.kpiId === kpiId)
        .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
      const measurement = measurementId
        ? draft.kpiMeasurements.find((m) => m.id === measurementId && m.kpiId === kpiId)
        : history[0];
      if (!measurement) throw new Error('KPI measurement not found');
      if (measurement.verificationStatus === 'validated') {
        throw new Error('This KPI measurement has already been validated.');
      }
      measurement.verificationStatus = decision;
      measurement.verifiedBy = actor.name;
      measurement.verifiedAt = new Date().toISOString().slice(0, 10);
      measurement.reviewComment = trimmed || undefined;
      if (decision === 'validated') {
        kpi.currentActual = measurement.recordedValue;
        kpi.achievementPercent = measurement.achievementPercent;
      } else {
        const lastValid = draft.kpiMeasurements
          .filter((m) => m.kpiId === kpiId && m.verificationStatus === 'validated')
          .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)))[0];
        kpi.currentActual = lastValid ? lastValid.recordedValue : kpi.baselineValue;
        kpi.achievementPercent = lastValid ? lastValid.achievementPercent : 0;
      }
      kpi.lastMeasuredAt = measurement.recordedAt;
      kpi.status =
        kpi.achievementPercent >= 100 ? 'exceeding' : kpi.achievementPercent >= 80 ? 'on_track' : kpi.achievementPercent >= 60 ? 'warning' : 'critical';
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: decision === 'validated' ? 'KPI_ACTUAL_VALIDATED' : 'KPI_ACTUAL_RETURNED',
        entityType: 'KPI',
        entityId: kpi.id,
        summary: `${decision === 'validated' ? 'Validated' : 'Returned'} ${kpi.code} actual (${measurement.recordedValue}) for ${measurement.periodLabel}${trimmed ? ` — ${trimmed}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: decision === 'validated' ? 'info' : 'warning',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['DEPARTMENT_HEAD'],
        title: decision === 'validated' ? 'KPI Actual Validated' : 'KPI Actual Returned for Correction',
        message: `${kpi.code} (${kpi.title}) ${measurement.periodLabel} actual was ${decision === 'validated' ? 'validated' : `returned: ${trimmed}`}.`,
        type: decision === 'validated' ? 'success' : 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/department/kpis/actuals',
      });
    });
  },

  // ---------------- PERFORMANCE REPORTS & EVIDENCE ----------------
  async saveReport(
    input: Omit<PerformanceReport, 'id' | 'code' | 'submittedAt' | 'version'> & { id?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const saved = await apiClient.post<PerformanceReport>('/api/v1/reports', {
        id: input.id,
        title: input.title,
        reportType: (input.reportType === 'institutional' || input.reportType === 'donor'
          ? 'ANNUAL'
          : input.reportType.toUpperCase()),
        reportingPeriodLabel: input.reportingPeriod,
        objectiveId: input.objectiveId || undefined,
        kpiId: input.kpiId || undefined,
        projectId: input.projectId || undefined,
        donorReportCategory: input.donorReportCategory?.toUpperCase() || undefined,
        financialSummaryJson: input.financialSummary || undefined,
        physicalSummaryJson: input.physicalSummary || undefined,
        riskAssessment: input.riskAssessment || undefined,
        lessonsLearned: input.lessonsLearned || undefined,
        recommendations: input.recommendations || undefined,
        expectedRemainingOutputs: input.expectedRemainingOutputs || undefined,
        milestoneProgress: input.milestoneProgress || undefined,
        deliverableStatus: input.deliverableStatus || undefined,
        donorTemplateRef: input.donorTemplateRef || undefined,
        plannedTarget: input.plannedTarget,
        actualAchievement: input.actualAchievement,
        activitiesCompleted: input.activitiesCompleted,
        challenges: input.challenges,
        gapReasons: input.gapReasons,
        correctiveMeasures: input.correctiveMeasures,
        narrativeSummary: input.narrativeSummary,
        reportingOfficer: input.reportingOfficer,
        reportingDate: input.reportingDate,
        baselineValue: input.baselineValue,
        previousAchievement: input.previousAchievement,
        performanceStatus: input.performanceStatus,
        implementationProgress: input.implementationProgress,
        evidenceIds: input.evidenceIds,
        evidenceRefs: input.evidenceRefs,
        remarks: input.remarks,
      });
      if (input.status === 'submitted') {
        await apiClient.post(`/api/v1/reports/${saved.id}/submit`);
      }
      notifyLiveMutation();
      return saved;
    }

    const actor = currentActorInfo();
    const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
    const isDonorCoord = actor.role === 'DONOR_COORDINATOR';
    const title = (input.title || '').trim();
    if (title.length < 5) throw new Error('Report title must be at least 5 characters.');
    const reportingPeriod = (input.reportingPeriod || '').trim();
    if (!reportingPeriod) throw new Error('Reporting period is required.');
    if (!Number.isFinite(Number(input.plannedTarget)) || Number(input.plannedTarget) <= 0) {
      throw new Error('Planned target must be greater than zero.');
    }
    if (!Number.isFinite(Number(input.actualAchievement)) || Number(input.actualAchievement) < 0) {
      throw new Error('Actual achievement must be zero or greater.');
    }
    const narrativeFields: Array<[string, string | undefined]> = [
      ['Activities completed', input.activitiesCompleted],
      ['Challenges', input.challenges],
      ['Gap reasons', input.gapReasons],
      ['Corrective measures', input.correctiveMeasures],
      ['Narrative summary', input.narrativeSummary],
    ];
    for (const [label, value] of narrativeFields) {
      if (!String(value || '').trim()) throw new Error(`${label} is required.`);
    }
    if (input.reportingDate) assertIsoDateString(input.reportingDate, 'Reporting date');
    if (input.baselineValue !== undefined && input.baselineValue !== null) {
      if (!Number.isFinite(Number(input.baselineValue)) || Number(input.baselineValue) < 0) {
        throw new Error('Baseline value must be zero or greater.');
      }
    }
    if (input.previousAchievement !== undefined && input.previousAchievement !== null) {
      const prev = Number(input.previousAchievement);
      if (!Number.isFinite(prev) || prev < 0 || prev > 200) {
        throw new Error('Previous-period achievement must be between 0 and 200 percent.');
      }
    }
    if (input.implementationProgress !== undefined && input.implementationProgress !== null) {
      const progress = Number(input.implementationProgress);
      if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
        throw new Error('Implementation progress must be between 0 and 100 percent.');
      }
    }
    const requestedStatus = (input.performanceStatus || '').trim().toLowerCase();
    if (requestedStatus && !MOCK_REPORT_PERFORMANCE_STATUSES.includes(requestedStatus)) {
      throw new Error('Performance status must be one of exceeded, on_track, at_risk, off_track or critical.');
    }
    const achievementPercent = Number(
      ((Number(input.actualAchievement) / Number(input.plannedTarget)) * 100).toFixed(2)
    );
    const performanceStatus = requestedStatus || deriveMockPerformanceStatus(achievementPercent);
    const evidenceIds = Array.from(new Set((input.evidenceIds || []).filter(Boolean)));
    const evidenceRefs = Array.from(new Set((input.evidenceRefs || []).map((v) => String(v || '').trim()).filter(Boolean)));
    const orgUnitId = isDeptHead && actor.orgUnitId ? actor.orgUnitId : input.orgUnitId;
    if (isDeptHead && input.orgUnitId && actor.orgUnitId && input.orgUnitId !== actor.orgUnitId) {
      throw new Error('You can only create or edit reports for your own department.');
    }

    let savedReportId = input.id;
    const shouldSubmit = input.status === 'submitted';
    mockDb.update((draft) => {
      if (isDonorCoord) {
        if (!input.projectId) throw new Error('Donor project selection is required for project reports.');
        const project = draft.donorProjects.find((p) => p.id === input.projectId);
        if (!project) throw new Error('Selected donor project was not found.');
        if (project.coordinatorId !== actor.id && project.coordinatorName !== actor.name) {
          throw new Error('You can only create or update reports for projects assigned to you.');
        }
      }
      if (isDeptHead) {
        const unitKpi = draft.kpis.find((k) => k.id === input.kpiId);
        if (!unitKpi) throw new Error('Selected KPI was not found.');
        if (unitKpi.orgUnitId !== orgUnitId) {
          throw new Error('You can only report against KPIs assigned to your own department.');
        }
        if (unitKpi.objectiveId && input.objectiveId && unitKpi.objectiveId !== input.objectiveId) {
          throw new Error('The selected KPI is not aligned to the selected strategic objective.');
        }
        const objective = draft.objectives.find((o) => o.id === input.objectiveId);
        if (!objective) throw new Error('Selected strategic objective was not found.');
        if (objective.assignedUnitId !== orgUnitId) {
          throw new Error('You can only report against strategic objectives assigned to your own department.');
        }
        const cycle = draft.reportingCycles.find(
          (c) => normalizePeriodKey(c.name) === normalizePeriodKey(reportingPeriod) || c.id === reportingPeriod
        );
        if (draft.reportingCycles.length && !cycle) {
          throw new Error(`Reporting period "${reportingPeriod}" is not a configured reporting period.`);
        }
      }
      if (!isDonorCoord) {
        assertMockEvidenceIds(draft, evidenceIds, orgUnitId);
      }

      let report: PerformanceReport;
      if (input.id) {
        const idx = draft.reports.findIndex((r) => r.id === input.id);
        if (idx < 0) throw new Error('Report not found.');
        const existing = draft.reports[idx];
        if (isDeptHead && existing.orgUnitId !== orgUnitId) {
          throw new Error('You are not authorised to edit a report from another department.');
        }
        if (isDonorCoord && existing.projectId !== input.projectId) {
          throw new Error('You are not authorised to edit a report from another project.');
        }
        if (existing.status === 'approved') {
          throw new Error('Approved performance reports are immutable.');
        }
        if (!['draft', 'returned'].includes(existing.status)) {
          throw new Error(
            `Submitted reports are read-only. A report in status ${existing.status} cannot be edited until it is returned for correction.`
          );
        }
        report = {
          ...existing,
          ...input,
          title,
          reportingPeriod,
          orgUnitId,
          orgUnitName: draft.orgUnits.find((u) => u.id === orgUnitId)?.name || existing.orgUnitName || input.orgUnitName,
          achievementPercent,
          performanceStatus,
          reportingOfficer: (input.reportingOfficer || '').trim() || existing.reportingOfficer || actor.name,
          reportingDate: input.reportingDate || existing.reportingDate || new Date().toISOString().slice(0, 10),
          baselineValue: input.baselineValue ?? existing.baselineValue,
          previousAchievement: input.previousAchievement ?? existing.previousAchievement,
          implementationProgress: input.implementationProgress ?? existing.implementationProgress,
          evidenceRefs: evidenceRefs.length ? evidenceRefs : existing.evidenceRefs,
          remarks: (input.remarks || '').trim() || existing.remarks,
          status: existing.status === 'returned' ? 'returned' : 'draft',
          submittedAt: existing.submittedAt,
          version: Number(existing.version || 1) + 1,
        };
        draft.reports[idx] = report;
        draft.auditTrail.unshift({
          id: nextMockId('at'),
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          actorRole: actor.role,
          action: 'REPORT_UPDATED',
          entityType: 'PerformanceReport',
          entityId: report.id,
          summary: `Updated draft report ${report.code} (v${report.version}) for ${reportingPeriod}: ${report.title}.`,
          ipAddress: '127.0.0.1',
          severity: 'info',
        });
      } else {
        const duplicate = isDeptHead
          ? draft.reports.find(
              (r) =>
                r.orgUnitId === orgUnitId &&
                String(r.reportType || '').toLowerCase() === String(input.reportType || '').toLowerCase() &&
                normalizePeriodKey(r.reportingPeriod) === normalizePeriodKey(reportingPeriod) &&
                r.kpiId === input.kpiId &&
                r.objectiveId === input.objectiveId
            )
          : isDonorCoord
            ? draft.reports.find(
                (r) =>
                  r.projectId === input.projectId &&
                  String(r.donorReportCategory || r.reportType || '').toLowerCase() ===
                    String(input.donorReportCategory || input.reportType || '').toLowerCase() &&
                  normalizePeriodKey(r.reportingPeriod) === normalizePeriodKey(reportingPeriod)
              )
            : undefined;
        if (duplicate) {
          throw new Error(
            `A ${String(input.donorReportCategory || input.reportType).toLowerCase()} report in "${reportingPeriod}" already exists (${duplicate.code}, ${duplicate.status}). Update the existing report instead of creating a duplicate.`
          );
        }
        report = {
          ...input,
          id: nextMockId('rep'),
          code: input.projectId
            ? `DPR-${String(input.donorReportCategory || input.reportType).toUpperCase().slice(0, 3)}-${Math.floor(100 + Math.random() * 899)}`
            : `RPT-${input.reportType.toUpperCase().slice(0, 3)}-${Math.floor(100 + Math.random() * 899)}`,
          title,
          reportingPeriod,
          orgUnitId,
          orgUnitName: draft.orgUnits.find((u) => u.id === orgUnitId)?.name || input.orgUnitName,
          achievementPercent,
          performanceStatus,
          reportingOfficer: (input.reportingOfficer || '').trim() || actor.name,
          reportingDate: input.reportingDate || new Date().toISOString().slice(0, 10),
          baselineValue: input.baselineValue,
          previousAchievement: input.previousAchievement,
          implementationProgress: input.implementationProgress,
          evidenceRefs: evidenceRefs.length ? evidenceRefs : undefined,
          remarks: (input.remarks || '').trim() || undefined,
          status: 'draft',
          submittedAt: new Date().toISOString(),
          evidenceIds: [],
          version: 1,
        };
        draft.reports.unshift(report);
        draft.auditTrail.unshift({
          id: nextMockId('at'),
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          actorRole: actor.role,
          action: 'REPORT_CREATED',
          entityType: 'PerformanceReport',
          entityId: report.id,
          summary: `Created draft report ${report.code} (v1) for ${reportingPeriod}: ${report.title}.`,
          ipAddress: '127.0.0.1',
          severity: 'info',
        });
      }
      // Link selected supporting evidence documents to the saved report.
      for (const evidenceId of evidenceIds) {
        const doc = draft.evidence.find((e) => e.id === evidenceId);
        if (doc && doc.reportId !== report.id) doc.reportId = report.id;
      }
      report.evidenceIds = evidenceIds;
      savedReportId = report.id;
    });

    if (shouldSubmit && savedReportId) {
      return this.submitReport(savedReportId);
    }
    return mockDb.getState().reports.find((r) => r.id === savedReportId)!;
  },

  async submitReport(reportId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<PerformanceReport>(`/api/v1/reports/${reportId}/submit`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
    const isDonorCoord = actor.role === 'DONOR_COORDINATOR';
    let submitted!: PerformanceReport;
    mockDb.update((draft) => {
      const report = draft.reports.find((r) => r.id === reportId);
      if (!report) throw new Error('Report not found.');
      if (isDeptHead) {
        if (!actor.orgUnitId || report.orgUnitId !== actor.orgUnitId) {
          throw new Error('You can only submit reports for your own department.');
        }
      }
      if (isDonorCoord) {
        const proj = draft.donorProjects.find((p) => p.id === report.projectId);
        if (!proj || (proj.coordinatorId !== actor.id && proj.coordinatorName !== actor.name)) {
          throw new Error('You can only submit reports for projects assigned to you.');
        }
      }
      if (!['draft', 'returned'].includes(report.status)) {
        throw new Error(`Cannot submit report from status ${report.status}.`);
      }
      if (!Number.isFinite(Number(report.plannedTarget)) || Number(report.plannedTarget) <= 0) {
        throw new Error('Planned target must be greater than zero before submission.');
      }
      for (const [label, value] of [
        ['Activities completed', report.activitiesCompleted],
        ['Challenges', report.challenges],
        ['Gap reasons', report.gapReasons],
        ['Corrective measures', report.correctiveMeasures],
        ['Narrative summary', report.narrativeSummary],
      ] as Array<[string, string]>) {
        if (!String(value || '').trim()) {
          throw new Error(`${label} is required before submitting the report.`);
        }
      }
      if (isDeptHead) {
        const kpi = draft.kpis.find((k) => k.id === report.kpiId);
        if (!kpi) throw new Error('The KPI linked to this report was not found.');
        if (kpi.orgUnitId !== report.orgUnitId) {
          throw new Error('The KPI linked to this report is not assigned to your department.');
        }
        const objective = draft.objectives.find((o) => o.id === report.objectiveId);
        if (!objective || objective.assignedUnitId !== report.orgUnitId) {
          throw new Error('The strategic objective linked to this report is not assigned to your department.');
        }
        const linkedDocs = draft.evidence.filter(
          (doc) =>
            doc.orgUnitId === report.orgUnitId &&
            (doc.reportId === report.id || (report.evidenceIds || []).includes(doc.id)) &&
            doc.verificationStatus !== 'rejected'
        );
        const refs = (report.evidenceRefs || []).filter(Boolean);
        if (linkedDocs.length === 0 && refs.length === 0) {
          throw new Error('Attach at least one supporting evidence document (or evidence reference) before submitting the report.');
        }
      }
      const isResubmission = report.status === 'returned';
      report.status = isResubmission ? 'resubmitted' : 'submitted';
      report.submittedAt = new Date().toISOString();
      report.submittedBy = report.submittedBy || actor.name;
      report.reviewedBy = undefined;
      report.reviewedAt = undefined;
      report.reviewerComment = undefined;
      report.finalized = false;
      submitted = report;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: isResubmission ? 'REPORT_RESUBMITTED' : 'REPORT_SUBMITTED',
        entityType: 'PerformanceReport',
        entityId: report.id,
        summary: `${isResubmission ? 'Resubmitted corrected report' : 'Submitted report'} ${report.code} (${report.title}) for ${report.reportingPeriod}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: report.projectId ? ['SPDO', 'PRESIDENT'] : ['DEAN', 'SPDO'],
        title: isResubmission
          ? report.projectId
            ? 'Corrected Donor Report Resubmitted'
            : 'Corrected Report Resubmitted'
          : report.projectId
            ? 'Donor Project Report Submitted'
            : 'New Department Report Submitted',
        message: `${actor.name} ${isResubmission ? 'resubmitted' : 'submitted'} ${report.code} (${report.reportingPeriod}) for review.`,
        type: 'info',
        createdAt: 'Just now',
        isRead: false,
        linkPath: report.projectId ? '/planning/donor/reports' : '/dean/reports/pending',
      });
    });
    return submitted;
  },

  async reviewReport(
    reportId: string,
    decision: 'approved' | 'returned' | 'under_review',
    reviewerName: string,
    comment?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/reports/${reportId}/review`, {
        decision: decision.toUpperCase(),
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (actor.role === 'AUDITOR') {
      throw new Error(
        'Internal Auditors cannot alter original performance report status. Record independent observations via report inspection.'
      );
    }
    mockDb.update((draft) => {
      const report = draft.reports.find((r) => r.id === reportId);
      if (report) {
        report.status = decision;
        report.reviewedBy = reviewerName;
        report.reviewedAt = new Date().toISOString();
        report.reviewerComment = comment || undefined;
        report.finalized = decision === 'approved';
        draft.auditTrail.unshift({
          id: nextMockId('at'),
          timestamp: new Date().toISOString(),
          actorName: reviewerName,
          actorRole: actor.role,
          action: `REPORT_${decision.toUpperCase()}`,
          entityType: 'PerformanceReport',
          entityId: report.id,
          summary: `Reviewer set ${report.code} to ${decision}.${comment ? ` Comment: ${comment}` : ''}`,
          ipAddress: '127.0.0.1',
          severity: decision === 'returned' ? 'warning' : 'info',
        });
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: report.projectId
            ? ['DONOR_COORDINATOR']
            : decision === 'approved'
              ? ['SPDO', 'DEPARTMENT_HEAD']
              : ['DEPARTMENT_HEAD'],
          title: decision === 'approved' ? 'Report Approved' : decision === 'returned' ? 'Report Returned for Correction' : 'Report Under Review',
          message: `${report.code} (${report.reportingPeriod}) was ${decision}${comment ? `: ${comment}` : ''}.`,
          type: decision === 'approved' ? 'success' : 'action_required',
          createdAt: 'Just now',
          isRead: false,
          linkPath: report.projectId
            ? '/donor/reports/quarterly'
            : decision === 'returned'
              ? '/department/reports/returned'
              : '/dean/reports/approved',
        });
      }
    });
  },

  async consolidateReports(input: {
    sourceReportIds: string[];
    title: string;
    reportType: PerformanceReport['reportType'];
    reportingPeriod: string;
    objectiveId: string;
    kpiId: string;
    activitiesCompleted?: string;
    challenges?: string;
    gapReasons?: string;
    correctiveMeasures?: string;
    narrativeSummary?: string;
  }): Promise<PerformanceReport> {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<Record<string, unknown>>('/api/v1/reports/consolidate', {
        sourceReportIds: input.sourceReportIds,
        title: input.title,
        reportType:
          input.reportType === 'institutional' || input.reportType === 'donor'
            ? 'ANNUAL'
            : input.reportType.toUpperCase(),
        reportingPeriodLabel: input.reportingPeriod,
        objectiveId: input.objectiveId,
        kpiId: input.kpiId,
        activitiesCompleted: input.activitiesCompleted,
        challenges: input.challenges,
        gapReasons: input.gapReasons,
        correctiveMeasures: input.correctiveMeasures,
        narrativeSummary: input.narrativeSummary,
      });
      notifyLiveMutation();
      return res as unknown as PerformanceReport;
    }
    const actor = currentActorInfo();
    const sourceIds = Array.from(new Set(input.sourceReportIds.filter(Boolean)));
    if (!sourceIds.length) throw new Error('Select at least one department report to consolidate.');
    let created!: PerformanceReport;
    mockDb.update((draft) => {
      const sources = sourceIds.map((id) => draft.reports.find((r) => r.id === id));
      if (sources.some((s) => !s)) throw new Error('One or more selected source reports could not be found.');
      const validSources = sources as PerformanceReport[];
      const plannedTarget = validSources.reduce((sum, r) => sum + Number(r.plannedTarget || 0), 0);
      const actualAchievement = validSources.reduce((sum, r) => sum + Number(r.actualAchievement || 0), 0);
      const achievementPercent = plannedTarget
        ? Number(((actualAchievement / plannedTarget) * 100).toFixed(2))
        : Number((validSources.reduce((sum, r) => sum + Number(r.achievementPercent || 0), 0) / validSources.length).toFixed(2));
      const sourceList = validSources.map((r) => `${r.code} — ${r.title}`).join('; ');
      const actorUser = draft.users.find((u) => u.id === actor.id || u.email === actor.email);
      const unitId = actorUser?.orgUnitId || validSources[0].orgUnitId;
      const unitName = draft.orgUnits.find((u) => u.id === unitId)?.name || validSources[0].orgUnitName;
      created = {
        id: nextMockId('rep'),
        code: `RPT-CON-${Date.now().toString().slice(-7)}`,
        title: input.title.trim(),
        reportType: input.reportType,
        reportingPeriod: input.reportingPeriod,
        academicYear: draft.settings.currentAcademicYear,
        orgUnitId: unitId,
        orgUnitName: unitName,
        objectiveId: input.objectiveId,
        kpiId: input.kpiId,
        plannedTarget,
        actualAchievement,
        achievementPercent,
        activitiesCompleted: input.activitiesCompleted?.trim() || `Consolidated from: ${sourceList}`,
        challenges: input.challenges?.trim() || 'See consolidated source department reports for unit-level challenges.',
        gapReasons: input.gapReasons?.trim() || `Aggregate achievement across ${validSources.length} department reports is ${achievementPercent}%.`,
        correctiveMeasures: input.correctiveMeasures?.trim() || 'College management will follow up on underperforming department actions.',
        narrativeSummary:
          input.narrativeSummary?.trim() || `Consolidated report covering ${validSources.length} department submissions: ${sourceList}.`,
        status: 'submitted',
        submittedBy: actor.name,
        submittedAt: new Date().toISOString(),
        evidenceIds: [],
        version: 1,
        consolidatedFrom: sourceIds,
      };
      draft.reports.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'REPORT_CONSOLIDATED',
        entityType: 'PerformanceReport',
        entityId: created.id,
        summary: `Consolidated ${validSources.length} department report(s) into ${created.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['SPDO'],
        title: 'Consolidated Report Submitted',
        message: `${actor.name} submitted consolidated report ${created.code} (${created.reportingPeriod}) for review.`,
        type: 'info',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/planning/reports/pending',
      });
    });
    return created;
  },

  async getReportHistory(reportId: string): Promise<ReportHistoryPayload> {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.get<{
        reportId: string;
        versions?: Array<Record<string, unknown>>;
        reviews?: Array<Record<string, unknown>>;
      }>(`/api/v1/reports/${reportId}/history`);
      return {
        reportId: raw.reportId,
        versions: (raw.versions || []).map((v) => ({
          id: String(v.id),
          versionNumber: Number(v.versionNumber || 1),
          status: String(v.status || '').toLowerCase(),
          changedBy: String(v.changedById || ''),
          changedAt: String(v.createdAt || ''),
          snapshot: (v.snapshotJson as Record<string, unknown>) || null,
        })),
        reviews: (raw.reviews || []).map((r) => ({
          id: String(r.id),
          decision: String(r.decision || '').toLowerCase(),
          comment: r.comment ? String(r.comment) : undefined,
          reviewerName: String(r.reviewerId || 'Reviewer'),
          reviewedAt: String(r.reviewedAt || ''),
        })),
      };
    }
    const state = mockDb.getState();
    const report = state.reports.find((r) => r.id === reportId);
    if (!report) throw new Error('Report not found');
    const actor = currentActorInfo();
    if (
      actor.role === 'DEPARTMENT_HEAD' &&
      actor.orgUnitId &&
      report.orgUnitId !== actor.orgUnitId
    ) {
      throw new Error('You can only view history for reports in your own department.');
    }
    const reportAuditDesc = state.auditTrail
      .filter((entry) => entry.entityId === reportId && entry.action.startsWith('REPORT_'))
      .slice()
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    const reportAudit = reportAuditDesc.slice().reverse();
    const versions: ReportHistoryPayload['versions'] = [
      {
        id: `ver-current-${report.id}`,
        versionNumber: report.version,
        status: report.status,
        changedBy: report.reviewedBy || report.submittedBy,
        changedAt: report.reviewedAt || report.submittedAt,
        snapshot: {
          title: report.title,
          status: report.status,
          achievementPercent: report.achievementPercent,
          plannedTarget: report.plannedTarget,
          actualAchievement: report.actualAchievement,
          version: report.version,
        },
      },
    ];
    reportAuditDesc.forEach((entry) => {
      versions.push({
        id: entry.id,
        versionNumber: Math.max(1, Number(report.version || 1) - (versions.length - 1)),
        status: entry.action.replace('REPORT_', '').toLowerCase(),
        changedBy: entry.actorName,
        changedAt: entry.timestamp,
        snapshot: { summary: entry.summary },
      });
    });
    const reviewActions = ['REPORT_UNDER_REVIEW', 'REPORT_RETURNED', 'REPORT_APPROVED', 'REPORT_REJECTED'];
    const reviews: ReportHistoryPayload['reviews'] = reportAudit
      .filter((entry) => reviewActions.includes(entry.action))
      .map((entry) => ({
        id: entry.id,
        decision: entry.action.replace('REPORT_', '').toLowerCase(),
        comment: entry.summary,
        reviewerName: entry.actorName,
        reviewedAt: entry.timestamp,
      }));
    if (!reviews.length && report.reviewedBy) {
      reviews.push({
        id: `rev-${report.id}`,
        decision: report.status,
        ...(report.reviewerComment ? { comment: report.reviewerComment } : {}),
        reviewerName: report.reviewedBy,
        reviewedAt: report.reviewedAt || report.submittedAt,
      });
    }
    return { reportId, versions, reviews };
  },

  async downloadReportFile(
    reportId: string,
    format: 'pdf' | 'xlsx' | 'csv' = 'pdf',
    filenameBase?: string,
  ) {
    if (!ENV.USE_MOCK_API) {
      const blob = await apiClient.getBlob(`/api/v1/reports/${reportId}/export/${format}`);
      triggerDownload(blob, `${filenameBase || reportId}.${format}`);
      return;
    }
    const state = mockDb.getState();
    const report = state.reports.find((r) => r.id === reportId);
    if (!report) throw new Error('Report not found');
    const actor = currentActorInfo();
    if (actor.role === 'DEPARTMENT_HEAD' && actor.orgUnitId && report.orgUnitId !== actor.orgUnitId) {
      throw new Error('You can only export reports belonging to your own department.');
    }
    mockDb.addAuditLog({
      actorName: actor.name,
      actorRole: actor.role,
      action: 'REPORT_EXPORTED',
      entityType: 'PerformanceReport',
      entityId: report.id,
      summary: `Exported ${report.code} (${report.title}) as ${format.toUpperCase()}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    const objective = state.objectives.find((o) => o.id === report.objectiveId);
    const kpi = state.kpis.find((k) => k.id === report.kpiId);
    const evidence = state.evidence.filter(
      (ev) => report.evidenceIds.includes(ev.id) || ev.reportId === report.id,
    );

    if (format === 'csv' || format === 'xlsx') {
      const rows = [
        {
          Code: report.code,
          Title: report.title,
          Type: report.reportType,
          Period: report.reportingPeriod,
          AcademicYear: report.academicYear,
          OrganizationalUnit: report.orgUnitName,
          StrategicObjective: objective ? `${objective.code}: ${objective.title}` : report.objectiveId,
          KPI: kpi ? `${kpi.code}: ${kpi.title}` : report.kpiId,
          PlannedTarget: report.plannedTarget,
          ActualAchievement: report.actualAchievement,
          AchievementPercent: `${report.achievementPercent}%`,
          Status: report.status,
          Version: report.version,
          SubmittedBy: report.submittedBy,
          ReportingOfficer: report.reportingOfficer || report.submittedBy,
          ReportingDate: report.reportingDate || '',
          BaselineValue: report.baselineValue ?? '',
          PreviousAchievement: report.previousAchievement !== undefined ? `${report.previousAchievement}%` : '',
          PerformanceStatus: report.performanceStatus || '',
          ImplementationProgress: report.implementationProgress !== undefined ? `${report.implementationProgress}%` : '',
          ReviewedBy: report.reviewedBy || 'Pending',
          ReviewedAt: report.reviewedAt || '',
          EvidenceCount: evidence.length,
        },
      ];
      if (format === 'csv') exportToCsv(report.code, rows);
      else exportToExcel(report.code, 'Report', rows);
      return;
    }

    const blob = buildSimplePdfBlob(
      report.title,
      `${report.orgUnitName} | ${report.reportingPeriod} (${report.academicYear})`,
      [
        {
          heading: 'Report Identification',
          body: `Report Code: ${report.code}\nStatus: ${report.status.toUpperCase()} | Version: ${report.version}\nStrategic Objective: ${objective ? `${objective.code}: ${objective.title}` : report.objectiveId}\nKPI: ${kpi ? `${kpi.code}: ${kpi.title}` : report.kpiId}`,
        },
        {
          heading: 'Performance Summary',
          body: `Planned Target: ${report.plannedTarget}\nActual Achievement: ${report.actualAchievement}\nAchievement Rate: ${report.achievementPercent}%`,
        },
        { heading: 'Activities Completed', body: report.activitiesCompleted },
        { heading: 'Challenges', body: report.challenges },
        { heading: 'Reasons for Performance Gaps', body: report.gapReasons },
        { heading: 'Corrective Measures & Next Steps', body: report.correctiveMeasures },
        { heading: 'Executive Narrative Summary', body: report.narrativeSummary },
        ...(report.remarks ? [{ heading: 'Remarks', body: report.remarks }] : []),
        ...(report.reviewerComment
          ? [{ heading: 'Reviewer Remarks', body: report.reviewerComment }]
          : []),
        {
          heading: 'Supporting Evidence',
          body:
            evidence
              .map((ev) => `- ${ev.title} (${ev.fileName}) [${ev.verificationStatus}]`)
              .join('\n') || 'No evidence documents attached to this report.',
        },
        {
          heading: 'Sign-off',
          body: `Submitted By: ${report.submittedBy}\nReviewed / Approved By: ${report.reviewedBy || 'Awaiting Authorized Review'}\nReview Timestamp: ${report.reviewedAt || 'Pending'}`,
        },
      ],
      `Generated by HU-SPMS on ${new Date().toISOString().slice(0, 10)} — official record from institutional reporting database.`,
    );
    triggerDownload(blob, `${report.code}.pdf`);
  },

  async uploadEvidence(
    input: Omit<EvidenceDocument, 'id' | 'uploadedAt' | 'verificationStatus'> & { file?: File }
  ) {
    const actor = currentActorInfo();
    const effectiveFileName = input.file?.name || input.fileName || '';
    const effectiveSizeKb = input.file
      ? Math.max(1, Math.ceil(input.file.size / 1024))
      : Number(input.fileSizeKb);
    const isDeptHead = actor.role === 'DEPARTMENT_HEAD';
    const isDonorCoord = actor.role === 'DONOR_COORDINATOR';
    if (isDeptHead && actor.orgUnitId && input.orgUnitId && input.orgUnitId !== actor.orgUnitId) {
      throw new Error('You can only upload evidence for your own department.');
    }
    const orgUnitId = isDeptHead && actor.orgUnitId ? actor.orgUnitId : input.orgUnitId || actor.orgUnitId || 'org-grants';
    if (!(input.title || '').trim()) throw new Error('Evidence title is required.');
    validateMockEvidenceFile(effectiveFileName, effectiveSizeKb);

    if (!ENV.USE_MOCK_API) {
      if (input.file) {
        const form = new FormData();
        form.append('file', input.file);
        form.append('title', input.title);
        if (input.reportId) form.append('reportId', input.reportId);
        if (input.projectId) form.append('projectId', input.projectId);
        if (input.donorId) form.append('donorId', input.donorId);
        if (input.category) form.append('category', input.category);
        if (input.isConfidential !== undefined) form.append('isConfidential', String(input.isConfidential));
        if (input.objectiveId) form.append('objectiveId', input.objectiveId);
        if (input.kpiId) form.append('kpiId', input.kpiId);
        if (input.activityId) form.append('activityId', input.activityId);
        if (input.milestone) form.append('milestone', input.milestone);
        if (input.periodLabel) form.append('periodLabel', input.periodLabel);
        if (input.description) form.append('description', input.description);
        if (input.notes) form.append('notes', input.notes);
        const res = await apiClient.post<EvidenceDocument>('/api/v1/documents/upload', form);
        notifyLiveMutation();
        return res;
      }
      const res = await apiClient.post<EvidenceDocument>('/api/v1/documents', {
        title: input.title,
        fileName: input.fileName,
        fileType: input.fileType,
        sizeLabel: `${input.fileSizeKb} KB`,
        sizeKb: input.fileSizeKb,
        orgUnitId,
        reportId: input.reportId,
        projectId: input.projectId,
        donorId: input.donorId,
        category: input.category,
        isConfidential: input.isConfidential,
        objectiveId: input.objectiveId,
        kpiId: input.kpiId,
        activityId: input.activityId,
        milestone: input.milestone,
        periodLabel: input.periodLabel,
        description: input.description,
        notes: input.notes,
      });
      notifyLiveMutation();
      return res;
    }

    const { file: _file, ...metadata } = input;
    const title = input.title.trim();
    let created!: EvidenceDocument;
    mockDb.update((draft) => {
      if (input.projectId) {
        const proj = draft.donorProjects.find((p) => p.id === input.projectId);
        if (!proj) throw new Error('Linked donor project was not found.');
        if (isDonorCoord && proj.coordinatorId !== actor.id && proj.coordinatorName !== actor.name) {
          throw new Error('You can only upload documents for projects assigned to you.');
        }
      }
      // Validate linked records exist and belong to the same unit.
      const linkChecks: Array<[string | undefined, string, string]> = [
        [input.reportId, 'report', 'performance report'],
        [input.kpiId, 'kpi', 'KPI'],
        [input.objectiveId, 'objective', 'strategic objective'],
        [input.activityId, 'activity', 'activity'],
      ];
      for (const [id, kind, label] of linkChecks) {
        if (!id) continue;
        if (kind === 'report') {
          const rec = draft.reports.find((r) => r.id === id);
          if (!rec) throw new Error(`Linked ${label} was not found.`);
          if (!isDonorCoord && rec.orgUnitId !== orgUnitId) throw new Error(`Linked ${label} must belong to the same department as the evidence.`);
        } else if (kind === 'kpi') {
          const rec = draft.kpis.find((k) => k.id === id);
          if (!rec) throw new Error(`Linked ${label} was not found.`);
          if (!isDonorCoord && rec.orgUnitId !== orgUnitId) throw new Error(`Linked ${label} must belong to the same department as the evidence.`);
        } else if (kind === 'objective') {
          const rec = draft.objectives.find((o) => o.id === id);
          if (!rec) throw new Error(`Linked ${label} was not found.`);
          if (!isDonorCoord && rec.assignedUnitId !== orgUnitId) throw new Error(`Linked ${label} must belong to the same department as the evidence.`);
        } else if (kind === 'activity') {
          const rec = draft.activities.find((a) => a.id === id);
          if (!rec) throw new Error(`Linked ${label} was not found.`);
          if (!isDonorCoord && rec.orgUnitId !== orgUnitId) throw new Error(`Linked ${label} must belong to the same department as the evidence.`);
        }
      }
      // Version management: same title + unit + linked report/project creates a new version.
      const previous = draft.evidence
        .filter(
          (e) =>
            e.orgUnitId === orgUnitId &&
            e.title.trim().toLowerCase() === title.toLowerCase() &&
            (e.reportId || null) === (input.reportId || null) &&
            (e.projectId || null) === (input.projectId || null)
        )
        .sort((a, b) => Number(b.version || 1) - Number(a.version || 1))[0];
      const version = previous ? Number(previous.version || 1) + 1 : 1;
      const versionHistory = previous
        ? [
            ...(previous.versionHistory || []),
            {
              version: Number(previous.version || 1),
              fileName: previous.fileName,
              uploadedAt: previous.uploadedAt,
              uploadedBy: previous.uploadedBy,
              notes: previous.notes,
            },
          ]
        : undefined;
      created = {
        ...metadata,
        title,
        orgUnitId,
        orgUnitName: draft.orgUnits.find((u) => u.id === orgUnitId)?.name || input.orgUnitName,
        fileName: effectiveFileName,
        fileSizeKb: effectiveSizeKb,
        uploadedBy: isDeptHead ? actor.name : input.uploadedBy || actor.name,
        id: nextMockId('ev'),
        uploadedAt: new Date().toISOString().slice(0, 10),
        verificationStatus: 'pending',
        version,
        versionHistory,
      };
      draft.evidence.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'EVIDENCE_UPLOADED',
        entityType: 'Document',
        entityId: created.id,
        summary: `Uploaded evidence ${created.title} (v${version}).`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async verifyEvidence(
    evidenceId: string,
    status: EvidenceDocument['verificationStatus'],
    verifiedBy: string,
    notes?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/documents/${evidenceId}/verify`, {
        status: status.toUpperCase(),
        notes,
      });
      notifyLiveMutation();
      return res;
    }
    if (status !== 'verified' && status !== 'rejected') {
      throw new Error('Verification status must be either verified or rejected.');
    }
    const comment = (notes || '').trim();
    if (status === 'rejected' && comment.length < 5) {
      throw new Error('A rejection comment (at least 5 characters) is required.');
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const doc = draft.evidence.find((e) => e.id === evidenceId);
      if (!doc) throw new Error('Evidence document not found');
      if (actor.role === 'DEPARTMENT_HEAD' && actor.orgUnitId && doc.orgUnitId !== actor.orgUnitId) {
        throw new Error('You can only verify or reject evidence belonging to your own department.');
      }
      if (
        actor.role === 'DEPARTMENT_HEAD' &&
        (actor.name === doc.uploadedBy || actor.name === verifiedBy)
      ) {
        throw new Error('You cannot verify or reject evidence that you uploaded yourself.');
      }
      doc.verificationStatus = status;
      doc.verifiedBy = verifiedBy;
      doc.verifiedAt = new Date().toISOString().slice(0, 10);
      doc.reviewComment = comment || undefined;
      if (comment) doc.notes = comment;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: verifiedBy,
        actorRole: currentActorInfo().role,
        action: status === 'verified' ? 'EVIDENCE_VERIFIED' : 'EVIDENCE_REJECTED',
        entityType: 'Document',
        entityId: doc.id,
        summary: `${status === 'verified' ? 'Verified' : 'Rejected'} evidence ${doc.title}${comment ? ` — ${comment}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: status === 'verified' ? 'info' : 'warning',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['DEPARTMENT_HEAD'],
        title: status === 'verified' ? 'Evidence Verified' : 'Evidence Rejected',
        message: `${doc.title} was ${status === 'verified' ? 'verified' : `rejected: ${comment}`}.`,
        type: status === 'verified' ? 'success' : 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/department/evidence',
      });
    });
  },

  async downloadEvidenceFile(evidenceId: string) {
    if (!ENV.USE_MOCK_API) {
      const blob = await apiClient.getBlob(`/api/v1/documents/${evidenceId}/download`);
      triggerDownload(blob, `evidence-${evidenceId}`);
      return;
    }
    const state = mockDb.getState();
    const doc = state.evidence.find((e) => e.id === evidenceId);
    if (!doc) throw new Error('Evidence document not found');
    const actor = currentActorInfo();
    if (actor.role === 'DEPARTMENT_HEAD' && actor.orgUnitId && doc.orgUnitId !== actor.orgUnitId) {
      throw new Error('You can only download evidence belonging to your own department.');
    }
    if (actor.role === 'DONOR_COORDINATOR') {
      const assignedIds = new Set(
        state.donorProjects
          .filter((p) => p.coordinatorId === actor.id || p.coordinatorName === actor.name)
          .map((p) => p.id)
      );
      const allowedDonorIds = new Set(
        state.donors
          .filter(
            (d) =>
              d.createdById === actor.id ||
              state.donorProjects.some((p) => assignedIds.has(p.id) && p.donorId === d.id)
          )
          .map((d) => d.id)
      );
      const allowed =
        (doc.projectId && assignedIds.has(doc.projectId)) ||
        (doc.donorId && allowedDonorIds.has(doc.donorId)) ||
        doc.uploadedBy === actor.name;
      if (!allowed) {
        throw new Error('You are not authorized to download documents for unrelated projects or donors.');
      }
    }
    const unit = state.orgUnits.find((u) => u.id === doc.orgUnitId)?.name || doc.orgUnitName;
    const blob = buildSimplePdfBlob(
      doc.title,
      `${unit} | ${doc.periodLabel || 'Current Period'} | Version ${doc.version || 1}`,
      [
        {
          heading: 'Evidence Record',
          body: `Title: ${doc.title}\nFile: ${doc.fileName} (${doc.fileType}, ${doc.fileSizeKb} KB)\nVersion: v${doc.version || 1}\nUploaded By: ${doc.uploadedBy}\nUploaded At: ${doc.uploadedAt}\nVerification: ${doc.verificationStatus}\nVerified By: ${doc.verifiedBy || 'Pending'}\nReview Comment: ${doc.reviewComment || 'None'}`,
        },
        {
          heading: 'Description',
          body: doc.description || doc.notes || 'No description recorded for this evidence document.',
        },
        {
          heading: 'Version History',
          body:
            (doc.versionHistory || [])
              .map((v) => `v${v.version}: ${v.fileName} — uploaded ${v.uploadedAt} by ${v.uploadedBy}`)
              .join('\n') || 'No previous versions recorded.',
        },
      ],
      `Generated by HU-SPMS on ${new Date().toISOString().slice(0, 10)} — secure evidence repository download.`,
    );
    triggerDownload(blob, `${doc.fileName || `${doc.title}.pdf`}`);
  },

  // ---------------- DONORS & PROJECTS ----------------
  async createDonor(input: Omit<DonorOrganization, 'id'>) {
    const code = (input.code || '').trim().toUpperCase();
    const name = (input.name || '').trim();
    if (!code || !name) throw new Error('Donor code and name are required.');
    if (input.agreementStartDate && input.agreementEndDate && input.agreementStartDate > input.agreementEndDate) {
      throw new Error('Agreement end date must be on or after start date.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<DonorOrganization>('/api/v1/donors', {
        code,
        name,
        category: input.category || 'Multilateral',
        country: input.country,
        contactPerson: input.contactPerson,
        contactEmail: input.email,
        phone: input.phone,
        address: input.address,
        website: input.website,
        focusArea: input.focusArea,
        agreementReference: input.agreementReference,
        agreementStartDate: input.agreementStartDate,
        agreementEndDate: input.agreementEndDate,
        reportingRequirements: input.reportingRequirements,
        communicationNotes: input.communicationNotes,
        currency: input.currency || 'ETB',
        totalCommittedEtb: input.totalCommittedEtb,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    let created!: DonorOrganization;
    mockDb.update((draft) => {
      if (
        draft.donors.some(
          (d) =>
            d.code.trim().toUpperCase() === code ||
            d.name.trim().toLowerCase() === name.toLowerCase()
        )
      ) {
        throw new Error('A donor organization with this code or name already exists.');
      }
      created = {
        ...input,
        id: nextMockId('don'),
        code,
        name,
        status: input.status || 'active',
        createdById: actor.id,
      };
      draft.donors.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_CREATED',
        entityType: 'Donor',
        entityId: created.id,
        summary: `Registered donor ${created.code}: ${created.name}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async updateDonor(donorId: string, patch: Partial<DonorOrganization>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<DonorOrganization>(`/api/v1/donors/${donorId}`, {
        ...(patch.code !== undefined ? { code: patch.code } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.country !== undefined ? { country: patch.country } : {}),
        ...(patch.contactPerson !== undefined ? { contactPerson: patch.contactPerson } : {}),
        ...(patch.email !== undefined ? { contactEmail: patch.email } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.address !== undefined ? { address: patch.address } : {}),
        ...(patch.website !== undefined ? { website: patch.website } : {}),
        ...(patch.focusArea !== undefined ? { focusArea: patch.focusArea } : {}),
        ...(patch.agreementReference !== undefined ? { agreementReference: patch.agreementReference } : {}),
        ...(patch.agreementStartDate !== undefined ? { agreementStartDate: patch.agreementStartDate } : {}),
        ...(patch.agreementEndDate !== undefined ? { agreementEndDate: patch.agreementEndDate } : {}),
        ...(patch.reportingRequirements !== undefined ? { reportingRequirements: patch.reportingRequirements } : {}),
        ...(patch.communicationNotes !== undefined ? { communicationNotes: patch.communicationNotes } : {}),
        ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
        ...(patch.totalCommittedEtb !== undefined ? { totalCommittedEtb: patch.totalCommittedEtb } : {}),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const d = draft.donors.find((x) => x.id === donorId);
      if (!d) throw new Error('Donor not found.');
      if (patch.code) {
        const c = patch.code.trim().toUpperCase();
        if (draft.donors.some((x) => x.id !== donorId && x.code.trim().toUpperCase() === c)) {
          throw new Error(`Donor code ${c} already exists.`);
        }
        patch.code = c;
      }
      if (patch.name) {
        const n = patch.name.trim().toLowerCase();
        if (draft.donors.some((x) => x.id !== donorId && x.name.trim().toLowerCase() === n)) {
          throw new Error(`Donor name "${patch.name}" already exists.`);
        }
      }
      Object.assign(d, patch);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_UPDATED',
        entityType: 'Donor',
        entityId: d.id,
        summary: `Updated donor profile ${d.code}: ${d.name}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async setDonorStatus(donorId: string, status: 'active' | 'inactive') {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<DonorOrganization>(`/api/v1/donors/${donorId}/status`, {
        status: status.toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const d = draft.donors.find((x) => x.id === donorId);
      if (!d) throw new Error('Donor not found.');
      if (
        status === 'inactive' &&
        draft.donorProjects.some((p) => p.donorId === donorId && ['active', 'delayed', 'pending_approval'].includes(p.status))
      ) {
        throw new Error('Cannot deactivate a donor that has active or pending projects.');
      }
      d.status = status;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: status === 'active' ? 'DONOR_ACTIVATED' : 'DONOR_DEACTIVATED',
        entityType: 'Donor',
        entityId: d.id,
        summary: `Set donor ${d.code} status to ${status}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async createDonorProject(
    input: Omit<DonorProject, 'id'> & { submitForApproval?: boolean }
  ) {
    const code = (input.code || '').trim().toUpperCase();
    const title = (input.title || '').trim();
    if (!code || !title) throw new Error('Project code and title are required.');
    if (input.startDate && input.endDate && input.startDate > input.endDate) {
      throw new Error('Expected completion date must be on or after the start date.');
    }
    if (input.allocatedBudgetEtb > input.approvedBudgetEtb) {
      throw new Error('Allocated budget cannot exceed the approved project budget.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<DonorProject>('/api/v1/projects', {
        code,
        title,
        description: input.deliverablesSummary,
        objectives: input.objectives,
        expectedOutcomes: input.expectedOutcomes,
        location: input.location,
        agreementReference: input.agreementReference,
        donorId: input.donorId,
        orgUnitId: input.orgUnitId,
        strategicObjectiveId: input.strategicObjectiveId,
        currency: input.currency || 'ETB',
        exchangeRateToEtb: input.exchangeRateToEtb || 1,
        approvedBudgetNative: input.approvedBudgetNative ?? input.approvedBudgetEtb,
        approvedBudgetEtb: input.approvedBudgetEtb,
        allocatedBudgetEtb: input.allocatedBudgetEtb,
        fundingPeriod: input.fundingPeriod,
        totalMilestones: input.totalMilestones,
        startDate: input.startDate,
        endDate: input.endDate,
        submitForApproval: Boolean(input.submitForApproval),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    let created!: DonorProject;
    mockDb.update((draft) => {
      if (draft.donorProjects.some((p) => p.code.trim().toUpperCase() === code)) {
        throw new Error(`Project code ${code} already exists.`);
      }
      const donor = draft.donors.find((d) => d.id === input.donorId);
      if (donor && donor.status === 'inactive') {
        throw new Error('Cannot register a project under an inactive donor.');
      }
      // Coordinators cannot self-approve projects.
      const nextStatus: DonorProjectStatus = input.submitForApproval
        ? 'pending_approval'
        : input.status && actor.role !== 'DONOR_COORDINATOR'
          ? input.status
          : 'draft';
      created = {
        ...input,
        id: nextMockId('proj'),
        code,
        title,
        coordinatorId: actor.id,
        coordinatorName: actor.name,
        status: nextStatus,
        currency: input.currency || donor?.currency || 'ETB',
        exchangeRateToEtb: input.exchangeRateToEtb || 1,
        approvedBudgetNative: input.approvedBudgetNative ?? input.approvedBudgetEtb,
        fundingReceivedNative: input.fundingReceivedNative ?? 0,
        fundingReceivedEtb: input.fundingReceivedEtb ?? 0,
        committedAmountEtb: input.committedAmountEtb ?? 0,
      };
      draft.donorProjects.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_PROJECT_CREATED',
        entityType: 'DonorProject',
        entityId: created.id,
        summary: `Registered donor project ${created.code} (${created.title}) in status ${created.status}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
      if (nextStatus === 'pending_approval') {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['SPDO', 'PRESIDENT'],
          title: 'Donor Project Pending Approval',
          message: `${actor.name} submitted ${created.code}: ${created.title} for institutional approval.`,
          type: 'action_required',
          createdAt: 'Just now',
          isRead: false,
          linkPath: '/planning/donor/projects',
        });
      }
    });
    return created;
  },

  async updateDonorProject(projectId: string, patch: Partial<DonorProject>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<DonorProject>(`/api/v1/projects/${projectId}`, {
        title: patch.title,
        description: patch.deliverablesSummary,
        objectives: patch.objectives,
        expectedOutcomes: patch.expectedOutcomes,
        location: patch.location,
        agreementReference: patch.agreementReference,
        orgUnitId: patch.orgUnitId,
        strategicObjectiveId: patch.strategicObjectiveId,
        fundingPeriod: patch.fundingPeriod,
        startDate: patch.startDate,
        endDate: patch.endDate,
        totalMilestones: patch.totalMilestones,
        physicalTargetPercent: patch.physicalTargetPercent,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      if (actor.role === 'DONOR_COORDINATOR' && p.coordinatorId && p.coordinatorId !== actor.id) {
        throw new Error('You can only update projects assigned to you.');
      }
      if (['closed', 'cancelled'].includes(p.status)) {
        throw new Error('Closed or cancelled projects cannot be edited.');
      }
      const start = patch.startDate ?? p.startDate;
      const end = patch.endDate ?? p.endDate;
      if (start && end && start > end) {
        throw new Error('Expected completion date must be on or after the start date.');
      }
      Object.assign(p, patch);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_PROJECT_UPDATED',
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `Updated project ${p.code}: ${p.title}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async submitProjectForApproval(projectId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/submit`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      if (p.status !== 'draft') throw new Error('Only draft projects can be submitted for approval.');
      p.status = 'pending_approval';
      p.approvalComment = undefined;
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['SPDO', 'PRESIDENT'],
        title: 'Donor Project Awaiting Approval',
        message: `${actor.name} submitted ${p.code} (${p.title}) for institutional approval.`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/planning/donor/projects',
      });
    });
  },

  async approveDonorProject(projectId: string, decision: 'APPROVED' | 'RETURNED' | 'CANCELLED', comment?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/approve`, { decision, comment });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only SPDO or the University President may approve or reject donor projects.');
    }
    if ((decision === 'RETURNED' || decision === 'CANCELLED') && (comment || '').trim().length < 5) {
      throw new Error('A comment of at least 5 characters is required.');
    }
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      if (p.status !== 'pending_approval') throw new Error('Only pending projects can be approved or returned.');
      if (decision === 'APPROVED') {
        p.status = 'approved';
        p.approvedBy = actor.name;
        p.approvedAt = new Date().toISOString().slice(0, 10);
        p.approvalComment = comment?.trim() || 'Approved for implementation.';
      } else if (decision === 'RETURNED') {
        p.status = 'draft';
        p.approvalComment = comment?.trim();
      } else {
        p.status = 'cancelled';
        p.approvalComment = comment?.trim();
      }
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: `DONOR_PROJECT_${decision}`,
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `Set donor project ${p.code} to ${p.status}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['DONOR_COORDINATOR'],
        title: decision === 'APPROVED' ? 'Donor Project Approved' : 'Donor Project Returned',
        message: `${p.code} was ${decision.toLowerCase()}${comment ? `: ${comment}` : ''}.`,
        type: decision === 'APPROVED' ? 'success' : 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/donor/projects',
      });
    });
  },

  async activateDonorProject(projectId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/activate`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      if (p.status !== 'approved') throw new Error('Only approved projects can be activated.');
      p.status = 'active';
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_PROJECT_ACTIVATED',
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `Activated project ${p.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async updateProjectOperationalStatus(projectId: string, status: DonorProjectStatus, reason?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/projects/${projectId}/status`, {
        status: status.toUpperCase(),
        reason,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (
      actor.role === 'DONOR_COORDINATOR' &&
      !['active', 'delayed', 'suspended', 'completed'].includes(status)
    ) {
      throw new Error('Project approval, closure, and cancellation require institutional authorization.');
    }
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      p.status = status;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'DONOR_PROJECT_STATUS_UPDATED',
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `Changed ${p.code} status to ${status}${reason ? ` — ${reason}` : ''}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async requestProjectClosure(projectId: string, notes: string) {
    if ((notes || '').trim().length < 10) {
      throw new Error('Closure justification (at least 10 characters) is required.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/request-closure`, { notes });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      p.closureRequestedAt = new Date().toISOString().slice(0, 10);
      p.closureNotes = notes.trim();
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['SPDO', 'PRESIDENT'],
        title: 'Project Closure Approval Requested',
        message: `${actor.name} requested formal closure for ${p.code}.`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/planning/donor/projects',
      });
    });
  },

  async approveProjectClosure(projectId: string, decision: 'CLOSED' | 'RETURNED', comment?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/close`, { decision, comment });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only SPDO or the University President may close a donor project.');
    }
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      if (decision === 'CLOSED') {
        p.status = 'closed';
        p.closedBy = actor.name;
        p.closedAt = new Date().toISOString().slice(0, 10);
      } else {
        p.closureRequestedAt = undefined;
        p.approvalComment = comment?.trim();
      }
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: decision === 'CLOSED' ? 'DONOR_PROJECT_CLOSED' : 'DONOR_PROJECT_CLOSURE_RETURNED',
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `${decision === 'CLOSED' ? 'Closed' : 'Returned closure request for'} ${p.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  // ---------------- DONOR WORK PACKAGES, ACTIVITIES, MILESTONES, DELIVERABLES ----------------
  async createWorkPackage(input: Omit<ProjectWorkPackage, 'id' | 'progressPercent' | 'status'>) {
    if (input.startDate > input.endDate) throw new Error('End date must be on or after start date.');
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectWorkPackage>(`/api/v1/projects/${input.projectId}/work-packages`, input);
      notifyLiveMutation();
      return res;
    }
    const created: ProjectWorkPackage = {
      ...input,
      id: nextMockId('wp'),
      code: input.code.trim().toUpperCase(),
      progressPercent: 0,
      status: 'active',
    };
    mockDb.update((draft) => {
      draft.projectWorkPackages.unshift(created);
    });
    return created;
  },

  async createProjectActivity(input: Omit<ProjectActivity, 'id'>) {
    if (input.startDate > input.dueDate) throw new Error('Due date must be on or after start date.');
    if (input.status === 'completed') {
      if ((input.completionNotes || '').trim().length < 5) {
        throw new Error('Completion notes (at least 5 characters) are required to mark an activity completed.');
      }
      if (!input.evidenceIds || input.evidenceIds.length === 0) {
        throw new Error('Supporting evidence must be attached before claiming activity completion.');
      }
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectActivity>(`/api/v1/projects/${input.projectId}/activities`, {
        ...input,
        status: input.status.toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const created: ProjectActivity = { ...input, id: nextMockId('pact') };
    mockDb.update((draft) => {
      draft.projectActivities.unshift(created);
      if (created.workPackageId) {
        const sibs = draft.projectActivities.filter((a) => a.workPackageId === created.workPackageId);
        const wp = draft.projectWorkPackages.find((w) => w.id === created.workPackageId);
        if (wp && sibs.length) {
          wp.progressPercent = Number(
            (sibs.reduce((s, a) => s + a.progressPercent, 0) / sibs.length).toFixed(1)
          );
        }
      }
    });
    return created;
  },

  async updateProjectActivity(activityId: string, patch: Partial<ProjectActivity>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<ProjectActivity>(`/api/v1/donor-activities/${activityId}`, {
        ...patch,
        status: patch.status ? patch.status.toUpperCase() : undefined,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const act = draft.projectActivities.find((a) => a.id === activityId);
      if (!act) throw new Error('Project activity not found.');
      const nextStatus = patch.status ?? act.status;
      const nextNotes = patch.completionNotes ?? act.completionNotes ?? '';
      const nextEv = patch.evidenceIds ?? act.evidenceIds ?? [];
      if (nextStatus === 'completed') {
        if (nextNotes.trim().length < 5) {
          throw new Error('Completion notes (at least 5 characters) are required before claiming completion.');
        }
        if (nextEv.length === 0) {
          throw new Error('At least one supporting evidence document is required before claiming completion.');
        }
      }
      Object.assign(act, patch);
      if (nextStatus === 'completed') {
        act.progressPercent = 100;
        act.completedAt = act.completedAt || new Date().toISOString().slice(0, 10);
      }
      if (act.workPackageId) {
        const sibs = draft.projectActivities.filter((a) => a.workPackageId === act.workPackageId);
        const wp = draft.projectWorkPackages.find((w) => w.id === act.workPackageId);
        if (wp && sibs.length) {
          wp.progressPercent = Number(
            (sibs.reduce((s, a) => s + a.progressPercent, 0) / sibs.length).toFixed(1)
          );
          if (sibs.every((a) => a.status === 'completed')) wp.status = 'completed';
        }
      }
    });
  },

  async createProjectMilestone(input: Omit<ProjectMilestone, 'id' | 'status'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectMilestone>(`/api/v1/projects/${input.projectId}/milestones`, input);
      notifyLiveMutation();
      return res;
    }
    const created: ProjectMilestone = { ...input, id: nextMockId('pm'), status: 'pending' };
    mockDb.update((draft) => {
      draft.projectMilestones.unshift(created);
      const proj = draft.donorProjects.find((p) => p.id === input.projectId);
      if (proj) {
        const ms = draft.projectMilestones.filter((m) => m.projectId === input.projectId);
        proj.totalMilestones = ms.length;
        proj.milestonesCompleted = ms.filter((m) => m.status === 'achieved').length;
      }
    });
    return created;
  },

  async updateProjectMilestone(milestoneId: string, patch: Partial<ProjectMilestone>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<ProjectMilestone>(`/api/v1/donor-milestones/${milestoneId}`, {
        ...patch,
        status: patch.status ? patch.status.toUpperCase() : undefined,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const m = draft.projectMilestones.find((x) => x.id === milestoneId);
      if (!m) throw new Error('Milestone not found.');
      const nextStatus = patch.status ?? m.status;
      if (nextStatus === 'achieved') {
        const notes = (patch.achievementNotes ?? m.achievementNotes ?? '').trim();
        const evId = patch.evidenceId ?? m.evidenceId;
        if (notes.length < 5 && !evId) {
          throw new Error('Achievement notes or supporting evidence are required to mark a milestone achieved.');
        }
        m.achievedAt = patch.achievedAt || new Date().toISOString().slice(0, 10);
      }
      Object.assign(m, patch);
      const proj = draft.donorProjects.find((p) => p.id === m.projectId);
      if (proj) {
        const ms = draft.projectMilestones.filter((x) => x.projectId === m.projectId);
        proj.totalMilestones = ms.length;
        proj.milestonesCompleted = ms.filter((x) => x.status === 'achieved').length;
      }
    });
  },

  async createProjectDeliverable(input: Omit<ProjectDeliverable, 'id' | 'submissionStatus'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectDeliverable>(`/api/v1/projects/${input.projectId}/deliverables`, input);
      notifyLiveMutation();
      return res;
    }
    const created: ProjectDeliverable = {
      ...input,
      id: nextMockId('pd'),
      submissionStatus: input.documentId ? 'submitted' : 'pending',
      submittedAt: input.documentId ? new Date().toISOString().slice(0, 10) : undefined,
      reviewHistory: [],
    };
    mockDb.update((draft) => {
      draft.projectDeliverables.unshift(created);
    });
    return created;
  },

  async submitProjectDeliverable(deliverableId: string, documentId: string) {
    if (!documentId.trim()) throw new Error('Attach a deliverable document before submitting.');
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectDeliverable>(`/api/v1/donor-deliverables/${deliverableId}/submit`, {
        documentId,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const d = draft.projectDeliverables.find((x) => x.id === deliverableId);
      if (!d) throw new Error('Deliverable not found.');
      d.documentId = documentId;
      d.submissionStatus = 'submitted';
      d.submittedAt = new Date().toISOString().slice(0, 10);
    });
  },

  async verifyProjectDeliverable(deliverableId: string, decision: 'VERIFIED' | 'RETURNED', comment?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectDeliverable>(`/api/v1/donor-deliverables/${deliverableId}/verify`, {
        decision,
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT', 'AUDITOR', 'DEAN'].includes(actor.role)) {
      throw new Error('Deliverable verification requires reviewer authorization.');
    }
    if (decision === 'RETURNED' && (comment || '').trim().length < 5) {
      throw new Error('A comment of at least 5 characters is required when returning a deliverable.');
    }
    mockDb.update((draft) => {
      const d = draft.projectDeliverables.find((x) => x.id === deliverableId);
      if (!d) throw new Error('Deliverable not found.');
      d.submissionStatus = decision === 'VERIFIED' ? 'verified' : 'returned';
      d.reviewerComment = comment?.trim() || undefined;
      d.verifiedBy = actor.name;
      d.verifiedAt = new Date().toISOString().slice(0, 10);
      d.reviewHistory = [
        ...(d.reviewHistory || []),
        {
          decision,
          comment: comment?.trim() || null,
          reviewerName: actor.name,
          reviewedAt: new Date().toISOString().slice(0, 10),
        },
      ];
    });
  },

  // ---------------- DONOR BUDGETS, RECEIPTS, REVISIONS & EXPENDITURES ----------------
  async recordFundingReceipt(
    projectId: string,
    input: { amountNative: number; currency: string; exchangeRateToEtb?: number; notes?: string }
  ) {
    if (input.amountNative <= 0) throw new Error('Funding receipt amount must be greater than zero.');
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/funding-receipts`, input);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === projectId);
      if (!p) throw new Error('Donor project not found.');
      const rate = Number(input.exchangeRateToEtb ?? p.exchangeRateToEtb ?? 1);
      const etb = input.currency === 'ETB' ? input.amountNative : input.amountNative * rate;
      if ((p.fundingReceivedEtb || 0) + etb > p.approvedBudgetEtb * 1.0001) {
        throw new Error('Funding received cannot exceed approved project budget without an approved budget amendment.');
      }
      p.fundingReceivedNative = (p.fundingReceivedNative || 0) + input.amountNative;
      p.fundingReceivedEtb = (p.fundingReceivedEtb || 0) + etb;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'PROJECT_FUNDING_RECEIVED',
        entityType: 'DonorProject',
        entityId: p.id,
        summary: `Recorded funding receipt of ${input.amountNative.toLocaleString()} ${input.currency} for ${p.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async createBudgetAllocation(
    input: Omit<ProjectBudgetAllocation, 'id' | 'status' | 'requestedBy'>
  ) {
    if (input.allocatedAmount <= 0) throw new Error('Allocated amount must be greater than zero.');
    if (input.committedAmount < 0 || input.committedAmount > input.allocatedAmount) {
      throw new Error('Committed amount must be between 0 and allocated amount.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectBudgetAllocation>(
        `/api/v1/projects/${input.projectId}/allocations`,
        input
      );
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    let created!: ProjectBudgetAllocation;
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === input.projectId);
      if (!p) throw new Error('Project not found.');
      const existingSum = draft.projectBudgetAllocations
        .filter((a) => a.projectId === input.projectId && a.status !== 'rejected')
        .reduce((sum, a) => sum + a.allocatedAmount, 0);
      const limit = p.approvedBudgetNative || p.approvedBudgetEtb;
      if (existingSum + input.allocatedAmount > limit + 0.01) {
        throw new Error(
          `Allocation exceeds available approved budget (${(limit - existingSum).toLocaleString()} ${p.currency || 'ETB'} remaining).`
        );
      }
      const autoApprove = ['SPDO', 'PRESIDENT'].includes(actor.role);
      created = {
        ...input,
        id: nextMockId('alloc'),
        status: autoApprove ? 'approved' : 'pending_approval',
        requestedBy: actor.name,
        ...(autoApprove ? { approvedBy: actor.name, approvedAt: new Date().toISOString().slice(0, 10) } : {}),
      };
      draft.projectBudgetAllocations.unshift(created);
      if (autoApprove) {
        const approvedAllocs = draft.projectBudgetAllocations.filter(
          (a) => a.projectId === input.projectId && a.status === 'approved'
        );
        p.allocatedBudgetEtb = approvedAllocs.reduce((s, a) => s + a.allocatedAmount * a.exchangeRateToEtb, 0);
        p.committedAmountEtb = approvedAllocs.reduce((s, a) => s + a.committedAmount * a.exchangeRateToEtb, 0);
      }
    });
    return created;
  },

  async approveBudgetAllocation(allocationId: string, decision: 'APPROVED' | 'REJECTED') {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-allocations/${allocationId}/approve`, { decision });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only authorized institutional authorities may approve budget allocations.');
    }
    mockDb.update((draft) => {
      const alloc = draft.projectBudgetAllocations.find((a) => a.id === allocationId);
      if (!alloc) throw new Error('Allocation not found.');
      alloc.status = decision === 'APPROVED' ? 'approved' : 'rejected';
      alloc.approvedBy = actor.name;
      alloc.approvedAt = new Date().toISOString().slice(0, 10);
      const p = draft.donorProjects.find((x) => x.id === alloc.projectId);
      if (p) {
        const approvedAllocs = draft.projectBudgetAllocations.filter(
          (a) => a.projectId === alloc.projectId && a.status === 'approved'
        );
        p.allocatedBudgetEtb = approvedAllocs.reduce((s, a) => s + a.allocatedAmount * a.exchangeRateToEtb, 0);
        p.committedAmountEtb = approvedAllocs.reduce((s, a) => s + a.committedAmount * a.exchangeRateToEtb, 0);
      }
    });
  },

  async requestBudgetRevision(
    input: Omit<ProjectBudgetRevision, 'id' | 'status' | 'requestedBy' | 'createdAt'>
  ) {
    if (input.amount <= 0) throw new Error('Revision amount must be greater than zero.');
    if ((input.reason || '').trim().length < 10) {
      throw new Error('Provide a detailed justification (at least 10 characters) for this budget revision.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectBudgetRevision>(
        `/api/v1/projects/${input.projectId}/revisions`,
        {
          revisionType: input.revisionType.toUpperCase(),
          fromCategory: input.fromCategory,
          toCategory: input.toCategory,
          amount: input.amount,
          currency: input.currency,
          reason: input.reason,
        }
      );
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const created: ProjectBudgetRevision = {
      ...input,
      id: nextMockId('rev'),
      status: 'pending_approval',
      requestedBy: actor.name,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    mockDb.update((draft) => {
      draft.projectBudgetRevisions.unshift(created);
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['SPDO', 'PRESIDENT'],
        title: 'Budget Revision Pending Approval',
        message: `${actor.name} requested a ${input.revisionType.replace('_', ' ')} (${input.amount.toLocaleString()} ${input.currency}).`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/planning/donor/budget',
      });
    });
    return created;
  },

  async reviewBudgetRevision(
    revisionId: string,
    decision: 'APPROVED' | 'RETURNED' | 'REJECTED',
    comment?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-revisions/${revisionId}/review`, {
        decision,
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only authorized institutional authorities may approve budget revisions.');
    }
    if (decision !== 'APPROVED' && (comment || '').trim().length < 5) {
      throw new Error('A review comment of at least 5 characters is required.');
    }
    mockDb.update((draft) => {
      const rev = draft.projectBudgetRevisions.find((r) => r.id === revisionId);
      if (!rev) throw new Error('Budget revision not found.');
      rev.status = decision.toLowerCase() as ProjectBudgetRevision['status'];
      rev.reviewedBy = actor.name;
      rev.reviewedAt = new Date().toISOString().slice(0, 10);
      rev.reviewComment = comment?.trim();
      if (decision === 'APPROVED') {
        const p = draft.donorProjects.find((x) => x.id === rev.projectId);
        if (p && rev.revisionType === 'budget_amendment') {
          const deltaEtb = rev.amount * (p.exchangeRateToEtb || 1);
          p.approvedBudgetNative = (p.approvedBudgetNative || 0) + rev.amount;
          p.approvedBudgetEtb += deltaEtb;
        } else if (p && rev.revisionType === 'reallocation' && rev.fromCategory && rev.toCategory) {
          const fromAlloc = draft.projectBudgetAllocations.find(
            (a) => a.projectId === rev.projectId && a.category === rev.fromCategory && a.status === 'approved'
          );
          if (fromAlloc && fromAlloc.allocatedAmount >= rev.amount) {
            fromAlloc.allocatedAmount -= rev.amount;
            const toAlloc = draft.projectBudgetAllocations.find(
              (a) => a.projectId === rev.projectId && a.category === rev.toCategory && a.status === 'approved'
            );
            if (toAlloc) {
              toAlloc.allocatedAmount += rev.amount;
            } else {
              draft.projectBudgetAllocations.unshift({
                id: nextMockId('alloc'),
                projectId: rev.projectId,
                category: rev.toCategory,
                allocatedAmount: rev.amount,
                committedAmount: 0,
                currency: rev.currency,
                exchangeRateToEtb: p.exchangeRateToEtb || 1,
                status: 'approved',
                requestedBy: rev.requestedBy,
                approvedBy: actor.name,
                approvedAt: new Date().toISOString().slice(0, 10),
              });
            }
          }
        }
      }
    });
  },

  async recordDonorExpenditure(input: Omit<DonorExpenditure, 'id' | 'recordedAt'>) {
    const ref = (input.referenceNumber || `VCH-${Date.now().toString().slice(-6)}`).trim().toUpperCase();
    const txDate = input.transactionDate || new Date().toISOString().slice(0, 10);
    const currency = (input.currency || 'ETB').trim().toUpperCase();
    const rate = Number(input.exchangeRate || 1);
    const origAmount = Number(input.originalAmount ?? input.amountEtb);
    if (!Number.isFinite(origAmount) || origAmount <= 0) {
      throw new Error('Expenditure amount must be greater than zero.');
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error('Exchange rate must be greater than zero.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<DonorExpenditure>(`/api/v1/projects/${input.projectId}/expenditures`, {
        allocationId: input.allocationId,
        activityId: input.activityId,
        periodLabel: input.periodLabel,
        category: input.category,
        transactionDate: txDate,
        referenceNumber: ref,
        currency,
        originalAmount: origAmount,
        exchangeRate: rate,
        amountEtb: input.amountEtb,
        description: input.description,
        documentId: input.documentId,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    let entry!: DonorExpenditure;
    mockDb.update((draft) => {
      const p = draft.donorProjects.find((x) => x.id === input.projectId);
      if (!p) throw new Error('Donor project not found.');
      if (['draft', 'pending_approval', 'closed', 'cancelled'].includes(p.status)) {
        throw new Error(`Cannot record expenditure while project is in ${p.status} status.`);
      }
      if (
        draft.donorExpenditures.some(
          (e) =>
            e.projectId === input.projectId &&
            (e.referenceNumber || '').trim().toUpperCase() === ref
        )
      ) {
        throw new Error(`Duplicate financial transaction blocked: reference "${ref}" already exists for this project.`);
      }
      if (currency !== (p.currency || 'ETB') && rate === 1) {
        throw new Error(`Provide an explicit exchange rate for ${currency} transactions on a ${p.currency || 'ETB'} project.`);
      }
      entry = {
        ...input,
        id: nextMockId('exp'),
        referenceNumber: ref,
        transactionDate: txDate,
        currency,
        originalAmount: origAmount,
        exchangeRate: rate,
        reportingCurrency: p.currency || 'ETB',
        verificationStatus: 'pending',
        isAdjustment: false,
        recordedAt: new Date().toISOString().slice(0, 10),
      };
      draft.donorExpenditures.unshift(entry);
      // Do not treat unverified expense as approved expenditure.
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'EXPENDITURE_RECORDED',
        entityType: 'ProjectExpenditure',
        entityId: entry.id,
        summary: `Recorded pending expenditure ${ref} (${origAmount.toLocaleString()} ${currency}) for ${p.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return entry;
  },

  async verifyDonorExpenditure(
    expenditureId: string,
    decision: 'VERIFIED' | 'REJECTED',
    comment?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-expenditures/${expenditureId}/verify`, {
        decision,
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['AUDITOR', 'SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only authorized auditors or institutional reviewers may verify expenditures.');
    }
    if (decision === 'REJECTED' && (comment || '').trim().length < 5) {
      throw new Error('A rejection comment (at least 5 characters) is required.');
    }
    mockDb.update((draft) => {
      const exp = draft.donorExpenditures.find((e) => e.id === expenditureId);
      if (!exp) throw new Error('Expenditure record not found.');
      if (exp.recordedBy === actor.name) {
        throw new Error('You cannot verify an expenditure you recorded yourself.');
      }
      exp.verificationStatus = decision === 'VERIFIED' ? 'verified' : 'rejected';
      exp.verifiedBy = actor.name;
      exp.verifiedAt = new Date().toISOString().slice(0, 10);
      exp.verificationComment = comment?.trim();
      const proj = draft.donorProjects.find((p) => p.id === exp.projectId);
      if (proj) {
        proj.expenditureEtb = draft.donorExpenditures
          .filter((e) => e.projectId === proj.id && e.verificationStatus === 'verified')
          .reduce((sum, e) => sum + e.amountEtb, 0);
      }
    });
  },

  async adjustDonorExpenditure(
    expenditureId: string,
    input: { amountDeltaEtb: number; referenceNumber: string; transactionDate: string; reason: string; documentId?: string }
  ) {
    if ((input.reason || '').trim().length < 5) {
      throw new Error('Adjustment reason (at least 5 characters) is required.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-expenditures/${expenditureId}/adjust`, input);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const orig = draft.donorExpenditures.find((e) => e.id === expenditureId);
      if (!orig) throw new Error('Original expenditure not found.');
      const ref = input.referenceNumber.trim().toUpperCase();
      if (draft.donorExpenditures.some((e) => e.projectId === orig.projectId && (e.referenceNumber || '').toUpperCase() === ref)) {
        throw new Error(`Reference "${ref}" already exists for this project.`);
      }
      draft.donorExpenditures.unshift({
        id: nextMockId('exp'),
        projectId: orig.projectId,
        allocationId: orig.allocationId,
        activityId: orig.activityId,
        periodLabel: orig.periodLabel,
        category: orig.category,
        transactionDate: input.transactionDate,
        referenceNumber: ref,
        currency: orig.currency,
        originalAmount: input.amountDeltaEtb,
        exchangeRate: orig.exchangeRate,
        reportingCurrency: orig.reportingCurrency,
        amountEtb: input.amountDeltaEtb,
        description: `Adjustment for ${orig.referenceNumber || orig.id}: ${input.reason.trim()}`,
        documentId: input.documentId,
        verificationStatus: 'pending',
        isAdjustment: true,
        adjustsExpenditureId: orig.id,
        recordedBy: actor.name,
        recordedAt: new Date().toISOString().slice(0, 10),
      });
    });
  },

  // ---------------- DONOR INDICATORS & PHYSICAL PERFORMANCE ----------------
  async createProjectIndicator(input: Omit<ProjectIndicator, 'id' | 'currentValue' | 'achievementPercent' | 'approvalStatus'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<ProjectIndicator>(`/api/v1/projects/${input.projectId}/indicators`, {
        ...input,
        measurementMethod: input.measurementMethod.toUpperCase(),
        direction: input.direction.toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const autoApprove = ['SPDO', 'PRESIDENT'].includes(actor.role);
    let created!: ProjectIndicator;
    mockDb.update((draft) => {
      const code = input.code.trim().toUpperCase();
      if (draft.projectIndicators.some((i) => i.projectId === input.projectId && i.code.toUpperCase() === code)) {
        throw new Error(`Indicator code ${code} already exists in this project.`);
      }
      created = {
        ...input,
        id: nextMockId('pind'),
        code,
        currentValue: input.baselineValue,
        achievementPercent: 0,
        approvalStatus: autoApprove ? 'approved' : 'draft',
        ...(autoApprove ? { approvedBy: actor.name } : {}),
      };
      draft.projectIndicators.unshift(created);
    });
    return created;
  },

  async approveProjectIndicator(indicatorId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-indicators/${indicatorId}/approve`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['SPDO', 'PRESIDENT'].includes(actor.role)) {
      throw new Error('Only authorized institutional authorities may approve project target baselines.');
    }
    mockDb.update((draft) => {
      const ind = draft.projectIndicators.find((i) => i.id === indicatorId);
      if (!ind) throw new Error('Indicator not found.');
      ind.approvalStatus = 'approved';
      ind.approvedBy = actor.name;
    });
  },

  async updateProjectPhysicalProgress(
    projectId: string,
    physicalActualPercent: number,
    milestonesCompleted: number,
    extras?: {
      indicatorId?: string;
      workPackageId?: string;
      achievementDate?: string;
      quantityAchieved?: number;
      measurementUnit?: string;
      deliverablesSummary?: string;
      explanation?: string;
      documentId?: string;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/projects/${projectId}/accomplishments`, {
        indicatorId: extras?.indicatorId,
        workPackageId: extras?.workPackageId,
        achievementDate: extras?.achievementDate,
        quantityAchieved: extras?.quantityAchieved,
        measurementUnit: extras?.measurementUnit,
        physicalActualPercent,
        milestonesCompleted,
        deliverablesSummary: extras?.deliverablesSummary || 'Milestone update',
        explanation: extras?.explanation,
        documentId: extras?.documentId,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const proj = draft.donorProjects.find((p) => p.id === projectId);
      if (!proj) throw new Error('Project not found.');
      let computedPct = physicalActualPercent;
      if (extras?.indicatorId && extras.quantityAchieved !== undefined) {
        const ind = draft.projectIndicators.find((i) => i.id === extras.indicatorId);
        if (ind) {
          const actual = extras.quantityAchieved;
          if (ind.measurementMethod === 'binary') {
            computedPct = actual >= 1 ? 100 : 0;
          } else if (ind.direction === 'lower_is_better') {
            if (actual <= ind.targetValue) computedPct = 100;
            else if (ind.baselineValue > ind.targetValue) {
              computedPct = Math.max(0, ((ind.baselineValue - actual) / (ind.baselineValue - ind.targetValue)) * 100);
            } else {
              computedPct = ind.targetValue ? Math.max(0, (ind.targetValue / actual) * 100) : 0;
            }
          } else {
            computedPct = ind.targetValue ? (actual / ind.targetValue) * 100 : actual > 0 ? 100 : 0;
          }
          computedPct = Number(Math.max(0, Math.min(200, computedPct)).toFixed(2));
          ind.currentValue = actual;
          ind.achievementPercent = computedPct;
        }
      }
      proj.physicalActualPercent = Math.min(100, Math.max(0, Number(physicalActualPercent)));
      proj.milestonesCompleted = Math.min(proj.totalMilestones, Math.max(0, milestonesCompleted));
      draft.projectPhysicalAccomplishments.unshift({
        id: nextMockId('pacc'),
        projectId,
        indicatorId: extras?.indicatorId,
        workPackageId: extras?.workPackageId,
        achievementDate: extras?.achievementDate || new Date().toISOString().slice(0, 10),
        quantityAchieved: extras?.quantityAchieved,
        measurementUnit: extras?.measurementUnit,
        physicalActualPercent: computedPct,
        milestonesCompleted: proj.milestonesCompleted,
        deliverablesSummary: extras?.deliverablesSummary || 'Milestone update',
        explanation: extras?.explanation,
        documentId: extras?.documentId,
        verificationStatus: 'pending',
        recordedBy: actor.name,
        recordedAt: new Date().toISOString().slice(0, 10),
      });
    });
  },

  async verifyPhysicalAccomplishment(
    accomplishmentId: string,
    decision: 'VERIFIED' | 'REJECTED',
    comment?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/donor-accomplishments/${accomplishmentId}/verify`, {
        decision,
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!['AUDITOR', 'SPDO', 'PRESIDENT', 'DEAN'].includes(actor.role)) {
      throw new Error('Only authorized reviewers may verify physical accomplishments.');
    }
    mockDb.update((draft) => {
      const acc = draft.projectPhysicalAccomplishments.find((a) => a.id === accomplishmentId);
      if (!acc) throw new Error('Physical accomplishment record not found.');
      acc.verificationStatus = decision === 'VERIFIED' ? 'verified' : 'rejected';
      acc.verifiedBy = actor.name;
      acc.verifiedAt = new Date().toISOString().slice(0, 10);
      acc.reviewComment = comment?.trim();
    });
  },

  // ---------------- AUDIT & CORRECTIVE ACTIONS ----------------
  async createAuditSchedule(input: Omit<AuditSchedule, 'id' | 'code' | 'leadAuditorName'> & { code?: string }) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/audit/schedules', {
        code: input.code,
        title: input.title,
        auditType: input.auditType,
        academicYearId: input.academicYearId,
        strategicPeriodId: input.strategicPeriodId,
        reportingPeriodId: input.reportingPeriodId,
        plannedStartDate: input.plannedStartDate,
        plannedEndDate: input.plannedEndDate,
        leadAuditorId: input.leadAuditorId,
        description: input.description,
      });
      notifyLiveMutation();
      return res;
    }
    const start = assertIsoDate(input.plannedStartDate, 'Planned start date');
    const end = assertIsoDate(input.plannedEndDate, 'Planned end date');
    if (end < start) throw new Error('Planned end date cannot precede start date.');
    if (!input.title.trim()) throw new Error('Schedule title is required.');
    const actor = currentActorInfo();
    const leadUser = mockDb.getState().users.find((u) => u.id === input.leadAuditorId);
    const created: AuditSchedule = {
      id: nextMockId('asch'),
      code: input.code?.trim() || `ASCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      title: input.title.trim(),
      auditType: input.auditType || 'PERFORMANCE',
      academicYearId: input.academicYearId,
      strategicPeriodId: input.strategicPeriodId,
      reportingPeriodId: input.reportingPeriodId,
      plannedStartDate: start,
      plannedEndDate: end,
      status: input.status || 'planned',
      leadAuditorId: input.leadAuditorId || actor.id,
      leadAuditorName: leadUser?.fullName || actor.name,
      description: input.description?.trim(),
    };
    mockDb.update((draft) => {
      draft.auditSchedules.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_SCHEDULE_CREATED',
        entityType: 'AuditSchedule',
        entityId: created.id,
        summary: `Created audit schedule ${created.code}: ${created.title}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async updateAuditSchedule(
    id: string,
    patch: { status?: AuditSchedule['status']; actualStartDate?: string; actualEndDate?: string; description?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/audit/schedules/${id}`, {
        ...patch,
        status: patch.status?.toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const item = draft.auditSchedules.find((s) => s.id === id);
      if (!item) throw new Error('Audit schedule not found.');
      if (patch.status) item.status = patch.status;
      if (patch.actualStartDate) item.actualStartDate = assertIsoDate(patch.actualStartDate, 'Actual start date');
      if (patch.actualEndDate) item.actualEndDate = assertIsoDate(patch.actualEndDate, 'Actual end date');
      if (patch.description !== undefined) item.description = patch.description.trim();
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_SCHEDULE_UPDATED',
        entityType: 'AuditSchedule',
        entityId: item.id,
        summary: `Updated audit schedule ${item.code} to ${item.status}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async createAuditAssignment(input: {
    scheduleId: string;
    title: string;
    orgUnitId: string;
    leadAuditorId?: string;
    assignedAuditorIds?: string[];
    reviewerId?: string;
    linkedEntityType?: AuditAssignment['linkedEntityType'];
    linkedEntityId?: string;
    reportingPeriodId?: string;
    allowConfidential?: boolean;
    allowStudentRecords?: boolean;
    dueDate: string;
    notes?: string;
  }) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/audit/assignments', input);
      notifyLiveMutation();
      return res;
    }
    const due = assertIsoDate(input.dueDate, 'Due date');
    if (!input.title.trim()) throw new Error('Assignment title is required.');
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const unit = state.orgUnits.find((u) => u.id === input.orgUnitId);
    if (!unit) throw new Error('Selected organizational unit was not found.');
    const leadId = input.leadAuditorId || actor.id;
    if (input.reviewerId && input.reviewerId === leadId) {
      throw new Error('The independent reviewer must be different from the lead auditor.');
    }
    const assignedIds = Array.from(new Set([...(input.assignedAuditorIds || []), leadId]));
    const created: AuditAssignment = {
      id: nextMockId('aasn'),
      code: `AASN-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      scheduleId: input.scheduleId,
      title: input.title.trim(),
      orgUnitId: unit.id,
      orgUnitName: unit.name,
      leadAuditorId: leadId,
      leadAuditorName: state.users.find((u) => u.id === leadId)?.fullName || actor.name,
      assignedAuditorIds: assignedIds,
      assignedAuditorNames: assignedIds.map((id) => state.users.find((u) => u.id === id)?.fullName || id),
      reviewerId: input.reviewerId,
      reviewerName: input.reviewerId ? state.users.find((u) => u.id === input.reviewerId)?.fullName : undefined,
      linkedEntityType: input.linkedEntityType || 'UNIT',
      linkedEntityId: input.linkedEntityId,
      reportingPeriodId: input.reportingPeriodId,
      allowConfidential: Boolean(input.allowConfidential),
      allowStudentRecords: Boolean(input.allowStudentRecords),
      status: 'assigned',
      progressPercent: 0,
      dueDate: due,
      notes: input.notes?.trim(),
      history: [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: 'ASSIGNED',
          details: `Assigned to ${unit.name} (due ${due}).`,
        },
      ],
    };
    mockDb.update((draft) => {
      draft.auditAssignments.unshift(created);
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['AUDITOR'],
        title: 'New Audit Assignment',
        message: `Assigned ${created.code}: ${created.title} (${unit.name}).`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/auditor/planning/assignments',
      });
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_ASSIGNMENT_CREATED',
        entityType: 'AuditAssignment',
        entityId: created.id,
        summary: `Created audit assignment ${created.code} for ${unit.name}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async updateAuditAssignment(
    id: string,
    patch: { status?: AuditAssignment['status']; progressPercent?: number; reviewerId?: string; notes?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/audit/assignments/${id}`, {
        ...patch,
        status: patch.status?.toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const item = draft.auditAssignments.find((a) => a.id === id);
      if (!item) throw new Error('Audit assignment not found.');
      if (patch.reviewerId && patch.reviewerId === item.leadAuditorId) {
        throw new Error('The independent reviewer cannot be the same as the lead auditor.');
      }
      if (patch.progressPercent !== undefined) item.progressPercent = patch.progressPercent;
      if (patch.notes !== undefined) item.notes = patch.notes.trim();
      if (patch.status) {
        item.status = patch.status;
        if (patch.status === 'completed') {
          item.completedAt = new Date().toISOString().slice(0, 10);
          item.progressPercent = 100;
        }
      }
      item.history = [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: `STATUS_${item.status.toUpperCase()}`,
          details: `Progress ${item.progressPercent}%${patch.notes ? ` — ${patch.notes}` : ''}`,
        },
        ...(item.history || []),
      ];
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_ASSIGNMENT_UPDATED',
        entityType: 'AuditAssignment',
        entityId: item.id,
        summary: `Updated audit assignment ${item.code} to ${item.status}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async saveAuditScope(
    assignmentId: string,
    input: {
      objectives: string;
      organizationalCoverage: string[];
      recordsCovered: string;
      reportingPeriodLabel?: string;
      auditCriteria: string;
      evaluationMethods: string;
      applicablePolicies: string;
      scopeLimitations?: string;
      expectedDeliverables: string;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/assignments/${assignmentId}/scope`, input);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (!input.objectives.trim() || !input.auditCriteria.trim() || !input.evaluationMethods.trim()) {
      throw new Error('Objectives, audit criteria, and evaluation methods are required.');
    }
    let saved!: AuditScope;
    mockDb.update((draft) => {
      const assignment = draft.auditAssignments.find((a) => a.id === assignmentId);
      if (!assignment) throw new Error('Audit assignment not found.');
      const existing = draft.auditScopes.find((s) => s.assignmentId === assignmentId);
      if (existing) {
        Object.assign(existing, {
          objectives: input.objectives.trim(),
          organizationalCoverage: input.organizationalCoverage,
          recordsCovered: input.recordsCovered.trim(),
          reportingPeriodLabel: input.reportingPeriodLabel?.trim(),
          auditCriteria: input.auditCriteria.trim(),
          evaluationMethods: input.evaluationMethods.trim(),
          applicablePolicies: input.applicablePolicies.trim(),
          scopeLimitations: input.scopeLimitations?.trim(),
          expectedDeliverables: input.expectedDeliverables.trim(),
        });
        saved = existing;
      } else {
        saved = {
          id: nextMockId('ascope'),
          assignmentId,
          objectives: input.objectives.trim(),
          organizationalCoverage: input.organizationalCoverage,
          recordsCovered: input.recordsCovered.trim(),
          reportingPeriodLabel: input.reportingPeriodLabel?.trim(),
          auditCriteria: input.auditCriteria.trim(),
          evaluationMethods: input.evaluationMethods.trim(),
          applicablePolicies: input.applicablePolicies.trim(),
          scopeLimitations: input.scopeLimitations?.trim(),
          expectedDeliverables: input.expectedDeliverables.trim(),
          createdBy: actor.name,
        };
        draft.auditScopes.unshift(saved);
      }
      assignment.scope = saved;
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_SCOPE_SAVED',
        entityType: 'AuditScope',
        entityId: saved.id,
        summary: `Saved audit scope for assignment ${assignment.code}.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return saved;
  },

  async approveAuditScope(assignmentId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/assignments/${assignmentId}/scope/approve`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const scope = draft.auditScopes.find((s) => s.assignmentId === assignmentId);
      if (!scope) throw new Error('Audit scope not found.');
      if (scope.createdBy === actor.name) {
        throw new Error('Segregation of duties: you cannot approve an audit scope that you authored.');
      }
      scope.approvedBy = actor.name;
      scope.approvedAt = new Date().toISOString().slice(0, 10);
    });
  },

  async createPerformanceEvaluation(input: {
    assignmentId?: string;
    evaluationType: PerformanceEvaluation['evaluationType'];
    targetEntityId: string;
    targetLabel?: string;
    orgUnitId: string;
    reportingPeriodLabel?: string;
    rating: PerformanceEvaluation['rating'];
    alignmentScore?: number;
    verifiedActual?: string;
    reportedActual?: string;
    calculationVerified?: boolean;
    evidenceSufficient?: boolean;
    observations: string;
    gapsIdentified?: string;
    recommendations: string;
  }) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/audit/evaluations', input);
      notifyLiveMutation();
      return res;
    }
    if (!input.observations.trim() || !input.recommendations.trim()) {
      throw new Error('Evaluation observations and recommendations are required.');
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const unit = state.orgUnits.find((u) => u.id === input.orgUnitId);
    const created: PerformanceEvaluation = {
      id: nextMockId('peval'),
      code: `EVAL-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      assignmentId: input.assignmentId,
      evaluationType: input.evaluationType,
      targetEntityId: input.targetEntityId,
      targetLabel: input.targetLabel,
      orgUnitId: input.orgUnitId,
      orgUnitName: unit?.name || 'Haramaya University',
      reportingPeriodLabel: input.reportingPeriodLabel,
      rating: input.rating,
      alignmentScore: input.alignmentScore,
      verifiedActual: input.verifiedActual,
      reportedActual: input.reportedActual,
      calculationVerified: input.calculationVerified ?? true,
      evidenceSufficient: input.evidenceSufficient ?? true,
      observations: input.observations.trim(),
      gapsIdentified: input.gapsIdentified?.trim(),
      recommendations: input.recommendations.trim(),
      evaluatorName: actor.name,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    mockDb.update((draft) => {
      draft.performanceEvaluations.unshift(created);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'PERFORMANCE_EVALUATION_RECORDED',
        entityType: 'PerformanceEvaluation',
        entityId: created.id,
        summary: `Recorded ${created.evaluationType} evaluation ${created.code} (${created.rating}) without modifying source record.`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return created;
  },

  async inspectReport(
    reportId: string,
    input: {
      assignmentId?: string;
      inspectionOutcome: ReportInspection['inspectionOutcome'];
      completenessVerified: boolean;
      periodVerified: boolean;
      sourceConsistencyVerified: boolean;
      observations: string;
      inconsistenciesFound?: string;
      flaggedForInvestigation?: boolean;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/reports/${reportId}/inspect`, input);
      notifyLiveMutation();
      return res;
    }
    if (!input.observations.trim()) throw new Error('Audit inspection observations are required.');
    const actor = currentActorInfo();
    const flagged = Boolean(input.flaggedForInvestigation || input.inspectionOutcome !== 'VERIFIED_COMPLETE');
    let saved!: ReportInspection;
    mockDb.update((draft) => {
      const report = draft.reports.find((r) => r.id === reportId);
      if (!report) throw new Error('Performance report not found.');
      if (report.submittedBy === actor.name) {
        throw new Error('Segregation of duties: you cannot inspect a report that you prepared.');
      }
      const existing = draft.reportInspections.find((i) => i.reportId === reportId);
      const historyEntry = {
        timestamp: new Date().toISOString(),
        inspectorName: actor.name,
        outcome: input.inspectionOutcome,
        observations: input.observations.trim(),
        flagged,
      };
      if (existing) {
        Object.assign(existing, {
          assignmentId: input.assignmentId ?? existing.assignmentId,
          inspectionOutcome: input.inspectionOutcome,
          completenessVerified: input.completenessVerified,
          periodVerified: input.periodVerified,
          sourceConsistencyVerified: input.sourceConsistencyVerified,
          observations: input.observations.trim(),
          inconsistenciesFound: input.inconsistenciesFound?.trim(),
          flaggedForInvestigation: flagged,
          inspectorName: actor.name,
          inspectedAt: new Date().toISOString(),
          history: [historyEntry, ...(existing.history || [])],
        });
        saved = existing;
      } else {
        saved = {
          id: nextMockId('rinsp'),
          reportId,
          assignmentId: input.assignmentId,
          orgUnitId: report.orgUnitId,
          inspectionOutcome: input.inspectionOutcome,
          completenessVerified: input.completenessVerified,
          periodVerified: input.periodVerified,
          sourceConsistencyVerified: input.sourceConsistencyVerified,
          observations: input.observations.trim(),
          inconsistenciesFound: input.inconsistenciesFound?.trim(),
          flaggedForInvestigation: flagged,
          inspectorName: actor.name,
          inspectedAt: new Date().toISOString(),
          history: [historyEntry],
        };
        draft.reportInspections.unshift(saved);
      }
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: flagged ? 'REPORT_FLAGGED_FOR_INVESTIGATION' : 'REPORT_INSPECTED',
        entityType: 'ReportInspection',
        entityId: saved.id,
        summary: `Inspected ${report.code} -> ${input.inspectionOutcome}.`,
        ipAddress: '127.0.0.1',
        severity: flagged ? 'warning' : 'info',
      });
    });
    return saved;
  },

  async verifyEvidenceExtended(
    evidenceId: string,
    input: {
      status: EvidenceDocument['verificationStatus'];
      comments?: string;
      supportingObservations?: string;
      linkedRecordType?: string;
      linkedRecordId?: string;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/audit/evidence/${evidenceId}/verify`, {
        status: input.status.toUpperCase(),
        comments: input.comments,
        supportingObservations: input.supportingObservations,
        linkedRecordType: input.linkedRecordType,
        linkedRecordId: input.linkedRecordId,
      });
      notifyLiveMutation();
      return res;
    }
    const comment = (input.comments || '').trim();
    if (
      ['rejected', 'additional_evidence_required', 'missing'].includes(input.status) &&
      comment.length < 5
    ) {
      throw new Error('Verification comments (at least 5 characters) are required for this decision.');
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const doc = draft.evidence.find((e) => e.id === evidenceId);
      if (!doc) throw new Error('Evidence document not found.');
      if (doc.uploadedBy === actor.name) {
        throw new Error('Segregation of duties: you cannot verify evidence that you uploaded.');
      }
      const prevStatus = doc.verificationStatus;
      doc.verificationStatus = input.status;
      doc.verifiedBy = actor.name;
      doc.verifiedAt = new Date().toISOString().slice(0, 10);
      doc.reviewComment = comment || undefined;
      if (comment) doc.notes = comment;
      draft.evidenceVerifications.unshift({
        id: nextMockId('evv'),
        documentId: doc.id,
        linkedRecordType: input.linkedRecordType || (doc.reportId ? 'REPORT' : doc.projectId ? 'PROJECT' : undefined),
        linkedRecordId: input.linkedRecordId || doc.reportId || doc.projectId,
        decision: input.status,
        auditorName: actor.name,
        comments: comment || undefined,
        supportingObservations: input.supportingObservations?.trim(),
        verifiedAt: new Date().toISOString(),
      });
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: `EVIDENCE_${input.status.toUpperCase()}`,
        entityType: 'Document',
        entityId: doc.id,
        summary: `Marked evidence "${doc.title}" as ${input.status}${comment ? ` — ${comment}` : ''}.`,
        previousValues: { verificationStatus: prevStatus },
        updatedValues: { verificationStatus: input.status },
        modificationReason: comment || undefined,
        ipAddress: '127.0.0.1',
        severity: input.status === 'verified' ? 'info' : 'warning',
      });
      if (input.status === 'additional_evidence_required' || input.status === 'rejected') {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['DEPARTMENT_HEAD'],
          title:
            input.status === 'additional_evidence_required'
              ? 'Additional Evidence Requested'
              : 'Evidence Rejected by Auditor',
          message: `"${doc.title}" requires attention: ${comment}`,
          type: 'action_required',
          createdAt: 'Just now',
          isRead: false,
          linkPath: '/department/evidence/documents',
        });
      }
    });
  },

  async createAuditFinding(input: Omit<AuditFinding, 'id' | 'code' | 'createdAt'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<AuditFinding>('/api/v1/audit/findings', {
        title: input.title,
        orgUnitId: input.orgUnitId,
        assignmentId: input.assignmentId,
        reportId: input.reportId,
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
        findingCategory: input.findingCategory || input.findingType?.toUpperCase() || 'COMPLIANCE',
        severity: input.severity.toUpperCase(),
        status: input.status ? input.status.toUpperCase() : 'ISSUED',
        description: input.description,
        auditCriteria: input.auditCriteria,
        observedCondition: input.observedCondition,
        supportingEvidenceIds: input.supportingEvidenceIds,
        rootCause: input.rootCause,
        riskImpact: input.riskImpact,
        recommendation: input.recommendation,
        responsibleUnitId: input.responsibleUnitId || input.orgUnitId,
        assignedPersonName: input.assignedPersonName,
        findingDate: input.findingDate,
        responseDeadline: input.responseDeadline,
      });
      notifyLiveMutation();
      return res;
    }
    if (input.findingDate && input.responseDeadline && input.responseDeadline < input.findingDate) {
      throw new Error('Response deadline cannot precede finding date.');
    }
    const actor = currentActorInfo();
    const finding: AuditFinding = {
      ...input,
      id: nextMockId('af'),
      code: `AUD-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      findingDate: input.findingDate || new Date().toISOString().slice(0, 10),
      history: [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: `FINDING_${(input.status || 'issued').toUpperCase()}`,
          details: `Created ${input.severity} finding.`,
        },
      ],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    mockDb.update((draft) => {
      draft.auditFindings.unshift(finding);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_FINDING_CREATED',
        entityType: 'AuditFinding',
        entityId: finding.id,
        summary: `Created ${finding.severity} finding ${finding.code}: ${finding.title}.`,
        ipAddress: '127.0.0.1',
        severity: finding.severity === 'critical' ? 'security' : 'warning',
      });
      if (finding.status !== 'draft') {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['DEAN', 'DEPARTMENT_HEAD'],
          title: `Audit Finding Issued (${finding.code})`,
          message: `${finding.title} requires management response.`,
          type: 'action_required',
          createdAt: 'Just now',
          isRead: false,
          linkPath: '/dean',
        });
      }
    });
    return finding;
  },

  async updateAuditFinding(
    findingId: string,
    patch: Partial<AuditFinding> & { comment?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/audit/findings/${findingId}`, {
        title: patch.title,
        severity: patch.severity?.toUpperCase(),
        status: patch.status?.toUpperCase(),
        description: patch.description,
        auditCriteria: patch.auditCriteria,
        observedCondition: patch.observedCondition,
        supportingEvidenceIds: patch.supportingEvidenceIds,
        rootCause: patch.rootCause,
        riskImpact: patch.riskImpact,
        recommendation: patch.recommendation,
        responseDeadline: patch.responseDeadline,
        comment: patch.comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const f = draft.auditFindings.find((item) => item.id === findingId);
      if (!f) throw new Error('Audit finding not found.');
      if (patch.status === 'resolved' || patch.status === 'closed') {
        const linkedActions = draft.correctiveActions.filter((ca) => ca.findingId === f.id);
        const evCount = (patch.supportingEvidenceIds || f.supportingEvidenceIds || []).length;
        const verifiedCaEvidence = linkedActions.some(
          (ca) => (ca.status === 'verified' || ca.status === 'closed') && (ca.evidenceIds?.length || 0) > 0
        );
        if (evCount === 0 && !verifiedCaEvidence) {
          throw new Error(
            'A finding cannot be marked resolved or closed without supporting evidence and independent verification.'
          );
        }
        const unverified = linkedActions.filter((ca) => ca.status !== 'verified' && ca.status !== 'closed');
        if (unverified.length > 0) {
          throw new Error(
            `Cannot close finding while ${unverified.length} linked corrective action(s) remain unverified.`
          );
        }
        if (patch.status === 'closed') {
          f.closedBy = actor.name;
          f.closedAt = new Date().toISOString().slice(0, 10);
        }
      }
      const prevStatus = f.status;
      Object.assign(f, patch);
      f.history = [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: `FINDING_${f.status.toUpperCase()}`,
          details: patch.comment || `Status updated (${prevStatus} -> ${f.status}).`,
        },
        ...(f.history || []),
      ];
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'AUDIT_FINDING_UPDATED',
        entityType: 'AuditFinding',
        entityId: f.id,
        summary: `Updated finding ${f.code} (${prevStatus} -> ${f.status}).`,
        previousValues: { status: prevStatus },
        updatedValues: { status: f.status },
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
  },

  async recordFindingManagementResponse(findingId: string, response: string, assignedPersonName?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/findings/${findingId}/management-response`, {
        response,
        assignedPersonName,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (actor.role === 'AUDITOR') {
      throw new Error(
        'Independence violation: Internal Auditors cannot record management responses on behalf of the audited organizational unit.'
      );
    }
    if (response.trim().length < 10) {
      throw new Error('Management response must be at least 10 characters.');
    }
    mockDb.update((draft) => {
      const f = draft.auditFindings.find((item) => item.id === findingId);
      if (!f) throw new Error('Audit finding not found.');
      f.managementResponse = response.trim();
      f.managementRespondedBy = actor.name;
      f.managementRespondedAt = new Date().toISOString().slice(0, 10);
      if (assignedPersonName?.trim()) f.assignedPersonName = assignedPersonName.trim();
      if (['open', 'issued', 'management_response_pending'].includes(f.status)) {
        f.status = 'corrective_action_pending';
      }
      f.history = [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: 'MANAGEMENT_RESPONSE_RECORDED',
          details: response.trim(),
        },
        ...(f.history || []),
      ];
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['AUDITOR'],
        title: `Management Response Recorded (${f.code})`,
        message: `${actor.name} responded to ${f.code}: ${f.title}.`,
        type: 'info',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/auditor/findings',
      });
    });
  },

  async createCorrectiveAction(input: Omit<CorrectiveAction, 'id'>) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<CorrectiveAction>('/api/v1/audit/corrective-actions', {
        findingId: input.findingId,
        orgUnitId: input.orgUnitId,
        title: input.title,
        actionDescription: input.actionDescription,
        expectedOutcome: input.expectedOutcome,
        assignedToUserId: input.assignedToUserId,
        assignedToName: input.assignedTo,
        startDate: input.startDate,
        dueDate: input.dueDate,
        priority: input.priority?.toUpperCase() || 'MEDIUM',
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const action: CorrectiveAction = {
      ...input,
      id: nextMockId('ca'),
      progressPercent: input.progressPercent ?? 0,
      verificationStatus: input.verificationStatus || 'pending',
      history: [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: 'ACTION_ASSIGNED',
          details: `Assigned to ${input.assignedTo} (due ${input.dueDate}).`,
        },
      ],
    };
    mockDb.update((draft) => {
      draft.correctiveActions.unshift(action);
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: 'CORRECTIVE_ACTION_CREATED',
        entityType: 'CorrectiveAction',
        entityId: action.id,
        summary: `Assigned corrective action "${action.title}" (due ${action.dueDate}).`,
        ipAddress: '127.0.0.1',
        severity: 'info',
      });
    });
    return action;
  },

  async submitCorrectiveActionImplementation(
    actionId: string,
    input: {
      progressPercent?: number;
      completionNotes?: string;
      evidenceIds?: string[];
      submitForVerification?: boolean;
    }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/corrective-actions/${actionId}/implement`, input);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (actor.role === 'AUDITOR') {
      throw new Error(
        'Independence violation: Internal Auditors cannot implement or mark unit corrective actions as completed on behalf of the responsible unit.'
      );
    }
    mockDb.update((draft) => {
      const item = draft.correctiveActions.find((c) => c.id === actionId);
      if (!item) throw new Error('Corrective action not found.');
      if (item.status === 'verified' || item.status === 'closed') {
        throw new Error('Verified and closed corrective actions cannot be altered.');
      }
      const evidenceIds = Array.from(new Set([...(input.evidenceIds || []), ...(item.evidenceIds || [])].filter(Boolean)));
      if (input.submitForVerification) {
        const notes = (input.completionNotes || item.completionNotes || '').trim();
        if (notes.length < 5) {
          throw new Error('Completion notes (at least 5 characters) are required before submitting for verification.');
        }
        if (evidenceIds.length === 0) {
          throw new Error('At least one supporting completion evidence document is required before submitting for auditor verification.');
        }
        item.status = 'submitted_for_verification';
        item.progressPercent = 100;
        item.completionDate = new Date().toISOString().slice(0, 10);
        item.submittedBy = actor.name;
        item.submittedAt = new Date().toISOString().slice(0, 10);
        item.verificationStatus = 'under_review';
      } else {
        item.status = 'in_progress';
        if (input.progressPercent !== undefined) item.progressPercent = input.progressPercent;
      }
      if (input.completionNotes !== undefined) item.completionNotes = input.completionNotes.trim();
      item.evidenceIds = evidenceIds;
      item.evidenceSubmitted = evidenceIds.length > 0;
      item.history = [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: input.submitForVerification ? 'SUBMITTED_FOR_VERIFICATION' : 'PROGRESS_UPDATED',
          details: input.completionNotes?.trim() || `Progress ${item.progressPercent}%`,
        },
        ...(item.history || []),
      ];
      if (input.submitForVerification) {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['AUDITOR'],
          title: 'Corrective Action Submitted for Verification',
          message: `"${item.title}" was submitted with evidence by ${actor.name}.`,
          type: 'action_required',
          createdAt: 'Just now',
          isRead: false,
          linkPath: '/auditor/corrective/completed',
        });
      }
    });
  },

  async verifyCorrectiveAction(
    actionId: string,
    decision: 'VERIFIED' | 'CLOSED' | 'RETURNED_FOR_ACTION',
    remarks?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/corrective-actions/${actionId}/verify`, {
        decision,
        remarks,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    const trimmed = (remarks || '').trim();
    if (decision === 'RETURNED_FOR_ACTION' && trimmed.length < 5) {
      throw new Error('Remarks (at least 5 characters) are required when returning a corrective action.');
    }
    mockDb.update((draft) => {
      const item = draft.correctiveActions.find((c) => c.id === actionId);
      if (!item) throw new Error('Corrective action not found.');
      if (item.submittedBy === actor.name || item.assignedTo === actor.name) {
        throw new Error(
          'Segregation of duties: you cannot verify a corrective action that you implemented or were assigned to execute.'
        );
      }
      if (decision === 'VERIFIED' || decision === 'CLOSED') {
        if (!item.evidenceSubmitted && (!item.evidenceIds || item.evidenceIds.length === 0)) {
          throw new Error('Corrective action cannot be verified or closed without attached completion evidence.');
        }
        if (!['submitted_for_verification', 'completed', 'verified'].includes(item.status)) {
          throw new Error('Corrective action must be submitted for verification by the responsible unit first.');
        }
        item.status = decision === 'CLOSED' ? 'closed' : 'verified';
        item.verificationStatus = 'verified';
        item.verifiedBy = actor.name;
        item.verifiedAt = new Date().toISOString().slice(0, 10);
      } else {
        item.status = 'returned_for_action';
        item.verificationStatus = 'returned';
      }
      if (trimmed) item.auditorRemarks = trimmed;
      item.history = [
        {
          timestamp: new Date().toISOString(),
          actorName: actor.name,
          action: `AUDITOR_${decision}`,
          details: trimmed || `Marked ${decision}.`,
        },
        ...(item.history || []),
      ];
      draft.auditTrail.unshift({
        id: nextMockId('at'),
        timestamp: new Date().toISOString(),
        actorName: actor.name,
        actorRole: actor.role,
        action: `CORRECTIVE_ACTION_${decision}`,
        entityType: 'CorrectiveAction',
        entityId: item.id,
        summary: `Auditor ${actor.name} set "${item.title}" to ${decision}.`,
        ipAddress: '127.0.0.1',
        severity: decision === 'RETURNED_FOR_ACTION' ? 'warning' : 'info',
      });
    });
  },

  async updateCorrectiveActionStatus(
    actionId: string,
    status: CorrectiveAction['status'],
    remarks?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/corrective-actions/${actionId}`, {
        status: status.toUpperCase(),
        remarks,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (actor.role === 'AUDITOR' && (status === 'completed' || status === 'submitted_for_verification')) {
      throw new Error(
        'Independence violation: Internal Auditors cannot complete corrective action implementation on behalf of the responsible organizational unit.'
      );
    }
    mockDb.update((draft) => {
      const item = draft.correctiveActions.find((c) => c.id === actionId);
      if (item) {
        if (
          actor.role === 'AUDITOR' &&
          (status === 'verified' || status === 'closed') &&
          !item.evidenceSubmitted &&
          (!item.evidenceIds || item.evidenceIds.length === 0)
        ) {
          throw new Error('Corrective action cannot be verified or closed without attached completion evidence.');
        }
        item.status = status;
        if (remarks) item.auditorRemarks = remarks;
      }
    });
  },

  async getAuditTrailTab(
    tab: 'activity' | 'modifications' | 'approvals',
    filters?: { search?: string; action?: string; from?: string; to?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const params = new URLSearchParams();
      if (filters?.search) params.set('search', filters.search);
      if (filters?.action && filters.action !== 'all') params.set('action', filters.action);
      if (filters?.from) params.set('from', filters.from);
      if (filters?.to) params.set('to', filters.to);
      return apiClient.get<Array<Record<string, unknown>>>(
        `/api/v1/audit/trail/${tab}?${params.toString()}`
      );
    }
    const state = mockDb.getState();
    const q = (filters?.search || '').toLowerCase();
    const within = (ts: string) => {
      const d = ts.slice(0, 10);
      if (filters?.from && d < filters.from) return false;
      if (filters?.to && d > filters.to) return false;
      return true;
    };
    if (tab === 'approvals') {
      const items = [
        ...state.strategicPlanVersions.map((v) => ({
          id: `spv-${v.id}`,
          recordType: 'StrategicPlan',
          recordId: v.planId,
          decision: v.status.toUpperCase(),
          reviewerName: v.changedBy,
          timestamp: v.changedAt,
          comments: v.remarks,
          transition: `Plan ${v.version} -> ${v.status}`,
        })),
        ...state.auditReportVersions.map((v) => ({
          id: `arv-${v.id}`,
          recordType: 'AuditReport',
          recordId: v.auditReportId,
          decision: v.status.toUpperCase(),
          reviewerName: v.changedBy,
          timestamp: v.createdAt,
          comments: v.comment || '',
          transition: `Audit Report v${v.versionNumber} -> ${v.status}`,
        })),
        ...state.auditTrail
          .filter((l) => /(APPROV|REJECT|RETURN|SUBMIT|VERIF|CLOSE|DECISION)/i.test(l.action))
          .map((l) => ({
            id: `log-${l.id}`,
            recordType: l.entityType,
            recordId: l.entityId,
            decision: l.action,
            reviewerName: l.actorName,
            timestamp: l.timestamp,
            comments: l.summary,
            transition: l.action,
          })),
      ];
      return items.filter((i) => within(i.timestamp) && (!q || JSON.stringify(i).toLowerCase().includes(q)));
    }
    if (tab === 'modifications') {
      return state.auditTrail
        .filter((l) =>
          /(CREATE|UPDATE|EDIT|MODIFY|VERSION|REVISE|SUSPEND|ROLE|SETTINGS|VERIFIED|REJECTED|INSPECTED)/i.test(l.action) ||
          l.previousValues ||
          l.updatedValues
        )
        .filter((l) => within(l.timestamp) && (!q || JSON.stringify(l).toLowerCase().includes(q)));
    }
    const combined = [
      ...state.auditTrail.map((l) => ({
        id: l.id,
        source: 'SYSTEM',
        actorName: l.actorName,
        action: l.action,
        resourceType: l.entityType,
        resourceId: l.entityId,
        summary: l.summary,
        ipAddress: l.ipAddress,
        createdAt: l.timestamp,
      })),
      ...state.loginHistory.map((lh) => ({
        id: `lh-${lh.id}`,
        source: 'AUTH',
        actorName: lh.email,
        action: lh.success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
        resourceType: 'AuthSession',
        resourceId: lh.userId || '',
        summary: lh.success ? `Authenticated session for ${lh.email}` : `Failed login: ${lh.failureReason || 'Invalid credentials'}`,
        ipAddress: lh.ipAddress,
        createdAt: lh.createdAt,
      })),
    ];
    return combined
      .filter((i) => within(i.createdAt) && (!q || JSON.stringify(i).toLowerCase().includes(q)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async saveAuditReport(input: {
    id?: string;
    title: string;
    auditType: AuditReport['auditType'];
    assignmentId?: string;
    auditPeriod: string;
    auditObjectives: string;
    auditScope: string;
    coveredOrgUnitIds: string[];
    methodology: string;
    evaluationCriteria: string;
    inspectedRecordsSummary: string;
    executiveSummary: string;
    keyObservations: string;
    findingIds?: string[];
    riskImpactAnalysis: string;
    recommendations: string;
    managementResponsesSummary?: string;
    correctiveActionSummary?: string;
    conclusion: string;
    supportingEvidenceIds?: string[];
  }) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/audit/audit-reports', input);
      notifyLiveMutation();
      return res;
    }
    if (!input.coveredOrgUnitIds.length) {
      throw new Error('Select at least one organizational unit covered by the audit report.');
    }
    const actor = currentActorInfo();
    let saved!: AuditReport;
    mockDb.update((draft) => {
      const findings = draft.auditFindings.filter((f) => (input.findingIds || []).includes(f.id));
      const severitySummary = {
        critical: findings.filter((f) => f.severity === 'critical').length,
        high: findings.filter((f) => f.severity === 'high').length,
        medium: findings.filter((f) => f.severity === 'medium').length,
        low: findings.filter((f) => f.severity === 'low').length,
      };
      if (input.id) {
        const existing = draft.auditReports.find((r) => r.id === input.id);
        if (!existing) throw new Error('Audit report not found.');
        if (!['draft', 'returned_for_correction'].includes(existing.status)) {
          throw new Error('Submitted or approved audit reports cannot be edited until returned for correction.');
        }
        Object.assign(existing, {
          ...input,
          findingIds: input.findingIds || [],
          supportingEvidenceIds: input.supportingEvidenceIds || [],
          severitySummary,
          versionNumber: existing.versionNumber + 1,
        });
        saved = existing;
      } else {
        saved = {
          id: nextMockId('arpt'),
          code: `ARPT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
          title: input.title.trim(),
          auditType: input.auditType,
          assignmentId: input.assignmentId,
          auditPeriod: input.auditPeriod.trim(),
          auditObjectives: input.auditObjectives.trim(),
          auditScope: input.auditScope.trim(),
          coveredOrgUnitIds: input.coveredOrgUnitIds,
          methodology: input.methodology.trim(),
          evaluationCriteria: input.evaluationCriteria.trim(),
          inspectedRecordsSummary: input.inspectedRecordsSummary.trim(),
          executiveSummary: input.executiveSummary.trim(),
          keyObservations: input.keyObservations.trim(),
          findingIds: input.findingIds || [],
          severitySummary,
          riskImpactAnalysis: input.riskImpactAnalysis.trim(),
          recommendations: input.recommendations.trim(),
          managementResponsesSummary: input.managementResponsesSummary?.trim(),
          correctiveActionSummary: input.correctiveActionSummary?.trim(),
          conclusion: input.conclusion.trim(),
          supportingEvidenceIds: input.supportingEvidenceIds || [],
          status: 'draft',
          versionNumber: 1,
          preparedBy: actor.name,
          preparedById: actor.id,
          createdAt: new Date().toISOString().slice(0, 10),
        };
        draft.auditReports.unshift(saved);
      }
      draft.auditReportVersions.unshift({
        id: nextMockId('arv'),
        auditReportId: saved.id,
        versionNumber: saved.versionNumber,
        status: saved.status,
        changedBy: actor.name,
        comment: input.id ? 'Draft updated' : 'Initial draft created',
        createdAt: new Date().toISOString().slice(0, 10),
      });
    });
    return saved;
  },

  async submitAuditReport(id: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/audit-reports/${id}/submit`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const r = draft.auditReports.find((item) => item.id === id);
      if (!r) throw new Error('Audit report not found.');
      if (!['draft', 'returned_for_correction'].includes(r.status)) {
        throw new Error(`Cannot submit audit report from status ${r.status}.`);
      }
      r.status = 'submitted_for_review';
      r.submittedAt = new Date().toISOString().slice(0, 10);
      draft.auditReportVersions.unshift({
        id: nextMockId('arv'),
        auditReportId: r.id,
        versionNumber: r.versionNumber,
        status: r.status,
        changedBy: actor.name,
        comment: 'Submitted for authorized institutional review',
        createdAt: new Date().toISOString().slice(0, 10),
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['PRESIDENT'],
        title: `Internal Audit Report Submitted (${r.code})`,
        message: `${r.title} (${r.auditPeriod}) awaits executive review.`,
        type: 'action_required',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/executive',
      });
    });
  },

  async reviewAuditReport(
    id: string,
    decision: 'returned_for_correction' | 'approved' | 'published',
    comment?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/audit/audit-reports/${id}/review`, {
        decision: decision.toUpperCase(),
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (decision === 'returned_for_correction' && (!comment || comment.trim().length < 5)) {
      throw new Error('Review comment (at least 5 characters) is required when returning an audit report.');
    }
    mockDb.update((draft) => {
      const r = draft.auditReports.find((item) => item.id === id);
      if (!r) throw new Error('Audit report not found.');
      if (r.preparedById === actor.id || r.preparedBy === actor.name) {
        throw new Error('Segregation of duties: you cannot review or approve an audit report that you authored.');
      }
      if (actor.role === 'AUDITOR') {
        throw new Error('Audit reports require authorized institutional review (University President / SPDO).');
      }
      r.status = decision;
      r.reviewedBy = actor.name;
      r.reviewedAt = new Date().toISOString().slice(0, 10);
      r.reviewComment = comment?.trim();
      if (decision === 'approved' || decision === 'published') {
        r.approvedBy = actor.name;
        r.approvedAt = new Date().toISOString().slice(0, 10);
      }
      draft.auditReportVersions.unshift({
        id: nextMockId('arv'),
        auditReportId: r.id,
        versionNumber: r.versionNumber,
        status: r.status,
        changedBy: actor.name,
        comment: comment?.trim() || `Decision: ${decision}`,
        createdAt: new Date().toISOString().slice(0, 10),
      });
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['AUDITOR'],
        title: `Audit Report ${decision === 'returned_for_correction' ? 'Returned' : 'Approved'} (${r.code})`,
        message: `${r.title} was ${decision.replace(/_/g, ' ')} by ${actor.name}.`,
        type: decision === 'returned_for_correction' ? 'action_required' : 'success',
        createdAt: 'Just now',
        isRead: false,
        linkPath: '/auditor/reports/audit',
      });
    });
  },

  async downloadAuditReportFile(id: string, format: 'pdf' | 'xlsx' | 'csv', code: string) {
    if (!ENV.USE_MOCK_API) {
      const blob = await apiClient.getBlob(`/api/v1/audit/audit-reports/${id}/export/${format}`);
      triggerDownload(blob, `${code || id}.${format}`);
      return;
    }
    const report = mockDb.getState().auditReports.find((r) => r.id === id);
    if (!report) throw new Error('Audit report not found.');
    const row = [
      {
        Code: report.code,
        Title: report.title,
        Type: report.auditType,
        Period: report.auditPeriod,
        Status: report.status,
        Version: report.versionNumber,
        Objectives: report.auditObjectives,
        Scope: report.auditScope,
        ExecutiveSummary: report.executiveSummary,
        Recommendations: report.recommendations,
        Conclusion: report.conclusion,
      },
    ];
    if (format === 'csv') {
      exportToCsv(report.code, row);
      return;
    }
    if (format === 'xlsx') {
      exportToExcel(report.code, 'AuditReport', row);
      return;
    }
    const pdfBlob = buildSimplePdfBlob(
      `${report.code}: ${report.title}`,
      `HARAMAYA UNIVERSITY — INTERNAL AUDIT & EVALUATION | ${report.auditType} | ${report.auditPeriod} | ${report.status.toUpperCase()} (v${report.versionNumber})`,
      [
        { heading: 'Audit Objectives', body: report.auditObjectives },
        { heading: 'Audit Scope', body: report.auditScope },
        { heading: 'Methodology & Criteria', body: `${report.methodology}\nCriteria: ${report.evaluationCriteria}` },
        { heading: 'Records Inspected', body: report.inspectedRecordsSummary },
        { heading: 'Executive Summary', body: report.executiveSummary },
        { heading: 'Key Observations', body: report.keyObservations },
        { heading: 'Risk & Impact Analysis', body: report.riskImpactAnalysis },
        { heading: 'Recommendations', body: report.recommendations },
        { heading: 'Conclusion', body: report.conclusion },
      ]
    );
    triggerDownload(pdfBlob, `${report.code}.pdf`);
  },

  // ---------------- DECISION SUPPORT ----------------
  async recordExecutiveDecision(
    decisionId: string,
    status: DecisionItem['status'],
    decisionNote: string,
    decidedBy: string,
    followUp?: { meetingReference?: string; assignedAction?: string; dueDate?: string }
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/decision-support/decisions/${decisionId}`, {
        status: status.toUpperCase(),
        decisionNote,
        ...(followUp?.meetingReference !== undefined ? { meetingReference: followUp.meetingReference } : {}),
        ...(followUp?.assignedAction !== undefined ? { assignedAction: followUp.assignedAction } : {}),
        ...(followUp?.dueDate !== undefined ? { dueDate: followUp.dueDate || undefined } : {}),
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const item = draft.decisions.find((d) => d.id === decisionId);
      if (item) {
        item.status = status;
        item.decisionNote = decisionNote;
        item.decidedBy = decidedBy;
        item.decidedAt = new Date().toISOString().slice(0, 10);
        if (followUp) {
          if (followUp.meetingReference !== undefined) item.meetingReference = followUp.meetingReference.trim() || undefined;
          if (followUp.assignedAction !== undefined) item.assignedAction = followUp.assignedAction.trim() || undefined;
          if (followUp.dueDate !== undefined) item.dueDate = followUp.dueDate || undefined;
        }
      }
    });
  },

  // ---------------- INTEGRATIONS ----------------
  async updateIntegrationEndpoint(systemId: string, endpointUrl: string, notes: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/integrations/${systemId}`, { endpointUrl, notes });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const sys = draft.integrations.find((s) => s.id === systemId);
      if (sys) {
        sys.endpointUrl = endpointUrl;
        sys.notes = notes;
        sys.status = endpointUrl ? 'paused' : 'not_configured';
      }
    });
  },

  async attemptIntegrationSync(systemId: string) {
    if (!ENV.USE_MOCK_API) {
      try {
        return await apiClient.post(`/api/v1/integrations/${systemId}/sync`);
      } finally {
        notifyLiveMutation();
      }
    }
    // Honest behavior per Requirement 5: do NOT fake successful synchronization without backend API
    const sys = mockDb.getState().integrations.find((s) => s.id === systemId);
    const errMsg = !sys?.endpointUrl
      ? 'Cannot synchronize: adapter endpoint URL is not configured.'
      : 'Backend proxy (VITE_API_BASE_URL) not connected in frontend-only mode; live sync deferred to backend API.';

    mockDb.update((draft) => {
      const target = draft.integrations.find((s) => s.id === systemId);
      if (target) {
        target.status = target.endpointUrl ? 'sync_error' : 'not_configured';
      }
      draft.integrationLogs.unshift({
        id: nextMockId('ilog'),
        systemId,
        systemName: target?.name || systemId,
        timestamp: new Date().toISOString(),
        direction: 'import',
        status: 'failed',
        recordsProcessed: 0,
        errorMessage: errMsg,
      });
    });

    throw new Error(errMsg);
  },

  // ---------------- STUDENT ENGAGEMENT & NOTIFICATIONS ----------------
  async createSurvey(input: {
    title: string;
    description: string;
    reportingPeriod: string;
    deadline: string;
    status?: StudentSurvey['status'];
    questions: Array<{ prompt: string; type: StudentSurvey['questions'][number]['type'] }>;
  }): Promise<StudentSurvey> {
    const title = input.title.trim();
    const description = input.description.trim();
    const reportingPeriod = input.reportingPeriod.trim();
    const deadline = input.deadline.trim();
    if (title.length < 5) throw new Error('Survey title must be at least 5 characters.');
    if (description.length < 10) throw new Error('Survey description must be at least 10 characters.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw new Error('Deadline must be a valid date.');
    const questions = input.questions
      .map((question) => ({ prompt: question.prompt.trim(), type: question.type }))
      .filter((question) => question.prompt.length > 0);
    if (questions.length === 0) throw new Error('At least one survey question is required.');
    if (questions.some((question) => question.prompt.length < 5)) {
      throw new Error('Each survey question must be at least 5 characters.');
    }
    if (!ENV.USE_MOCK_API) {
      const res = (await apiClient.post('/api/v1/surveys', {
        title,
        description,
        reportingPeriod,
        deadline,
        status: (input.status || 'active').toUpperCase(),
        questions,
      })) as unknown as Record<string, unknown>;
      notifyLiveMutation();
      const rawQuestions: Array<Record<string, unknown>> = Array.isArray(res.questions)
        ? (res.questions as Array<Record<string, unknown>>)
        : questions.map((question, index) => ({
            id: `q-${index + 1}`,
            prompt: question.prompt,
            type: question.type,
          }));
      return {
        id: String(res.id),
        title: String(res.title || title),
        description: String(res.description || description),
        reportingPeriod: String(res.reportingPeriodLabel || reportingPeriod),
        status: String(res.status || 'active').toLowerCase() as StudentSurvey['status'],
        totalResponses: 0,
        deadline: String(res.deadline || deadline).slice(0, 10),
        userResponded: false,
        createdBy: 'SPDO',
        createdAt: res.createdAt ? String(res.createdAt).slice(0, 10) : undefined,
        questions: rawQuestions.map((question, index) => ({
          id: String(question.id || `q-${index + 1}`),
          prompt: String(question.prompt || ''),
          type: String(question.questionType || question.type || 'RATING').toLowerCase() === 'text' ? 'text' : 'rating',
        })),
      };
    }
    let created: StudentSurvey | null = null;
    mockDb.update((draft) => {
      if (draft.surveys.some((survey) => survey.title === title && survey.reportingPeriod === reportingPeriod)) {
        throw new Error('A survey with this title already exists for the selected reporting period.');
      }
      const surveyId = nextMockId('srv');
      created = {
        id: surveyId,
        title,
        description,
        reportingPeriod,
        status: input.status || 'active',
        totalResponses: 0,
        deadline,
        userResponded: false,
        createdBy: 'Strategic Planning & Development Office',
        createdAt: new Date().toISOString().slice(0, 10),
        questions: questions.map((question, index) => ({
          id: `q-${surveyId}-${index + 1}`,
          prompt: question.prompt,
          type: question.type,
        })),
      };
      draft.surveys.unshift(created);
    });
    mockDb.addAuditLog({
      actorName: 'SPDO',
      actorRole: 'SPDO',
      action: 'SURVEY_CREATED',
      entityType: 'Survey',
      entityId: (created as unknown as StudentSurvey).id,
      summary: `Survey "${title}" created with ${questions.length} question(s) for ${reportingPeriod}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return created as unknown as StudentSurvey;
  },

  async updateSurveyStatus(surveyId: string, status: StudentSurvey['status']): Promise<StudentSurvey> {
    if (!ENV.USE_MOCK_API) {
      const res = (await apiClient.patch(`/api/v1/surveys/${surveyId}/status`, {
        status: status.toUpperCase(),
      })) as unknown as Record<string, unknown>;
      notifyLiveMutation();
      return {
        id: String(res.id || surveyId),
        title: String(res.title || ''),
        description: String(res.description || ''),
        reportingPeriod: String(res.reportingPeriodLabel || ''),
        status: String(res.status || status).toLowerCase() as StudentSurvey['status'],
        totalResponses: Number(res.totalResponses ?? 0),
        deadline: String(res.deadline || '').slice(0, 10),
        userResponded: false,
        createdAt: res.createdAt ? String(res.createdAt).slice(0, 10) : undefined,
        questions: [],
      };
    }
    let updated: StudentSurvey | null = null;
    mockDb.update((draft) => {
      const survey = draft.surveys.find((item) => item.id === surveyId);
      if (!survey) throw new Error('Survey not found.');
      if (survey.status === status) throw new Error(`Survey is already ${status}.`);
      survey.status = status;
      updated = survey;
    });
    mockDb.addAuditLog({
      actorName: 'SPDO',
      actorRole: 'SPDO',
      action: status === 'closed' ? 'SURVEY_CLOSED' : 'SURVEY_REOPENED',
      entityType: 'Survey',
      entityId: surveyId,
      summary: `Survey "${(updated as unknown as StudentSurvey).title}" marked ${status}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
    return updated as unknown as StudentSurvey;
  },

  async getSurveyResults(surveyId: string): Promise<SurveyResultsPayload> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<SurveyResultsPayload>(`/api/v1/surveys/${surveyId}/results`);
    }
    const snapshot = mockDb.getState();
    const survey = snapshot.surveys.find((item) => item.id === surveyId);
    if (!survey) throw new Error('Survey not found.');
    const total = Math.max(0, survey.totalResponses);
    const questions: SurveyResultsPayload['questions'] = survey.questions.map((question, index) => {
      if (question.type === 'text') {
        return {
          id: question.id,
          prompt: question.prompt,
          type: 'text',
          responseCount: Math.round(total * 0.72),
          textResponses: [],
        };
      }
      const weightSets = [
        [6, 9, 17, 33, 35],
        [8, 12, 22, 34, 24],
        [4, 8, 18, 36, 34],
        [10, 14, 24, 30, 22],
      ];
      const weights = weightSets[index % weightSets.length];
      const distribution: Record<string, number> = {};
      let assigned = 0;
      let weightedTotal = 0;
      weights.forEach((weight, idx) => {
        const count = idx === weights.length - 1 ? Math.max(0, total - assigned) : Math.round((total * weight) / 100);
        distribution[String(idx + 1)] = count;
        assigned += count;
        weightedTotal += count * (idx + 1);
      });
      return {
        id: question.id,
        prompt: question.prompt,
        type: 'rating',
        responseCount: total,
        averageRating: total ? Number((weightedTotal / total).toFixed(2)) : 0,
        distribution,
      };
    });
    return {
      surveyId: survey.id,
      title: survey.title,
      status: survey.status,
      deadline: survey.deadline,
      totalResponses: total,
      questions,
      generatedAt: new Date().toISOString(),
    };
  },

  async submitSurveyResponse(surveyId: string, answers: Record<string, unknown> = {}) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/surveys/${surveyId}/responses`, answers);
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const srv = draft.surveys.find((s) => s.id === surveyId);
      if (!srv) throw new Error('Survey not found.');
      if (srv.status !== 'active') throw new Error('This survey is closed and no longer accepts responses.');
      if (srv.userResponded) throw new Error('You have already submitted a response for this survey.');
      srv.userResponded = true;
      srv.totalResponses += 1;
    });
  },

  async createSuggestion(
    input: Omit<StudentSuggestion, 'id' | 'submittedAt' | 'status'>
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<StudentSuggestion>('/api/v1/suggestions', {
        title: input.title,
        category: input.category,
        description: input.description,
      });
      notifyLiveMutation();
      return res;
    }
    const created: StudentSuggestion = {
      ...input,
      id: nextMockId('sug'),
      submittedAt: new Date().toISOString().slice(0, 10),
      status: 'submitted',
    };
    mockDb.update((draft) => {
      draft.suggestions.unshift(created);
    });
    return created;
  },

  async respondToSuggestion(suggestionId: string, officialResponse: string, respondedBy: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/suggestions/${suggestionId}/respond`, {
        officialResponse,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const sug = draft.suggestions.find((s) => s.id === suggestionId);
      if (sug) {
        sug.status = 'responded';
        sug.officialResponse = officialResponse;
        sug.respondedBy = respondedBy;
      }
    });
  },

  async updateSuggestionStatus(
    suggestionId: string,
    status: StudentSuggestion['status'],
    officialResponse?: string,
    respondedBy?: string
  ) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/suggestions/${suggestionId}/status`, {
        status: status.toUpperCase(),
        officialResponse,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const sug = draft.suggestions.find((item) => item.id === suggestionId);
      if (!sug) throw new Error('Suggestion not found.');
      const response = (officialResponse ?? sug.officialResponse ?? '').trim();
      if ((status === 'responded' || status === 'implemented') && response.length < 10) {
        throw new Error('Record an official response (at least 10 characters) before updating this status.');
      }
      sug.status = status;
      if (officialResponse && officialResponse.trim()) {
        sug.officialResponse = officialResponse.trim();
        sug.respondedBy = respondedBy || 'SPDO';
      }
    });
    const updatedSuggestion = mockDb.getState().suggestions.find((item) => item.id === suggestionId);
    mockDb.addAuditLog({
      actorName: respondedBy || 'SPDO',
      actorRole: 'SPDO',
      action: 'SUGGESTION_STATUS_UPDATED',
      entityType: 'Suggestion',
      entityId: suggestionId,
      summary: `Suggestion "${updatedSuggestion?.title || suggestionId}" status changed to ${status}.`,
      ipAddress: '127.0.0.1',
      severity: 'info',
    });
  },

  async createExecutiveDecision(input: {
    title: string;
    category: string;
    summary: string;
    recommendation: string;
    assignedUnitId: string;
    isAiAssisted?: boolean;
    status?: string;
    meetingReference?: string;
    assignedAction?: string;
    dueDate?: string;
  }): Promise<DecisionItem> {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<DecisionItem>('/api/v1/decision-support/decisions', input);
      notifyLiveMutation();
      return res;
    }
    const created: DecisionItem = {
      id: nextMockId('dec'),
      title: input.title,
      category: (input.category || 'risk_mitigation') as DecisionItem['category'],
      summary: input.summary,
      recommendation: input.recommendation,
      isAiAssisted: Boolean(input.isAiAssisted),
      assignedUnitId: input.assignedUnitId,
      assignedUnitName:
        mockDb.getState().orgUnits.find((unit) => unit.id === input.assignedUnitId)?.name || 'Haramaya University',
      status: (input.status || 'pending_review') as DecisionItem['status'],
      priority: 'high',
      decisionNote: undefined,
      meetingReference: input.meetingReference?.trim() || undefined,
      assignedAction: input.assignedAction?.trim() || undefined,
      dueDate: input.dueDate || undefined,
    };
    mockDb.update((draft) => {
      draft.decisions.unshift(created);
    });
    return created;
  },

  async commentExecutiveDecision(decisionId: string, comment: string): Promise<DecisionItem> {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<DecisionItem>(`/api/v1/decision-support/decisions/${decisionId}`, {
        comment,
      });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const item = draft.decisions.find((decision) => decision.id === decisionId);
      if (item) {
        const stamp = new Date().toISOString();
        item.decisionNote = `${item.decisionNote ? `${item.decisionNote}\n\n` : ''}` + `[${stamp}] Executive comment: ${comment}`;
      }
    });
    return mockDb.getState().decisions.find((decision) => decision.id === decisionId) as DecisionItem;
  },

  async createAnnouncement(
    input: Omit<
      Announcement,
      'id' | 'publishedAt' | 'status' | 'publishedBy'
    > & { status?: Announcement['status']; scheduledAt?: string | null; publishedBy?: string },
  ) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>('/api/v1/announcements', {
        title: input.title,
        audience: input.audience,
        category: input.category,
        content: input.content,
        isPinned: input.isPinned,
        status: input.status || 'PUBLISHED',
        scheduledAt: input.status === 'SCHEDULED' ? input.scheduledAt || undefined : undefined,
      });
      notifyLiveMutation();
      return normalizeAnnouncementResponse(raw, input.publishedBy || currentActorInfo().name);
    }
    const status = input.status || 'PUBLISHED';
    const now = new Date().toISOString();
    const created: Announcement = {
      ...input,
      id: nextMockId('ann'),
      publishedAt: status === 'PUBLISHED' ? now : '',
      status,
      scheduledAt: status === 'SCHEDULED' ? (input.scheduledAt || null) : null,
      createdAt: now,
      publishedBy: input.publishedBy || currentActorInfo().name,
    };
    mockDb.update((draft) => {
      draft.announcements.unshift(created);
      if (status === 'PUBLISHED' || status === 'SCHEDULED') {
        pushAnnouncementNotification(draft, created, status);
      }
    });
    return created;
  },

  async updateAnnouncement(
    id: string,
    input: {
      title: string;
      audience: Announcement['audience'];
      category: string;
      content: string;
      isPinned: boolean;
    },
  ) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.patch<Record<string, unknown>>(`/api/v1/announcements/${id}`, {
        title: input.title,
        audience: input.audience,
        category: input.category,
        content: input.content,
        isPinned: input.isPinned,
      });
      notifyLiveMutation();
      return normalizeAnnouncementResponse(raw, currentActorInfo().name);
    }
    const existing = mockDb.getState().announcements.find((announcement) => announcement.id === id);
    if (!existing) throw new Error('Announcement not found');
    if (existing.status === 'ARCHIVED') {
      throw new Error('Archived announcements cannot be edited.');
    }
    mockDb.update((draft) => {
      const item = draft.announcements.find((announcement) => announcement.id === id);
      if (item) {
        item.title = input.title;
        item.audience = input.audience;
        item.category = input.category;
        item.content = input.content;
        item.isPinned = input.isPinned;
      }
    });
    return mockDb.getState().announcements.find((announcement) => announcement.id === id) as Announcement;
  },

  async publishAnnouncement(id: string) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>(`/api/v1/announcements/${id}/publish`);
      notifyLiveMutation();
      return normalizeAnnouncementResponse(raw, currentActorInfo().name);
    }
    mockDb.update((draft) => {
      const item = draft.announcements.find((announcement) => announcement.id === id);
      if (item) {
        if (item.status === 'ARCHIVED') {
          throw new Error('Archived announcements cannot be published.');
        }
        if (item.status === 'PUBLISHED' && !item.scheduledAt) return;
        item.status = 'PUBLISHED';
        item.publishedAt = new Date().toISOString();
        item.scheduledAt = null;
        pushAnnouncementNotification(draft, item, 'PUBLISHED');
      }
    });
    return mockDb.getState().announcements.find((announcement) => announcement.id === id) as Announcement;
  },

  async scheduleAnnouncement(id: string, scheduledAt: string) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>(`/api/v1/announcements/${id}/schedule`, {
        scheduledAt,
      });
      notifyLiveMutation();
      return normalizeAnnouncementResponse(raw, currentActorInfo().name);
    }
    if (Number.isNaN(new Date(scheduledAt).getTime()) || new Date(scheduledAt).getTime() <= Date.now()) {
      throw new Error('Scheduled date must be in the future.');
    }
    mockDb.update((draft) => {
      const item = draft.announcements.find((announcement) => announcement.id === id);
      if (item) {
        if (item.status === 'ARCHIVED') {
          throw new Error('Archived announcements cannot be scheduled.');
        }
        item.status = 'SCHEDULED';
        item.publishedAt = '';
        item.scheduledAt = new Date(scheduledAt).toISOString();
        pushAnnouncementNotification(draft, item, 'SCHEDULED');
      }
    });
    return mockDb.getState().announcements.find((announcement) => announcement.id === id) as Announcement;
  },

  async archiveAnnouncement(id: string) {
    if (!ENV.USE_MOCK_API) {
      const raw = await apiClient.post<Record<string, unknown>>(`/api/v1/announcements/${id}/archive`);
      notifyLiveMutation();
      return normalizeAnnouncementResponse(raw, currentActorInfo().name);
    }
    mockDb.update((draft) => {
      const item = draft.announcements.find((announcement) => announcement.id === id);
      if (item) item.status = 'ARCHIVED';
    });
    return mockDb.getState().announcements.find((announcement) => announcement.id === id) as Announcement;
  },

  async markNotificationRead(notificationId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/notifications/${notificationId}/read`);
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const n = draft.notifications.find((item) => item.id === notificationId);
      if (n) n.isRead = true;
    });
  },

  async markAllNotificationsRead(role: ActorRole) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/notifications/read-all');
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const actor = currentActorInfo();
      draft.notifications.forEach((n) => {
        if (n.targetRoles.includes(role) && (!n.recipientUserId || n.recipientUserId === actor.id)) {
          n.isRead = true;
        }
      });
    });
  },

  // ---------------- ACTOR 8: STUDENT WORKSPACE ----------------
  async getStudentDashboardData(): Promise<{
    kpis: {
      publishedStrategicPlans: number;
      activeSurveys: number;
      mySurveyParticipation: number;
      mySuggestions: number;
      pendingFeedback: number;
      upcomingConsultations: number;
      newAnnouncements: number;
    };
    profile: StudentProfilePayload;
    currentPlan: StrategicPlan | null;
    pillars: StrategicPillar[];
    priorities: Array<{ id: string; planId: string; title: string; description: string; contributionSummary: string }>;
    publicObjectives: StrategicObjective[];
    publicHighlights: {
      indicators: Array<{ id: string; code: string; title: string; description: string; objectiveId: string; orgUnitName: string; unitLabel: string; annualTarget: number; currentActual: number; achievementPercent: number; updatedAt: string | null }>;
      achievements: Array<{ id: string; code: string; title: string; reportType: string; reportingPeriod: string; orgUnitName: string; achievementPercent: number; highlightsSummary: string; publishedDate: string | null }>;
      publicInitiatives: Array<{ id: string; code: string; title: string; description: string; donorName: string; orgUnitName: string; status: string; physicalActualPercent: number; startDate: string; endDate: string }>;
    };
    activeSurveys: StudentSurvey[];
    latestAnnouncements: Announcement[];
    communityEngagement: EngagementActivity[];
    recentSuggestions: StudentSuggestion[];
    upcomingConsultations: EngagementActivity[];
    recentNotifications: AppNotification[];
  }> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get('/api/v1/student/dashboard');
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const profile = await this.getStudentProfile();
    const strategic = await this.getStudentPublicStrategicData();
    const surveys = await this.listStudentSurveys();
    const suggestions = await this.listMyStudentSuggestions();
    const engagement = await this.listStudentEngagement();
    const announcements = await this.listStudentAnnouncements();
    const notifs = state.notifications.filter(
      (n) => n.targetRoles.includes('STUDENT') && (!n.recipientUserId || n.recipientUserId === actor.id)
    );
    const publishedPlans = strategic.plans.filter((p) => p.status === 'published');
    const activeSurveys = surveys.filter((s) => s.status === 'active');
    const participated = surveys.filter((s) => s.userResponded);
    const awaiting = activeSurveys.filter((s) => !s.userResponded);
    const pendingSuggestions = suggestions.filter(
      (s) => !['responded', 'accepted_for_consideration', 'implemented', 'declined', 'closed'].includes(s.status)
    );
    const consultations = engagement.filter(
      (e) => e.activityType === 'consultation' && !['completed', 'cancelled'].includes(e.status)
    );
    const unreadAnns = announcements.filter((a) => !a.isRead);

    return {
      kpis: {
        publishedStrategicPlans: publishedPlans.length,
        activeSurveys: activeSurveys.length,
        mySurveyParticipation: participated.length,
        mySuggestions: suggestions.length,
        pendingFeedback: awaiting.length + pendingSuggestions.length,
        upcomingConsultations: consultations.length,
        newAnnouncements: unreadAnns.length,
      },
      profile,
      currentPlan: publishedPlans[0] || strategic.plans[0] || null,
      pillars: strategic.pillars,
      priorities: strategic.developmentPriorities,
      publicObjectives: strategic.objectives.slice(0, 6),
      publicHighlights: strategic.publicHighlights,
      activeSurveys: activeSurveys.slice(0, 6),
      latestAnnouncements: announcements.slice(0, 5),
      communityEngagement: engagement.slice(0, 6),
      recentSuggestions: suggestions.slice(0, 5),
      upcomingConsultations: consultations.slice(0, 5),
      recentNotifications: notifs.slice(0, 6),
    };
  },

  async getStudentProfile(): Promise<StudentProfilePayload> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get('/api/v1/student/profile');
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const account = state.users.find((u) => u.id === actor.id) || state.users.find((u) => u.role === 'STUDENT')!;
    const existing = state.studentProfiles[account.id];
    const unit = state.orgUnits.find((u) => u.id === account.orgUnitId);
    const parent = unit?.parentId ? state.orgUnits.find((u) => u.id === unit.parentId) : undefined;
    return (
      existing || {
        id: account.id,
        fullName: account.fullName,
        email: account.email,
        studentId: account.employeeOrStudentId || 'HU/UG/0001/16',
        phone: account.phone || '',
        title: account.title || 'Student',
        profileImage: account.profileImage || '',
        status: account.status,
        lastLoginAt: account.lastLoginAt,
        createdAt: account.createdAt,
        orgUnitId: account.orgUnitId,
        orgUnitName: unit?.name || account.orgUnitName || 'Haramaya University',
        collegeName: parent?.name || null,
        departmentName: unit?.name || null,
        academicYear: state.settings.currentAcademicYear,
        academicProfile: {
          program: 'Undergraduate Degree Programme',
          degreeLevel: 'Undergraduate',
          studyMode: 'Regular',
          yearOfStudy: 3,
          semester: 'Semester I',
          admissionYear: '2024',
          academicStanding: 'Good Standing',
          advisorName: unit?.headName || 'Academic Advisor',
          campus: 'Main Campus (Haramaya)',
          bio: '',
          emergencyContact: '',
        },
      }
    );
  },

  async updateStudentProfile(patch: Record<string, unknown>): Promise<StudentProfilePayload> {
    if (!ENV.USE_MOCK_API) {
      const updated = await apiClient.patch<StudentProfilePayload>('/api/v1/student/profile', patch);
      notifyLiveMutation();
      return updated;
    }
    const protectedFields = [
      'role', 'roles', 'permissions', 'status', 'email', 'employeeOrStudentId',
      'studentId', 'orgUnitId', 'program', 'degreeLevel', 'yearOfStudy', 'semester',
      'admissionYear', 'academicStanding', 'advisorName',
    ];
    const forbidden = protectedFields.filter((f) => patch[f] !== undefined);
    if (forbidden.length > 0) {
      throw new Error(`Students cannot modify institutional or academic fields: ${forbidden.join(', ')}.`);
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const u = draft.users.find((x) => x.id === actor.id);
      if (!u) throw new Error('Student account not found.');
      if (patch.fullName !== undefined) {
        const name = String(patch.fullName).trim();
        if (name.length < 2) throw new Error('Full name must be at least 2 characters.');
        u.fullName = name;
      }
      if (patch.phone !== undefined) u.phone = String(patch.phone || '').trim();
      if (patch.profileImage !== undefined) {
        u.profileImage = assertValidProfileImage(String(patch.profileImage || ''));
      }
      const existing = draft.studentProfiles[u.id];
      if (existing) {
        existing.fullName = u.fullName;
        existing.phone = u.phone;
        existing.profileImage = u.profileImage || '';
        if (patch.bio !== undefined) existing.academicProfile.bio = String(patch.bio || '').trim();
        if (patch.emergencyContact !== undefined) {
          existing.academicProfile.emergencyContact = String(patch.emergencyContact || '').trim();
        }
      }
    });
    return this.getStudentProfile();
  },

  async getStudentPublicStrategicData(): Promise<{
    plans: StrategicPlan[];
    pillars: StrategicPillar[];
    objectives: StrategicObjective[];
    developmentPriorities: Array<{ id: string; planId: string; title: string; description: string; contributionSummary: string }>;
    publicHighlights: {
      indicators: Array<{ id: string; code: string; title: string; description: string; objectiveId: string; orgUnitName: string; unitLabel: string; annualTarget: number; currentActual: number; achievementPercent: number; updatedAt: string | null }>;
      achievements: Array<{ id: string; code: string; title: string; reportType: string; reportingPeriod: string; orgUnitName: string; achievementPercent: number; highlightsSummary: string; publishedDate: string | null }>;
      publicInitiatives: Array<{ id: string; code: string; title: string; description: string; donorName: string; orgUnitName: string; status: string; physicalActualPercent: number; startDate: string; endDate: string }>;
    };
  }> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get('/api/v1/student/strategic-plans');
    }
    const state = mockDb.getState();
    // Only published and previously-published archived plans (never drafts or under_review)
    const plans = state.strategicPlans.filter((p) => p.status === 'published' || p.status === 'archived');
    const planIds = new Set(plans.map((p) => p.id));
    const pillars = state.pillars.filter((pil) => planIds.has(pil.planId));
    const objectives = state.objectives.filter((o) => planIds.has(o.planId));
    const objIds = new Set(objectives.map((o) => o.id));

    const developmentPriorities = plans.flatMap((p) =>
      p.priorities.map((title, idx) => ({
        id: `pri-${p.id}-${idx}`,
        planId: p.id,
        title,
        description: `Core institutional development priority under ${p.title}.`,
        contributionSummary: `Advances student success, campus infrastructure, and academic quality across Haramaya University (${p.periodLabel}).`,
      }))
    );

    const indicators = state.kpis
      .filter((k) => objIds.has(k.objectiveId))
      .map((k) => ({
        id: k.id,
        code: k.code,
        title: k.title,
        description: k.description || '',
        objectiveId: k.objectiveId,
        orgUnitName: k.orgUnitName,
        unitLabel: k.unitLabel,
        annualTarget: k.annualTarget,
        currentActual: k.currentActual,
        achievementPercent: k.achievementPercent,
        updatedAt: k.lastMeasuredAt || null,
      }));

    const achievements = state.reports
      .filter((r) => r.status === 'approved' && objIds.has(r.objectiveId))
      .map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        reportType: r.reportType,
        reportingPeriod: r.reportingPeriod,
        orgUnitName: r.orgUnitName,
        achievementPercent: r.achievementPercent,
        highlightsSummary: r.activitiesCompleted || r.narrativeSummary,
        publishedDate: r.reviewedAt ? r.reviewedAt.slice(0, 10) : r.submittedAt.slice(0, 10),
      }));

    return {
      plans,
      pillars,
      objectives,
      developmentPriorities,
      publicHighlights: {
        indicators,
        achievements,
        publicInitiatives: [],
      },
    };
  },

  async downloadStudentPublicPlanPdf(planId: string) {
    if (!ENV.USE_MOCK_API) {
      const token = localStorage.getItem('hu_spms_auth_token');
      const res = await fetch(`${ENV.API_BASE_URL}/api/v1/student/strategic-plans/${planId}/document`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to download published strategic plan document.');
      const blob = await res.blob();
      triggerDownload(blob, `HU-Strategic-Plan-${planId}.pdf`);
      return;
    }
    const state = mockDb.getState();
    const plan = state.strategicPlans.find((p) => p.id === planId);
    if (!plan || (plan.status !== 'published' && plan.status !== 'archived')) {
      throw new Error('Only approved and published strategic plans are accessible to students.');
    }
    const pillars = state.pillars.filter((p) => p.planId === plan.id);
    const blob = buildSimplePdfBlob(
      `${plan.code}: ${plan.title}`,
      `HARAMAYA UNIVERSITY — PUBLISHED STRATEGIC PLAN (${plan.periodLabel})`,
      [
        { heading: 'Executive Summary', body: plan.summary },
        ...(plan.vision ? [{ heading: 'Vision', body: plan.vision }] : []),
        ...(plan.mission ? [{ heading: 'Mission', body: plan.mission }] : []),
        { heading: 'Development Priorities', body: plan.priorities.join('\n') },
        {
          heading: 'Strategic Pillars',
          body: pillars.map((p) => `${p.code}: ${p.title} (${p.achievementPercent}% Progress)`).join('\n'),
        },
      ]
    );
    triggerDownload(blob, `${plan.code}-public-plan.pdf`);
  },

  async listStudentSurveys(): Promise<StudentSurvey[]> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<StudentSurvey[]>('/api/v1/student/surveys');
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    return state.surveys
      .filter((s) => s.status !== 'draft')
      .map((s) => {
        const participated =
          Boolean(state.surveyParticipationMap[s.id]?.includes(actor.id)) || Boolean(s.userResponded);
        const ownResp = s.isAnonymous
          ? null
          : state.surveySubmissions.find((sub) => sub.surveyId === s.id && sub.studentId === actor.id) ||
            s.myResponse ||
            null;
        return {
          ...s,
          userResponded: participated,
          participationStatus: participated ? 'submitted' : ownResp ? 'draft' : s.participationStatus || 'not_started',
          myResponse: ownResp
            ? {
                id: ownResp.id,
                answers: ownResp.answers,
                status: ownResp.status,
                isLocked: ownResp.isLocked,
                submittedAt: ownResp.submittedAt,
                updatedAt: ownResp.updatedAt,
              }
            : null,
        };
      });
  },

  async submitStudentSurvey(
    surveyId: string,
    answers: Record<string, unknown>,
    isDraft = false
  ): Promise<{ submitted: boolean; anonymous: boolean; status: string; message: string }> {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post<{ submitted: boolean; anonymous: boolean; status: string; message: string }>(
        `/api/v1/student/surveys/${surveyId}/responses`,
        { answers, isDraft }
      );
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    let outcome = { submitted: false, anonymous: true, status: 'submitted', message: 'Recorded' };
    mockDb.update((draft) => {
      const srv = draft.surveys.find((s) => s.id === surveyId);
      if (!srv) throw new Error('Survey not found.');
      if (srv.status !== 'active') throw new Error('This survey is not currently open for submissions.');
      const today = new Date().toISOString().slice(0, 10);
      if (srv.deadline && srv.deadline < today) throw new Error('The submission deadline for this survey has passed.');
      if (isDraft && srv.isAnonymous) {
        throw new Error('Server-side draft saving is disabled for anonymous surveys to protect your anonymity.');
      }

      // Validate required questions
      for (const q of srv.questions) {
        const val = answers[q.id];
        const empty =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim() === '') ||
          (Array.isArray(val) && val.length === 0);
        if (empty && !isDraft && q.isRequired !== false) {
          throw new Error(`Question "${q.prompt}" is required.`);
        }
      }

      const partList = draft.surveyParticipationMap[surveyId] || [];
      const alreadyParticipated = partList.includes(actor.id) || (actor.id === 'usr-student' && Boolean(srv.userResponded));

      if (srv.isAnonymous !== false) {
        if (alreadyParticipated && !srv.allowMultipleSubmissions) {
          throw new Error('You have already submitted a response for this survey.');
        }
        // CRITICAL: store studentId: null on anonymous survey submissions
        draft.surveySubmissions.push({
          id: nextMockId('sresp'),
          surveyId,
          studentId: null,
          answers,
          status: 'submitted',
          isLocked: true,
          submittedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (!partList.includes(actor.id)) {
          draft.surveyParticipationMap[surveyId] = [...partList, actor.id];
        }
        srv.totalResponses += 1;
        srv.userResponded = true;
        outcome = {
          submitted: true,
          anonymous: true,
          status: 'submitted',
          message: 'Your anonymous survey response has been recorded without storing your identity.',
        };
        return;
      }

      const existingIdx = draft.surveySubmissions.findIndex(
        (sub) => sub.surveyId === surveyId && sub.studentId === actor.id
      );
      const existing = existingIdx >= 0 ? draft.surveySubmissions[existingIdx] : null;
      if (existing && existing.status === 'submitted') {
        if (isDraft) throw new Error('Submitted responses cannot be reverted to draft.');
        if (!srv.allowResponseEdit && !srv.allowMultipleSubmissions) {
          throw new Error('You have already submitted a response for this survey.');
        }
        if (srv.allowResponseEdit && !existing.isLocked) {
          existing.answers = answers;
          existing.updatedAt = new Date().toISOString();
          outcome = { submitted: true, anonymous: false, status: 'submitted', message: 'Your survey response has been updated.' };
          return;
        }
      }

      if (alreadyParticipated && srv.allowResponseEdit && srv.myResponse && !srv.myResponse.isLocked && !isDraft) {
        srv.myResponse.answers = answers;
        srv.myResponse.updatedAt = new Date().toISOString();
        outcome = { submitted: true, anonymous: false, status: 'submitted', message: 'Your survey response has been updated.' };
        return;
      }

      if (alreadyParticipated && !srv.allowMultipleSubmissions && !isDraft) {
        throw new Error('You have already submitted a response for this survey.');
      }

      const subRecord = {
        id: existing?.id || nextMockId('sresp'),
        surveyId,
        studentId: actor.id,
        answers,
        status: (isDraft ? 'draft' : 'submitted') as 'draft' | 'submitted',
        isLocked: !isDraft && !srv.allowResponseEdit,
        submittedAt: existing?.submittedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) draft.surveySubmissions[existingIdx] = subRecord;
      else draft.surveySubmissions.push(subRecord);

      if (!isDraft) {
        if (!partList.includes(actor.id)) {
          draft.surveyParticipationMap[surveyId] = [...partList, actor.id];
          srv.totalResponses += 1;
        }
        srv.userResponded = true;
      }
      outcome = {
        submitted: !isDraft,
        anonymous: false,
        status: isDraft ? 'draft' : 'submitted',
        message: isDraft ? 'Survey draft saved.' : 'Your survey response has been submitted.',
      };
    });
    if (!isDraft) {
      mockDb.update((draft) => {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['STUDENT'],
          recipientUserId: actor.id,
          category: 'SURVEY',
          title: 'Survey Submission Confirmed',
          message: outcome.message,
          type: 'success',
          createdAt: new Date().toISOString(),
          isRead: false,
          linkPath: '/student/surveys/history',
        });
      });
    }
    return outcome;
  },

  async getStudentSuggestionsMeta(): Promise<{
    allowAnonymousSuggestions: boolean;
    categories: string[];
    areas: Array<{ id: string; code: string; name: string; type: string }>;
  }> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get('/api/v1/student/suggestions/meta');
    }
    const units = mockDb.getState().orgUnits.filter((u) => u.status === 'active');
    return {
      allowAnonymousSuggestions: true,
      categories: [
        'Academic Development',
        'Student Services',
        'Infrastructure',
        'Technology and Digital Services',
        'Research and Innovation',
        'Campus Environment',
        'Community Engagement',
        'Institutional Development',
        'Other',
      ],
      areas: units.map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type })),
    };
  },

  async listMyStudentSuggestions(): Promise<StudentSuggestion[]> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<StudentSuggestion[]>('/api/v1/student/suggestions');
    }
    const actor = currentActorInfo();
    return mockDb.getState().suggestions.filter((s) => s.studentId === actor.id || (!s.studentId && s.submittedBy === actor.name));
  },

  async createStudentSuggestion(input: {
    title: string;
    category: string;
    description: string;
    relevantArea?: string;
    assignedUnitId?: string;
    isAnonymous?: boolean;
    attachment?: File | null;
  }): Promise<StudentSuggestion> {
    if (!ENV.USE_MOCK_API) {
      if (input.attachment) {
        const form = new FormData();
        form.append('title', input.title);
        form.append('category', input.category);
        form.append('description', input.description);
        if (input.relevantArea) form.append('relevantArea', input.relevantArea);
        if (input.assignedUnitId) form.append('assignedUnitId', input.assignedUnitId);
        if (input.isAnonymous !== undefined) form.append('isAnonymous', String(input.isAnonymous));
        form.append('attachment', input.attachment);
        const token = localStorage.getItem('hu_spms_auth_token');
        const res = await fetch(`${ENV.API_BASE_URL}/api/v1/student/suggestions`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.message || 'Unable to submit suggestion.');
        notifyLiveMutation();
        return json?.data ?? json;
      }
      const created = await apiClient.post<StudentSuggestion>('/api/v1/student/suggestions', {
        title: input.title,
        category: input.category,
        description: input.description,
        relevantArea: input.relevantArea,
        assignedUnitId: input.assignedUnitId,
        isAnonymous: input.isAnonymous,
      });
      notifyLiveMutation();
      return created;
    }

    const title = input.title.trim();
    const description = input.description.trim();
    if (title.length < 4) throw new Error('Suggestion title must be at least 4 characters.');
    if (description.length < 10) throw new Error('Detailed description must be at least 10 characters.');
    const actor = currentActorInfo();
    const unit = input.assignedUnitId
      ? mockDb.getState().orgUnits.find((u) => u.id === input.assignedUnitId)
      : undefined;
    const isAnon = Boolean(input.isAnonymous);
    const refNumber = `SUG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const created: StudentSuggestion = {
      id: nextMockId('sug'),
      referenceNumber: refNumber,
      title,
      category: input.category as StudentSuggestion['category'],
      description,
      relevantArea: input.relevantArea?.trim() || unit?.name || null,
      assignedUnitId: input.assignedUnitId || null,
      assignedUnitName: unit?.name || null,
      studentId: isAnon ? null : actor.id,
      isAnonymous: isAnon,
      privacyPreference: isAnon ? 'ANONYMOUS' : 'IDENTIFIED',
      submittedBy: isAnon ? 'Anonymous Student' : actor.name,
      submittedAt: new Date().toISOString().slice(0, 10),
      status: 'submitted',
      hasAttachment: Boolean(input.attachment),
      attachmentName: input.attachment?.name || null,
      history: [
        {
          status: 'SUBMITTED',
          timestamp: new Date().toISOString(),
          actor: isAnon ? 'Anonymous Student' : actor.name,
          note: 'Suggestion submitted via Student Portal.',
        },
      ],
    };
    mockDb.update((draft) => {
      draft.suggestions.unshift(created);
      if (!isAnon) {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['STUDENT'],
          recipientUserId: actor.id,
          category: 'SUGGESTION',
          title: `Suggestion Received (${refNumber})`,
          message: `Your suggestion "${title}" has been submitted for initial review.`,
          type: 'info',
          createdAt: new Date().toISOString(),
          isRead: false,
          linkPath: '/student/suggestions/status',
        });
      }
    });
    return created;
  },

  async advanceSuggestionWorkflow(
    suggestionId: string,
    input: {
      status: StudentSuggestion['status'];
      assignedUnitId?: string;
      officialResponse?: string;
      decisionOutcome?: string;
      responseExplanation?: string;
      note?: string;
    }
  ): Promise<StudentSuggestion> {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch<StudentSuggestion>(`/api/v1/engagement/suggestions/${suggestionId}/workflow`, {
        status: input.status.toUpperCase(),
        assignedUnitId: input.assignedUnitId,
        officialResponse: input.officialResponse,
        decisionOutcome: input.decisionOutcome,
        responseExplanation: input.responseExplanation,
        note: input.note,
      });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    if (actor.role === 'STUDENT') {
      throw new Error('Students are not permitted to manage institutional suggestion workflows.');
    }
    let updated: StudentSuggestion | null = null;
    mockDb.update((draft) => {
      const sug = draft.suggestions.find((s) => s.id === suggestionId);
      if (!sug) throw new Error('Suggestion not found.');
      const nextStatus = input.status;
      const responseText = (input.officialResponse ?? sug.officialResponse ?? '').trim();
      if (['responded', 'accepted_for_consideration', 'in_progress', 'implemented', 'declined'].includes(nextStatus) && responseText.length < 10) {
        throw new Error('An official response (at least 10 characters) is required for this status.');
      }
      const unit = input.assignedUnitId ? draft.orgUnits.find((u) => u.id === input.assignedUnitId) : undefined;
      if (unit) {
        sug.assignedUnitId = unit.id;
        sug.assignedUnitName = unit.name;
        sug.respondingOffice = unit.name;
      }
      sug.status = nextStatus;
      if (input.officialResponse?.trim()) {
        sug.officialResponse = input.officialResponse.trim();
        sug.respondedBy = actor.name;
        sug.respondedAt = new Date().toISOString().slice(0, 10);
      }
      if (input.decisionOutcome !== undefined) sug.decisionOutcome = input.decisionOutcome;
      if (input.responseExplanation !== undefined) sug.responseExplanation = input.responseExplanation;
      if (!sug.respondingOffice) sug.respondingOffice = 'Strategic Planning & Development Office';
      sug.history = [
        ...(sug.history || []),
        {
          status: nextStatus.toUpperCase(),
          timestamp: new Date().toISOString(),
          actor: actor.name,
          office: sug.respondingOffice,
          note: input.note || input.officialResponse || `Status updated to ${nextStatus}`,
        },
      ];
      if (sug.studentId) {
        draft.notifications.unshift({
          id: nextMockId('not'),
          targetRoles: ['STUDENT'],
          recipientUserId: sug.studentId,
          category: 'SUGGESTION',
          title: `Suggestion Update (${sug.referenceNumber || sug.id})`,
          message: input.officialResponse
            ? `${sug.respondingOffice} responded to "${sug.title}".`
            : `Your suggestion "${sug.title}" is now ${nextStatus.replace(/_/g, ' ')}.`,
          type: input.officialResponse ? 'success' : 'info',
          createdAt: new Date().toISOString(),
          isRead: false,
          linkPath: input.officialResponse ? '/student/suggestions/responded' : '/student/suggestions/status',
        });
      }
      updated = sug;
    });
    return updated as unknown as StudentSuggestion;
  },

  async listStudentEngagement(activityType?: 'consultation' | 'community_activity' | 'event'): Promise<EngagementActivity[]> {
    if (!ENV.USE_MOCK_API) {
      const q = activityType ? `?type=${activityType.toUpperCase()}` : '';
      return apiClient.get<EngagementActivity[]>(`/api/v1/student/engagement${q}`);
    }
    const state = mockDb.getState();
    return state.engagementActivities.filter(
      (a) => a.status !== 'draft' && (!activityType || a.activityType === activityType)
    );
  },

  async registerStudentEngagement(activityId: string, notes?: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/student/engagement/${activityId}/register`, { notes });
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const act = draft.engagementActivities.find((a) => a.id === activityId);
      if (!act) throw new Error('Consultation or event not found.');
      if (act.status === 'cancelled' || act.status === 'completed') {
        throw new Error(`Registration is unavailable because this activity is ${act.status}.`);
      }
      if (!act.registrationEnabled) throw new Error('Online registration is not enabled for this activity.');
      if (act.userRegistered) throw new Error('You are already registered for this activity.');
      if (act.maxCapacity && act.registeredCount >= act.maxCapacity) {
        throw new Error('This activity has reached its maximum participant capacity.');
      }
      act.userRegistered = true;
      act.registrationStatus = 'registered';
      act.reminderEnabled = true;
      act.registeredCount += 1;
      if (act.seatsRemaining !== null && act.seatsRemaining !== undefined) {
        act.seatsRemaining = Math.max(0, act.seatsRemaining - 1);
      }
      draft.notifications.unshift({
        id: nextMockId('not'),
        targetRoles: ['STUDENT'],
        recipientUserId: actor.id,
        category: 'CONSULTATION',
        title: `Registration Confirmed: ${act.title}`,
        message: `You are registered for "${act.title}" on ${act.eventDate} at ${act.startTime}.`,
        type: 'success',
        createdAt: new Date().toISOString(),
        isRead: false,
        linkPath: act.activityType === 'event' ? '/student/community/events' : '/student/community/consultations',
      });
    });
    return { registered: true, status: 'registered' };
  },

  async cancelStudentEngagement(activityId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/student/engagement/${activityId}/cancel`);
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const act = draft.engagementActivities.find((a) => a.id === activityId);
      if (!act || !act.userRegistered) throw new Error('No active registration found.');
      act.userRegistered = false;
      act.registrationStatus = 'cancelled';
      act.registeredCount = Math.max(0, act.registeredCount - 1);
      if (act.seatsRemaining !== null && act.seatsRemaining !== undefined && act.maxCapacity) {
        act.seatsRemaining = Math.min(act.maxCapacity, act.seatsRemaining + 1);
      }
    });
    return { cancelled: true, status: 'cancelled' };
  },

  async toggleEngagementReminder(activityId: string, enabled: boolean) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.patch(`/api/v1/student/engagement/${activityId}/reminder`, { enabled });
      notifyLiveMutation();
      return res;
    }
    mockDb.update((draft) => {
      const act = draft.engagementActivities.find((a) => a.id === activityId);
      if (!act || !act.userRegistered) throw new Error('Active registration not found.');
      act.reminderEnabled = enabled;
    });
    return { reminderEnabled: enabled };
  },

  async listManagedEngagement(): Promise<EngagementActivity[]> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<EngagementActivity[]>('/api/v1/engagement/activities/manage');
    }
    return mockDb.getState().engagementActivities;
  },

  async createEngagementActivity(input: Partial<EngagementActivity> & { title: string; description: string; eventDate: string; startTime: string; activityType: EngagementActivity['activityType'] }) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post('/api/v1/engagement/activities', {
        ...input,
        activityType: input.activityType.toUpperCase(),
        participationMode: (input.participationMode || 'in_person').toUpperCase(),
        status: (input.status || 'published').toUpperCase(),
      });
      notifyLiveMutation();
      return res;
    }
    const created: EngagementActivity = {
      id: nextMockId('eng'),
      code: input.code || `ENG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      activityType: input.activityType,
      title: input.title,
      description: input.description,
      purpose: input.purpose || input.description,
      eventDate: input.eventDate,
      startTime: input.startTime,
      endTime: input.endTime || null,
      venue: input.venue || null,
      onlineLink: input.onlineLink || null,
      participationMode: input.participationMode || 'in_person',
      organizerUnitId: input.organizerUnitId || null,
      organizerName: input.organizerName || 'Strategic Planning & Development Office',
      requirements: input.requirements || null,
      instructions: input.instructions || null,
      registrationRequired: input.registrationRequired ?? true,
      registrationEnabled: input.registrationEnabled ?? true,
      maxCapacity: input.maxCapacity ?? null,
      registeredCount: 0,
      seatsRemaining: input.maxCapacity ?? null,
      registrationDeadline: input.registrationDeadline || null,
      status: input.status || 'published',
      userRegistered: false,
      registrationStatus: 'not_registered',
      reminderEnabled: false,
    };
    mockDb.update((draft) => {
      draft.engagementActivities.unshift(created);
    });
    return created;
  },

  async listStudentAnnouncements(): Promise<Announcement[]> {
    if (!ENV.USE_MOCK_API) {
      return apiClient.get<Announcement[]>('/api/v1/student/announcements');
    }
    const actor = currentActorInfo();
    const state = mockDb.getState();
    const readIds = new Set(state.readAnnouncementIds[actor.id] || []);
    return state.announcements
      .filter((a) => (a.audience === 'all' || a.audience === 'students') && a.status === 'PUBLISHED')
      .map((a) => ({ ...a, isRead: readIds.has(a.id) }));
  },

  async markStudentAnnouncementRead(announcementId: string) {
    if (!ENV.USE_MOCK_API) {
      const res = await apiClient.post(`/api/v1/student/announcements/${announcementId}/read`);
      notifyLiveMutation();
      return res;
    }
    const actor = currentActorInfo();
    mockDb.update((draft) => {
      const existing = draft.readAnnouncementIds[actor.id] || [];
      if (!existing.includes(announcementId)) {
        draft.readAnnouncementIds[actor.id] = [...existing, announcementId];
      }
    });
    return { read: true };
  },
};
