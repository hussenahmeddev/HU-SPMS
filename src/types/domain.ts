export type ActorRole =
  | 'SYSTEM_ADMIN'
  | 'PRESIDENT'
  | 'SPDO'
  | 'DEAN'
  | 'DEPARTMENT_HEAD'
  | 'DONOR_COORDINATOR'
  | 'AUDITOR'
  | 'STUDENT';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'update'
  | 'delete'
  | 'submit'
  | 'review'
  | 'approve'
  | 'export';

export type ResourceType =
  | 'users'
  | 'roles'
  | 'org_units'
  | 'reporting_cycles'
  | 'system_config'
  | 'audit_logs'
  | 'monitoring'
  | 'strategic_plans'
  | 'pillars'
  | 'objectives'
  | 'action_plans'
  | 'kpis'
  | 'reports'
  | 'donor_projects'
  | 'audit_findings'
  | 'corrective_actions'
  | 'evidence'
  | 'decision_support'
  | 'integrations'
  | 'surveys'
  | 'suggestions'
  | 'announcements'
  | 'notifications';

export type RolePermissionMatrix = Record<ResourceType, PermissionAction[]>;

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  employeeOrStudentId?: string;
  role: ActorRole;
  status: 'active' | 'pending' | 'suspended' | 'inactive';
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  phone: string;
  profileImage?: string;
  avatarInitials: string;
  lastLoginAt: string;
  createdAt: string;
}

