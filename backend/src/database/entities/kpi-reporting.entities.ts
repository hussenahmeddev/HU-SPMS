import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import {
  KpiDirection,
  KpiMeasurementType,
  ReportStatus,
  ReportingPeriodType,
} from '../../common/enums/domain.enums';

@Entity('kpi_categories')
export class KpiCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}

@Entity('kpis')
export class KpiEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @Column({ name: 'category_id', type: 'varchar', length: 36, nullable: true })
  categoryId: string | null;

  @Index()
  @Column({ name: 'objective_id', type: 'varchar', length: 36 })
  objectiveId: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Column({ name: 'measurement_unit', type: 'varchar', length: 40 })
  measurementUnit: string;

  @Column({ name: 'measurement_type', type: 'enum', enum: KpiMeasurementType })
  measurementType: KpiMeasurementType;

  @Column({ type: 'enum', enum: KpiDirection, default: KpiDirection.HIGHER_IS_BETTER })
  direction: KpiDirection;

  @Column({ name: 'baseline_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  baselineValue: number;

  @Column({ name: 'annual_target', type: 'decimal', precision: 14, scale: 2 })
  annualTarget: number;

  @Column({ name: 'q1_target', type: 'decimal', precision: 14, scale: 2, default: 0 })
  q1Target: number;

  @Column({ name: 'q2_target', type: 'decimal', precision: 14, scale: 2, default: 0 })
  q2Target: number;

  @Column({ name: 'q3_target', type: 'decimal', precision: 14, scale: 2, default: 0 })
  q3Target: number;

  @Column({ name: 'q4_target', type: 'decimal', precision: 14, scale: 2, default: 0 })
  q4Target: number;

  @Column({ name: 'current_actual', type: 'decimal', precision: 14, scale: 2, default: 0 })
  currentActual: number;

  @Column({ name: 'achievement_percent', type: 'decimal', precision: 6, scale: 2, default: 0 })
  achievementPercent: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_public_visible', type: 'boolean', default: true })
  isPublicVisible: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('kpi_measurements')
export class KpiMeasurementEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'kpi_id', type: 'varchar', length: 36 })
  kpiId: string;

  @Column({ name: 'reporting_period_id', type: 'varchar', length: 36, nullable: true })
  reportingPeriodId: string | null;

  @Column({ name: 'period_label', type: 'varchar', length: 80 })
  periodLabel: string;

  @Column({ name: 'recorded_value', type: 'decimal', precision: 14, scale: 2 })
  recordedValue: number;

  @Column({ name: 'target_value', type: 'decimal', precision: 14, scale: 2 })
  targetValue: number;

  @Column({ name: 'achievement_percent', type: 'decimal', precision: 6, scale: 2 })
  achievementPercent: number;

  @Column({ name: 'recorded_by_id', type: 'varchar', length: 36 })
  recordedById: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'verification_status', type: 'varchar', length: 20, default: 'PENDING' })
  verificationStatus: string;

  @Column({ name: 'verified_by_id', type: 'varchar', length: 36, nullable: true })
  verifiedById: string | null;

  @Column({ name: 'verified_at', type: 'datetime', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'review_comment', type: 'text', nullable: true })
  reviewComment: string | null;

  @Column({ name: 'evidence_id', type: 'varchar', length: 36, nullable: true })
  evidenceId: string | null;

  /** Set when this measurement is a correction/revision of an earlier returned measurement for the same period. */
  @Column({ name: 'supersedes_id', type: 'varchar', length: 36, nullable: true })
  supersedesId: string | null;

  @CreateDateColumn({ name: 'recorded_at' })
  recordedAt: Date;
}

