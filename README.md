# HU-SPMS — Haramaya University Strategic Planning, Performance Monitoring, Evaluation and Decision Support System

**HU-SPMS** is a full-stack enterprise web platform built for **Haramaya University** to manage institutional strategic planning, action plans, KPI monitoring, quarterly/midterm/annual performance reporting, donor-funded project tracking, internal auditing, executive decision support, and student engagement.

---

## Architecture Overview

| Layer | Technology Stack | Location |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, SheetJS (`xlsx`) | [`./src/`](./src/) |
| **Backend** | NestJS 10, TypeScript, TypeORM, `mysql2`, JWT + Refresh Token Rotation, RBAC & Org-Scope Guards, Swagger, PDFKit, Multer | [`./backend/src/`](./backend/src/) |
| **Database** | TiDB Cloud (MySQL-compatible serverless cluster) with mandatory TLS (`rejectUnauthorized: true`) & 48 normalized tables | `hu_spms` on TiDB Cloud |

---

## Eight Core Actors & Role-Based Workspaces

1. **System Administrator** (`/admin`) — User lifecycle, 8-role RBAC permission matrix, organizational hierarchy (University → Colleges/Directorates → Departments/Offices), reporting cycles, system configuration, integration adapters, audit logs & monitoring.
2. **University President / Vice President** (`/executive`) — Executive oversight, strategic pillar progress, college/directorate performance comparison, donor portfolio risks, and decision support directives.
3. **Strategic Planning & Development Office (SPDO)** (`/planning`) — Strategic plan lifecycle (`Draft → Review → Approved → Published`), hierarchy cascade visualizer, KPI library & measurements, action plans, report review/consolidation, centralized PDF/Excel/CSV report generation, and student engagement.
4. **College Dean / Directorate Head** (`/dean`) — Subordinate department coordination, unit KPIs, department submission review (`Approve` / `Return`), and evidence verification.
5. **Department Head / Performance Focal Person** (`/department`) — Operational KPI measurements, activities/milestones, evidence uploads, and draft/submit/resubmit quarterly, midterm & annual reports.
6. **Donor Project Coordinator** (`/donor`) — Donor partner registry, funded project tracking, budget/expenditure logging, and side-by-side **Planned vs Actual Physical Implementation** monitoring.
7. **Internal Auditor / Evaluator** (`/auditor`) — Read-only inspection of submitted & approved reports, evidence verification, audit findings, corrective action closure, and immutable audit trail.
8. **Student** (`/student`) — Published strategic plans, active campus surveys, suggestion submission with official response tracking, consultations, and public announcements.

---

## Official Minimum Requirements Implemented

1. **Quarterly, Midterm & Annual Planning & Accomplishment Reports** (draft, save, submit, return, resubmit, approve, version snapshots, and report preview).
2. **Strategic & Action Plan Design** (`Strategic Plan → Pillars → Objectives → KPIs → Action Plans → Activities → Accomplishments`).
3. **University Performance Compilation & Analysis** across colleges, directorates, and departments.
4. **KPI Monitoring Engine** supporting `PERCENTAGE`, `NUMBER`, `CURRENCY`, `BINARY`, and `MILESTONE` indicators, higher/lower-is-better calculation rules, and preserved measurement history.
5. **External System Integration Interfaces** prepared for HRIS, SIS, IFMIS/FMS, and LMS adapters without fabricated sync results.
6. **Executive Decision Support System** distinguishing verified institutional facts from AI-assisted synthesis, with follow-up unit assignment.
7. **Dynamic Role-Specific Dashboards** with academic year, reporting period, and organizational unit filters.
8. **Work Unit & Donor Project Monitoring** separating financial expenditure from physical accomplishments.
9. **Centralized Report Generation Center** exporting university-branded PDF, Excel (`.xlsx`), and CSV reports.

---

## Quick Start

### 1. Database Setup (TiDB Cloud + MySQL Workbench)

1. Copy `backend/.env.example` to `backend/.env` and configure your TiDB Cloud credentials and CA certificate path (`DB_SSL_CA_PATH=./certs/ca.pem`).
2. Place your downloaded TiDB Cloud root CA certificate at `backend/certs/ca.pem` (ignored by Git).
3. Verify TLS connectivity, run migrations, and seed the database:

```powershell
cd "HU-SPMS\backend"
npm.cmd install
npm.cmd run db:verify
npm.cmd run migration:run
npm.cmd run seed
```

#### Inspecting Tables in MySQL Workbench
- Open your **HU-SPMS Cloud** connection (`Use SSL: Require`, CA File selected).
- In the bottom-left Navigator, switch from **Administration** to the **Schemas** tab and click **Refresh (`↻`)**.
- Expand **`hu_spms` → `Tables`**, or open a SQL tab and run:
  ```sql
  USE hu_spms;
  SHOW TABLES;
  ```

### 2. Start Backend API (`http://localhost:5000`)

```powershell
cd "HU-SPMS\backend"
npm.cmd run start:dev
```

- **REST API Base:** `http://localhost:5000/api/v1`
- **Swagger OpenAPI Docs:** `http://localhost:5000/api/docs`

### 3. Start Frontend (`http://localhost:5173`)

Copy `.env.example` to `.env` in `HU-SPMS/`:

```env
# Isolated development mock mode (no backend required)
VITE_API_BASE_URL=
VITE_USE_MOCK_API=true

# Or connect directly to the live NestJS + TiDB Cloud backend:
# VITE_API_BASE_URL=http://localhost:5000
# VITE_USE_MOCK_API=false
```

Then run:

```powershell
cd "HU-SPMS"
npm.cmd install
npm.cmd run dev
```

---

## Automated Tests & Production Builds

### Frontend (Vitest + TypeScript + Vite)
```powershell
cd "HU-SPMS"
npm.cmd test
npm.cmd run build
```

### Backend (Jest + NestJS Build)
```powershell
cd "HU-SPMS\backend"
npm.cmd test
npm.cmd run build
```

---

## Security Notes
- Never commit `.env` files, database passwords, JWT secrets, or `certs/*.pem` files to Git.
- Rotate TiDB Cloud credentials before production deployment and set `NODE_ENV=production`, `synchronize: false`, and strong 64-character `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` values.
- For detailed backend entity-relationship diagrams and API conventions, see [`backend/README.md`](./backend/README.md).