export interface AcademicYear {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface StrategicPeriod {
  id: string;
  name: string;
  startYear: number;
  endYear: number;
  status: 'upcoming' | 'open' | 'closed';
}

export interface LoginHistoryEntry {
  id: string;
  userId?: string | null;
  email: string;
  success: boolean;
  ipAddress: string;
  userAgent?: string;
  failureReason?: string;
  createdAt: string;
}

export interface SecurityEventEntry {
  id: string;
  source: 'AUDIT' | 'AUTH';
  eventType: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  actorName: string;
  ipAddress: string;
  summary: string;
  createdAt: string;
}

export interface NotificationPreferences {
  deadlineAlerts: boolean;
  reportSubmissions: boolean;
  securityAlerts: boolean;
  systemEvents: boolean;
  emailDigest: boolean;
}

export interface SystemHealthMetrics {
  checkedAt: string;
  api: {
    status: string;
    uptimeSeconds: number;
    nodeVersion: string;
    environment: string;
    responseLatencyMs: number;
    heapUsedMb: number;
    rssMemoryMb: number;
    hostTotalMemMb: number;
    hostFreeMemMb: number;
  };
  database: {
    status: string;
    engine: string;
    sslMode: string;
    databaseName: string;
    version: string;
    latencyMs: number;
    error: string | null;
  };
  storage: {
    provider: string;
    directoryReady: boolean;
    physicalFileCount: number;
    physicalBytesUsed: number;
    registeredDocumentsCount: number;
    registeredDocumentBytes: number;
  };
  errors: {
    failedLoginCount: number;
    failedSyncCount: number;
    recentFailures: Array<{ id: string; source: string; message: string; timestamp: string }>;
  };
}

export interface OrgUnit {
  id: string;
  code: string;
  name: string;
  type: 'university' | 'college' | 'directorate' | 'department' | 'office';
  parentId: string | null;
  headName: string;
  staffCount: number;
  status: 'active' | 'inactive';
  performanceScore: number;
  activePlansCount: number;
}

export interface ReportingCycle {
  id: string;
  academicYear: string;
  name: string;
  periodType: 'quarterly' | 'midterm' | 'annual' | 'strategic';
  startDate: string;
  endDate: string;
  submissionDeadline: string;
  status: 'upcoming' | 'open' | 'closed';
  completionRate: number;
}

export interface StrategicPlan {
  id: string;
  code: string;
  title: string;
  periodLabel: string;
  startYear: number;
  endYear: number;
  status: 'draft' | 'returned' | 'under_review' | 'approved' | 'published' | 'archived';
  version: string;
  ownerUnit: string;
  progressPercent: number;
  summary: string;
  vision?: string;
  mission?: string;
  goals?: string[];
  priorities: string[];
  outcomes: string[];
  reviewComment?: string;
  submittedAt?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string;
}

export interface StrategicPlanVersion {
  id: string;
  planId: string;
  version: string;
  status: StrategicPlan['status'];
  changedBy: string;
  changedAt: string;
  remarks: string;
  snapshot?: {
    title: string;
    summary: string;
    priorities: string[];
    outcomes: string[];
    vision?: string;
    mission?: string;
    goals?: string[];
  };
}

export interface StrategicPillar {
  id: string;
  planId: string;
  code: string;
  title: string;
  description: string;
  weightPercent: number;
  achievementPercent: number;
  leadUnitId?: string;
  leadUnitName: string;
}

export interface StrategicObjective {
  id: string;
  planId: string;
  pillarId: string;
  code: string;
  title: string;
  description: string;
  expectedOutcome: string;
  assignedUnitId: string;
  assignedUnitName: string;
  baselinePercent?: number;
  deadline?: string;
  targetPercent: number;
  achievementPercent: number;
  status: 'on_track' | 'at_risk' | 'delayed' | 'completed';
  managementComment?: string;
  progressUpdatedBy?: string;
  progressUpdatedAt?: string;
}

export interface ActionPlan {
  id: string;
  objectiveId: string;
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  periodType: 'quarterly' | 'midterm' | 'annual';
  reportingPeriod: string;
  status: 'draft' | 'active' | 'completed' | 'overdue';
  completionPercent: number;
  budgetAllocatedEtb: number;
  startDate: string;
  endDate: string;
  evidenceIds?: string[];
}

export interface PlanActivity {
  id: string;
  actionPlanId: string;
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  milestone: string;
  deliverable: string;
  targetValue: string;
  actualValue: string;
  startDate?: string;
  dueDate: string;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'delayed' | 'cancelled';
  ownerName: string;
  responsibleUserId?: string;
  completionNotes?: string;
  completedAt?: string;
  progressPercent?: number;
  evidenceIds?: string[];
  verifiedBy?: string;
  verifiedAt?: string;
  challenges?: string;
  correctiveActions?: string;
  managerComment?: string;
  feedbackType?: 'progress_update' | 'corrective_action' | string;
  feedbackAt?: string;
  feedbackBy?: string;
}

export type KpiDirection = 'higher_is_better' | 'lower_is_better';

export interface KPIDefinition {
  id: string;
  code: string;
  title: string;
  description?: string;
  measurementMethod?: string;
  category: 'Academic Excellence' | 'Research & Innovation' | 'Community Engagement' | 'Institutional Governance' | 'Finance & Infrastructure';
  objectiveId: string;
  orgUnitId: string;
  orgUnitName: string;
  unitType: 'percentage' | 'number' | 'currency' | 'binary' | 'milestone';
  unitLabel: string;
  direction?: KpiDirection;
  isActive?: boolean;
  baselineValue: number;
  annualTarget: number;
  q1Target: number;
  q2Target: number;
  q3Target: number;
  q4Target: number;
  currentActual: number;
  achievementPercent: number;
  status: 'exceeding' | 'on_track' | 'warning' | 'critical';
  lastMeasuredAt: string;
}

export interface KPIMeasurement {
  id: string;
  kpiId: string;
  periodLabel: string;
  recordedValue: number;
  targetValue: number;
  achievementPercent: number;
  recordedBy: string;
  recordedAt: string;
  notes: string;
  verificationStatus?: 'pending' | 'validated' | 'returned';
  verifiedBy?: string;
  verifiedAt?: string;
  reviewComment?: string;
  evidenceId?: string;
  /** Set when this measurement corrects an earlier returned measurement for the same period. */
  supersedesId?: string;
}

export interface PerformanceReport {
  id: string;
  code: string;
  title: string;
  reportType: 'quarterly' | 'midterm' | 'annual' | 'institutional' | 'donor';
  reportingPeriod: string;
  academicYear: string;
  orgUnitId: string;
  orgUnitName: string;
  objectiveId: string;
  kpiId: string;
  plannedTarget: number;
  actualAchievement: number;
  achievementPercent: number;
  activitiesCompleted: string;
  challenges: string;
  gapReasons: string;
  correctiveMeasures: string;
  narrativeSummary: string;
  status: 'draft' | 'submitted' | 'under_review' | 'returned' | 'resubmitted' | 'approved' | 'rejected';
  reviewerComment?: string;
  submittedBy: string;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  evidenceIds: string[];
  version: number;
  consolidatedFrom?: string[];
  /** Set when a report has been reviewed by a Dean/SPDO and is finalised (locked). */
  finalized?: boolean;
  reportingOfficer?: string;
  reportingDate?: string;
  baselineValue?: number;
  previousAchievement?: number;
  performanceStatus?: 'exceeded' | 'on_track' | 'at_risk' | 'off_track' | 'critical' | string;
  implementationProgress?: number;
  evidenceRefs?: string[];
  remarks?: string;
}

export interface ReportHistoryPayload {
  reportId: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    status: string;
    changedBy: string;
    changedAt: string;
    snapshot?: Record<string, unknown> | null;
  }>;
  reviews: ReportReviewEntry[];
}

