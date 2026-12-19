import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OrgUnitType, PeriodStatus, ReportingPeriodType } from '../../common/enums/domain.enums';

@Entity('organizational_unit_types')
export class OrgUnitTypeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'enum', enum: OrgUnitType })
  code: OrgUnitType;

  @Column({ type: 'varchar', length: 100 })
  label: string;
}

@Entity('organizational_units')
export class OrgUnitEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 180 })
  name: string;

  @Column({ type: 'enum', enum: OrgUnitType })
  type: OrgUnitType;

  @Index()
  @Column({ name: 'parent_id', type: 'varchar', length: 36, nullable: true })
  parentId: string | null;

  @ManyToOne(() => OrgUnitEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_id' })
  parent: OrgUnitEntity | null;

  @Column({ name: 'head_name', type: 'varchar', length: 150, nullable: true })
  headName: string | null;

  @Column({ name: 'staff_count', type: 'int', default: 0 })
  staffCount: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('academic_years')
export class AcademicYearEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 60 })
  label: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'is_current', type: 'boolean', default: false })
  isCurrent: boolean;
}

@Entity('strategic_periods')
export class StrategicPeriodEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ name: 'start_year', type: 'int' })
  startYear: number;

  @Column({ name: 'end_year', type: 'int' })
  endYear: number;

  @Column({ type: 'enum', enum: PeriodStatus, default: PeriodStatus.OPEN })
  status: PeriodStatus;
}

@Entity('reporting_periods')
@Index(['academicYearId', 'periodType', 'name'], { unique: true })
export class ReportingPeriodEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'academic_year_id', type: 'varchar', length: 36 })
  academicYearId: string;

  @Column({ name: 'strategic_period_id', type: 'varchar', length: 36, nullable: true })
  strategicPeriodId: string | null;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ name: 'period_type', type: 'enum', enum: ReportingPeriodType })
  periodType: ReportingPeriodType;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'submission_deadline', type: 'date' })
  submissionDeadline: string;

  @Column({ type: 'enum', enum: PeriodStatus, default: PeriodStatus.OPEN })
  status: PeriodStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
