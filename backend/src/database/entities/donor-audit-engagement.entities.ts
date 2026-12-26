import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  AuditAssignmentStatus,
  AuditReportStatus,
  AuditScheduleStatus,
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

  @Column({ type: 'varchar', length: 80, default: 'Multilateral' })
  category: string;

  @Column({ type: 'varchar', length: 80 })
  country: string;

  @Column({ name: 'contact_person', type: 'varchar', length: 140 })
  contactPerson: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 160 })
  contactEmail: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string | null;

  @Column({ name: 'focus_area', type: 'varchar', length: 220 })
  focusArea: string;

  @Column({ name: 'agreement_reference', type: 'varchar', length: 120, nullable: true })
  agreementReference: string | null;

  @Column({ name: 'agreement_start_date', type: 'date', nullable: true })
  agreementStartDate: string | null;

  @Column({ name: 'agreement_end_date', type: 'date', nullable: true })
  agreementEndDate: string | null;

  @Column({ name: 'reporting_requirements', type: 'text', nullable: true })
  reportingRequirements: string | null;

  @Column({ name: 'communication_notes', type: 'text', nullable: true })
  communicationNotes: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ETB' })
  currency: string;

  @Column({ name: 'total_committed_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCommittedEtb: number;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36, nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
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

  @Column({ type: 'text', nullable: true })
  objectives: string | null;

  @Column({ name: 'expected_outcomes', type: 'text', nullable: true })
  expectedOutcomes: string | null;

  @Column({ type: 'varchar', length: 180, nullable: true })
  location: string | null;

  @Column({ name: 'agreement_reference', type: 'varchar', length: 120, nullable: true })
  agreementReference: string | null;

  @Index()
  @Column({ name: 'donor_id', type: 'varchar', length: 36 })
  donorId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Index()
  @Column({ name: 'strategic_objective_id', type: 'varchar', length: 36, nullable: true })
  strategicObjectiveId: string | null;

  @Index()
  @Column({ name: 'coordinator_id', type: 'varchar', length: 36 })
  coordinatorId: string;

  @Column({ type: 'enum', enum: ProjectStatus, default: ProjectStatus.DRAFT })
  status: ProjectStatus;

  @Column({ type: 'varchar', length: 10, default: 'ETB' })
  currency: string;

  @Column({ name: 'exchange_rate_to_etb', type: 'decimal', precision: 12, scale: 4, default: 1 })
  exchangeRateToEtb: number;

  @Column({ name: 'approved_budget_native', type: 'decimal', precision: 15, scale: 2, default: 0 })
  approvedBudgetNative: number;

  @Column({ name: 'funding_received_native', type: 'decimal', precision: 15, scale: 2, default: 0 })
  fundingReceivedNative: number;

  @Column({ name: 'approved_budget_etb', type: 'decimal', precision: 15, scale: 2 })
  approvedBudgetEtb: number;

  @Column({ name: 'funding_received_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  fundingReceivedEtb: number;

  @Column({ name: 'allocated_budget_etb', type: 'decimal', precision: 15, scale: 2 })
  allocatedBudgetEtb: number;

  @Column({ name: 'committed_amount_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  committedAmountEtb: number;

  @Column({ name: 'expenditure_etb', type: 'decimal', precision: 15, scale: 2, default: 0 })
  expenditureEtb: number;

  @Column({ name: 'funding_period', type: 'varchar', length: 80, nullable: true })
  fundingPeriod: string | null;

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

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'approval_comment', type: 'text', nullable: true })
  approvalComment: string | null;

  @Column({ name: 'closure_requested_at', type: 'datetime', nullable: true })
  closureRequestedAt: Date | null;

  @Column({ name: 'closed_by_id', type: 'varchar', length: 36, nullable: true })
  closedById: string | null;

  @Column({ name: 'closed_at', type: 'datetime', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'closure_notes', type: 'text', nullable: true })
  closureNotes: string | null;

  @Column({ name: 'is_public_visible', type: 'boolean', default: false })
  isPublicVisible: boolean;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36, nullable: true })
  createdById: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_work_packages')
export class ProjectWorkPackageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  objectives: string;

  @Column({ name: 'output_link', type: 'varchar', length: 220, nullable: true })
  outputLink: string | null;

  @Column({ name: 'responsible_person', type: 'varchar', length: 140 })
  responsiblePerson: string;

  @Column({ name: 'org_unit_id', type: 'varchar', length: 36, nullable: true })
  orgUnitId: string | null;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ type: 'varchar', length: 30, default: 'ACTIVE' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_activities')
export class ProjectActivityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Index()
  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'responsible_person', type: 'varchar', length: 140 })
  responsiblePerson: string;

  @Column({ name: 'responsible_user_id', type: 'varchar', length: 36, nullable: true })
  responsibleUserId: string | null;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ type: 'varchar', length: 30, default: 'IN_PROGRESS' })
  status: string;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ type: 'text', nullable: true })
  challenges: string | null;

  @Column({ name: 'corrective_actions', type: 'text', nullable: true })
  correctiveActions: string | null;

  @Column({ name: 'evidence_ids_json', type: 'json', nullable: true })
  evidenceIdsJson: string[] | null;

  @Column({ name: 'completion_notes', type: 'text', nullable: true })
  completionNotes: string | null;

  @Column({ name: 'completed_at', type: 'datetime', nullable: true })
  completedAt: Date | null;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_milestones')
