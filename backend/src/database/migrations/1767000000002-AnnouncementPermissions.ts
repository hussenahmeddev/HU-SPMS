import { MigrationInterface, QueryRunner } from 'typeorm';

export class AnnouncementPermissions1767000000002 implements MigrationInterface {
  name = 'AnnouncementPermissions1767000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO permissions (id, name, resource, action, description)
      VALUES (
        '00000000-0000-4000-8000-000000000002',
        'announcements.update',
        'announcements',
        'update',
        'Allow updating and publishing announcements'
      )
      ON DUPLICATE KEY UPDATE name = VALUES(name)
    `);

    await queryRunner.query(`
      INSERT INTO role_permissions (id, role_id, permission_id)
      SELECT '00000000-0000-4000-8000-000000000002', r.id, p.id
      FROM roles r
      JOIN permissions p ON p.resource = 'announcements' AND p.action = 'update'
      WHERE r.name = 'UNIVERSITY_PRESIDENT_VICE_PRESIDENT'
      AND NOT EXISTS (
        SELECT 1 FROM role_permissions rp
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
      )
    `);

    await queryRunner.query(`
      INSERT INTO role_permissions (id, role_id, permission_id)
      SELECT '00000000-0000-4000-8000-000000000003', r.id, p.id
      FROM roles r
      JOIN permissions p ON p.resource = 'announcements' AND p.action = 'update'
      WHERE r.name = 'STRATEGIC_PLANNING_DEVELOPMENT_OFFICE'
      AND NOT EXISTS (
        SELECT 1 FROM role_permissions rp
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM role_permissions WHERE permission_id = '00000000-0000-4000-8000-000000000002'`,
    );
    await queryRunner.query(
      `DELETE FROM permissions WHERE id = '00000000-0000-4000-8000-000000000002'`,
    );
  }
}