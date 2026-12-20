import 'dotenv/config';
import { spawn } from 'node:child_process';

const PORT = 5055;
const BASE = `http://localhost:${PORT}/api/v1`;

async function waitForServer(maxWaitMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`http://localhost:${PORT}/api/docs`);
      if (res.ok) return true;
    } catch {
      // waiting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Backend server did not start in time');
}

async function run() {
  const proc = spawn('node', ['-r', './register-paths.cjs', 'dist-server/main'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer();
    console.log('Live NestJS server booted on port', PORT);

    // 1. Login as SPDO
    const spdoLogin = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'spdo@haramaya.edu.et', password: 'HuSpmsDev@2026' }),
    });
    const spdoBody = await spdoLogin.json();
    if (!spdoLogin.ok || !spdoBody.data?.token) {
      throw new Error(`SPDO login failed: ${JSON.stringify(spdoBody)}`);
    }
    console.log('1. SPDO JWT Login against TiDB Cloud: PASSED');

    // 2. Fetch SPDO dashboard from TiDB Cloud
    const spdoDash = await fetch(`${BASE}/dashboard/strategic-planning`, {
      headers: { Authorization: `Bearer ${spdoBody.data.token}` },
    });
    const dashBody = await spdoDash.json();
    if (!spdoDash.ok || !dashBody.success) {
      throw new Error(`SPDO dashboard failed: ${JSON.stringify(dashBody)}`);
    }
    console.log(
      `2. SPDO Live TiDB Dashboard: PASSED (Plans=${dashBody.data.totalPlans}, KPIs=${dashBody.data.totalKpis}, AvgKPI=${dashBody.data.averageKpiAchievement}%)`
    );

    // 3. Login as Student and verify 403 block on /dashboard/admin
    const stuLogin = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@student.haramaya.edu.et', password: 'HuSpmsDev@2026' }),
    });
    const stuBody = await stuLogin.json();
    const adminAttempt = await fetch(`${BASE}/dashboard/admin`, {
      headers: { Authorization: `Bearer ${stuBody.data.token}` },
    });
    if (adminAttempt.status !== 403) {
      throw new Error(`Expected 403 for Student on /dashboard/admin, got ${adminAttempt.status}`);
    }
    console.log('3. RBAC 403 enforcement (Student blocked from Admin API): PASSED');
  } finally {
    proc.kill();
  }
}

run().catch((err) => {
  console.error('LIVE API VERIFICATION FAILED:', err.message);
  process.exit(1);
});