export class ProjectMilestoneEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Column({ name: 'activity_id', type: 'varchar', length: 36, nullable: true })
  activityId: string | null;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ name: 'responsible_person', type: 'varchar', length: 140 })
  responsiblePerson: string;

  @Column({ type: 'varchar', length: 30, default: 'PENDING' })
  status: string;

  @Column({ name: 'achieved_at', type: 'date', nullable: true })
  achievedAt: string | null;

  @Column({ name: 'achievement_notes', type: 'text', nullable: true })
  achievementNotes: string | null;

  @Column({ name: 'evidence_id', type: 'varchar', length: 36, nullable: true })
  evidenceId: string | null;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_deliverables')
export class ProjectDeliverableEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Column({ name: 'milestone_id', type: 'varchar', length: 36, nullable: true })
  milestoneId: string | null;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'document_id', type: 'varchar', length: 36, nullable: true })
  documentId: string | null;

  @Column({ name: 'submission_status', type: 'varchar', length: 30, default: 'PENDING' })
  submissionStatus: string;

  @Column({ name: 'reviewer_comment', type: 'text', nullable: true })
  reviewerComment: string | null;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'review_history_json', type: 'json', nullable: true })
  reviewHistoryJson: Array<Record<string, unknown>> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_budget_allocations')
export class ProjectBudgetAllocationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Column({ name: 'activity_id', type: 'varchar', length: 36, nullable: true })
  activityId: string | null;

  @Column({ type: 'varchar', length: 120 })
  category: string;

  @Column({ name: 'allocated_amount', type: 'decimal', precision: 15, scale: 2 })
  allocatedAmount: number;

  @Column({ name: 'committed_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  committedAmount: number;

  @Column({ type: 'varchar', length: 10, default: 'ETB' })
  currency: string;

  @Column({ name: 'exchange_rate_to_etb', type: 'decimal', precision: 12, scale: 4, default: 1 })
  exchangeRateToEtb: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 30, default: 'PENDING_APPROVAL' })
  status: string;

  @Column({ name: 'requested_by_id', type: 'varchar', length: 36 })
  requestedById: string;

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_budget_revisions')
export class ProjectBudgetRevisionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'revision_type', type: 'varchar', length: 40 })
  revisionType: string;

  @Column({ name: 'from_category', type: 'varchar', length: 120, nullable: true })
  fromCategory: string | null;

  @Column({ name: 'to_category', type: 'varchar', length: 120, nullable: true })
  toCategory: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 10, default: 'ETB' })
  currency: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar', length: 30, default: 'PENDING_APPROVAL' })
  status: string;

  @Column({ name: 'requested_by_id', type: 'varchar', length: 36 })
  requestedById: string;

  @Column({ name: 'reviewed_by_id', type: 'varchar', length: 36, nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('project_expenditures')
@Index(['projectId', 'referenceNumber'], { unique: true })
export class ProjectExpenditureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'allocation_id', type: 'varchar', length: 36, nullable: true })
  allocationId: string | null;

  @Column({ name: 'activity_id', type: 'varchar', length: 36, nullable: true })
  activityId: string | null;

  @Column({ name: 'period_label', type: 'varchar', length: 80 })
  periodLabel: string;

  @Column({ type: 'varchar', length: 120 })
  category: string;

  @Column({ name: 'transaction_date', type: 'date', nullable: true })
  transactionDate: string | null;

  @Column({ name: 'reference_number', type: 'varchar', length: 100, nullable: true })
  referenceNumber: string | null;

  @Column({ type: 'varchar', length: 10, default: 'ETB' })
  currency: string;

  @Column({ name: 'original_amount', type: 'decimal', precision: 15, scale: 2, nullable: true })
  originalAmount: number | null;

  @Column({ name: 'exchange_rate', type: 'decimal', precision: 12, scale: 4, default: 1 })
  exchangeRate: number;

  @Column({ name: 'reporting_currency', type: 'varchar', length: 10, default: 'ETB' })
  reportingCurrency: string;

  @Column({ name: 'amount_etb', type: 'decimal', precision: 15, scale: 2 })
  amountEtb: number;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'document_id', type: 'varchar', length: 36, nullable: true })
  documentId: string | null;

  @Column({ name: 'verification_status', type: 'varchar', length: 20, default: 'PENDING' })
  verificationStatus: string;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'verification_comment', type: 'text', nullable: true })
  verificationComment: string | null;

  @Column({ name: 'is_adjustment', type: 'boolean', default: false })
  isAdjustment: boolean;

  @Column({ name: 'adjusts_expenditure_id', type: 'varchar', length: 36, nullable: true })
  adjustsExpenditureId: string | null;

  @Column({ name: 'recorded_by_id', type: 'varchar', length: 36 })
  recordedById: string;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;
}

