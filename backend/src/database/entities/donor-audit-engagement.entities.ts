import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  AuditSeverity,
  CoreActorRole,
  CorrectiveActionStatus,
  FindingStatus,
  ProjectStatus,
  VerificationStatus,
} from '../../common/enums/domain.enums';

@Entity('donors')
export class DonorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 180 })
  name: string;

  @Column({ type: 'varchar', length: 80 })
  country: string;

  @Column({ name: 'contact_person', type: 'varchar', length: 140 })
  contactPerson: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 160 })
  contactEmail: string;

  @Column({ name: 'focus_area', type: 'varchar', length: 220 })
  focusArea: string;

  @Column({ name: 'total_committed_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCommittedEtb: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('donor_projects')
export class DonorProjectEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @Column({ name: 'donor_id', type: 'varchar', length: 36 })
  donorId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Index()
  @Column({ name: 'coordinator_id', type: 'varchar', length: 36 })
  coordinatorId: string;

  @Column({ type: 'enum', enum: ProjectStatus, default: ProjectStatus.ACTIVE })
  status: ProjectStatus;

  @Column({ name: 'approved_budget_etb', type: 'decimal', precision: 15, scale: 2 })
  approvedBudgetEtb: number;

  @Column({ name: 'allocated_budget_etb', type: 'decimal', precision: 15, scale: 2 })
  allocatedBudgetEtb: number;

  @Column({ name: 'expenditure_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  expenditureEtb: number;

  @Column({ name: 'physical_target_percent', type: 'decimal', precision: 5, scale: 2, default: 100 })
  physicalTargetPercent: number;

  @Column({ name: 'physical_actual_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  physicalActualPercent: number;

  @Column({ name: 'milestones_completed', type: 'int', default: 0 })
  milestonesCompleted: number;

  @Column({ name: 'total_milestones', type: 'int', default: 1 })
  totalMilestones: number;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_expenditures')
export class ProjectExpenditureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'period_label', type: 'varchar', length: 80 })
  periodLabel: string;

  @Column({ type: 'varchar', length: 120 })
  category: string;

  @Column({ name: 'amount_etb', type: 'decimal', precision: 15, scale: 2 })
  amountEtb: number;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'recorded_by_id', type: 'varchar', length: 36 })
  recordedById: string;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;
}

@Entity('project_physical_accomplishments')
export class ProjectPhysicalAccomplishmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'physical_actual_percent', type: 'decimal', precision: 5, scale: 2 })
  physicalActualPercent: number;

  @Column({ name: 'milestones_completed', type: 'int' })
  milestonesCompleted: number;

  @Column({ name: 'deliverables_summary', type: 'text' })
  deliverablesSummary: string;

  @Column({ name: 'recorded_by_id', type: 'varchar', length: 36 })
  recordedById: string;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;
}

@Entity('documents')
export class DocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ name: 'original_filename', type: 'varchar', length: 220 })
  originalFilename: string;

  @Column({ name: 'storage_path', type: 'varchar', length: 255 })
  storagePath: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 120 })
  mimeType: string;

  @Column({ name: 'size_bytes', type: 'int' })
  sizeBytes: number;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Index()
  @Column({ name: 'report_id', type: 'varchar', length: 36, nullable: true })
  reportId: string | null;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36, nullable: true })
  projectId: string | null;

  @Column({ name: 'uploaded_by_id', type: 'varchar', length: 36 })
  uploadedById: string;

  @Column({
    name: 'verification_status',
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.PENDING,
  })
  verificationStatus: VerificationStatus;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'objective_id', type: 'varchar', length: 36, nullable: true })
  objectiveId: string | null;

  @Column({ name: 'kpi_id', type: 'varchar', length: 36, nullable: true })
  kpiId: string | null;

  @Column({ name: 'activity_id', type: 'varchar', length: 36, nullable: true })
  activityId: string | null;

  @Column({ name: 'milestone', type: 'varchar', length: 220, nullable: true })
  milestone: string | null;

  @Column({ name: 'period_label', type: 'varchar', length: 120, nullable: true })
  periodLabel: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ name: 'version_history', type: 'json', nullable: true })
  versionHistory: Array<Record<string, unknown>> | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

  @CreateDateColumn({ name: 'uploaded_at' })
  uploadedAt: Date;
}

@Entity('audit_findings')
export class AuditFindingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'report_id', type: 'varchar', length: 36, nullable: true })
  reportId: string | null;

  @Column({ type: 'enum', enum: AuditSeverity })
  severity: AuditSeverity;

  @Column({ type: 'enum', enum: FindingStatus, default: FindingStatus.OPEN })
  status: FindingStatus;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  recommendation: string;

  @Column({ name: 'auditor_id', type: 'varchar', length: 36 })
  auditorId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('corrective_actions')
export class CorrectiveActionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'finding_id', type: 'varchar', length: 36 })
  findingId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ name: 'assigned_to_name', type: 'varchar', length: 140 })
  assignedToName: string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ type: 'enum', enum: CorrectiveActionStatus, default: CorrectiveActionStatus.PENDING })
  status: CorrectiveActionStatus;

  @Column({ name: 'auditor_remarks', type: 'text', nullable: true })
  auditorRemarks: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('audit_logs')
