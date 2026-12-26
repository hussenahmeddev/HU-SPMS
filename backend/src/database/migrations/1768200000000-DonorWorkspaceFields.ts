import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds Actor 6 (Donor Project Coordinator) lifecycle, financial integrity,
 * work packages, milestones, deliverables, project indicators, multi-currency
 * tracking, and donor report integration fields & permissions.
 */
const ROLE_PERMS: Array<{ role: string; resource: string; action: string; description: string }> = [
  {
    role: 'DONOR_PROJECT_COORDINATOR',
    resource: 'donor_projects',
    action: 'submit',
    description: 'Allow submitting donor project registrations, revisions and closure requests for approval',
  },
  {
    role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
    resource: 'donor_projects',
    action: 'review',
    description: 'Allow reviewing donor project registrations, budgets, revisions and expenditures',
  },
  {
    role: 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
    resource: 'donor_projects',
    action: 'approve',
    description: 'Allow approving donor projects, budget allocations, revisions and project closures',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'donor_projects',
    action: 'review',
    description: 'Allow reviewing donor project registrations and budgets',
  },
  {
    role: 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
    resource: 'donor_projects',
    action: 'approve',
    description: 'Allow approving donor projects, budgets and project closures',
  },
  {
    role: 'INTERNAL_AUDITOR_EVALUATOR',
    resource: 'donor_projects',
    action: 'review',
    description: 'Allow verifying project expenditures, physical accomplishments and deliverables',
  },
];

