import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { ReportingPeriodType, StrategicPlanStatus } from '../../common/enums/domain.enums';

@Entity('strategic_plans')
export class StrategicPlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ name: 'period_label', type: 'varchar', length: 40 })
  periodLabel: string;

  @Column({ name: 'start_year', type: 'int' })
  startYear: number;

  @Column({ name: 'end_year', type: 'int' })
  endYear: number;

  @Column({ type: 'enum', enum: StrategicPlanStatus, default: StrategicPlanStatus.DRAFT })
  status: StrategicPlanStatus;

  @Column({ name: 'version_label', type: 'varchar', length: 30, default: 'v1.0' })
  versionLabel: string;

  @Column({ name: 'owner_unit_id', type: 'varchar', length: 36, nullable: true })
  ownerUnitId: string | null;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'text', nullable: true })
  vision: string | null;

  @Column({ type: 'text', nullable: true })
  mission: string | null;

  @Column({ type: 'json', nullable: true })
  goals: string[] | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

  @Column({ name: 'approved_by_id', type: 'varchar', length: 36, nullable: true })
  approvedById: string | null;

  @Column({ name: 'published_at', type: 'datetime', nullable: true })
  publishedAt: Date | null;

  @Column({ name: 'public_document_url', type: 'varchar', length: 500, nullable: true })
  publicDocumentUrl: string | null;

  @Column({ name: 'public_highlights', type: 'text', nullable: true })
  publicHighlights: string | null;

  @VersionColumn()
  rowVersion: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('strategic_plan_versions')
export class StrategicPlanVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'strategic_plan_id', type: 'varchar', length: 36 })
  strategicPlanId: string;

  @Column({ name: 'version_label', type: 'varchar', length: 30 })
  versionLabel: string;

  @Column({ type: 'enum', enum: StrategicPlanStatus })
  status: StrategicPlanStatus;

  @Column({ name: 'changed_by_id', type: 'varchar', length: 36 })
  changedById: string;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ name: 'snapshot_json', type: 'json', nullable: true })
  snapshotJson: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('strategic_pillars')
export class StrategicPillarEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'strategic_plan_id', type: 'varchar', length: 36 })
  strategicPlanId: string;

  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'weight_percent', type: 'decimal', precision: 5, scale: 2, default: 25 })
  weightPercent: number;

  @Column({ name: 'lead_unit_id', type: 'varchar', length: 36, nullable: true })
  leadUnitId: string | null;
}

@Entity('strategic_objectives')
export class StrategicObjectiveEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'strategic_plan_id', type: 'varchar', length: 36 })
  strategicPlanId: string;

  @Index()
  @Column({ name: 'pillar_id', type: 'varchar', length: 36 })
  pillarId: string;

  @Column({ type: 'varchar', length: 30 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'expected_outcome', type: 'text' })
  expectedOutcome: string;

  @Index()
  @Column({ name: 'assigned_unit_id', type: 'varchar', length: 36 })
  assignedUnitId: string;

  @Column({ name: 'target_percent', type: 'decimal', precision: 5, scale: 2, default: 85 })
  targetPercent: number;

  @Column({ name: 'baseline_percent', type: 'decimal', precision: 5, scale: 2, nullable: true })
  baselinePercent: number | null;

  @Column({ type: 'date', nullable: true })
  deadline: string | null;

  @Column({ name: 'achievement_percent', type: 'decimal', precision: 5, scale: 2, nullable: true })
  achievementPercent: number | null;

  @Column({ name: 'progress_status', type: 'varchar', length: 30, nullable: true })
  progressStatus: string | null;

  @Column({ name: 'management_comment', type: 'text', nullable: true })
  managementComment: string | null;

  @Column({ name: 'progress_updated_by_id', type: 'varchar', length: 36, nullable: true })
  progressUpdatedById: string | null;

  @Column({ name: 'progress_updated_at', type: 'datetime', nullable: true })
  progressUpdatedAt: Date | null;

  @Column({ name: 'is_public_visible', type: 'boolean', default: true })
  isPublicVisible: boolean;

  @Column({ name: 'public_highlight', type: 'text', nullable: true })
  publicHighlight: string | null;
}

@Entity('strategic_priorities')
export class StrategicPriorityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'strategic_plan_id', type: 'varchar', length: 36 })
  strategicPlanId: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'contribution_summary', type: 'text', nullable: true })
  contributionSummary: string | null;

  @Column({ name: 'is_public_visible', type: 'boolean', default: true })
  isPublicVisible: boolean;
}

@Entity('expected_outcomes')
export class ExpectedOutcomeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'objective_id', type: 'varchar', length: 36 })
  objectiveId: string;

  @Column({ type: 'text' })
  statement: string;
}

@Entity('action_plans')
export class ActionPlanEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'objective_id', type: 'varchar', length: 36 })
  objectiveId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'contribution_summary', type: 'text', nullable: true })
  contributionSummary: string | null;

  @Column({ name: 'is_public_visible', type: 'boolean', default: true })
  isPublicVisible: boolean;

  @Column({ name: 'period_type', type: 'enum', enum: ReportingPeriodType })
  periodType: ReportingPeriodType;

  @Column({ name: 'reporting_period_id', type: 'varchar', length: 36, nullable: true })
  reportingPeriodId: string | null;

  @Column({ name: 'planned_start', type: 'date' })
  plannedStart: string;

  @Column({ name: 'planned_end', type: 'date' })
  plannedEnd: string;

  @Column({ name: 'budget_allocated_etb', type: 'decimal', precision: 14, scale: 2, default: 0 })
  budgetAllocatedEtb: number;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ type: 'varchar', length: 30, default: 'ACTIVE' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('action_plan_activities')
export class ActionPlanActivityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'action_plan_id', type: 'varchar', length: 36 })
  actionPlanId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'responsible_user_id', type: 'varchar', length: 36, nullable: true })
  responsibleUserId: string | null;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'varchar', length: 220 })
  milestone: string;

  @Column({ type: 'varchar', length: 220 })
  deliverable: string;

  @Column({ name: 'target_value', type: 'varchar', length: 80 })
  targetValue: string;

  @Column({ name: 'actual_value', type: 'varchar', length: 80, default: '0' })
  actualValue: string;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'varchar', length: 30, default: 'IN_PROGRESS' })
  status: string;

  @Column({ name: 'completion_notes', type: 'text', nullable: true })
  completionNotes: string | null;

  @Column({ name: 'completed_at', type: 'datetime', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  challenges: string | null;

  @Column({ name: 'corrective_actions', type: 'text', nullable: true })
  correctiveActions: string | null;

  @Column({ name: 'progress_percent', type: 'decimal', precision: 5, scale: 2, default: 0 })
  progressPercent: number;

  @Column({ name: 'evidence_json', type: 'json', nullable: true })
  evidenceJson: string[] | null;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'manager_comment', type: 'text', nullable: true })
  managerComment: string | null;

  @Column({ name: 'feedback_type', type: 'varchar', length: 30, nullable: true })
  feedbackType: string | null;

  @Column({ name: 'feedback_at', type: 'datetime', nullable: true })
  feedbackAt: Date | null;

  @Column({ name: 'feedback_by_id', type: 'varchar', length: 36, nullable: true })
  feedbackById: string | null;
}
