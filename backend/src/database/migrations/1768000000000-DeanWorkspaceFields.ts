import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds College Dean / Directorate Head workspace fields:
 * - objective progress updates & management comments
 * - activity manager feedback (progress requests / corrective actions)
 * - KPI measurement validation & review metadata
 * - report consolidation source tracking
 * - evidence metadata, version history and review comments
 * - dean permissions for objective progress updates, unit updates and activity review
 */
const DEAN_ROLE = 'COLLEGE_DEAN_DIRECTORATE_HEAD';
const DEAN_PERMISSIONS: Array<{ resource: string; action: string; description: string }> = [
  { resource: 'objectives', action: 'update', description: 'Allow recording authorised objective progress updates and management comments' },
  { resource: 'org_units', action: 'update', description: 'Allow updating permitted details of the assigned organizational unit' },
  { resource: 'action_plans', action: 'review', description: 'Allow requesting progress updates and corrective actions on unit activities' },
  { resource: 'users', action: 'view', description: 'Allow viewing staff within the assigned organizational unit scope' },
];

export class DeanWorkspaceFields1768000000000 implements MigrationInterface {
  name = 'DeanWorkspaceFields1768000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN achievement_percent decimal(5,2) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN progress_status varchar(30) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN management_comment text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN progress_updated_by_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN progress_updated_at datetime NULL`,
    );

    await queryRunner.query(`ALTER TABLE action_plan_activities ADD COLUMN manager_comment text NULL`);
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN feedback_type varchar(30) NULL`,
    );
    await queryRunner.query(`ALTER TABLE action_plan_activities ADD COLUMN feedback_at datetime NULL`);
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN feedback_by_id varchar(36) NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE kpi_measurements ADD COLUMN verification_status varchar(20) NOT NULL DEFAULT 'PENDING'`,
    );
    await queryRunner.query(`ALTER TABLE kpi_measurements ADD COLUMN verified_by_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE kpi_measurements ADD COLUMN verified_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE kpi_measurements ADD COLUMN review_comment text NULL`);
    await queryRunner.query(`ALTER TABLE kpi_measurements ADD COLUMN evidence_id varchar(36) NULL`);

    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN consolidated_from json NULL`);

    await queryRunner.query(`ALTER TABLE documents ADD COLUMN objective_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN kpi_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN activity_id varchar(36) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN period_label varchar(120) NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN description text NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN version int NOT NULL DEFAULT 1`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN version_history json NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN verified_at datetime NULL`);
    await queryRunner.query(`ALTER TABLE documents ADD COLUMN review_comment text NULL`);

    for (const perm of DEAN_PERMISSIONS) {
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
        [perm.resource, perm.action, DEAN_ROLE],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const perm of DEAN_PERMISSIONS) {
      await queryRunner.query(
        `DELETE rp FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE r.name = ? AND p.resource = ? AND p.action = ?`,
        [DEAN_ROLE, perm.resource, perm.action],
      );
      await queryRunner.query(
        `DELETE p FROM permissions p
         LEFT JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE p.resource = ? AND p.action = ? AND rp.id IS NULL`,
        [perm.resource, perm.action],
      );
    }

    await queryRunner.query(`ALTER TABLE documents DROP COLUMN review_comment`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN version_history`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN version`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN description`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN period_label`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN activity_id`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN kpi_id`);
    await queryRunner.query(`ALTER TABLE documents DROP COLUMN objective_id`);

    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN consolidated_from`);

    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN evidence_id`);
    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN review_comment`);
    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN verified_by_id`);
    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN verification_status`);

    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN feedback_by_id`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN feedback_at`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN feedback_type`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN manager_comment`);

    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN progress_updated_at`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN progress_updated_by_id`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN management_comment`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN progress_status`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN achievement_percent`);
  }
}
