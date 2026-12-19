import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';

async function verifyTiDBConnection() {
  const host = process.env.DB_HOST;
  const port = Number(process.env.DB_PORT || 4000);
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const targetDb = process.env.DB_DATABASE || 'hu_spms';
  const caPath = path.resolve(process.cwd(), process.env.DB_SSL_CA_PATH || './certs/ca.pem');

  if (!host || !user || !password) {
    console.error('ERROR: Missing DB_HOST, DB_USER, or DB_PASSWORD in backend .env');
    process.exit(1);
  }
  if (!fs.existsSync(caPath)) {
    console.error(`ERROR: SSL CA certificate not found at ${caPath}`);
    process.exit(1);
  }

  console.log(`Connecting securely to TiDB Cloud: ${host}:${port} (CA verified: ${path.basename(caPath)})`);

  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      ssl: {
        ca: fs.readFileSync(caPath, 'utf8'),
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
      },
      connectTimeout: 15000,
    });

    const [versionRows] = await connection.query('SELECT VERSION() AS version');
    console.log('1. Server Version:', versionRows[0].version);

    const [dbs] = await connection.query('SHOW DATABASES');
    const dbNames = dbs.map((r) => Object.values(r)[0]);
    console.log('2. Available Databases:', dbNames.join(', '));

    if (!dbNames.includes(targetDb)) {
      console.log(`3. Database "${targetDb}" does not exist yet. Creating with utf8mb4...`);
      await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${targetDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    }

    await connection.query(`USE \`${targetDb}\``);
    const [selectedDbRows] = await connection.query('SELECT DATABASE() AS current_db');
    console.log('4. Selected Database:', selectedDbRows[0].current_db);

    // Verify table creation & drop permissions
    await connection.query(
      'CREATE TABLE IF NOT EXISTS _hu_spms_verify_conn (id INT PRIMARY KEY, checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'
    );
    console.log('5. Table creation permission: VERIFIED');

    // Verify transaction support
    await connection.beginTransaction();
    await connection.query('INSERT INTO _hu_spms_verify_conn (id) VALUES (1) ON DUPLICATE KEY UPDATE id = 1');
    await connection.commit();
    console.log('6. Transaction support (BEGIN / COMMIT): VERIFIED');

    await connection.query('DROP TABLE IF EXISTS _hu_spms_verify_conn');
    console.log('7. Cleanup & TLS validation (rejectUnauthorized: true): PASSED');
  } catch (err) {
    console.error('CONNECTION VERIFICATION FAILED:', err.code || err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

verifyTiDBConnection();
