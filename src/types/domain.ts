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
  | 'audit_planning'
  | 'audit_findings'
  | 'corrective_actions'
  | 'audit_reports'
  | 'evidence'
  | 'decision_support'
  | 'integrations'
  | 'surveys'
  | 'suggestions'
  | 'consultations'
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
  publicHighlights?: string | null;
  publicDocumentUrl?: string | null;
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
  projectId?: string;
  donorReportCategory?: 'quarterly' | 'midterm' | 'annual' | 'financial' | 'physical';
  financialSummary?: Record<string, unknown>;
  physicalSummary?: Record<string, unknown>;
  riskAssessment?: string;
  lessonsLearned?: string;
  recommendations?: string;
  expectedRemainingOutputs?: string;
  milestoneProgress?: string;
  deliverableStatus?: string;
  donorTemplateRef?: string;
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
  donorId?: string;
  category?: string;
  isConfidential?: boolean;
  uploadedBy: string;
  uploadedAt: string;
  verificationStatus:
    | 'pending'
    | 'under_review'
    | 'verified'
    | 'rejected'
    | 'additional_evidence_required'
    | 'missing';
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
  category?: string;
  country: string;
  contactPerson: string;
  email: string;
  phone?: string;
  address?: string;
  website?: string;
  focusArea: string;
  agreementReference?: string;
  agreementStartDate?: string;
  agreementEndDate?: string;
  reportingRequirements?: string;
  communicationNotes?: string;
  currency?: string;
  totalCommittedEtb: number;
  activeProjectsCount: number;
  status?: 'active' | 'inactive';
  createdById?: string;
}

export type DonorProjectStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'active'
  | 'delayed'
  | 'suspended'
  | 'completed'
  | 'closed'
  | 'cancelled';

export interface DonorProject {
  id: string;
  code: string;
  title: string;
  objectives?: string;
  expectedOutcomes?: string;
  location?: string;
  agreementReference?: string;
  donorId: string;
  donorName: string;
  orgUnitId: string;
  orgUnitName: string;
  strategicObjectiveId?: string;
  coordinatorId?: string;
  coordinatorName: string;
  status: DonorProjectStatus;
  currency?: string;
  exchangeRateToEtb?: number;
  approvedBudgetNative?: number;
  fundingReceivedNative?: number;
  approvedBudgetEtb: number;
  fundingReceivedEtb?: number;
  allocatedBudgetEtb: number;
  committedAmountEtb?: number;
  expenditureEtb: number;
  fundingPeriod?: string;
  physicalTargetPercent: number;
  physicalActualPercent: number;
  startDate: string;
  endDate: string;
  milestonesCompleted: number;
  totalMilestones: number;
  deliverablesSummary: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalComment?: string;
  closureRequestedAt?: string;
  closedBy?: string;
  closedAt?: string;
  closureNotes?: string;
}

export interface ProjectWorkPackage {
  id: string;
  projectId: string;
  code: string;
  title: string;
  objectives: string;
  outputLink?: string;
  responsiblePerson: string;
  orgUnitId?: string;
  startDate: string;
  endDate: string;
  progressPercent: number;
  status: 'active' | 'completed' | 'delayed';
}