@Entity('project_indicators')
export class ProjectIndicatorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Column({ name: 'objective_id', type: 'varchar', length: 36, nullable: true })
  objectiveId: string | null;

  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40 })
  unit: string;

  @Column({ name: 'measurement_method', type: 'varchar', length: 30, default: 'NUMBER' })
  measurementMethod: string;

  @Column({ type: 'varchar', length: 30, default: 'HIGHER_IS_BETTER' })
  direction: string;

  @Column({ name: 'baseline_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  baselineValue: number;

  @Column({ name: 'target_value', type: 'decimal', precision: 14, scale: 2 })
  targetValue: number;

  @Column({ name: 'current_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  currentValue: number;

  @Column({ name: 'achievement_percent', type: 'decimal', precision: 6, scale: 2, default: 0 })
  achievementPercent: number;

  @Column({ type: 'varchar', length: 40, default: 'QUARTERLY' })
  frequency: string;

  @Column({ name: 'approval_status', type: 'varchar', length: 20, default: 'DRAFT' })
  approvalStatus: string;

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('project_physical_accomplishments')
export class ProjectPhysicalAccomplishmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36 })
  projectId: string;

  @Index()
  @Column({ name: 'indicator_id', type: 'varchar', length: 36, nullable: true })
  indicatorId: string | null;

  @Column({ name: 'work_package_id', type: 'varchar', length: 36, nullable: true })
  workPackageId: string | null;

  @Column({ name: 'achievement_date', type: 'date', nullable: true })
  achievementDate: string | null;

  @Column({ name: 'quantity_achieved', type: 'decimal', precision: 14, scale: 2, nullable: true })
  quantityAchieved: number | null;

  @Column({ name: 'measurement_unit', type: 'varchar', length: 40, nullable: true })
  measurementUnit: string | null;

  @Column({ name: 'physical_actual_percent', type: 'decimal', precision: 5, scale: 2 })
  physicalActualPercent: number;

  @Column({ name: 'milestones_completed', type: 'int' })
  milestonesCompleted: number;

  @Column({ name: 'deliverables_summary', type: 'text' })
  deliverablesSummary: string;

  @Column({ type: 'text', nullable: true })
  explanation: string | null;

  @Column({ name: 'document_id', type: 'varchar', length: 36, nullable: true })
  documentId: string | null;

  @Column({ name: 'verification_status', type: 'varchar', length: 20, default: 'PENDING' })
  verificationStatus: string;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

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

  @Index()
  @Column({ name: 'donor_id', type: 'varchar', length: 36, nullable: true })
  donorId: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  category: string | null;

  @Column({ name: 'is_confidential', type: 'boolean', default: false })
  isConfidential: boolean;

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

  @Index()
  @Column({ name: 'assignment_id', type: 'varchar', length: 36, nullable: true })
  assignmentId: string | null;

  @Column({ name: 'related_entity_type', type: 'varchar', length: 40, nullable: true })
  relatedEntityType: string | null;

  @Column({ name: 'related_entity_id', type: 'varchar', length: 36, nullable: true })
  relatedEntityId: string | null;

  @Column({ name: 'finding_category', type: 'varchar', length: 60, default: 'COMPLIANCE' })
  findingCategory: string;

  @Column({ type: 'enum', enum: AuditSeverity })
  severity: AuditSeverity;

  @Column({ type: 'enum', enum: FindingStatus, default: FindingStatus.DRAFT })
  status: FindingStatus;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'audit_criteria', type: 'text', nullable: true })
  auditCriteria: string | null;

  @Column({ name: 'observed_condition', type: 'text', nullable: true })
  observedCondition: string | null;

  @Column({ name: 'supporting_evidence_ids_json', type: 'json', nullable: true })
  supportingEvidenceIdsJson: string[] | null;

  @Column({ name: 'root_cause', type: 'text', nullable: true })
  rootCause: string | null;

  @Column({ name: 'risk_impact', type: 'text', nullable: true })
  riskImpact: string | null;

  @Column({ type: 'text' })
  recommendation: string;

  @Column({ name: 'responsible_unit_id', type: 'varchar', length: 36, nullable: true })
  responsibleUnitId: string | null;

  @Column({ name: 'assigned_person_id', type: 'varchar', length: 36, nullable: true })
  assignedPersonId: string | null;

  @Column({ name: 'assigned_person_name', type: 'varchar', length: 140, nullable: true })
  assignedPersonName: string | null;

  @Column({ name: 'finding_date', type: 'date', nullable: true })
  findingDate: string | null;

  @Column({ name: 'response_deadline', type: 'date', nullable: true })
  responseDeadline: string | null;

  @Column({ name: 'management_response', type: 'text', nullable: true })
  managementResponse: string | null;

  @Column({ name: 'management_responded_by_id', type: 'varchar', length: 36, nullable: true })
  managementRespondedById: string | null;

  @Column({ name: 'management_responded_at', type: 'datetime', nullable: true })
  managementRespondedAt: Date | null;

  @Column({ name: 'reviewed_by_id', type: 'varchar', length: 36, nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'closed_by_id', type: 'varchar', length: 36, nullable: true })
  closedById: string | null;

  @Column({ name: 'closed_at', type: 'datetime', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'history_json', type: 'json', nullable: true })
  historyJson: Array<Record<string, unknown>> | null;

  @Column({ name: 'auditor_id', type: 'varchar', length: 36 })
  auditorId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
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

  @Column({ name: 'action_description', type: 'text', nullable: true })
  actionDescription: string | null;

  @Column({ name: 'expected_outcome', type: 'text', nullable: true })
  expectedOutcome: string | null;

  @Column({ name: 'assigned_to_user_id', type: 'varchar', length: 36, nullable: true })
  assignedToUserId: string | null;

  @Column({ name: 'assigned_to_name', type: 'varchar', length: 140 })
  assignedToName: string;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: string | null;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ type: 'varchar', length: 20, default: 'MEDIUM' })
  priority: string;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ name: 'evidence_ids_json', type: 'json', nullable: true })
  evidenceIdsJson: string[] | null;

  @Column({ name: 'completion_notes', type: 'text', nullable: true })
  completionNotes: string | null;

  @Column({ name: 'submitted_by_id', type: 'varchar', length: 36, nullable: true })
  submittedById: string | null;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'completion_date', type: 'date', nullable: true })
  completionDate: string | null;

  @Column({ name: 'verification_status', type: 'varchar', length: 30, default: 'PENDING' })
  verificationStatus: string;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'enum', enum: CorrectiveActionStatus, default: CorrectiveActionStatus.PENDING })
  status: CorrectiveActionStatus;

  @Column({ name: 'auditor_remarks', type: 'text', nullable: true })
  auditorRemarks: string | null;

  @Column({ name: 'history_json', type: 'json', nullable: true })
  historyJson: Array<Record<string, unknown>> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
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

  @Column({ name: 'previous_values_json', type: 'json', nullable: true })
  previousValuesJson: Record<string, unknown> | null;

  @Column({ name: 'updated_values_json', type: 'json', nullable: true })
  updatedValuesJson: Record<string, unknown> | null;

  @Column({ name: 'modification_reason', type: 'text', nullable: true })
  modificationReason: string | null;

  @Column({ name: 'correlation_id', type: 'varchar', length: 64 })
  correlationId: string;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('audit_schedules')
