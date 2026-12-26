import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds Department Head / Performance Focal Person workspace fields:
 * - rich performance report fields (reporting officer/date, baseline, previous period,
 *   performance status, implementation progress, evidence references, remarks)
 * - activity scheduling & completion metadata (start date, completion notes, completed at)
 * - KPI measurement revision lineage (supersedes_id) for correction workflow
 * - evidence milestone linkage
 * - department focal person permission to create departmental activities
 */
const DEPT_HEAD_ROLE = 'DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON';
const DEPT_HEAD_PERMISSIONS: Array<{ resource: string; action: string; description: string }> = [
  {
    resource: 'action_plans',
    action: 'create',
    description: 'Allow creating departmental action-plan activities when authorised',
  },
];

export class DeptHeadWorkspaceFields1768100000000 implements MigrationInterface {
  name = 'DeptHeadWorkspaceFields1768100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE performance_reports ADD COLUMN reporting_officer varchar(160) NULL`,
    );
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN reporting_date date NULL`);
    await queryRunner.query(
      `ALTER TABLE performance_reports ADD COLUMN baseline_value decimal(14,2) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE performance_reports ADD COLUMN previous_achievement decimal(6,2) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE performance_reports ADD COLUMN performance_status varchar(30) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE performance_reports ADD COLUMN implementation_progress decimal(5,2) NULL`,
    );
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN evidence_refs json NULL`);
    await queryRunner.query(`ALTER TABLE performance_reports ADD COLUMN remarks text NULL`);

    await queryRunner.query(`ALTER TABLE action_plan_activities ADD COLUMN start_date date NULL`);
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN completion_notes text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN completed_at datetime NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE kpi_measurements ADD COLUMN supersedes_id varchar(36) NULL`,
    );

    await queryRunner.query(`ALTER TABLE documents ADD COLUMN milestone varchar(220) NULL`);

    for (const perm of DEPT_HEAD_PERMISSIONS) {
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
        [perm.resource, perm.action, DEPT_HEAD_ROLE],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const perm of DEPT_HEAD_PERMISSIONS) {
      await queryRunner.query(
        `DELETE rp FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE r.name = ? AND p.resource = ? AND p.action = ?`,
        [DEPT_HEAD_ROLE, perm.resource, perm.action],
      );
      await queryRunner.query(
        `DELETE p FROM permissions p
         LEFT JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE p.resource = ? AND p.action = ? AND rp.id IS NULL`,
        [perm.resource, perm.action],
      );
    }

    await queryRunner.query(`ALTER TABLE documents DROP COLUMN milestone`);

    await queryRunner.query(`ALTER TABLE kpi_measurements DROP COLUMN supersedes_id`);

    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN completed_at`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN completion_notes`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN start_date`);

    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN remarks`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN evidence_refs`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN implementation_progress`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN performance_status`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN previous_achievement`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN baseline_value`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN reporting_date`);
    await queryRunner.query(`ALTER TABLE performance_reports DROP COLUMN reporting_officer`);
  }
}
