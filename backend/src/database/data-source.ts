import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildTiDbSslConfig } from '../config/database.config';
import * as IdentityEntities from './entities/identity.entities';
import * as OrgEntities from './entities/organization.entities';
import * as PlanningEntities from './entities/planning.entities';
import * as KpiReportingEntities from './entities/kpi-reporting.entities';
import * as DonorAuditEntities from './entities/donor-audit-engagement.entities';
import * as StudentEngagementEntities from './entities/student-engagement.entities';

export const ALL_ENTITIES = [
  ...Object.values(IdentityEntities),
  ...Object.values(OrgEntities),
  ...Object.values(PlanningEntities),
  ...Object.values(KpiReportingEntities),
  ...Object.values(DonorAuditEntities),
  ...Object.values(StudentEngagementEntities),
];

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST || 'gateway01.eu-central-1.prod.aws.tidbcloud.com',
  port: Number(process.env.DB_PORT || 4000),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE || 'hu_spms',
  ssl: buildTiDbSslConfig(),
  synchronize: false,
  migrationsRun: false,
  logging: ['error'],
  charset: 'utf8mb4',
  entities: ALL_ENTITIES,
  migrations: ['src/database/migrations/*.ts'],
});