export class AuditScheduleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ name: 'audit_type', type: 'varchar', length: 40, default: 'PERFORMANCE' })
  auditType: string;

  @Column({ name: 'academic_year_id', type: 'varchar', length: 36, nullable: true })
  academicYearId: string | null;

  @Column({ name: 'strategic_period_id', type: 'varchar', length: 36, nullable: true })
  strategicPeriodId: string | null;

  @Column({ name: 'reporting_period_id', type: 'varchar', length: 36, nullable: true })
  reportingPeriodId: string | null;

  @Column({ name: 'planned_start_date', type: 'date' })
  plannedStartDate: string;

  @Column({ name: 'planned_end_date', type: 'date' })
  plannedEndDate: string;

  @Column({ name: 'actual_start_date', type: 'date', nullable: true })
  actualStartDate: string | null;

  @Column({ name: 'actual_end_date', type: 'date', nullable: true })
  actualEndDate: string | null;

  @Column({ type: 'enum', enum: AuditScheduleStatus, default: AuditScheduleStatus.PLANNED })
  status: AuditScheduleStatus;

  @Column({ name: 'lead_auditor_id', type: 'varchar', length: 36 })
  leadAuditorId: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36 })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('audit_assignments')
export class AuditAssignmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Index()
  @Column({ name: 'schedule_id', type: 'varchar', length: 36 })
  scheduleId: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Index()
  @Column({ name: 'lead_auditor_id', type: 'varchar', length: 36 })
  leadAuditorId: string;

  @Column({ name: 'assigned_auditor_ids_json', type: 'json', nullable: true })
  assignedAuditorIdsJson: string[] | null;

  @Column({ name: 'reviewer_id', type: 'varchar', length: 36, nullable: true })
  reviewerId: string | null;

  @Column({ name: 'linked_entity_type', type: 'varchar', length: 40, default: 'UNIT' })
  linkedEntityType: string;

  @Column({ name: 'linked_entity_id', type: 'varchar', length: 36, nullable: true })
  linkedEntityId: string | null;

  @Column({ name: 'reporting_period_id', type: 'varchar', length: 36, nullable: true })
  reportingPeriodId: string | null;

  @Column({ name: 'allow_confidential', type: 'boolean', default: false })
  allowConfidential: boolean;

  @Column({ name: 'allow_student_records', type: 'boolean', default: false })
  allowStudentRecords: boolean;

  @Column({ type: 'enum', enum: AuditAssignmentStatus, default: AuditAssignmentStatus.ASSIGNED })
  status: AuditAssignmentStatus;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ name: 'completed_at', type: 'datetime', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'history_json', type: 'json', nullable: true })
  historyJson: Array<Record<string, unknown>> | null;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36 })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('audit_scopes')
