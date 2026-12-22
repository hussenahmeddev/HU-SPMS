import { MigrationInterface, QueryRunner } from 'typeorm';

export class AnnouncementLifecycle1767000000001 implements MigrationInterface {
  name = 'AnnouncementLifecycle1767000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE announcements ADD COLUMN created_at DATETIME NULL`);
    await queryRunner.query(
      `ALTER TABLE announcements ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED'`,
    );
    await queryRunner.query(`ALTER TABLE announcements ADD COLUMN scheduled_at DATETIME NULL`);
    await queryRunner.query(
      `UPDATE announcements SET created_at = published_at WHERE created_at IS NULL AND published_at IS NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE announcements SET status = 'PUBLISHED' WHERE published_at IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE announcements MODIFY published_at DATETIME NULL`);
    await queryRunner.query(
      `ALTER TABLE announcements MODIFY status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'`,
    );
    await queryRunner.query(
      `ALTER TABLE announcements ADD INDEX idx_announcement_status (status, published_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE announcements DROP INDEX idx_announcement_status`);
    await queryRunner.query(
      `UPDATE announcements SET published_at = created_at WHERE published_at IS NULL AND created_at IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE announcements MODIFY published_at DATETIME NOT NULL`);
    await queryRunner.query(`ALTER TABLE announcements MODIFY status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED'`);
    await queryRunner.query(`ALTER TABLE announcements DROP COLUMN scheduled_at`);
    await queryRunner.query(`ALTER TABLE announcements DROP COLUMN created_at`);
    await queryRunner.query(`ALTER TABLE announcements DROP COLUMN status`);
  }
}