export class DonorWorkspaceFields1768200000000 implements MigrationInterface {
  name = 'DonorWorkspaceFields1768200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Donors extensions
    await queryRunner.query(
      `ALTER TABLE donors ADD COLUMN category varchar(80) NOT NULL DEFAULT 'Multilateral'`,
    );
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN phone varchar(50) NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN address varchar(255) NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN website varchar(255) NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN agreement_reference varchar(120) NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN agreement_start_date date NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN agreement_end_date date NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN reporting_requirements text NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN communication_notes text NULL`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN currency varchar(10) NOT NULL DEFAULT 'ETB'`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN status varchar(20) NOT NULL DEFAULT 'ACTIVE'`);
    await queryRunner.query(`ALTER TABLE donors ADD COLUMN created_by_id varchar(36) NULL`);
    await queryRunner.query(
      `ALTER TABLE donors ADD COLUMN updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
    );

    // 2. Donor projects extensions
    await queryRunner.query(
      `ALTER TABLE donor_projects MODIFY COLUMN status ENUM('DRAFT','PENDING_APPROVAL','APPROVED','ACTIVE','COMPLETED','DELAYED','SUSPENDED','CLOSED','CANCELLED') NOT NULL DEFAULT 'DRAFT'`,
    );
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN objectives text NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN expected_outcomes text NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN location varchar(180) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN agreement_reference varchar(120) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN strategic_objective_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN currency varchar(10) NOT NULL DEFAULT 'ETB'`);
    await queryRunner.query(
      `ALTER TABLE donor_projects ADD COLUMN exchange_rate_to_etb decimal(12,4) NOT NULL DEFAULT 1.0000`,
    );
    await queryRunner.query(
      `ALTER TABLE donor_projects ADD COLUMN approved_budget_native decimal(15,2) NOT NULL DEFAULT 0.00`,
    );
    await queryRunner.query(
      `ALTER TABLE donor_projects ADD COLUMN funding_received_native decimal(15,2) NOT NULL DEFAULT 0.00`,
    );
    await queryRunner.query(
      `ALTER TABLE donor_projects ADD COLUMN funding_received_etb decimal(15,2) NOT NULL DEFAULT 0.00`,
    );
    await queryRunner.query(
      `ALTER TABLE donor_projects ADD COLUMN committed_amount_etb decimal(15,2) NOT NULL DEFAULT 0.00`,
    );
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN funding_period varchar(80) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN approved_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN approved_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN approval_comment text NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN closure_requested_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN closed_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN closed_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN closure_notes text NULL`);
    await queryRunner.query(`ALTER TABLE donor_projects ADD COLUMN created_by_id varchar(36) NULL`);
    await queryRunner.query(
      `CREATE INDEX idx_dp_strategic_obj ON donor_projects (strategic_objective_id)`,
    );

    // 3. Work packages, activities, milestones, deliverables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_work_packages (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        code varchar(40) NOT NULL,
        title varchar(220) NOT NULL,
        objectives text NOT NULL,
        output_link varchar(220) NULL,
        responsible_person varchar(140) NOT NULL,
        org_unit_id varchar(36) NULL,
        start_date date NOT NULL,
        end_date date NOT NULL,
        progress_percent decimal(5,2) NOT NULL DEFAULT 0.00,
        status varchar(30) NOT NULL DEFAULT 'ACTIVE',
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pwp_proj (project_id),
        CONSTRAINT fk_pwp_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_activities (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        work_package_id varchar(36) NULL,
        org_unit_id varchar(36) NOT NULL,
        responsible_person varchar(140) NOT NULL,
        responsible_user_id varchar(36) NULL,
        title varchar(220) NOT NULL,
        description text NULL,
        start_date date NOT NULL,
        due_date date NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'IN_PROGRESS',
        progress_percent decimal(5,2) NOT NULL DEFAULT 0.00,
        challenges text NULL,
        corrective_actions text NULL,
        evidence_ids_json json NULL,
        completion_notes text NULL,
        completed_at datetime NULL,
        verified_by_id varchar(36) NULL,
        verified_at datetime NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pa_proj (project_id),
        INDEX idx_pa_wp (work_package_id),
        INDEX idx_pa_unit (org_unit_id),
        CONSTRAINT fk_pa_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_milestones (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        work_package_id varchar(36) NULL,
        activity_id varchar(36) NULL,
        title varchar(220) NOT NULL,
        description text NULL,
        due_date date NOT NULL,
        responsible_person varchar(140) NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'PENDING',
        achieved_at date NULL,
        achievement_notes text NULL,
        evidence_id varchar(36) NULL,
        verified_by_id varchar(36) NULL,
        verified_at datetime NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pm_proj (project_id),
        CONSTRAINT fk_pm_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_deliverables (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        work_package_id varchar(36) NULL,
        milestone_id varchar(36) NULL,
        title varchar(220) NOT NULL,
        description text NOT NULL,
        due_date date NOT NULL,
        submitted_at datetime NULL,
        document_id varchar(36) NULL,
        submission_status varchar(30) NOT NULL DEFAULT 'PENDING',
        reviewer_comment text NULL,
        verified_by_id varchar(36) NULL,
        verified_at datetime NULL,
        review_history_json json NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pd_proj (project_id),
        CONSTRAINT fk_pd_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 4. Budget allocations, revisions & expenditure extensions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_budget_allocations (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        work_package_id varchar(36) NULL,
        activity_id varchar(36) NULL,
        category varchar(120) NOT NULL,
        allocated_amount decimal(15,2) NOT NULL,
        committed_amount decimal(15,2) NOT NULL DEFAULT 0.00,
        currency varchar(10) NOT NULL DEFAULT 'ETB',
        exchange_rate_to_etb decimal(12,4) NOT NULL DEFAULT 1.0000,
        notes text NULL,
        status varchar(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
        requested_by_id varchar(36) NOT NULL,
        approved_by_id varchar(36) NULL,
        approved_at datetime NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pba_proj (project_id),
        CONSTRAINT fk_pba_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_budget_revisions (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        revision_type varchar(40) NOT NULL,
        from_category varchar(120) NULL,
        to_category varchar(120) NULL,
        amount decimal(15,2) NOT NULL,
        currency varchar(10) NOT NULL DEFAULT 'ETB',
        reason text NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
        requested_by_id varchar(36) NOT NULL,
        reviewed_by_id varchar(36) NULL,
        reviewed_at datetime NULL,
        review_comment text NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pbr_proj (project_id),
        CONSTRAINT fk_pbr_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN allocation_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN activity_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN transaction_date date NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN reference_number varchar(100) NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN currency varchar(10) NOT NULL DEFAULT 'ETB'`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN original_amount decimal(15,2) NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN exchange_rate decimal(12,4) NOT NULL DEFAULT 1.0000`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN reporting_currency varchar(10) NOT NULL DEFAULT 'ETB'`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN document_id varchar(36) NULL`);
    await queryRunner.query(
      `ALTER TABLE project_expenditures ADD COLUMN verification_status varchar(20) NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN verified_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN verified_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN verification_comment text NULL`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN is_adjustment boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE project_expenditures ADD COLUMN adjusts_expenditure_id varchar(36) NULL`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_pe_proj_ref ON project_expenditures (project_id, reference_number)`,
    );

    // 5. Project indicators & physical accomplishment extensions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_indicators (
        id varchar(36) PRIMARY KEY,
        project_id varchar(36) NOT NULL,
        objective_id varchar(36) NULL,
        work_package_id varchar(36) NULL,
        code varchar(40) NOT NULL,
        name varchar(220) NOT NULL,
        description text NULL,
        unit varchar(40) NOT NULL,
        measurement_method varchar(30) NOT NULL DEFAULT 'NUMBER',
        direction varchar(30) NOT NULL DEFAULT 'HIGHER_IS_BETTER',
        baseline_value decimal(14,2) NOT NULL DEFAULT 0.00,
        target_value decimal(14,2) NOT NULL,
        current_value decimal(14,2) NOT NULL DEFAULT 0.00,
        achievement_percent decimal(6,2) NOT NULL DEFAULT 0.00,
        frequency varchar(40) NOT NULL DEFAULT 'QUARTERLY',
        approval_status varchar(20) NOT NULL DEFAULT 'DRAFT',
        approved_by_id varchar(36) NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pi_proj (project_id),
        CONSTRAINT fk_pi_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN indicator_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN work_package_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN achievement_date date NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN quantity_achieved decimal(14,2) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN measurement_unit varchar(40) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN explanation text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN document_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN verification_status varchar(20) NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN verified_by_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN verified_at datetime NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE project_physical_accomplishments ADD COLUMN review_comment text NULL`,
    );

    // 6. Documents extensions
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN donor_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN category varchar(60) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN is_confidential boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE INDEX idx_doc_donor ON documents (donor_id)`);

    // 7. Performance reports extensions for donor project reporting integration
    await queryRunner.query(`ALTER TABLE performance_reports MODIFY COLUMN objective_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports MODIFY COLUMN kpi_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN project_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN donor_report_category varchar(30) NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN financial_summary_json json NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN physical_summary_json json NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN risk_assessment text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN lessons_learned text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN recommendations text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN expected_remaining_outputs text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN milestone_progress text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN deliverable_status text NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN donor_template_ref varchar(160) NULL`);
    await queryRunner.query(`CREATE INDEX idx_pr_project ON performance_reports (project_id)`);

    // 8. Permissions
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

    await queryRunner.query(`DROP INDEX idx_pr_project ON performance_reports`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN donor_template_ref`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN deliverable_status`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN milestone_progress`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN expected_remaining_outputs`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN recommendations`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN lessons_learned`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN risk_assessment`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN physical_summary_json`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN financial_summary_json`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN donor_report_category`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN project_id`);

    await queryRunner.query(`DROP INDEX idx_doc_donor ON documents`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN is_confidential`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN category`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN donor_id`);

    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN review_comment`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN verified_by_id`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN verification_status`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN document_id`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN explanation`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN measurement_unit`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN quantity_achieved`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN achievement_date`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN work_package_id`);
    await queryRunner.query(`ALTER TABLE project_physical_accomplishments DROP COLUMN indicator_id`);

    await queryRunner.query(`DROP TABLE IF EXISTS project_indicators`);

    await queryRunner.query(`DROP INDEX idx_pe_proj_ref ON project_expenditures`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN adjusts_expenditure_id`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN is_adjustment`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN verification_comment`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN verified_by_id`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN verification_status`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN document_id`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN reporting_currency`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN exchange_rate`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN original_amount`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN currency`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN reference_number`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN transaction_date`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN activity_id`);
    await queryRunner.query(`ALTER TABLE project_expenditures DROP COLUMN allocation_id`);

    await queryRunner.query(`DROP TABLE IF EXISTS project_budget_revisions`);
    await queryRunner.query(`DROP TABLE IF EXISTS project_budget_allocations`);
    await queryRunner.query(`DROP TABLE IF EXISTS project_deliverables`);
    await queryRunner.query(`DROP TABLE IF EXISTS project_milestones`);
    await queryRunner.query(`DROP TABLE IF EXISTS project_activities`);
    await queryRunner.query(`DROP TABLE IF EXISTS project_work_packages`);

    await queryRunner.query(`DROP INDEX idx_dp_strategic_obj ON donor_projects`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN created_by_id`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN closure_notes`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN closed_at`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN closed_by_id`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN closure_requested_at`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN approval_comment`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN approved_at`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN approved_by_id`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN funding_period`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN committed_amount_etb`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN funding_received_etb`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN funding_received_native`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN approved_budget_native`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN exchange_rate_to_etb`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN currency`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN strategic_objective_id`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN agreement_reference`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN location`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN expected_outcomes`);
    await queryRunner.query(`ALTER TABLE donor_projects DROP COLUMN objectives`);

    await queryRunner.query(`ALTER TABLE donors DROP COLUMN updated_at`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN created_by_id`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN status`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN currency`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN communication_notes`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN reporting_requirements`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN agreement_end_date`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN agreement_start_date`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN agreement_reference`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN website`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN address`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN phone`);
    await queryRunner.query(`ALTER TABLE donors DROP COLUMN category`);
  }
}
