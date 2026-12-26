import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds Actor 7 (Internal Auditor / Evaluator) schema, governance extensions,
 * and role permissions across audit planning, performance evaluations,
 * report inspections, evidence verification history, findings, corrective
 * actions, audit trail modification diffs, and formal audit reports.
 */
const ROLE_PERMS: Array<{ role: string; resource: string; action: string; description: string }> = [
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_planning',
    action: 'view',
    description: 'View authorized audit schedules, assignments and scopes',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_planning',
    action: 'create',
    description: 'Create audit schedules, assignments and scope definitions',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_planning',
    action: 'update',
    description: 'Update audit assignment progress and scope details',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_planning',
    action: 'approve',
    description: 'Approve audit scope when serving as authorized independent reviewer',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_findings',
    action: 'approve',
    description: 'Verify and close resolved audit findings with supporting evidence',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_reports',
    action: 'view',
    description: 'View internal audit reports within authorized scope',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_reports',
    action: 'create',
    description: 'Draft and submit internal audit reports',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_reports',
    action: 'update',
    description: 'Edit and resubmit draft or returned audit reports',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_reports',
    action: 'submit',
    description: 'Submit audit reports for authorized review',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'audit_reports',
    action: 'export',
    description: 'Export formal audit reports to PDF and Excel',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'audit_reports',
    action: 'view',
    description: 'View submitted and approved institutional audit reports',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'audit_reports',
    action: 'review',
    description: 'Review or return submitted audit reports',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'audit_reports',
    action: 'approve',
    description: 'Approve and publish formal institutional audit reports',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'audit_planning',
    action: 'view',
    description: 'View institutional audit schedules and assignments',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'audit_planning',
    action: 'approve',
    description: 'Approve institutional audit scopes and plans',
  },
  {
    role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
    resource: 'audit_reports',
    action: 'view',
    description: 'View institutional audit reports relevant to strategic planning',
  },
  {
    role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
    resource: 'audit_reports',
    action: 'review',
    description: 'Review submitted audit reports',
  },
  {
    role: 'COLLEGE_DEAN_DIRECTORATE_HEAD',
    resource: 'audit_findings',
    action: 'view',
    description: 'View audit findings assigned to the college or subordinate departments',
  },
  {
    role: 'COLLEGE_DEAN_DIRECTORATE_HEAD',
    resource: 'audit_findings',
    action: 'update',
    description: 'Record management responses on unit audit findings',
  },
  {
    role: 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON',
    resource: 'audit_findings',
    action: 'view',
    description: 'View audit findings assigned to the department',
  },
  {
    role: 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON',
    resource: 'audit_findings',
    action: 'update',
    description: 'Record management responses on departmental audit findings',
  },
  {
    role: 'DONOR_PROJECT_COORDINATOR',
    resource: 'audit_findings',
    action: 'view',
    description: 'View audit findings on assigned donor projects',
  },
  {
    role: 'DONOR_PROJECT_COORDINATOR',
    resource: 'audit_findings',
    action: 'update',
    description: 'Record management responses on donor project audit findings',
  },
  {
    role: 'DONOR_PROJECT_COORDINATOR',
    resource: 'corrective_actions',
    action: 'view',
    description: 'View corrective actions on assigned donor projects',
  },
  {
    role: 'DONOR_PROJECT_COORDINATOR',
    resource: 'corrective_actions',
    action: 'update',
    description: 'Implement and submit corrective actions on assigned donor projects',
  },
];

export class AuditorWorkspaceFields1768300000000 implements MigrationInterface {
  name = 'AuditorWorkspaceFields1768300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Expand document verification statuses
    await queryRunner.query(
      `ALTER TABLE documents MODIFY COLUMN verification_status ENUM('PENDING','UNDER_REVIEW','VERIFIED','REJECTED','ADDITIONAL_EVIDENCE_REQUIRED','MISSING') NOT NULL DEFAULT 'PENDING'`,
    );

