# HU-SPMS Backend & TiDB Cloud Database

Enterprise NestJS + TypeORM + TiDB Cloud (MySQL-compatible) backend for **Haramaya University Strategic Planning, Performance Monitoring, Evaluation and Decision Support System (HU-SPMS)**.

## 1. TiDB Cloud & MySQL Workbench Connection

- **Host:** `gateway01.eu-central-1.prod.aws.tidbcloud.com`
- **Port:** `4000`
- **Database:** `hu_spms` (created with `utf8mb4_unicode_ci`)
- **SSL Mode:** `REQUIRED` (`rejectUnauthorized: true`, TLSv1.2+)
- **CA Path:** `certs/ca.pem` (copied from downloaded TiDB Cloud CA bundle; ignored from Git)

### Verify Connection & Run Migrations / Seed

```powershell
cd "c:\Users\user three\Downloads\Final Year project\HU-SPMS\backend"
npm.cmd run db:verify
npm.cmd run migration:run
npm.cmd run seed
npm.cmd test
npm.cmd run build
npm.cmd run start:dev
```

## 2. Entity Relationship Overview

```mermaid
erDiagram
    organizational_units ||--o{ organizational_units : "parent_id"
    organizational_units ||--o{ users : "org_unit_id"
    users ||--o{ user_roles : "user_id"
    roles ||--o{ user_roles : "role_id"
    roles ||--o{ role_permissions : "role_id"
    permissions ||--o{ role_permissions : "permission_id"

    strategic_plans ||--o{ strategic_pillars : "strategic_plan_id"
    strategic_pillars ||--o{ strategic_objectives : "pillar_id"
    strategic_objectives ||--o{ action_plans : "objective_id"
    action_plans ||--o{ action_plan_activities : "action_plan_id"
    strategic_objectives ||--o{ kpis : "objective_id"
    kpis ||--o{ kpi_measurements : "kpi_id"
    kpis ||--o{ performance_reports : "kpi_id"
    performance_reports ||--o{ report_versions : "report_id"
    performance_reports ||--o{ report_reviews : "report_id"

    donors ||--o{ donor_projects : "donor_id"
    donor_projects ||--o{ project_expenditures : "project_id"
    donor_projects ||--o{ project_physical_accomplishments : "project_id"

    audit_findings ||--o{ corrective_actions : "finding_id"
    surveys ||--o{ survey_questions : "survey_id"
    surveys ||--o{ survey_responses : "survey_id"
```

## 3. Swagger & API Contract

- Swagger OpenAPI Docs: `http://localhost:5000/api/docs`
- Versioned REST Prefix: `http://localhost:5000/api/v1`
- Response Envelope:
  - Success: `{ "success": true, "message": "...", "data": ..., "meta": { ... } }`
  - Error: `{ "success": false, "message": "...", "errors": [...], "statusCode": 4xx }`

## 4. Connecting the React Frontend

To switch the React frontend from its isolated development mock adapter to this live NestJS + TiDB Cloud backend, update `HU-SPMS/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000
VITE_USE_MOCK_API=false
```

> **Security Reminder:** Never commit `.env` or `certs/ca.pem`. Rotate your TiDB Cloud database password in the TiDB Cloud Console before sharing or deploying to production.
