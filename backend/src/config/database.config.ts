import { registerAs } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';

export function buildTiDbSslConfig() {
  const caEnvPath = process.env.DB_SSL_CA_PATH || './certs/ca.pem';
  const resolvedPath = path.resolve(process.cwd(), caEnvPath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(
      `TiDB Cloud SSL CA certificate not found at "${resolvedPath}". Configure DB_SSL_CA_PATH.`
    );
  }

  return {
    ca: fs.readFileSync(resolvedPath, 'utf8'),
    rejectUnauthorized: true,
    minVersion: 'TLSv1.2' as const,
  };
}

export const databaseConfig = registerAs('database', () => ({
  type: 'mysql' as const,
  host: process.env.DB_HOST || 'gateway01.eu-central-1.prod.aws.tidbcloud.com',
  port: Number(process.env.DB_PORT || 4000),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE || 'hu_spms',
  ssl: buildTiDbSslConfig(),
  connectTimeout: 20000,
  synchronize: false,
  migrationsRun: false,
  logging: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : false,
  charset: 'utf8mb4',
}));