@Entity('performance_reports')
export class PerformanceReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ name: 'report_type', type: 'enum', enum: ReportingPeriodType })
  reportType: ReportingPeriodType;

  @Column({ name: 'reporting_period_id', type: 'varchar', length: 36, nullable: true })
  reportingPeriodId: string | null;

  @Column({ name: 'reporting_period_label', type: 'varchar', length: 120 })
  reportingPeriodLabel: string;

  @Index()
  @Column({ name: 'org_unit_id', type: 'varchar', length: 36 })
  orgUnitId: string;

  @Index()
  @Column({ name: 'objective_id', type: 'varchar', length: 36, nullable: true })
  objectiveId: string | null;

  @Index()
  @Column({ name: 'kpi_id', type: 'varchar', length: 36, nullable: true })
  kpiId: string | null;

  @Index()
  @Column({ name: 'project_id', type: 'varchar', length: 36, nullable: true })
  projectId: string | null;

  @Column({ name: 'donor_report_category', type: 'varchar', length: 30, nullable: true })
  donorReportCategory: string | null;

  @Column({ name: 'financial_summary_json', type: 'json', nullable: true })
  financialSummaryJson: Record<string, unknown> | null;

  @Column({ name: 'physical_summary_json', type: 'json', nullable: true })
  physicalSummaryJson: Record<string, unknown> | null;

  @Column({ name: 'risk_assessment', type: 'text', nullable: true })
  riskAssessment: string | null;

  @Column({ name: 'lessons_learned', type: 'text', nullable: true })
  lessonsLearned: string | null;

  @Column({ type: 'text', nullable: true })
  recommendations: string | null;

  @Column({ name: 'expected_remaining_outputs', type: 'text', nullable: true })
  expectedRemainingOutputs: string | null;

  @Column({ name: 'milestone_progress', type: 'text', nullable: true })
  milestoneProgress: string | null;

  @Column({ name: 'deliverable_status', type: 'text', nullable: true })
  deliverableStatus: string | null;

  @Column({ name: 'donor_template_ref', type: 'varchar', length: 160, nullable: true })
  donorTemplateRef: string | null;

  @Column({ name: 'planned_target', type: 'decimal', precision: 14, scale: 2 })
  plannedTarget: number;

  @Column({ name: 'actual_achievement', type: 'decimal', precision: 14, scale: 2 })
  actualAchievement: number;

  @Column({ name: 'achievement_percent', type: 'decimal', precision: 6, scale: 2 })
  achievementPercent: number;

  @Column({ name: 'activities_completed', type: 'text' })
  activitiesCompleted: string;

  @Column({ type: 'text' })
  challenges: string;

  @Column({ name: 'gap_reasons', type: 'text' })
  gapReasons: string;

  @Column({ name: 'corrective_measures', type: 'text' })
  correctiveMeasures: string;

  @Column({ name: 'narrative_summary', type: 'text' })
  narrativeSummary: string;

  @Index()
  @Column({ type: 'enum', enum: ReportStatus, default: ReportStatus.DRAFT })
  status: ReportStatus;

  @Column({ name: 'prepared_by_id', type: 'varchar', length: 36 })
  preparedById: string;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'reviewed_by_id', type: 'varchar', length: 36, nullable: true })
  reviewedById: string | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reviewer_comment', type: 'text', nullable: true })
  reviewerComment: string | null;

  @Column({ name: 'version_number', type: 'int', default: 1 })
  versionNumber: number;

  @Column({ name: 'consolidated_from', type: 'json', nullable: true })
  consolidatedFrom: string[] | null;

  @Column({ name: 'reporting_officer', type: 'varchar', length: 160, nullable: true })
  reportingOfficer: string | null;

  @Column({ name: 'reporting_date', type: 'date', nullable: true })
  reportingDate: string | null;

  @Column({ name: 'baseline_value', type: 'decimal', precision: 14, scale: 2, nullable: true })
  baselineValue: number | null;

  @Column({ name: 'previous_achievement', type: 'decimal', precision: 6, scale: 2, nullable: true })
  previousAchievement: number | null;

  @Column({ name: 'performance_status', type: 'varchar', length: 30, nullable: true })
  performanceStatus: string | null;

  @Column({ name: 'implementation_progress', type: 'decimal', precision: 5, scale: 2, nullable: true })
  implementationProgress: number | null;

  @Column({ name: 'evidence_refs', type: 'json', nullable: true })
  evidenceRefs: string[] | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @VersionColumn()
  lockVersion: number;

  @Column({ name: 'is_archived', type: 'boolean', default: false })
  isArchived: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('report_versions')
export class ReportVersionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'report_id', type: 'varchar', length: 36 })
  reportId: string;

  @Column({ name: 'version_number', type: 'int' })
  versionNumber: number;

  @Column({ type: 'enum', enum: ReportStatus })
  status: ReportStatus;

  @Column({ name: 'snapshot_json', type: 'json' })
  snapshotJson: Record<string, unknown>;

  @Column({ name: 'changed_by_id', type: 'varchar', length: 36 })
  changedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('report_reviews')
export class ReportReviewEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'report_id', type: 'varchar', length: 36 })
  reportId: string;

  @Column({ name: 'reviewer_id', type: 'varchar', length: 36 })
  reviewerId: string;

  @Column({ name: 'decision', type: 'enum', enum: ReportStatus })
  decision: ReportStatus;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @CreateDateColumn({ name: 'reviewed_at' })
  reviewedAt: Date;
}
