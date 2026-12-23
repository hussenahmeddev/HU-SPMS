import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds SPDO planning and engagement fields:
 * - strategic plan vision, mission, goals and reviewer comments
 * - plan version snapshots
 * - objective baselines and deadlines
 * - activity progress, evidence and verification metadata
 * - survey creator attribution
 */
export class SpdoPlanningFields1767000000005 implements MigrationInterface {
  name = 'SpdoPlanningFields1767000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE strategic_plans ADD COLUMN vision text NULL`);
    await queryRunner.query(`ALTER TABLE strategic_plans ADD COLUMN mission text NULL`);
    await queryRunner.query(`ALTER TABLE strategic_plans ADD COLUMN goals json NULL`);
    await queryRunner.query(`ALTER TABLE strategic_plans ADD COLUMN review_comment text NULL`);
    await queryRunner.query(`ALTER TABLE strategic_plan_versions ADD COLUMN snapshot_json json NULL`);
    await queryRunner.query(
      `ALTER TABLE strategic_objectives ADD COLUMN baseline_percent decimal(5,2) NULL`,
    );
    await queryRunner.query(`ALTER TABLE strategic_objectives ADD COLUMN deadline date NULL`);
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN progress_percent decimal(5,2) DEFAULT 0`,
    );
    await queryRunner.query(`ALTER TABLE action_plan_activities ADD COLUMN evidence_json json NULL`);
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN verified_by_id varchar(36) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE action_plan_activities ADD COLUMN verified_at datetime NULL`,
    );
    await queryRunner.query(`ALTER TABLE surveys ADD COLUMN created_by_id varchar(36) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE surveys DROP COLUMN created_by_id`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN verified_at`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN verified_by_id`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN evidence_json`);
    await queryRunner.query(`ALTER TABLE action_plan_activities DROP COLUMN progress_percent`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN deadline`);
    await queryRunner.query(`ALTER TABLE strategic_objectives DROP COLUMN baseline_percent`);
    await queryRunner.query(`ALTER TABLE strategic_plan_versions DROP COLUMN snapshot_json`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN review_comment`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN goals`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN mission`);
    await queryRunner.query(`ALTER TABLE strategic_plans DROP COLUMN vision`);
  }
}
