import { ActorRole, ResourceType, RolePermissionMatrix } from '@/types/domain';

export interface RoleDefinition {
  role: ActorRole;
  label: string;
  shortLabel: string;
  basePath: string;
  description: string;
  badgeColor: string;
}

export const ACTOR_ROLES: Record<ActorRole, RoleDefinition> = {
  SYSTEM_ADMIN: {
    role: 'SYSTEM_ADMIN',
    label: 'System Administrator',
    shortLabel: 'SysAdmin',
    basePath: '/admin',
    description: 'User accounts, RBAC permissions, organizational structure, cycles, integrations & system health.',
    badgeColor: 'bg-blue-50 text-[#1166A5] border-blue-200',
  },
  PRESIDENT: {
    role: 'PRESIDENT',
    label: 'University President / Vice President',
    shortLabel: 'Executive',
    basePath: '/executive',
    description: 'Executive oversight, institutional performance, donor summaries & decision support.',
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  SPDO: {
    role: 'SPDO',
    label: 'Strategic Planning & Development Office',
    shortLabel: 'SPDO',
    basePath: '/planning',
    description: 'Central workspace for strategic plans, KPIs, reporting cycles, report consolidation & analytics.',
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  DEAN: {
    role: 'DEAN',
    label: 'College Dean / Directorate Head',
    shortLabel: 'Dean / Head',
    basePath: '/dean',
    description: 'Coordinate college/directorate departments, review unit reports & monitor assigned objectives.',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  DEPARTMENT_HEAD: {
    role: 'DEPARTMENT_HEAD',
    label: 'Department Head / Performance Focal Person',
    shortLabel: 'Dept Focal',
    basePath: '/department',
    description: 'Record KPI actuals, manage department activities, upload evidence & submit reports.',
    badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  DONOR_COORDINATOR: {
    role: 'DONOR_COORDINATOR',
    label: 'Donor Project Coordinator',
    shortLabel: 'Donor Coord',
    basePath: '/donor',
    description: 'Track donor grants, budgets, expenditures, physical milestones & project reports.',
    badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  AUDITOR: {
    role: 'AUDITOR',
    label: 'Internal Auditor / Evaluator',
    shortLabel: 'Auditor',
    basePath: '/auditor',
    description: 'Inspect submitted/approved reports, verify evidence, issue findings & track corrective actions.',
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  STUDENT: {
    role: 'STUDENT',
    label: 'Student',
    shortLabel: 'Student',
    basePath: '/student',
    description: 'View published university strategic plans, participate in surveys & submit suggestions.',
    badgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
  },
};

export const ROLE_LIST: RoleDefinition[] = Object.values(ACTOR_ROLES);

const ALL_RESOURCES: ResourceType[] = [
  'users',
  'roles',
  'org_units',
  'reporting_cycles',
  'system_config',
  'audit_logs',
  'monitoring',
  'strategic_plans',
  'pillars',
  'objectives',
  'action_plans',
  'kpis',
  'reports',
  'donor_projects',
  'audit_findings',
  'corrective_actions',
  'evidence',
  'decision_support',
  'integrations',
  'surveys',
  'suggestions',
  'announcements',
  'notifications',
];

function emptyMatrix(): RolePermissionMatrix {
  return ALL_RESOURCES.reduce((acc, res) => {
    acc[res] = [];
    return acc;
  }, {} as RolePermissionMatrix);
}

export const DEFAULT_PERMISSION_MATRIX: Record<ActorRole, RolePermissionMatrix> = {
  SYSTEM_ADMIN: {
    ...emptyMatrix(),
    users: ['view', 'create', 'update', 'delete', 'approve', 'export'],
    roles: ['view', 'create', 'update', 'delete'],
    org_units: ['view', 'create', 'update', 'delete'],
    reporting_cycles: ['view', 'create', 'update', 'delete'],
    system_config: ['view', 'update'],
    audit_logs: ['view', 'export'],
    monitoring: ['view', 'export'],
    integrations: ['view', 'create', 'update', 'export'],
    strategic_plans: ['view'],
    notifications: ['view', 'update'],
  },
  PRESIDENT: {
    ...emptyMatrix(),
    strategic_plans: ['view', 'review', 'approve', 'export'],
    pillars: ['view'],
    objectives: ['view'],
    action_plans: ['view'],
    kpis: ['view', 'export'],
    reports: ['view', 'review', 'approve', 'export'],
    org_units: ['view'],
    donor_projects: ['view', 'review', 'approve', 'export'],
    decision_support: ['view', 'create', 'update', 'approve', 'export'],
    announcements: ['view', 'create', 'update'],
    notifications: ['view', 'update'],
  },
  SPDO: {
    ...emptyMatrix(),
    strategic_plans: ['view', 'create', 'update', 'submit', 'review', 'approve', 'export'],
    pillars: ['view', 'create', 'update', 'delete', 'export'],
    objectives: ['view', 'create', 'update', 'delete', 'export'],
    action_plans: ['view', 'create', 'update', 'review', 'approve', 'export'],
    kpis: ['view', 'create', 'update', 'delete', 'export'],
    reports: ['view', 'create', 'update', 'review', 'approve', 'export'],
    reporting_cycles: ['view', 'create', 'update'],
    org_units: ['view'],
    donor_projects: ['view', 'review', 'approve', 'export'],
    decision_support: ['view', 'create', 'export'],
    surveys: ['view', 'create', 'update', 'export'],
    suggestions: ['view', 'update', 'review'],
    announcements: ['view', 'create', 'update'],
    evidence: ['view', 'review'],
    notifications: ['view', 'update'],
  },
  DEAN: {
    ...emptyMatrix(),
    org_units: ['view', 'update'],
    users: ['view'],
    strategic_plans: ['view'],
    objectives: ['view', 'update'],
    action_plans: ['view', 'create', 'update', 'review'],
    kpis: ['view', 'update', 'export'],
    reports: ['view', 'create', 'submit', 'review', 'approve', 'export'],
    evidence: ['view', 'create', 'review'],
    corrective_actions: ['view', 'update'],
    notifications: ['view', 'update'],
  },
  DEPARTMENT_HEAD: {
    ...emptyMatrix(),
    org_units: ['view'],
    strategic_plans: ['view'],
    objectives: ['view'],
    action_plans: ['view', 'update'],
    kpis: ['view', 'update'],
    reports: ['view', 'create', 'update', 'submit', 'export'],
    evidence: ['view', 'create', 'update', 'delete'],
    corrective_actions: ['view', 'update'],
    notifications: ['view', 'update'],
  },
  DONOR_COORDINATOR: {
    ...emptyMatrix(),
    org_units: ['view'],
    strategic_plans: ['view'],
    objectives: ['view'],
    reporting_cycles: ['view'],
    donor_projects: ['view', 'create', 'update', 'submit', 'export'],
    action_plans: ['view', 'create', 'update'],
    reports: ['view', 'create', 'update', 'submit', 'export'],
    evidence: ['view', 'create', 'update'],
    kpis: ['view', 'update'],
    notifications: ['view', 'update'],
  },
  AUDITOR: {
    ...emptyMatrix(),
    strategic_plans: ['view', 'export'],
    objectives: ['view'],
    action_plans: ['view'],
    kpis: ['view', 'export'],
    reports: ['view', 'review', 'export'],
    evidence: ['view', 'review', 'approve'],
    audit_findings: ['view', 'create', 'update', 'export'],
    corrective_actions: ['view', 'create', 'update', 'approve'],
    audit_logs: ['view', 'export'],
    donor_projects: ['view', 'review'],
    notifications: ['view', 'update'],
  },
  STUDENT: {
    ...emptyMatrix(),
    strategic_plans: ['view'],
    pillars: ['view'],
    objectives: ['view'],
    surveys: ['view', 'submit'],
    suggestions: ['view', 'create'],
    announcements: ['view'],
    notifications: ['view', 'update'],
  },
};