    // 2. Extend audit_findings
    await queryRunner.query(
      `ALTER TABLE audit_findings MODIFY COLUMN status ENUM('DRAFT','UNDER_REVIEW','OPEN','ISSUED','MANAGEMENT_RESPONSE_PENDING','CORRECTIVE_ACTION_PENDING','IN_PROGRESS','RESOLVED','CLOSED') NOT NULL DEFAULT 'DRAFT'`,
    );
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN assignment_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN related_entity_type varchar(40) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN related_entity_id varchar(36) NULL`);
    await queryRunner.query(
      `ALTER TABLE audit_findings ADD COLUMN finding_category varchar(60) NOT NULL DEFAULT 'COMPLIANCE'`,
    );
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN audit_criteria text NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN observed_condition text NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN supporting_evidence_ids_json json NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN root_cause text NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN risk_impact text NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN responsible_unit_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN assigned_person_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN assigned_person_name varchar(140) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN finding_date date NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN response_deadline date NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN management_response text NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN management_responded_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN management_responded_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN reviewed_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN reviewed_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN closed_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN closed_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE audit_findings ADD COLUMN history_json json NULL`);
    await queryRunner.query(
      `ALTER TABLE audit_findings ADD COLUMN updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
    );
    await queryRunner.query(`CREATE INDEX idx_af_assignment ON audit_findings (assignment_id)`);

    // 3. Extend corrective_actions
    await queryRunner.query(
      `ALTER TABLE corrective_actions MODIFY COLUMN status ENUM('PENDING','ASSIGNED','IN_PROGRESS','SUBMITTED_FOR_VERIFICATION','RETURNED_FOR_ACTION','COMPLETED','OVERDUE','VERIFIED','CLOSED') NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN action_description text NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN expected_outcome text NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN assigned_to_user_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN start_date date NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN priority varchar(20) NOT NULL DEFAULT 'MEDIUM'`);
    await queryRunner.query(
      `ALTER TABLE corrective_actions ADD COLUMN progress_percent decimal(5,2) NOT NULL DEFAULT 0.00`,
    );
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN evidence_ids_json json NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN completion_notes text NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN submitted_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN submitted_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN completion_date date NULL`);
    await queryRunner.query(
      `ALTER TABLE corrective_actions ADD COLUMN verification_status varchar(30) NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN verified_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN verified_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE corrective_actions ADD COLUMN history_json json NULL`);
    await queryRunner.query(
      `ALTER TABLE corrective_actions ADD COLUMN updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
    );

    // 4. Extend audit_logs with diff tracking
    await queryRunner.query(`ALTER TABLE audit_logs ADD COLUMN previous_values_json json NULL`);
    await queryRunner.query(`ALTER TABLE audit_logs ADD COLUMN updated_values_json json NULL`);
    await queryRunner.query(`ALTER TABLE audit_logs ADD COLUMN modification_reason text NULL`);

    // 5. New Audit Planning tables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_schedules (
        id varchar(36) PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        title varchar(220) NOT NULL,
        audit_type varchar(40) NOT NULL DEFAULT 'PERFORMANCE',
        academic_year_id varchar(36) NULL,
        strategic_period_id varchar(36) NULL,
        reporting_period_id varchar(36) NULL,
        planned_start_date date NOT NULL,
        planned_end_date date NOT NULL,
        actual_start_date date NULL,
        actual_end_date date NULL,
        status ENUM('PLANNED','IN_PROGRESS','DELAYED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PLANNED',
        lead_auditor_id varchar(36) NOT NULL,
        description text NULL,
        created_by_id varchar(36) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_assignments (
        id varchar(36) PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        schedule_id varchar(36) NOT NULL,
        title varchar(220) NOT NULL,
        org_unit_id varchar(36) NOT NULL,
        lead_auditor_id varchar(36) NOT NULL,
        assigned_auditor_ids_json json NULL,
        reviewer_id varchar(36) NULL,
        linked_entity_type varchar(40) NOT NULL DEFAULT 'UNIT',
        linked_entity_id varchar(36) NULL,
        reporting_period_id varchar(36) NULL,
        allow_confidential boolean NOT NULL DEFAULT false,
        allow_student_records boolean NOT NULL DEFAULT false,
        status ENUM('ASSIGNED','IN_PROGRESS','UNDER_REVIEW','COMPLETED','ON_HOLD') NOT NULL DEFAULT 'ASSIGNED',
        progress_percent decimal(5,2) NOT NULL DEFAULT 0.00,
        due_date date NOT NULL,
        completed_at datetime NULL,
        notes text NULL,
        history_json json NULL,
        created_by_id varchar(36) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_aa_sched (schedule_id),
        INDEX idx_aa_unit (org_unit_id),
        INDEX idx_aa_lead (lead_auditor_id),
        CONSTRAINT fk_aa_sched FOREIGN KEY (schedule_id) REFERENCES audit_schedules(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_scopes (
        id varchar(36) PRIMARY KEY,
        assignment_id varchar(36) NOT NULL UNIQUE,
        objectives text NOT NULL,
        organizational_coverage_json json NOT NULL,
        records_covered text NOT NULL,
        reporting_period_label varchar(120) NULL,
        audit_criteria text NOT NULL,
        evaluation_methods text NOT NULL,
        applicable_policies text NOT NULL,
        scope_limitations text NULL,
        expected_deliverables text NOT NULL,
        approved_by_id varchar(36) NULL,
        approved_at datetime NULL,
        created_by_id varchar(36) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_as_assign FOREIGN KEY (assignment_id) REFERENCES audit_assignments(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 6. Performance Evaluations (separate from original strategic plans/KPIs/objectives/action plans)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS performance_evaluations (
        id varchar(36) PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        assignment_id varchar(36) NULL,
        evaluation_type varchar(30) NOT NULL,
        target_entity_id varchar(36) NOT NULL,
        org_unit_id varchar(36) NOT NULL,
        reporting_period_label varchar(120) NULL,
        rating varchar(30) NOT NULL DEFAULT 'SATISFACTORY',
        alignment_score decimal(5,2) NULL,
        verified_actual varchar(100) NULL,
        reported_actual varchar(100) NULL,
        calculation_verified boolean NOT NULL DEFAULT true,
        evidence_sufficient boolean NOT NULL DEFAULT true,
        observations text NOT NULL,
        gaps_identified text NULL,
        recommendations text NOT NULL,
        evaluator_id varchar(36) NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_peval_assign (assignment_id),
        INDEX idx_peval_target (target_entity_id),
        INDEX idx_peval_unit (org_unit_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 7. Report Inspections (separate from performance_reports)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS report_inspections (
        id varchar(36) PRIMARY KEY,
        report_id varchar(36) NOT NULL,
        assignment_id varchar(36) NULL,
        org_unit_id varchar(36) NOT NULL,
        inspection_outcome varchar(40) NOT NULL,
        completeness_verified boolean NOT NULL DEFAULT true,
        period_verified boolean NOT NULL DEFAULT true,
        source_consistency_verified boolean NOT NULL DEFAULT true,
        observations text NOT NULL,
        inconsistencies_found text NULL,
        flagged_for_investigation boolean NOT NULL DEFAULT false,
        inspector_id varchar(36) NOT NULL,
        inspected_at datetime NOT NULL,
        history_json json NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ri_report (report_id),
        INDEX idx_ri_assign (assignment_id),
        INDEX idx_ri_unit (org_unit_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 8. Evidence Verification History
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS evidence_verifications (
        id varchar(36) PRIMARY KEY,
        document_id varchar(36) NOT NULL,
        linked_record_type varchar(40) NULL,
        linked_record_id varchar(36) NULL,
        decision ENUM('PENDING','UNDER_REVIEW','VERIFIED','REJECTED','ADDITIONAL_EVIDENCE_REQUIRED','MISSING') NOT NULL,
        auditor_id varchar(36) NOT NULL,
        comments text NULL,
        supporting_observations text NULL,
        verified_at datetime NOT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ev_doc (document_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 9. Formal Audit Reports & Versions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_reports (
        id varchar(36) PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        title varchar(220) NOT NULL,
        audit_type varchar(50) NOT NULL,
        assignment_id varchar(36) NULL,
        audit_period varchar(120) NOT NULL,
        audit_objectives text NOT NULL,
        audit_scope text NOT NULL,
        covered_org_unit_ids_json json NOT NULL,
        methodology text NOT NULL,
        evaluation_criteria text NOT NULL,
        inspected_records_summary text NOT NULL,
        executive_summary text NOT NULL,
        key_observations text NOT NULL,
        finding_ids_json json NULL,
        severity_summary_json json NULL,
        risk_impact_analysis text NOT NULL,
        recommendations text NOT NULL,
        management_responses_summary text NULL,
        corrective_action_summary text NULL,
        conclusion text NOT NULL,
        supporting_evidence_ids_json json NULL,
        status ENUM('DRAFT','SUBMITTED_FOR_REVIEW','RETURNED_FOR_CORRECTION','APPROVED','PUBLISHED') NOT NULL DEFAULT 'DRAFT',
        version_number int NOT NULL DEFAULT 1,
        prepared_by_id varchar(36) NOT NULL,
        submitted_at datetime NULL,
        reviewed_by_id varchar(36) NULL,
        reviewed_at datetime NULL,
        review_comment text NULL,
        approved_by_id varchar(36) NULL,
        approved_at datetime NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ar_assign (assignment_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_report_versions (
        id varchar(36) PRIMARY KEY,
        audit_report_id varchar(36) NOT NULL,
        version_number int NOT NULL,
        status ENUM('DRAFT','SUBMITTED_FOR_REVIEW','RETURNED_FOR_CORRECTION','APPROVED','PUBLISHED') NOT NULL,
        snapshot_json json NOT NULL,
        changed_by_id varchar(36) NOT NULL,
        comment text NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_arv_rep (audit_report_id),
        CONSTRAINT fk_arv_rep FOREIGN KEY (audit_report_id) REFERENCES audit_reports(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 10. Permissions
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
    await queryRunner.query(`DROP TABLE IF EXISTS audit_report_versions`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_reports`);
    await queryRunner.query(`DROP TABLE IF EXISTS evidence_verifications`);
    await queryRunner.query(`DROP TABLE IF EXISTS report_inspections`);
    await queryRunner.query(`DROP TABLE IF EXISTS performance_evaluations`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_scopes`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_assignments`);
    await queryRunner.query(`DROP TABLE IF EXISTS audit_schedules`);
    await queryRunner.query(`ALTER TABLE audit_logs DROP COLUMN modification_reason`);
    await queryRunner.query(`ALTER TABLE audit_logs DROP COLUMN updated_values_json`);
    await queryRunner.query(`ALTER TABLE audit_logs DROP COLUMN previous_values_json`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN updated_at`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN history_json`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN verified_by_id`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN verification_status`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN completion_date`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN submitted_at`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN submitted_by_id`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN completion_notes`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN evidence_ids_json`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN progress_percent`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN priority`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN start_date`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN assigned_to_user_id`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN expected_outcome`);
    await queryRunner.query(`ALTER TABLE corrective_actions DROP COLUMN action_description`);
    await queryRunner.query(`DROP INDEX idx_af_assignment ON audit_findings`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN updated_at`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN history_json`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN closed_at`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN closed_by_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN reviewed_at`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN reviewed_by_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN management_responded_at`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN management_responded_by_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN management_response`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN response_deadline`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN finding_date`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN assigned_person_name`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN assigned_person_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN responsible_unit_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN risk_impact`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN root_cause`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN supporting_evidence_ids_json`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN observed_condition`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN audit_criteria`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN finding_category`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN related_entity_id`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN related_entity_type`);
    await queryRunner.query(`ALTER TABLE audit_findings DROP COLUMN assignment_id`);
  }
}
