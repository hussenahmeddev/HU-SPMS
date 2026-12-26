import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('student_profiles')
export class StudentProfileEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId: string;

  @Column({ type: 'varchar', length: 180, nullable: true })
  program: string | null;

  @Column({ name: 'degree_level', type: 'varchar', length: 60, nullable: true })
  degreeLevel: string | null;

  @Column({ name: 'study_mode', type: 'varchar', length: 40, nullable: true })
  studyMode: string | null;

  @Column({ name: 'year_of_study', type: 'int', nullable: true })
  yearOfStudy: number | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  semester: string | null;

  @Column({ name: 'admission_year', type: 'varchar', length: 20, nullable: true })
  admissionYear: string | null;

  @Column({ name: 'academic_standing', type: 'varchar', length: 60, nullable: true })
  academicStanding: string | null;

  @Column({ name: 'advisor_name', type: 'varchar', length: 140, nullable: true })
  advisorName: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  campus: string | null;

  @Column({ name: 'college_id', type: 'varchar', length: 36, nullable: true })
  collegeId: string | null;

  @Column({ name: 'department_id', type: 'varchar', length: 36, nullable: true })
  departmentId: string | null;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  @Column({ name: 'emergency_contact', type: 'varchar', length: 120, nullable: true })
  emergencyContact: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

/**
 * Tracks whether a student has participated in a survey without linking
 * to anonymous survey_responses rows.
 */
@Entity('survey_participations')
@Index(['surveyId', 'studentId'], { unique: true })
export class SurveyParticipationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'survey_id', type: 'varchar', length: 36 })
  surveyId: string;

  @Index()
  @Column({ name: 'student_id', type: 'varchar', length: 36 })
  studentId: string;

  @Column({ type: 'varchar', length: 20, default: 'SUBMITTED' })
  status: string;

  @Column({ name: 'is_anonymous_submission', type: 'boolean', default: true })
  isAnonymousSubmission: boolean;

  @Column({ name: 'submission_count', type: 'int', default: 1 })
  submissionCount: number;

  @CreateDateColumn({ name: 'participated_at' })
  participatedAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('engagement_activities')
export class EngagementActivityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Index()
  @Column({ name: 'activity_type', type: 'varchar', length: 30 })
  activityType: string;

  @Column({ type: 'varchar', length: 220 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  purpose: string | null;

  @Column({ name: 'event_date', type: 'date' })
  eventDate: string;

  @Column({ name: 'start_time', type: 'varchar', length: 20 })
  startTime: string;

  @Column({ name: 'end_time', type: 'varchar', length: 20, nullable: true })
  endTime: string | null;

  @Column({ type: 'varchar', length: 220, nullable: true })
  venue: string | null;

  @Column({ name: 'online_link', type: 'varchar', length: 500, nullable: true })
  onlineLink: string | null;

  @Column({ name: 'participation_mode', type: 'varchar', length: 20, default: 'IN_PERSON' })
  participationMode: string;

  @Index()
  @Column({ name: 'organizer_unit_id', type: 'varchar', length: 36, nullable: true })
  organizerUnitId: string | null;

  @Column({ name: 'organizer_name', type: 'varchar', length: 160 })
  organizerName: string;

  @Column({ type: 'text', nullable: true })
  requirements: string | null;

  @Column({ type: 'text', nullable: true })
  instructions: string | null;

  @Column({ name: 'registration_required', type: 'boolean', default: true })
  registrationRequired: boolean;

  @Column({ name: 'registration_enabled', type: 'boolean', default: true })
  registrationEnabled: boolean;

  @Column({ name: 'max_capacity', type: 'int', nullable: true })
  maxCapacity: number | null;

  @Column({ name: 'registration_deadline', type: 'date', nullable: true })
  registrationDeadline: string | null;

  @Column({ name: 'target_audience', type: 'varchar', length: 40, default: 'ALL_STUDENTS' })
  targetAudience: string;

  @Column({ name: 'target_org_unit_id', type: 'varchar', length: 36, nullable: true })
  targetOrgUnitId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 30, default: 'PUBLISHED' })
  status: string;

  @Column({ name: 'outcome_summary', type: 'text', nullable: true })
  outcomeSummary: string | null;

  @Column({ name: 'change_note', type: 'text', nullable: true })
  changeNote: string | null;

  @Column({ name: 'created_by_id', type: 'varchar', length: 36 })
  createdById: string;

  @Column({ name: 'published_by_id', type: 'varchar', length: 36, nullable: true })
  publishedById: string | null;

  @Column({ name: 'published_at', type: 'datetime', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('engagement_registrations')
@Index(['activityId', 'studentId'], { unique: true })
export class EngagementRegistrationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'activity_id', type: 'varchar', length: 36 })
  activityId: string;

  @Index()
  @Column({ name: 'student_id', type: 'varchar', length: 36 })
  studentId: string;

  @Column({ type: 'varchar', length: 20, default: 'REGISTERED' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'reminder_enabled', type: 'boolean', default: true })
  reminderEnabled: boolean;

  @CreateDateColumn({ name: 'registered_at' })
  registeredAt: Date;

  @Column({ name: 'cancelled_at', type: 'datetime', nullable: true })
  cancelledAt: Date | null;
}

@Entity('announcement_reads')
@Index(['announcementId', 'userId'], { unique: true })
export class AnnouncementReadEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'announcement_id', type: 'varchar', length: 36 })
  announcementId: string;

  @Index()
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId: string;

  @CreateDateColumn({ name: 'read_at' })
  readAt: Date;
}
