import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reconciles the University President / Vice President role permissions with the
 * executive workspace: review access for plans and reports, pillar visibility,
 * decision follow-up updates and announcement lifecycle management.
 *
 * Idempotent: safe to run against databases that were seeded with an older
 * permission map (INSERT IGNORE relies on the unique indexes on
 * permissions(resource, action) and role_permissions(role_id, permission_id)).
 */
const EXECUTIVE_PERMISSIONS: Array<{ resource: string; action: string; description: string }> = [
  { resource: 'strategic_plans', action: 'review', description: 'Allow reviewing strategic plans' },
  { resource: 'pillars', action: 'view', description: 'Allow viewing strategic pillars' },
  { resource: 'reports', action: 'review', description: 'Allow reviewing and returning performance reports' },
  { resource: 'decision_support', action: 'update', description: 'Allow updating decision briefs and follow-up actions' },
  { resource: 'decision_support', action: 'export', description: 'Allow exporting decision support records' },
  { resource: 'announcements', action: 'update', description: 'Allow updating and publishing announcements' },
  { resource: 'notifications', action: 'update', description: 'Allow updating notification state' },
];

const PRESIDENT_ROLE = 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT';

export class ExecutivePermissions1767000000003 implements MigrationInterface {
  name = 'ExecutivePermissions1767000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const perm of EXECUTIVE_PERMISSIONS) {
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
        [perm.resource, perm.action, PRESIDENT_ROLE],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const perm of EXECUTIVE_PERMISSIONS) {
      await queryRunner.query(
        `DELETE rp FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE r.name = ? AND p.resource = ? AND p.action = ?`,
        [PRESIDENT_ROLE, perm.resource, perm.action],
      );
      // Remove permissions introduced by this migration only when no role references them.
      await queryRunner.query(
        `DELETE p FROM permissions p
         LEFT JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE p.resource = ? AND p.action = ? AND rp.id IS NULL`,
        [perm.resource, perm.action],
      );
    }
  }
}