export interface ReportReviewEntry {
  id: string;
  decision: string;
  comment?: string;
  reviewerName: string;
  reviewedAt: string;
}

export interface EvidenceDocument {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  orgUnitId: string;
  orgUnitName: string;
  reportId?: string;
  projectId?: string;
  uploadedBy: string;
  uploadedAt: string;
  verificationStatus: 'pending' | 'verified' | 'rejected' | 'missing';
  verifiedBy?: string;
  verifiedAt?: string;
  reviewComment?: string;
  notes?: string;
  objectiveId?: string;
  kpiId?: string;
  activityId?: string;
  milestone?: string;
  periodLabel?: string;
  description?: string;
  version?: number;
  versionHistory?: Array<{
    version: number;
    fileName: string;
    uploadedAt: string;
    uploadedBy: string;
    notes?: string;
  }>;
}

export interface DonorOrganization {
  id: string;
  name: string;
  code: string;
  country: string;
  contactPerson: string;
  email: string;
  focusArea: string;
  totalCommittedEtb: number;
  activeProjectsCount: number;
}

export interface DonorProject {
  id: string;
  code: string;
  title: string;
  donorId: string;
  donorName: string;
  orgUnitId: string;
  orgUnitName: string;
  coordinatorName: string;
  status: 'active' | 'completed' | 'delayed' | 'suspended';
  approvedBudgetEtb: number;
  allocatedBudgetEtb: number;
  expenditureEtb: number;
  physicalTargetPercent: number;
  physicalActualPercent: number;
  startDate: string;
  endDate: string;
  milestonesCompleted: number;
  totalMilestones: number;
  deliverablesSummary: string;
}

export interface DonorExpenditure {
  id: string;
  projectId: string;
  periodLabel: string;
  category: string;
  amountEtb: number;
  description: string;
  recordedBy: string;
  recordedAt: string;
}

export interface AuditFinding {
  id: string;
  code: string;
  title: string;
  reportId?: string;
  orgUnitId: string;
  orgUnitName: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'in_progress' | 'resolved';
  findingType: 'compliance' | 'evidence_gap' | 'data_variance' | 'delay';
  description: string;
  recommendation: string;
  auditorName: string;
  createdAt: string;
}

export interface CorrectiveAction {
  id: string;
  findingId: string;
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  assignedTo: string;
  dueDate: string;
  status: 'pending' | 'in_progress' | 'overdue' | 'completed' | 'verified';
  evidenceSubmitted: boolean;
  auditorRemarks?: string;
}