export class AuditScopeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'assignment_id', type: 'varchar', length: 36 })
  assignmentId: string;

  @Column({ type: 'text' })
  objectives: string;

  @Column({ name: 'organizational_coverage_json', type: 'json' })
  organizationalCoverageJson: string[];

  @Column({ name: 'records_covered', type: 'text' })
  recordsCovered: string;

  @Column({ name: 'reporting_period_label', type: 'varchar', length: 120, nullable: true })
  reportingPeriodLabel: string | null;

  @Column({ name: 'audit_criteria', type: 'text' })
  auditCriteria: string;

  @Column({ name: 'evaluation_methods', type: 'text' })
  evaluationMethods: string;

  @Column({ name: 'applicable_policies', type: 'text' })
  applicablePolicies: string;

  @Column({ name: 'scope_limitations', type: 'text', nullable: true })
  scopeLimitations: string | null;

  @Column({ name: 'expected_deliverables', type: 'text' })
  expectedDeliverables: string;

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36 })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('performance_evaluations')
export class PerformanceEvaluationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Index()
  @Column({ name: 'assignment_id', type: 'varchar', length: 36, nullable: true })
  assignmentId: string | null;

  @Column({ name: 'evaluation_type', type: 'varchar', length: 30 })
  evaluationType: string;

  @Index()
  @Column({ name: 'target_entity_id', type: 'varchar', length: 36 })
  targetEntityId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'reporting_period_label', type: 'varchar', length: 120, nullable: true })
  reportingPeriodLabel: string | null;

  @Column({ type: 'varchar', length: 30, default: 'SATISFACTORY' })
  rating: string;

  @Column({ name: 'alignment_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  alignmentScore: number | null;

  @Column({ name: 'verified_actual', type: 'varchar', length: 100, nullable: true })
  verifiedActual: string | null;

  @Column({ name: 'reported_actual', type: 'varchar', length: 100, nullable: true })
  reportedActual: string | null;

  @Column({ name: 'calculation_verified', type: 'boolean', default: true })
  calculationVerified: boolean;

  @Column({ name: 'evidence_sufficient', type: 'boolean', default: true })
  evidenceSufficient: boolean;

  @Column({ type: 'text' })
  observations: string;

  @Column({ name: 'gaps_identified', type: 'text', nullable: true })
  gapsIdentified: string | null;

  @Column({ type: 'text' })
  recommendations: string;

  @Column({ name: 'evaluator_id', type: 'varchar', length: 36 })
  evaluatorId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('report_inspections')
export class ReportInspectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'report_id', type: 'varchar', length: 36 })
  reportId: string;

  @Index()
  @Column({ name: 'assignment_id', type: 'varchar', length: 36, nullable: true })
  assignmentId: string | null;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'inspection_outcome', type: 'varchar', length: 40 })
  inspectionOutcome: string;

  @Column({ name: 'completeness_verified', type: 'boolean', default: true })
  completenessVerified: boolean;

  @Column({ name: 'period_verified', type: 'boolean', default: true })
  periodVerified: boolean;

  @Column({ name: 'source_consistency_verified', type: 'boolean', default: true })
  sourceConsistencyVerified: boolean;

  @Column({ type: 'text' })
  observations: string;

  @Column({ name: 'inconsistencies_found', type: 'text', nullable: true })
  inconsistenciesFound: string | null;

  @Column({ name: 'flagged_for_investigation', type: 'boolean', default: false })
  flaggedForInvestigation: boolean;

  @Column({ name: 'inspector_id', type: 'varchar', length: 36 })
  inspectorId: string;

  @Column({ name: 'inspected_at', type: 'datetime' })
  inspectedAt: Date;

  @Column({ name: 'history_json', type: 'json', nullable: true })
  historyJson: Array<Record<string, unknown>> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('evidence_verifications')
