import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialHuSpmsSchema1766000000000 implements MigrationInterface {
  name = 'InitialHuSpmsSchema1766000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Identity & RBAC tables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS organizational_unit_types (
        id VARCHAR(36) PRIMARY KEY,
        code ENUM('UNIVERSITY','COLLEGE','DIRECTORATE','DEPARTMENT','OFFICE') NOT NULL UNIQUE,
        label VARCHAR(100) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS organizational_units (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        name VARCHAR(180) NOT NULL,
        type ENUM('UNIVERSITY','COLLEGE','DIRECTORATE','DEPARTMENT','OFFICE') NOT NULL,
        parent_id VARCHAR(36) NULL,
        head_name VARCHAR(150) NULL,
        staff_count INT NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_org_parent (parent_id),
        CONSTRAINT fk_org_parent FOREIGN KEY (parent_id) REFERENCES organizational_units(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(180) NOT NULL UNIQUE,
        username VARCHAR(80) NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        employee_or_student_id VARCHAR(60) NULL,
        phone VARCHAR(40) NULL,
        title VARCHAR(120) NULL,
        profile_image VARCHAR(255) NULL,
        status ENUM('ACTIVE','PENDING','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'PENDING',
        org_unit_id VARCHAR(36) NULL,
        last_login_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user_org (org_unit_id),
        CONSTRAINT fk_user_org FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id VARCHAR(36) PRIMARY KEY,
        name ENUM(
          'SYSTEM_ADMINISTRATOR',
          'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
          'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
          'COLLEGE_DEAN_DIRECTORATE_HEAD',
          'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON',
          'DONOR_PROJECT_COORDINATOR',
          'INTERNAL_AUDITOR_EVALUATOR',
          'STUDENT'
        ) NOT NULL UNIQUE,
        description VARCHAR(255) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        resource VARCHAR(80) NOT NULL,
        action VARCHAR(40) NOT NULL,
        description VARCHAR(255) NULL,
        UNIQUE KEY uq_perm_res_act (resource, action)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_roles (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        role_id VARCHAR(36) NOT NULL,
        assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_user_role (user_id, role_id),
        CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id VARCHAR(36) PRIMARY KEY,
        role_id VARCHAR(36) NOT NULL,
        permission_id VARCHAR(36) NOT NULL,
        UNIQUE KEY uq_role_perm (role_id, permission_id),
        CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        CONSTRAINT fk_rp_perm FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS organizational_user_assignments (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        is_primary BOOLEAN NOT NULL DEFAULT TRUE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_user_org_assign (user_id, org_unit_id),
        CONSTRAINT fk_oua_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_oua_org FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        token_hash VARCHAR(255) NOT NULL,
        expires_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        replaced_by_token_id VARCHAR(36) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_rt_user (user_id),
        CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS login_history (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NULL,
        email VARCHAR(180) NOT NULL,
        success BOOLEAN NOT NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(255) NULL,
        failure_reason VARCHAR(255) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_lh_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        token_hash VARCHAR(255) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_prt_user (user_id),
        CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        ip_address VARCHAR(64) NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_activity_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_us_user (user_id),
        CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 2. Academic & Reporting Periods
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS academic_years (
        id VARCHAR(36) PRIMARY KEY,
        label VARCHAR(60) NOT NULL UNIQUE,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        is_current BOOLEAN NOT NULL DEFAULT FALSE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_periods (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(80) NOT NULL UNIQUE,
        start_year INT NOT NULL,
        end_year INT NOT NULL,
        status ENUM('UPCOMING','OPEN','CLOSED') NOT NULL DEFAULT 'OPEN'
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS reporting_periods (
        id VARCHAR(36) PRIMARY KEY,
        academic_year_id VARCHAR(36) NOT NULL,
        strategic_period_id VARCHAR(36) NULL,
        name VARCHAR(120) NOT NULL,
        period_type ENUM('QUARTERLY','MIDTERM','ANNUAL','STRATEGIC') NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        submission_deadline DATE NOT NULL,
        status ENUM('UPCOMING','OPEN','CLOSED') NOT NULL DEFAULT 'OPEN',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_rp_ay_type_name (academic_year_id, period_type, name),
        CONSTRAINT fk_rp_ay FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 3. Strategic Planning & Action Plans
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_plans (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        title VARCHAR(220) NOT NULL,
        period_label VARCHAR(40) NOT NULL,
        start_year INT NOT NULL,
        end_year INT NOT NULL,
        status ENUM('DRAFT','UNDER_REVIEW','RETURNED','APPROVED','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
        version_label VARCHAR(30) NOT NULL DEFAULT 'v1.0',
        owner_unit_id VARCHAR(36) NULL,
        summary TEXT NOT NULL,
        approved_by_id VARCHAR(36) NULL,
        published_at DATETIME NULL,
        rowVersion INT NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_plan_versions (
        id VARCHAR(36) PRIMARY KEY,
        strategic_plan_id VARCHAR(36) NOT NULL,
        version_label VARCHAR(30) NOT NULL,
        status ENUM('DRAFT','UNDER_REVIEW','RETURNED','APPROVED','PUBLISHED','ARCHIVED') NOT NULL,
        changed_by_id VARCHAR(36) NOT NULL,
        remarks TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_spv_plan (strategic_plan_id),
        CONSTRAINT fk_spv_plan FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_pillars (
        id VARCHAR(36) PRIMARY KEY,
        strategic_plan_id VARCHAR(36) NOT NULL,
        code VARCHAR(20) NOT NULL,
        title VARCHAR(180) NOT NULL,
        description TEXT NOT NULL,
        weight_percent DECIMAL(5,2) NOT NULL DEFAULT 25.00,
        lead_unit_id VARCHAR(36) NULL,
        INDEX idx_pil_plan (strategic_plan_id),
        CONSTRAINT fk_pil_plan FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_objectives (
        id VARCHAR(36) PRIMARY KEY,
        strategic_plan_id VARCHAR(36) NOT NULL,
        pillar_id VARCHAR(36) NOT NULL,
        code VARCHAR(30) NOT NULL,
        title VARCHAR(220) NOT NULL,
        description TEXT NOT NULL,
        expected_outcome TEXT NOT NULL,
        assigned_unit_id VARCHAR(36) NOT NULL,
        target_percent DECIMAL(5,2) NOT NULL DEFAULT 85.00,
        INDEX idx_obj_plan (strategic_plan_id),
        INDEX idx_obj_pillar (pillar_id),
        INDEX idx_obj_unit (assigned_unit_id),
        CONSTRAINT fk_obj_plan FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE,
        CONSTRAINT fk_obj_pillar FOREIGN KEY (pillar_id) REFERENCES strategic_pillars(id) ON DELETE CASCADE,
        CONSTRAINT fk_obj_unit FOREIGN KEY (assigned_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS strategic_priorities (
        id VARCHAR(36) PRIMARY KEY,
        strategic_plan_id VARCHAR(36) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT NULL,
        INDEX idx_spr_plan (strategic_plan_id),
        CONSTRAINT fk_spr_plan FOREIGN KEY (strategic_plan_id) REFERENCES strategic_plans(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS expected_outcomes (
        id VARCHAR(36) PRIMARY KEY,
        objective_id VARCHAR(36) NOT NULL,
        statement TEXT NOT NULL,
        INDEX idx_eo_obj (objective_id),
        CONSTRAINT fk_eo_obj FOREIGN KEY (objective_id) REFERENCES strategic_objectives(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS action_plans (
        id VARCHAR(36) PRIMARY KEY,
        objective_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        title VARCHAR(220) NOT NULL,
        description TEXT NULL,
        period_type ENUM('QUARTERLY','MIDTERM','ANNUAL','STRATEGIC') NOT NULL,
        reporting_period_id VARCHAR(36) NULL,
        planned_start DATE NOT NULL,
        planned_end DATE NOT NULL,
        budget_allocated_etb DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        progress_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
        status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ap_obj (objective_id),
        INDEX idx_ap_unit (org_unit_id),
        CONSTRAINT fk_ap_obj FOREIGN KEY (objective_id) REFERENCES strategic_objectives(id) ON DELETE CASCADE,
        CONSTRAINT fk_ap_unit FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS action_plan_activities (
        id VARCHAR(36) PRIMARY KEY,
        action_plan_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        responsible_user_id VARCHAR(36) NULL,
        title VARCHAR(220) NOT NULL,
        milestone VARCHAR(220) NOT NULL,
        deliverable VARCHAR(220) NOT NULL,
        target_value VARCHAR(80) NOT NULL,
        actual_value VARCHAR(80) NOT NULL DEFAULT '0',
        due_date DATE NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
        challenges TEXT NULL,
        corrective_actions TEXT NULL,
        INDEX idx_apa_plan (action_plan_id),
        INDEX idx_apa_unit (org_unit_id),
        CONSTRAINT fk_apa_plan FOREIGN KEY (action_plan_id) REFERENCES action_plans(id) ON DELETE CASCADE,
        CONSTRAINT fk_apa_unit FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 4. KPIs & Performance Reporting
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpi_categories (
        id VARCHAR(36) PRIMARY KEY,
        name VARCHAR(120) NOT NULL UNIQUE,
        description TEXT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpis (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        name VARCHAR(220) NOT NULL,
        description TEXT NULL,
        category_id VARCHAR(36) NULL,
        objective_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        measurement_unit VARCHAR(40) NOT NULL,
        measurement_type ENUM('NUMBER','PERCENTAGE','CURRENCY','BINARY','MILESTONE') NOT NULL,
        direction ENUM('HIGHER_IS_BETTER','LOWER_IS_BETTER') NOT NULL DEFAULT 'HIGHER_IS_BETTER',
        baseline_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        annual_target DECIMAL(14,2) NOT NULL,
        q1_target DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        q2_target DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        q3_target DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        q4_target DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        current_actual DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        achievement_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_kpi_cat (category_id),
        INDEX idx_kpi_obj (objective_id),
        INDEX idx_kpi_unit (org_unit_id),
        CONSTRAINT fk_kpi_obj FOREIGN KEY (objective_id) REFERENCES strategic_objectives(id) ON DELETE RESTRICT,
        CONSTRAINT fk_kpi_unit FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS kpi_measurements (
        id VARCHAR(36) PRIMARY KEY,
        kpi_id VARCHAR(36) NOT NULL,
        reporting_period_id VARCHAR(36) NULL,
        period_label VARCHAR(80) NOT NULL,
        recorded_value DECIMAL(14,2) NOT NULL,
        target_value DECIMAL(14,2) NOT NULL,
        achievement_percent DECIMAL(6,2) NOT NULL,
        recorded_by_id VARCHAR(36) NOT NULL,
        notes TEXT NULL,
        recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_km_kpi (kpi_id),
        CONSTRAINT fk_km_kpi FOREIGN KEY (kpi_id) REFERENCES kpis(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS performance_reports (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        title VARCHAR(220) NOT NULL,
        report_type ENUM('QUARTERLY','MIDTERM','ANNUAL','STRATEGIC') NOT NULL,
        reporting_period_id VARCHAR(36) NULL,
        reporting_period_label VARCHAR(120) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        objective_id VARCHAR(36) NOT NULL,
        kpi_id VARCHAR(36) NOT NULL,
        planned_target DECIMAL(14,2) NOT NULL,
        actual_achievement DECIMAL(14,2) NOT NULL,
        achievement_percent DECIMAL(6,2) NOT NULL,
        activities_completed TEXT NOT NULL,
        challenges TEXT NOT NULL,
        gap_reasons TEXT NOT NULL,
        corrective_measures TEXT NOT NULL,
        narrative_summary TEXT NOT NULL,
        status ENUM('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED','RESUBMITTED','APPROVED','REJECTED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
        prepared_by_id VARCHAR(36) NOT NULL,
        submitted_at DATETIME NULL,
        reviewed_by_id VARCHAR(36) NULL,
        reviewed_at DATETIME NULL,
        reviewer_comment TEXT NULL,
        version_number INT NOT NULL DEFAULT 1,
        lockVersion INT NOT NULL DEFAULT 1,
        is_archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_pr_unit (org_unit_id),
        INDEX idx_pr_obj (objective_id),
        INDEX idx_pr_kpi (kpi_id),
        INDEX idx_pr_status (status),
        CONSTRAINT fk_pr_unit FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pr_obj FOREIGN KEY (objective_id) REFERENCES strategic_objectives(id) ON DELETE RESTRICT,
        CONSTRAINT fk_pr_kpi FOREIGN KEY (kpi_id) REFERENCES kpis(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS report_versions (
        id VARCHAR(36) PRIMARY KEY,
        report_id VARCHAR(36) NOT NULL,
        version_number INT NOT NULL,
        status ENUM('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED','RESUBMITTED','APPROVED','REJECTED','ARCHIVED') NOT NULL,
        snapshot_json JSON NOT NULL,
        changed_by_id VARCHAR(36) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_rv_report (report_id),
        CONSTRAINT fk_rv_report FOREIGN KEY (report_id) REFERENCES performance_reports(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS report_reviews (
        id VARCHAR(36) PRIMARY KEY,
        report_id VARCHAR(36) NOT NULL,
        reviewer_id VARCHAR(36) NOT NULL,
        decision ENUM('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED','RESUBMITTED','APPROVED','REJECTED','ARCHIVED') NOT NULL,
        comment TEXT NULL,
        reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_rr_report (report_id),
        CONSTRAINT fk_rr_report FOREIGN KEY (report_id) REFERENCES performance_reports(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 5. Donors, Projects, Evidence, Audit, Decision, Integrations, Student Engagement, Settings
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS donors (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        name VARCHAR(180) NOT NULL,
        country VARCHAR(80) NOT NULL,
        contact_person VARCHAR(140) NOT NULL,
        contact_email VARCHAR(160) NOT NULL,
        focus_area VARCHAR(220) NOT NULL,
        total_committed_etb DECIMAL(15,2) NOT NULL DEFAULT 0.00,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS donor_projects (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        title VARCHAR(220) NOT NULL,
        description TEXT NULL,
        donor_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        coordinator_id VARCHAR(36) NOT NULL,
        status ENUM('ACTIVE','COMPLETED','DELAYED','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
        approved_budget_etb DECIMAL(15,2) NOT NULL,
        allocated_budget_etb DECIMAL(15,2) NOT NULL,
        expenditure_etb DECIMAL(15,2) NOT NULL DEFAULT 0.00,
        physical_target_percent DECIMAL(5,2) NOT NULL DEFAULT 100.00,
        physical_actual_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
        milestones_completed INT NOT NULL DEFAULT 0,
        total_milestones INT NOT NULL DEFAULT 1,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_dp_donor (donor_id),
        INDEX idx_dp_unit (org_unit_id),
        INDEX idx_dp_coord (coordinator_id),
        CONSTRAINT fk_dp_donor FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE RESTRICT,
        CONSTRAINT fk_dp_unit FOREIGN KEY (org_unit_id) REFERENCES organizational_units(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_expenditures (
        id VARCHAR(36) PRIMARY KEY,
        project_id VARCHAR(36) NOT NULL,
        period_label VARCHAR(80) NOT NULL,
        category VARCHAR(120) NOT NULL,
        amount_etb DECIMAL(15,2) NOT NULL,
        description TEXT NOT NULL,
        recorded_by_id VARCHAR(36) NOT NULL,
        recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_pe_proj (project_id),
        CONSTRAINT fk_pe_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS project_physical_accomplishments (
        id VARCHAR(36) PRIMARY KEY,
        project_id VARCHAR(36) NOT NULL,
        physical_actual_percent DECIMAL(5,2) NOT NULL,
        milestones_completed INT NOT NULL,
        deliverables_summary TEXT NOT NULL,
        recorded_by_id VARCHAR(36) NOT NULL,
        recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ppa_proj (project_id),
        CONSTRAINT fk_ppa_proj FOREIGN KEY (project_id) REFERENCES donor_projects(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id VARCHAR(36) PRIMARY KEY,
        title VARCHAR(200) NOT NULL,
        original_filename VARCHAR(220) NOT NULL,
        storage_path VARCHAR(255) NOT NULL,
        mime_type VARCHAR(120) NOT NULL,
        size_bytes INT NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        report_id VARCHAR(36) NULL,
        project_id VARCHAR(36) NULL,
        uploaded_by_id VARCHAR(36) NOT NULL,
        verification_status ENUM('PENDING','VERIFIED','REJECTED','MISSING') NOT NULL DEFAULT 'PENDING',
        verified_by_id VARCHAR(36) NULL,
        notes TEXT NULL,
        uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_doc_unit (org_unit_id),
        INDEX idx_doc_rep (report_id),
        INDEX idx_doc_proj (project_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_findings (
        id VARCHAR(36) PRIMARY KEY,
        code VARCHAR(40) NOT NULL UNIQUE,
        title VARCHAR(220) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        report_id VARCHAR(36) NULL,
        severity ENUM('CRITICAL','HIGH','MEDIUM','LOW') NOT NULL,
        status ENUM('OPEN','IN_PROGRESS','RESOLVED') NOT NULL DEFAULT 'OPEN',
        description TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        auditor_id VARCHAR(36) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_af_unit (org_unit_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS corrective_actions (
        id VARCHAR(36) PRIMARY KEY,
        finding_id VARCHAR(36) NOT NULL,
        org_unit_id VARCHAR(36) NOT NULL,
        title VARCHAR(220) NOT NULL,
        assigned_to_name VARCHAR(140) NOT NULL,
        due_date DATE NOT NULL,
        status ENUM('PENDING','IN_PROGRESS','OVERDUE','COMPLETED','VERIFIED') NOT NULL DEFAULT 'PENDING',
        auditor_remarks TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ca_finding (finding_id),
        INDEX idx_ca_unit (org_unit_id),
        CONSTRAINT fk_ca_finding FOREIGN KEY (finding_id) REFERENCES audit_findings(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NULL,
        actor_name VARCHAR(140) NOT NULL,
        action VARCHAR(80) NOT NULL,
        resource_type VARCHAR(80) NOT NULL,
        resource_id VARCHAR(64) NULL,
        summary TEXT NOT NULL,
        correlation_id VARCHAR(64) NOT NULL,
        ip_address VARCHAR(64) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_al_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_sources (
        id VARCHAR(36) PRIMARY KEY,
        adapter_key VARCHAR(80) NOT NULL UNIQUE,
        name VARCHAR(160) NOT NULL,
        system_type VARCHAR(40) NOT NULL,
        endpoint_url VARCHAR(255) NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'NOT_CONFIGURED',
        last_sync_at DATETIME NULL,
        notes TEXT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS integration_sync_logs (
        id VARCHAR(36) PRIMARY KEY,
        source_id VARCHAR(36) NOT NULL,
        direction VARCHAR(20) NOT NULL,
        status VARCHAR(20) NOT NULL,
        records_processed INT NOT NULL DEFAULT 0,
        error_message TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_isl_source (source_id),
        CONSTRAINT fk_isl_source FOREIGN KEY (source_id) REFERENCES integration_sources(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS decision_records (
        id VARCHAR(36) PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        category VARCHAR(60) NOT NULL,
        summary TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        is_ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
        assigned_unit_id VARCHAR(36) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW',
        decision_note TEXT NULL,
        decided_by_id VARCHAR(36) NULL,
        decided_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS surveys (
        id VARCHAR(36) PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        description TEXT NOT NULL,
        reporting_period_label VARCHAR(80) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        deadline DATE NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS survey_questions (
        id VARCHAR(36) PRIMARY KEY,
        survey_id VARCHAR(36) NOT NULL,
        prompt TEXT NOT NULL,
        question_type VARCHAR(20) NOT NULL,
        INDEX idx_sq_survey (survey_id),
        CONSTRAINT fk_sq_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS survey_responses (
        id VARCHAR(36) PRIMARY KEY,
        survey_id VARCHAR(36) NOT NULL,
        student_id VARCHAR(36) NOT NULL,
        answers_json JSON NOT NULL,
        submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_sr_survey_student (survey_id, student_id),
        CONSTRAINT fk_sr_survey FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS suggestions (
        id VARCHAR(36) PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        category VARCHAR(80) NOT NULL,
        description TEXT NOT NULL,
        student_id VARCHAR(36) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
        official_response TEXT NULL,
        responded_by_id VARCHAR(36) NULL,
        submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_sug_student (student_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id VARCHAR(36) PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        audience VARCHAR(40) NOT NULL DEFAULT 'ALL',
        category VARCHAR(60) NOT NULL,
        content TEXT NOT NULL,
        published_by_id VARCHAR(36) NOT NULL,
        is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
        published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id VARCHAR(36) PRIMARY KEY,
        target_role ENUM(
          'SYSTEM_ADMINISTRATOR',
          'UNIVERSITY_PRESIDENT_VICE_PRESIDENT',
          'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE',
          'COLLEGE_DEAN_DIRECTORATE_HEAD',
          'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON',
          'DONOR_PROJECT_COORDINATOR',
          'INTERNAL_AUDITOR_EVALUATOR',
          'STUDENT'
        ) NOT NULL,
        title VARCHAR(180) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(30) NOT NULL DEFAULT 'INFO',
        link_path VARCHAR(180) NOT NULL DEFAULT '/',
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_notif_role (target_role)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        id VARCHAR(36) PRIMARY KEY,
        setting_key VARCHAR(80) NOT NULL UNIQUE,
        setting_value TEXT NOT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'system_settings',
      'notifications',
      'announcements',
      'suggestions',
      'survey_responses',
      'survey_questions',
      'surveys',
      'decision_records',
      'integration_sync_logs',
      'integration_sources',
      'audit_logs',
      'corrective_actions',
      'audit_findings',
      'documents',
      'project_physical_accomplishments',
      'project_expenditures',
      'donor_projects',
      'donors',
      'report_reviews',
      'report_versions',
      'performance_reports',
      'kpi_measurements',
      'kpis',
      'kpi_categories',
      'action_plan_activities',
      'action_plans',
      'expected_outcomes',
      'strategic_priorities',
      'strategic_objectives',
      'strategic_pillars',
      'strategic_plan_versions',
      'strategic_plans',
      'reporting_periods',
      'strategic_periods',
      'academic_years',
      'user_sessions',
      'password_reset_tokens',
      'login_history',
      'refresh_tokens',
      'organizational_user_assignments',
      'role_permissions',
      'user_roles',
      'permissions',
      'roles',
      'users',
      'organizational_units',
      'organizational_unit_types',
    ];
    for (const t of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS ${t}`);
    }
  }
}