export interface ProjectActivity {
  id: string;
  projectId: string;
  workPackageId?: string;
  orgUnitId: string;
  responsiblePerson: string;
  responsibleUserId?: string;
  title: string;
  description?: string;
  startDate: string;
  dueDate: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'delayed' | 'cancelled';
  progressPercent: number;
  challenges?: string;
  correctiveActions?: string;
  evidenceIds?: string[];
  completionNotes?: string;
  completedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface ProjectMilestone {
  id: string;
  projectId: string;
  workPackageId?: string;
  activityId?: string;
  title: string;
  description?: string;
  dueDate: string;
  responsiblePerson: string;
  status: 'pending' | 'in_progress' | 'achieved' | 'delayed' | 'missed';
  achievedAt?: string;
  achievementNotes?: string;
  evidenceId?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface ProjectDeliverable {
  id: string;
  projectId: string;
  workPackageId?: string;
  milestoneId?: string;
  title: string;
  description: string;
  dueDate: string;
  submittedAt?: string;
  documentId?: string;
  submissionStatus: 'pending' | 'submitted' | 'verified' | 'returned';
  reviewerComment?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  reviewHistory?: Array<{
    decision: string;
    comment?: string | null;
    reviewerName: string;
    reviewedAt: string;
  }>;
}

export interface ProjectBudgetAllocation {
  id: string;
  projectId: string;
  workPackageId?: string;
  activityId?: string;
  category: string;
  allocatedAmount: number;
  committedAmount: number;
  currency: string;
  exchangeRateToEtb: number;
  notes?: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  requestedBy: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface ProjectBudgetRevision {
  id: string;
  projectId: string;
  revisionType: 'budget_amendment' | 'reallocation';
  fromCategory?: string;
  toCategory?: string;
  amount: number;
  currency: string;
  reason: string;
  status: 'pending_approval' | 'approved' | 'returned' | 'rejected';
  requestedBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewComment?: string;
  createdAt: string;
}

export interface DonorExpenditure {
  id: string;
  projectId: string;
  allocationId?: string;
  activityId?: string;
  periodLabel: string;
  category: string;
  transactionDate?: string;
  referenceNumber?: string;
  currency?: string;
  originalAmount?: number;
  exchangeRate?: number;
  reportingCurrency?: string;
  amountEtb: number;
  description: string;
  documentId?: string;
  verificationStatus?: 'pending' | 'verified' | 'rejected';
  verifiedBy?: string;
  verifiedAt?: string;
  verificationComment?: string;
  isAdjustment?: boolean;
  adjustsExpenditureId?: string;
  recordedBy: string;
  recordedAt: string;
}

export interface ProjectIndicator {
  id: string;
  projectId: string;
  objectiveId?: string;
  workPackageId?: string;
  code: string;
  name: string;
  description?: string;
  unit: string;
  measurementMethod: 'number' | 'percentage' | 'currency' | 'binary' | 'milestone';
  direction: KpiDirection;
  baselineValue: number;
  targetValue: number;
  currentValue: number;
  achievementPercent: number;
  frequency: string;
  approvalStatus: 'draft' | 'approved';
  approvedBy?: string;
}

export interface ProjectPhysicalAccomplishment {
  id: string;
  projectId: string;
  indicatorId?: string;
  workPackageId?: string;
  achievementDate: string;
  quantityAchieved?: number;
  measurementUnit?: string;
  physicalActualPercent: number;
  milestonesCompleted: number;
  deliverablesSummary: string;
  explanation?: string;
  documentId?: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  verifiedBy?: string;
  verifiedAt?: string;
  reviewComment?: string;
  recordedBy: string;
  recordedAt: string;
}

export type AuditFindingStatus =
  | 'draft'
  | 'under_review'
  | 'open'
  | 'issued'
  | 'management_response_pending'
  | 'corrective_action_pending'
  | 'in_progress'
  | 'resolved'
  | 'closed';

export interface AuditFinding {
  id: string;
  code: string;
  title: string;
  assignmentId?: string;
  reportId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  orgUnitId: string;
  orgUnitName: string;
  responsibleUnitId?: string;
  responsibleUnitName?: string;
  assignedPersonId?: string;
  assignedPersonName?: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: AuditFindingStatus;
  findingType: 'compliance' | 'evidence_gap' | 'data_variance' | 'delay' | 'financial' | 'governance';
  findingCategory?: string;
  description: string;
  auditCriteria?: string;
  observedCondition?: string;
  supportingEvidenceIds?: string[];
  rootCause?: string;
  riskImpact?: string;
  recommendation: string;
  findingDate?: string;
  responseDeadline?: string;
  managementResponse?: string;
  managementRespondedBy?: string;
  managementRespondedAt?: string;
  closedBy?: string;
  closedAt?: string;
  history?: Array<{
    timestamp: string;
    actorName: string;
    action: string;
    details: string;
  }>;
  auditorName: string;
  createdAt: string;
}

export type CorrectiveActionStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'submitted_for_verification'
  | 'returned_for_action'
  | 'completed'
  | 'overdue'
  | 'verified'
  | 'closed';

export interface CorrectiveAction {
  id: string;
  findingId: string;
  orgUnitId: string;
  orgUnitName: string;
  title: string;
  actionDescription?: string;
  expectedOutcome?: string;
  assignedTo: string;
  assignedToUserId?: string;
  startDate?: string;
  dueDate: string;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  progressPercent?: number;
  status: CorrectiveActionStatus;
  evidenceSubmitted: boolean;
  evidenceIds?: string[];
  completionNotes?: string;
  submittedBy?: string;
  submittedAt?: string;
  completionDate?: string;
  verificationStatus?: 'pending' | 'under_review' | 'verified' | 'returned';
  verifiedBy?: string;
  verifiedAt?: string;
  auditorRemarks?: string;
  history?: Array<{
    timestamp: string;
    actorName: string;
    action: string;
    details: string;
  }>;
}

export interface AuditSchedule {
  id: string;
  code: string;
  title: string;
  auditType: string;
  academicYearId?: string;
  strategicPeriodId?: string;
  reportingPeriodId?: string;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  status: 'planned' | 'in_progress' | 'delayed' | 'completed' | 'cancelled';
  leadAuditorId: string;
  leadAuditorName: string;
  description?: string;
}

export interface AuditScope {
  id: string;
  assignmentId: string;
  objectives: string;
  organizationalCoverage: string[];
  recordsCovered: string;
  reportingPeriodLabel?: string;
  auditCriteria: string;
  evaluationMethods: string;
  applicablePolicies: string;
  scopeLimitations?: string;
  expectedDeliverables: string;
  approvedBy?: string;
  approvedAt?: string;
  createdBy?: string;
}

export interface AuditAssignment {
  id: string;
  code: string;
  scheduleId: string;
  title: string;
  orgUnitId: string;
  orgUnitName: string;
  leadAuditorId: string;
  leadAuditorName: string;
  assignedAuditorIds: string[];
  assignedAuditorNames: string[];
  reviewerId?: string;
  reviewerName?: string;
  linkedEntityType: 'REPORT' | 'PROJECT' | 'KPI' | 'OBJECTIVE' | 'ACTION_PLAN' | 'PROCESS' | 'UNIT' | 'STUDENT';
  linkedEntityId?: string;
  reportingPeriodId?: string;
  allowConfidential?: boolean;
  allowStudentRecords?: boolean;
  status: 'assigned' | 'in_progress' | 'under_review' | 'completed' | 'on_hold';
  progressPercent: number;
  dueDate: string;
  completedAt?: string;
  notes?: string;
  scope?: AuditScope | null;
  history?: Array<{
    timestamp: string;
    actorName: string;
    action: string;
    details: string;
  }>;
}

export interface PerformanceEvaluation {
  id: string;
  code: string;
  assignmentId?: string;
  evaluationType: 'STRATEGIC_PLAN' | 'KPI' | 'OBJECTIVE' | 'ACTION_PLAN';
  targetEntityId: string;
  targetLabel?: string;
  orgUnitId: string;
  orgUnitName: string;
  reportingPeriodLabel?: string;
  rating: 'EXEMPLARY' | 'SATISFACTORY' | 'NEEDS_IMPROVEMENT' | 'UNSATISFACTORY' | 'INCONSISTENT';
  alignmentScore?: number;
  verifiedActual?: string;
  reportedActual?: string;
  calculationVerified: boolean;
  evidenceSufficient: boolean;
  observations: string;
  gapsIdentified?: string;
  recommendations: string;
  evaluatorName: string;
  createdAt: string;
}

export interface ReportInspection {
  id: string;
  reportId: string;
  assignmentId?: string;
  orgUnitId: string;
  inspectionOutcome: 'VERIFIED_COMPLETE' | 'REQUIRES_FURTHER_REVIEW' | 'INCONSISTENT_DATA' | 'INSUFFICIENT_EVIDENCE';
  completenessVerified: boolean;
  periodVerified: boolean;
  sourceConsistencyVerified: boolean;
  observations: string;
  inconsistenciesFound?: string;
  flaggedForInvestigation: boolean;
  inspectorName: string;
  inspectedAt: string;
  history?: Array<{
    timestamp: string;
    inspectorName: string;
    outcome: string;
    observations: string;
    flagged: boolean;
  }>;
}

export interface EvidenceVerificationRecord {
  id: string;
  documentId: string;
  linkedRecordType?: string;
  linkedRecordId?: string;
  decision: EvidenceDocument['verificationStatus'];
  auditorName: string;
  comments?: string;
  supportingObservations?: string;
  verifiedAt: string;
}

export type AuditReportStatus =
  | 'draft'
  | 'submitted_for_review'
  | 'returned_for_correction'
  | 'approved'
  | 'published';

export interface AuditReport {
  id: string;
  code: string;
  title: string;
  auditType:
    | 'AUDIT_PLANNING'
    | 'STRATEGIC_PLAN_EVALUATION'
    | 'KPI_EVALUATION'
    | 'ORGANIZATIONAL_PERFORMANCE'
    | 'DEPARTMENTAL_AUDIT'
    | 'DONOR_PROJECT_AUDIT'
    | 'FINANCIAL_BUDGET_REVIEW'
    | 'EVIDENCE_VERIFICATION'
    | 'CORRECTIVE_ACTION_FOLLOWUP'
    | 'ANNUAL_INTERNAL_AUDIT'
    | 'SPECIAL_AUDIT';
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
  findingIds: string[];
  severitySummary?: Record<string, number>;
  riskImpactAnalysis: string;
  recommendations: string;
  managementResponsesSummary?: string;
  correctiveActionSummary?: string;
  conclusion: string;
  supportingEvidenceIds: string[];
  status: AuditReportStatus;
  versionNumber: number;
  preparedBy: string;
  preparedById?: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewComment?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface AuditReportVersion {
  id: string;
  auditReportId: string;
  versionNumber: number;
  status: AuditReportStatus;
  changedBy: string;
  comment?: string;
  createdAt: string;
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
  previousValues?: Record<string, unknown> | null;
  updatedValues?: Record<string, unknown> | null;
  modificationReason?: string;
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

export type SurveyQuestionType =
  | 'rating'
  | 'text'
  | 'single_choice'
  | 'multiple_choice'
  | 'multiple_select'
  | 'short_answer'
  | 'long_answer'
  | 'likert';

export interface SurveyQuestion {
  id: string;
  prompt: string;
  type: SurveyQuestionType;
  options?: string[];
  isRequired?: boolean;
  sortOrder?: number;
  scaleMin?: number;
  scaleMax?: number;
  scaleLabels?: string[];
}

export interface StudentSurvey {
  id: string;
  title: string;
  description: string;
  purpose?: string;
  instructions?: string;
  category?: string;
  estimatedMinutes?: number;
  reportingPeriod: string;
  status: 'active' | 'scheduled' | 'closed' | 'draft';
  startDate?: string | null;
  totalResponses: number;
  deadline: string;
  isAnonymous?: boolean;
  allowMultipleSubmissions?: boolean;
  allowResponseEdit?: boolean;
  allowSaveProgress?: boolean;
  showResultsSummary?: boolean;
  targetAudience?: string;
  targetOrgUnitId?: string | null;
  privacyNotice?: string;
  questions: SurveyQuestion[];
  userResponded?: boolean;
  participationStatus?: 'not_started' | 'in_progress' | 'draft' | 'submitted';
  participatedAt?: string | null;
  submissionCount?: number;
  myResponse?: {
    id: string;
    answers: Record<string, unknown>;
    status: string;
    isLocked: boolean;
    submittedAt: string;
    updatedAt?: string;
  } | null;
  createdBy?: string;
  createdAt?: string;
}

export interface SurveyQuestionResult {
  id: string;
  prompt: string;
  type: SurveyQuestionType;
  responseCount: number;
  averageRating?: number;
  distribution?: Record<string, number>;
  optionCounts?: Record<string, number>;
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

export type StudentSuggestionStatus =
  | 'submitted'
  | 'received'
  | 'under_review'
  | 'forwarded_to_responsible_office'
  | 'response_pending'
  | 'responded'
  | 'accepted_for_consideration'
  | 'in_progress'
  | 'implemented'
  | 'declined'
  | 'closed';

export type StudentSuggestionCategory =
  | 'Academic Development'
  | 'Student Services'
  | 'Infrastructure'
  | 'Technology and Digital Services'
  | 'Research and Innovation'
  | 'Campus Environment'
  | 'Community Engagement'
  | 'Institutional Development'
  | 'Other'
  | 'Academic Quality'
  | 'Campus Infrastructure'
  | 'Digital Services'
  | 'Research & Labs'
  | 'Student Welfare';

export interface StudentSuggestion {
  id: string;
  referenceNumber?: string;
  title: string;
  category: StudentSuggestionCategory;
  description: string;
  relevantArea?: string | null;
  assignedUnitId?: string | null;
  assignedUnitName?: string | null;
  studentId?: string | null;
  isAnonymous?: boolean;
  privacyPreference?: 'IDENTIFIED' | 'ANONYMOUS';
  submittedBy: string;
  submittedAt: string;
  status: StudentSuggestionStatus;
  officialResponse?: string | null;
  decisionOutcome?: string | null;
  responseExplanation?: string | null;
  respondingOffice?: string | null;
  respondedBy?: string | null;
  respondedAt?: string | null;
  closedAt?: string | null;
  hasAttachment?: boolean;
  attachmentName?: string | null;
  history?: Array<{
    status: string;
    timestamp: string;
    actor: string;
    office?: string | null;
    note?: string;
  }>;
}

export interface EngagementActivity {
  id: string;
  code: string;
  activityType: 'consultation' | 'community_activity' | 'event';
  title: string;
  description: string;
  purpose?: string;
  eventDate: string;
  startTime: string;
  endTime?: string | null;
  venue?: string | null;
  onlineLink?: string | null;
  participationMode: 'in_person' | 'online' | 'hybrid';
  organizerUnitId?: string | null;
  organizerName: string;
  requirements?: string | null;
  instructions?: string | null;
  registrationRequired: boolean;
  registrationEnabled: boolean;
  maxCapacity?: number | null;
  registeredCount: number;
  seatsRemaining?: number | null;
  registrationDeadline?: string | null;
  targetAudience?: string;
  targetOrgUnitId?: string | null;
  status: 'draft' | 'published' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled' | 'rescheduled';
  outcomeSummary?: string | null;
  changeNote?: string | null;
  userRegistered?: boolean;
  registrationStatus?: 'not_registered' | 'registered' | 'cancelled' | 'attended';
  reminderEnabled?: boolean;
  registeredAt?: string | null;
}

export interface StudentProfilePayload {
  id: string;
  fullName: string;
  email: string;
  studentId: string;
  phone: string;
  title: string;
  profileImage: string;
  status: string;
  lastLoginAt?: string | null;
  createdAt?: string;
  orgUnitId?: string | null;
  orgUnitName: string;
  collegeName?: string | null;
  departmentName?: string | null;
  academicYear: string;
  academicProfile: {
    program: string | null;
    degreeLevel: string | null;
    studyMode: string | null;
    yearOfStudy: number | null;
    semester: string | null;
    admissionYear: string | null;
    academicStanding: string | null;
    advisorName: string | null;
    campus: string | null;
    bio: string;
    emergencyContact: string;
  };
}

export interface Announcement {
  id: string;
  title: string;
  audience: 'all' | 'students' | 'staff' | 'executives';
  category: string;
  content: string;
  attachmentUrl?: string | null;
  externalLink?: string | null;
  publishedBy: string;
  publishedAt: string;
  isPinned: boolean;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
  scheduledAt?: string | null;
  createdAt?: string;
  isRead?: boolean;
}

export interface AppNotification {
  id: string;
  targetRoles: ActorRole[];
  recipientUserId?: string | null;
  category?: string | null;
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