export class EvidenceVerificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'document_id', type: 'varchar', length: 36 })
  documentId: string;

  @Column({ name: 'linked_record_type', type: 'varchar', length: 40, nullable: true })
  linkedRecordType: string | null;

  @Column({ name: 'linked_record_id', type: 'varchar', length: 36, nullable: true })
  linkedRecordId: string | null;

  @Column({ type: 'enum', enum: VerificationStatus })
  decision: VerificationStatus;

  @Column({ name: 'auditor_id', type: 'varchar', length: 36 })
  auditorId: string;

  @Column({ type: 'text', nullable: true })
  comments: string | null;

  @Column({ name: 'supporting_observations', type: 'text', nullable: true })
  supportingObservations: string | null;

  @Column({ name: 'verified_at', type: 'datetime' })
  verifiedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('audit_reports')
export class AuditReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ name: 'audit_type', type: 'varchar', length: 50 })
  auditType: string;

  @Index()
  @Column({ name: 'assignment_id', type: 'varchar', length: 36, nullable: true })
  assignmentId: string | null;

  @Column({ name: 'audit_period', type: 'varchar', length: 120 })
  auditPeriod: string;

  @Column({ name: 'audit_objectives', type: 'text' })
  auditObjectives: string;

  @Column({ name: 'audit_scope', type: 'text' })
  auditScope: string;

  @Column({ name: 'covered_org_unit_ids_json', type: 'json' })
  coveredOrgUnitIdsJson: string[];

  @Column({ type: 'text' })
  methodology: string;

  @Column({ name: 'evaluation_criteria', type: 'text' })
  evaluationCriteria: string;

  @Column({ name: 'inspected_records_summary', type: 'text' })
  inspectedRecordsSummary: string;

  @Column({ name: 'executive_summary', type: 'text' })
  executiveSummary: string;

  @Column({ name: 'key_observations', type: 'text' })
  keyObservations: string;

  @Column({ name: 'finding_ids_json', type: 'json', nullable: true })
  findingIdsJson: string[] | null;

  @Column({ name: 'severity_summary_json', type: 'json', nullable: true })
  severitySummaryJson: Record<string, number> | null;

  @Column({ name: 'risk_impact_analysis', type: 'text' })
  riskImpactAnalysis: string;

  @Column({ type: 'text' })
  recommendations: string;

  @Column({ name: 'management_responses_summary', type: 'text', nullable: true })
  managementResponsesSummary: string | null;

  @Column({ name: 'corrective_action_summary', type: 'text', nullable: true })
  correctiveActionSummary: string | null;

  @Column({ type: 'text' })
  conclusion: string;

  @Column({ name: 'supporting_evidence_ids_json', type: 'json', nullable: true })
  supportingEvidenceIdsJson: string[] | null;

  @Column({ type: 'enum', enum: AuditReportStatus, default: AuditReportStatus.DRAFT })
  status: AuditReportStatus;

  @Column({ name: 'version_number', type: 'int', default: 1 })
  versionNumber: number;

  @Column({ name: 'prepared_by_id', type: 'varchar', length: 36 })
  preparedById: string;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'reviewed_by_id', type: 'varchar', length: 36, nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('audit_report_versions')
