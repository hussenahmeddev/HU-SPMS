import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds structured follow-up fields to executive decision records so decision
 * history can track meeting references, assigned actions and deadlines
 * separately from free-text comments.
 */
export class DecisionFollowUpFields1767000000004 implements MigrationInterface {
  name = 'DecisionFollowUpFields1767000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE decision_records ADD COLUMN meeting_reference varchar(160) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE decision_records ADD COLUMN assigned_action text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE decision_records ADD COLUMN due_date varchar(20) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE decision_records DROP COLUMN due_date`);
    await queryRunner.query(`ALTER TABLE decision_records DROP COLUMN assigned_action`);
    await queryRunner.query(`ALTER TABLE decision_records DROP COLUMN meeting_reference`);
  }
}