export interface AuditTrailEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: ActorRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress: string;
  severity: 'info' | 'warning' | 'security';
}

export interface DecisionItem {
  id: string;
  assignedUnitId: string;
  title: string;
  category: 'gap_remediation' | 'budget_reallocation' | 'strategic_shift' | 'risk_mitigation';
  summary: string;
  recommendation: string;
  isAiAssisted: boolean;
  status: 'pending_review' | 'decided' | 'in_execution' | 'closed';
  assignedUnitName: string;
  decisionNote?: string;
  meetingReference?: string;
  assignedAction?: string;
  dueDate?: string;
  decidedBy?: string;
  decidedAt?: string;
  priority: 'high' | 'medium' | 'low';
}

export interface IntegrationSystem {
  id: string;
  name: string;
  systemType: 'HRIS' | 'SIS' | 'FMS' | 'LMS' | 'RESEARCH';
  adapterKey: string;
  endpointUrl: string;
  status: 'not_configured' | 'connected' | 'sync_error' | 'paused';
  lastSyncAt: string | null;
  recordsSynced: number;
  notes: string;
}

export interface IntegrationSyncLog {
  id: string;
  systemId: string;
  systemName: string;
  timestamp: string;
  direction: 'import' | 'export';
  status: 'success' | 'failed' | 'partial';
  recordsProcessed: number;
  errorMessage?: string;
}

export interface SurveyQuestion {
  id: string;
  prompt: string;
  type: 'rating' | 'text';
}

export interface StudentSurvey {
  id: string;
  title: string;
  description: string;
  reportingPeriod: string;
  status: 'active' | 'closed';
  totalResponses: number;
  deadline: string;
  questions: SurveyQuestion[];
  userResponded?: boolean;
  createdBy?: string;
  createdAt?: string;
}

export interface SurveyQuestionResult {
  id: string;
  prompt: string;
  type: 'rating' | 'text';
  responseCount: number;
  averageRating?: number;
  distribution?: Record<string, number>;
  textResponses?: string[];
}

export interface SurveyResultsPayload {
  surveyId: string;
  title: string;
  status: string;
  deadline: string;
  totalResponses: number;
  questions: SurveyQuestionResult[];
  generatedAt: string;
}

export interface StudentSuggestion {
  id: string;
  title: string;
  category: 'Academic Quality' | 'Campus Infrastructure' | 'Digital Services' | 'Research & Labs' | 'Student Welfare';
  description: string;
  submittedBy: string;
  submittedAt: string;
  status: 'submitted' | 'under_review' | 'responded' | 'implemented';
  officialResponse?: string;
  respondedBy?: string;
}

export interface Announcement {
  id: string;
  title: string;
  audience: 'all' | 'students' | 'staff' | 'executives';
  category: string;
  content: string;
  publishedBy: string;
  publishedAt: string;
  isPinned: boolean;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
  scheduledAt?: string | null;
  createdAt?: string;
}

export interface AppNotification {
  id: string;
  targetRoles: ActorRole[];
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'action_required';
  createdAt: string;
  isRead: boolean;
  linkPath: string;
}

export interface SystemSettings {
  universityName: string;
  shortName: string;
  motto: string;
  universityCode?: string;
  address?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  accentColor?: string;
  footerText?: string;
  currentAcademicYear: string;
  currentQuarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  primaryColor: string;
  emailNotificationsEnabled: boolean;
  autoLockAfterDeadline: boolean;
  sessionTimeoutMinutes: number;
  requireEvidenceOnSubmit: boolean;
  passwordMinLength?: number;
  maxFailedLoginAttempts?: number;
  requireMfaForAdmins?: boolean;
  auditRetentionDays?: number;
  deadlineReminderDays?: number;
  digestFrequency?: 'immediate' | 'daily' | 'weekly';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiError {
  status: number;
  message: string;
  code?: string;
}