export class AuditReportVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'audit_report_id', type: 'varchar', length: 36 })
  auditReportId: string;

  @Column({ name: 'version_number', type: 'int' })
  versionNumber: number;

  @Column({ type: 'enum', enum: AuditReportStatus })
  status: AuditReportStatus;

  @Column({ name: 'snapshot_json', type: 'json' })
  snapshotJson: Record<string, unknown>;

  @Column({ name: 'changed_by_id', type: 'varchar', length: 36 })
  changedById: string;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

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

  @Column({ type: 'text', nullable: true })
  purpose: string | null;

  @Column({ type: 'text', nullable: true })
  instructions: string | null;

  @Column({ type: 'varchar', length: 80, default: 'Institutional Feedback' })
  category: string;

  @Column({ name: 'estimated_minutes', type: 'int', nullable: true })
  estimatedMinutes: number | null;

  @Column({ name: 'reporting_period_label', type: 'varchar', length: 80 })
  reportingPeriodLabel: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date' })
  deadline: string;

  @Column({ name: 'is_anonymous', type: 'boolean', default: true })
  isAnonymous: boolean;

  @Column({ name: 'allow_multiple_submissions', type: 'boolean', default: false })
  allowMultipleSubmissions: boolean;

  @Column({ name: 'allow_response_edit', type: 'boolean', default: false })
  allowResponseEdit: boolean;

  @Column({ name: 'allow_save_progress', type: 'boolean', default: true })
  allowSaveProgress: boolean;

  @Column({ name: 'show_results_summary', type: 'boolean', default: false })
  showResultsSummary: boolean;

  @Column({ name: 'target_audience', type: 'varchar', length: 40, default: 'ALL_STUDENTS' })
  targetAudience: string;

  @Column({ name: 'target_org_unit_id', type: 'varchar', length: 36, nullable: true })
  targetOrgUnitId: string | null;

  @Column({ name: 'privacy_notice', type: 'text', nullable: true })
  privacyNotice: string | null;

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

  @Column({ name: 'question_type', type: 'varchar', length: 30 })
  questionType: string;

  @Column({ name: 'options_json', type: 'json', nullable: true })
  optionsJson: string[] | null;

  @Column({ name: 'is_required', type: 'boolean', default: true })
  isRequired: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'scale_min', type: 'int', nullable: true })
  scaleMin: number | null;

  @Column({ name: 'scale_max', type: 'int', nullable: true })
  scaleMax: number | null;

  @Column({ name: 'scale_labels_json', type: 'json', nullable: true })
  scaleLabelsJson: string[] | null;
}