export class AuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'varchar', length: 36, nullable: true })
  userId: string | null;

  @Column({ name: 'actor_name', type: 'varchar', length: 140 })
  actorName: string;

  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ name: 'resource_type', type: 'varchar', length: 80 })
  resourceType: string;

  @Column({ name: 'resource_id', type: 'varchar', length: 64, nullable: true })
  resourceId: string | null;

  @Column({ type: 'text' })
  summary: string;

  @Column({ name: 'correlation_id', type: 'varchar', length: 64 })
  correlationId: string;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('integration_sources')
export class IntegrationSourceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'adapter_key', type: 'varchar', length: 80 })
  adapterKey: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ name: 'system_type', type: 'varchar', length: 40 })
  systemType: string;

  @Column({ name: 'endpoint_url', type: 'varchar', length: 255, nullable: true })
  endpointUrl: string | null;

  @Column({ type: 'varchar', length: 30, default: 'NOT_CONFIGURED' })
  status: string;

  @Column({ name: 'last_sync_at', type: 'datetime', nullable: true })
  lastSyncAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}

@Entity('integration_sync_logs')
export class IntegrationSyncLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'source_id', type: 'varchar', length: 36 })
  sourceId: string;

  @Column({ type: 'varchar', length: 20 })
  direction: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ name: 'records_processed', type: 'int', default: 0 })
  recordsProcessed: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('decision_records')
export class DecisionRecordEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'varchar', length: 60 })
  category: string;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'text' })
  recommendation: string;

  @Column({ name: 'is_ai_assisted', type: 'boolean', default: false })
  isAiAssisted: boolean;

  @Column({ name: 'assigned_unit_id', type: 'varchar', length: 36 })
  assignedUnitId: string;

  @Column({ type: 'varchar', length: 30, default: 'PENDING_REVIEW' })
  status: string;

  @Column({ name: 'decision_note', type: 'text', nullable: true })
  decisionNote: string | null;

  @Column({ name: 'meeting_reference', type: 'varchar', length: 160, nullable: true })
  meetingReference: string | null;

  @Column({ name: 'assigned_action', type: 'text', nullable: true })
  assignedAction: string | null;

  @Column({ name: 'due_date', type: 'varchar', length: 20, nullable: true })
  dueDate: string | null;

  @Column({ name: 'decided_by_id', type: 'varchar', length: 36, nullable: true })
  decidedById: string | null;

  @Column({ name: 'decided_at', type: 'datetime', nullable: true })
  decidedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('surveys')
export class SurveyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'reporting_period_label', type: 'varchar', length: 80 })
  reportingPeriodLabel: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ type: 'date' })
  deadline: string;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36, nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('survey_questions')
export class SurveyQuestionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'survey_id', type: 'varchar', length: 36 })
  surveyId: string;

  @Column({ type: 'text' })
  prompt: string;

  @Column({ name: 'question_type', type: 'varchar', length: 20 })
  questionType: string;
}

@Entity('survey_responses')
@Index(['surveyId', 'studentId'], { unique: true })
export class SurveyResponseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'survey_id', type: 'varchar', length: 36 })
  surveyId: string;

  @Column({ name: 'student_id', type: 'varchar', length: 36 })
  studentId: string;

  @Column({ name: 'answers_json', type: 'json' })
  answersJson: Record<string, unknown>;

  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;
}

@Entity('suggestions')
export class SuggestionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'varchar', length: 80 })
  category: string;

  @Column({ type: 'text' })
  description: string;

  @Index()
  @Column({ name: 'student_id', type: 'varchar', length: 36 })
  studentId: string;

  @Column({ type: 'varchar', length: 30, default: 'SUBMITTED' })
  status: string;

  @Column({ name: 'official_response', type: 'text', nullable: true })
  officialResponse: string | null;

  @Column({ name: 'responded_by_id', type: 'varchar', length: 36, nullable: true })
  respondedById: string | null;

  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;
}

@Entity('announcements')
export class AnnouncementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'varchar', length: 40, default: 'ALL' })
  audience: string;

  @Column({ type: 'varchar', length: 60 })
  category: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'published_by_id', type: 'varchar', length: 36 })
  publishedById: string;

  @Column({ name: 'is_pinned', type: 'boolean', default: false })
  isPinned: boolean;

  @Column({ name: 'created_at', type: 'datetime', nullable: true })
  createdAt: Date | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;

  @Column({ name: 'scheduled_at', type: 'datetime', nullable: true })
  scheduledAt: Date | null;

  @Column({ name: 'published_at', type: 'datetime', nullable: true })
  publishedAt: Date | null;
}

@Entity('notifications')
export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'target_role', type: 'enum', enum: CoreActorRole })
  targetRole: CoreActorRole;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 30, default: 'INFO' })
  type: string;

  @Column({ name: 'link_path', type: 'varchar', length: 180, default: '/' })
  linkPath: string;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('system_settings')
export class SystemSettingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'setting_key', type: 'varchar', length: 80 })
  settingKey: string;

  @Column({ name: 'setting_value', type: 'text' })
  settingValue: string;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
