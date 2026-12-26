import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds Actor 8 (Student) schema, privacy-preserving anonymous survey architecture,
 * suggestion workflow fields, consultations/community activities/events,
 * student academic profiles, announcement read receipts, targeted notifications,
 * and Student & engagement permissions.
 */
const ROLE_PERMS: Array<{ role: string; resource: string; action: string; description: string }> = [
  { role: 'STUDENT', resource: 'pillars', action: 'view', description: 'View published strategic pillars' },
  { role: 'STUDENT', resource: 'notifications', action: 'update', description: 'Mark own notifications read and update preferences' },
  { role: 'STUDENT', resource: 'consultations', action: 'view', description: 'View published university consultations and events' },
  { role: 'STUDENT', resource: 'consultations', action: 'register', description: 'Register or cancel registration for eligible consultations and events' },
  { role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE', resource: 'consultations', action: 'view', description: 'View consultations, activities and events' },
  { role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE', resource: 'consultations', action: 'create', description: 'Create consultations, community activities and events' },
  { role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE', resource: 'consultations', action: 'update', description: 'Publish, update or cancel consultations and events' },
  { role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT', resource: 'consultations', action: 'view', description: 'View consultations and community activities' },
  { role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT', resource: 'consultations', action: 'create', description: 'Create institutional consultations' },
  { role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT', resource: 'consultations', action: 'update', description: 'Publish or update consultations' },
  { role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT', resource: 'suggestions', action: 'view', description: 'View student suggestions' },
  { role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT', resource: 'suggestions', action: 'review', description: 'Review and respond to student suggestions' },
  { role: 'COLLEGE_DEAN_DIRECTORATE_HEAD', resource: 'suggestions', action: 'view', description: 'View suggestions forwarded to the college or directorate' },
  { role: 'COLLEGE_DEAN_DIRECTORATE_HEAD', resource: 'suggestions', action: 'review', description: 'Respond to suggestions forwarded to the college or directorate' },
  { role: 'COLLEGE_DEAN_DIRECTORATE_HEAD', resource: 'consultations', action: 'view', description: 'View college/directorate consultations' },
  { role: 'COLLEGE_DEAN_DIRECTORATE_HEAD', resource: 'consultations', action: 'create', description: 'Create college/directorate consultations' },
  { role: 'COLLEGE_DEAN_DIRECTORATE_HEAD', resource: 'consultations', action: 'update', description: 'Publish or update college/directorate consultations' },
  { role: 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON', resource: 'suggestions', action: 'view', description: 'View suggestions forwarded to the department' },
  { role: 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON', resource: 'suggestions', action: 'review', description: 'Respond to suggestions forwarded to the department' },
];

export class StudentWorkspaceFields1768400000000 implements MigrationInterface {
  name = 'StudentWorkspaceFields1768400000000';

  private async addColumnIfMissing(
    queryRunner: QueryRunner,
    table: string,
    column: string,
    definition: string,
  ): Promise<void> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    )) as Array<{ cnt: number | string }>;
    if (Number(rows[0]?.cnt || 0) === 0) {
      await queryRunner.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
  }

  private async addIndexIfMissing(
    queryRunner: QueryRunner,
    table: string,
    indexName: string,
    columnsSql: string,
    unique = false,
  ): Promise<void> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [table, indexName],
    )) as Array<{ cnt: number | string }>;
    if (Number(rows[0]?.cnt || 0) === 0) {
      const kind = unique ? 'CREATE UNIQUE INDEX' : 'CREATE INDEX';
      await queryRunner.query(`${kind} \`${indexName}\` ON \`${table}\` (${columnsSql})`);
    }
  }

  private async dropIndexIfExists(
    queryRunner: QueryRunner,
    table: string,
    indexName: string,
  ): Promise<void> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [table, indexName],
    )) as Array<{ cnt: number | string }>;
    if (Number(rows[0]?.cnt || 0) > 0) {
      await queryRunner.query(`DROP INDEX \`${indexName}\` ON \`${table}\``);
    }
  }

  private async dropFkIfExists(
    queryRunner: QueryRunner,
    table: string,
    fkName: string,
  ): Promise<void> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [table, fkName],
    )) as Array<{ cnt: number | string }>;
    if (Number(rows[0]?.cnt || 0) > 0) {
      await queryRunner.query(`ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${fkName}\``);
    }
  }

  private async addFkIfMissing(
    queryRunner: QueryRunner,
    table: string,
    fkName: string,
    clauseSql: string,
  ): Promise<void> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [table, fkName],
    )) as Array<{ cnt: number | string }>;
    if (Number(rows[0]?.cnt || 0) === 0) {
      await queryRunner.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${fkName}\` ${clauseSql}`);
    }
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Strategic planning public visibility fields
    await this.addColumnIfMissing(queryRunner, 'strategic_plans', 'public_document_url', 'varchar(500) NULL');
    await this.addColumnIfMissing(queryRunner, 'strategic_plans', 'public_highlights', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'strategic_objectives', 'is_public_visible', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'strategic_objectives', 'public_highlight', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'strategic_priorities', 'contribution_summary', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'strategic_priorities', 'is_public_visible', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'kpis', 'is_public_visible', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'donor_projects', 'is_public_visible', 'boolean NOT NULL DEFAULT false');

    // 2. Surveys & privacy-preserving anonymous responses
    await this.addColumnIfMissing(queryRunner, 'surveys', 'purpose', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'instructions', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'category', `varchar(80) NOT NULL DEFAULT 'Institutional Feedback'`);
    await this.addColumnIfMissing(queryRunner, 'surveys', 'estimated_minutes', 'int NULL');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'start_date', 'date NULL');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'is_anonymous', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'allow_multiple_submissions', 'boolean NOT NULL DEFAULT false');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'allow_response_edit', 'boolean NOT NULL DEFAULT false');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'allow_save_progress', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'show_results_summary', 'boolean NOT NULL DEFAULT false');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'target_audience', `varchar(40) NOT NULL DEFAULT 'ALL_STUDENTS'`);
    await this.addColumnIfMissing(queryRunner, 'surveys', 'target_org_unit_id', 'varchar(36) NULL');
    await this.addColumnIfMissing(queryRunner, 'surveys', 'privacy_notice', 'text NULL');

    await queryRunner.query(`ALTER TABLE survey_questions MODIFY COLUMN question_type varchar(30) NOT NULL`);
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'options_json', 'json NULL');
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'is_required', 'boolean NOT NULL DEFAULT true');
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'sort_order', 'int NOT NULL DEFAULT 0');
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'scale_min', 'int NULL');
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'scale_max', 'int NULL');
    await this.addColumnIfMissing(queryRunner, 'survey_questions', 'scale_labels_json', 'json NULL');

    // Make survey_responses.student_id nullable so anonymous survey answers never store student identity
    await this.dropFkIfExists(queryRunner, 'survey_responses', 'fk_sr_survey');
    await this.dropIndexIfExists(queryRunner, 'survey_responses', 'uq_sr_survey_student');
    await queryRunner.query(`ALTER TABLE survey_responses MODIFY COLUMN student_id varchar(36) NULL`);
    await this.addColumnIfMissing(queryRunner, 'survey_responses', 'status', `varchar(20) NOT NULL DEFAULT 'SUBMITTED'`);
    await this.addColumnIfMissing(queryRunner, 'survey_responses', 'is_locked', 'boolean NOT NULL DEFAULT false');
    await this.addColumnIfMissing(
      queryRunner,
      'survey_responses',
      'updated_at',
      'datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    );
    await this.addIndexIfMissing(queryRunner, 'survey_responses', 'idx_sr_survey_student', 'survey_id, student_id');
    await this.addFkIfMissing(
      queryRunner,
      'survey_responses',
      'fk_sr_survey',
      'FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE',
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS survey_participations (
        id varchar(36) PRIMARY KEY,
        survey_id varchar(36) NOT NULL,
        student_id varchar(36) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'SUBMITTED',
        is_anonymous_submission boolean NOT NULL DEFAULT true,
        submission_count int NOT NULL DEFAULT 1,
        participated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_sp_survey_student (survey_id, student_id),
        INDEX idx_sp_survey (survey_id),
        INDEX idx_sp_student (student_id),
        CONSTRAINT fk_sp_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 3. Suggestions workflow, privacy, attachments & office routing
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'reference_number', 'varchar(40) NULL');
    await this.addIndexIfMissing(queryRunner, 'suggestions', 'uq_sug_reference_number', 'reference_number', true);
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'relevant_area', 'varchar(140) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'assigned_unit_id', 'varchar(36) NULL');
    await queryRunner.query(`ALTER TABLE suggestions MODIFY COLUMN student_id varchar(36) NULL`);
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'is_anonymous', 'boolean NOT NULL DEFAULT false');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'privacy_preference', `varchar(30) NOT NULL DEFAULT 'IDENTIFIED'`);
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'attachment_name', 'varchar(220) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'attachment_path', 'varchar(255) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'attachment_mime', 'varchar(120) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'attachment_size', 'int NULL');
    await queryRunner.query(`ALTER TABLE suggestions MODIFY COLUMN status varchar(40) NOT NULL DEFAULT 'SUBMITTED'`);
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'decision_outcome', 'varchar(80) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'response_explanation', 'text NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'responding_office', 'varchar(160) NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'responded_at', 'datetime NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'closed_at', 'datetime NULL');
    await this.addColumnIfMissing(queryRunner, 'suggestions', 'history_json', 'json NULL');
    await this.addIndexIfMissing(queryRunner, 'suggestions', 'idx_sug_assigned_unit', 'assigned_unit_id');

    // 4. Announcements attachments & per-user read status
    await this.addColumnIfMissing(queryRunner, 'announcements', 'attachment_url', 'varchar(500) NULL');
    await this.addColumnIfMissing(queryRunner, 'announcements', 'external_link', 'varchar(500) NULL');
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS announcement_reads (
        id varchar(36) PRIMARY KEY,
        announcement_id varchar(36) NOT NULL,
        user_id varchar(36) NOT NULL,
        read_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_ar_ann_user (announcement_id, user_id),
        INDEX idx_ar_ann (announcement_id),
        INDEX idx_ar_user (user_id),
        CONSTRAINT fk_ar_ann FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 5. Targeted notifications
    await this.addColumnIfMissing(queryRunner, 'notifications', 'recipient_user_id', 'varchar(36) NULL');
    await this.addColumnIfMissing(queryRunner, 'notifications', 'category', 'varchar(60) NULL');
    await this.addIndexIfMissing(queryRunner, 'notifications', 'idx_notif_recipient', 'recipient_user_id');

    // 6. Student academic profiles (institutional metadata linked to users)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS student_profiles (
        id varchar(36) PRIMARY KEY,
        user_id varchar(36) NOT NULL UNIQUE,
        program varchar(180) NULL,
        degree_level varchar(60) NULL,
        study_mode varchar(40) NULL,
        year_of_study int NULL,
        semester varchar(40) NULL,
        admission_year varchar(20) NULL,
        academic_standing varchar(60) NULL,
        advisor_name varchar(140) NULL,
        campus varchar(120) NULL,
        college_id varchar(36) NULL,
        department_id varchar(36) NULL,
        bio text NULL,
        emergency_contact varchar(120) NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_stu_prof_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 7. Consultations, Community Activities & Upcoming Events
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS engagement_activities (
        id varchar(36) PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        activity_type varchar(30) NOT NULL,
        title varchar(220) NOT NULL,
        description text NOT NULL,
        purpose text NULL,
        event_date date NOT NULL,
        start_time varchar(20) NOT NULL,
        end_time varchar(20) NULL,
        venue varchar(220) NULL,
        online_link varchar(500) NULL,
        participation_mode varchar(20) NOT NULL DEFAULT 'IN_PERSON',
        organizer_unit_id varchar(36) NULL,
        organizer_name varchar(160) NOT NULL,
        requirements text NULL,
        instructions text NULL,
        registration_required boolean NOT NULL DEFAULT true,
        registration_enabled boolean NOT NULL DEFAULT true,
        max_capacity int NULL,
        registration_deadline date NULL,
        target_audience varchar(40) NOT NULL DEFAULT 'ALL_STUDENTS',
        target_org_unit_id varchar(36) NULL,
        status varchar(30) NOT NULL DEFAULT 'PUBLISHED',
        outcome_summary text NULL,
        change_note text NULL,
        created_by_id varchar(36) NOT NULL,
        published_by_id varchar(36) NULL,
        published_at datetime NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ea_type (activity_type),
        INDEX idx_ea_status (status),
        INDEX idx_ea_unit (organizer_unit_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS engagement_registrations (
        id varchar(36) PRIMARY KEY,
        activity_id varchar(36) NOT NULL,
        student_id varchar(36) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'REGISTERED',
        notes text NULL,
        reminder_enabled boolean NOT NULL DEFAULT true,
        registered_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        cancelled_at datetime NULL,
        UNIQUE KEY uq_er_act_student (activity_id, student_id),
        INDEX idx_er_act (activity_id),
        INDEX idx_er_student (student_id),
        CONSTRAINT fk_er_act FOREIGN KEY (activity_id) REFERENCES engagement_activities(id) ON DELETE CASCADE,
        CONSTRAINT fk_er_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 8. Policy setting for anonymous suggestion policy
    await queryRunner.query(
      `INSERT IGNORE INTO system_settings (id, setting_key, setting_value) VALUES (UUID(), 'allowAnonymousSuggestions', 'true')`,
    );

    // 9. Permissions
    for (const perm of ROLE_PERMS) {
      await queryRunner.query(
        `INSERT IGNORE INTO permissions (id, name, resource, action, description)
         VALUES (UUID(), ?, ?, ?, ?)`,
        [`${perm.resource}.${perm.action}`, perm.resource, perm.action, perm.description],
      );
      await queryRunner.query(
        `INSERT IGNORE INTO role_permissions (id, role_id, permission_id)
         SELECT UUID(), r.id, p.id
         FROM roles r
         JOIN permissions p ON p.resource = ? AND p.action = ?
         WHERE r.name = ?`,
        [perm.resource, perm.action, perm.role],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const perm of ROLE_PERMS) {
      await queryRunner.query(
        `DELETE rp FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE r.name = ? AND p.resource = ? AND p.action = ?`,
        [perm.role, perm.resource, perm.action],
      );
    }
    await queryRunner.query(`DROP TABLE IF EXISTS engagement_registrations`);
    await queryRunner.query(`DROP TABLE IF EXISTS engagement_activities`);
    await queryRunner.query(`DROP TABLE IF EXISTS student_profiles`);
    await queryRunner.query(`DROP INDEX idx_notif_recipient ON notifications`);
    await queryRunner.query(`ALTER TABLE notifications DROP COLUMN category`);
    await queryRunner.query(`ALTER TABLE notifications DROP COLUMN recipient_user_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS announcement_reads`);
    await queryRunner.query(`ALTER TABLE announcements DROP COLUMN external_link`);
    await queryRunner.query(`ALTER TABLE announcements DROP COLUMN attachment_url`);
    await queryRunner.query(`DROP INDEX idx_sug_assigned_unit ON suggestions`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN history_json`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN closed_at`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN responded_at`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN responding_office`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN response_explanation`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN decision_outcome`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN attachment_size`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN attachment_mime`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN attachment_path`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN attachment_name`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN privacy_preference`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN is_anonymous`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN assigned_unit_id`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN relevant_area`);
    await queryRunner.query(`ALTER TABLE suggestions DROP COLUMN reference_number`);
    await queryRunner.query(`DROP TABLE IF EXISTS survey_participations`);
    await queryRunner.query(`ALTER TABLE survey_responses DROP COLUMN updated_at`);
    await queryRunner.query(`ALTER TABLE survey_responses DROP COLUMN is_locked`);
    await queryRunner.query(`ALTER TABLE survey_responses DROP COLUMN status`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN scale_labels_json`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN scale_max`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN scale_min`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN sort_order`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN is_required`);
    await queryRunner.query(`ALTER TABLE survey_questions DROP COLUMN options_json`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN privacy_notice`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN target_org_unit_id`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN target_audience`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN show_results_summary`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN allow_save_progress`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN allow_response_edit`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN allow_multiple_submissions`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN is_anonymous`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN start_date`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN estimated_minutes`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN category`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN instructions`);
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN purpose`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN is_public_visible`);
    await queryRunner.query(`ALTER TABLE kpis DROP COLUMN is_public_visible`);
    await queryRunner.query(`ALTER TABLE strategic_priorities DROP COLUMN is_public_visible`);
    await queryRunner.query(`ALTER TABLE strategic_priorities DROP COLUMN contribution_summary`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN public_highlight`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN is_public_visible`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN public_highlights`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN public_document_url`);
  }
}