@Entity('survey_responses')
@Index(['surveyId', 'studentId'])
export class SurveyResponseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'survey_id', type: 'varchar', length: 36 })
  surveyId: string;

  @Column({ name: 'student_id', type: 'varchar', length: 36, nullable: true })
  studentId: string | null;

  @Column({ name: 'answers_json', type: 'json' })
  answersJson: Record<string, unknown>;

  @Column({ type: 'varchar', length: 20, default: 'SUBMITTED' })
  status: string;

  @Column({ name: 'is_locked', type: 'boolean', default: false })
  isLocked: boolean;

  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('suggestions')
export class SuggestionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'reference_number', type: 'varchar', length: 40, nullable: true })
  referenceNumber: string | null;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'varchar', length: 80 })
  category: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'relevant_area', type: 'varchar', length: 140, nullable: true })
  relevantArea: string | null;

  @Index()
  @Column({ name: 'assigned_unit_id', type: 'varchar', length: 36, nullable: true })
  assignedUnitId: string | null;

  @Index()
  @Column({ name: 'student_id', type: 'varchar', length: 36, nullable: true })
  studentId: string | null;

  @Column({ name: 'is_anonymous', type: 'boolean', default: false })
  isAnonymous: boolean;

  @Column({ name: 'privacy_preference', type: 'varchar', length: 30, default: 'IDENTIFIED' })
  privacyPreference: string;

  @Column({ name: 'attachment_name', type: 'varchar', length: 220, nullable: true })
  attachmentName: string | null;

  @Column({ name: 'attachment_path', type: 'varchar', length: 255, nullable: true })
  attachmentPath: string | null;

  @Column({ name: 'attachment_mime', type: 'varchar', length: 120, nullable: true })
  attachmentMime: string | null;

  @Column({ name: 'attachment_size', type: 'int', nullable: true })
  attachmentSize: number | null;

  @Column({ type: 'varchar', length: 40, default: 'SUBMITTED' })
  status: string;

  @Column({ name: 'official_response', type: 'text', nullable: true })
  officialResponse: string | null;

  @Column({ name: 'decision_outcome', type: 'varchar', length: 80, nullable: true })
  decisionOutcome: string | null;

  @Column({ name: 'response_explanation', type: 'text', nullable: true })
  responseExplanation: string | null;

  @Column({ name: 'responding_office', type: 'varchar', length: 160, nullable: true })
  respondingOffice: string | null;

  @Column({ name: 'responded_by_id', type: 'varchar', length: 36, nullable: true })
  respondedById: string | null;

  @Column({ name: 'responded_at', type: 'datetime', nullable: true })
  respondedAt: Date | null;

  @Column({ name: 'closed_at', type: 'datetime', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'history_json', type: 'json', nullable: true })
  historyJson: Array<Record<string, unknown>> | null;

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

  @Column({ name: 'attachment_url', type: 'varchar', length: 500, nullable: true })
  attachmentUrl: string | null;

  @Column({ name: 'external_link', type: 'varchar', length: 500, nullable: true })
  externalLink: string | null;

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

  @Index()
  @Column({ name: 'recipient_user_id', type: 'varchar', length: 36, nullable: true })
  recipientUserId: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  category: string | null;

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
