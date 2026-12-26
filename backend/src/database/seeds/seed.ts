import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { AppDataSource } from '../data-source';
import {
  AccountStatus,
  AuditSeverity,
  CoreActorRole,
  CorrectiveActionStatus,
  FindingStatus,
  KpiDirection,
  KpiMeasurementType,
  OrgUnitType,
  PeriodStatus,
  ProjectStatus,
  ReportStatus,
  ReportingPeriodType,
  StrategicPlanStatus,
  VerificationStatus,
} from '../../common/enums/domain.enums';
import {
  PermissionEntity,
  RoleEntity,
  RolePermissionEntity,
  UserEntity,
  UserRoleEntity,
} from '../entities/identity.entities';
import {
  AcademicYearEntity,
  OrgUnitEntity,
  OrgUnitTypeEntity,
  ReportingPeriodEntity,
  StrategicPeriodEntity,
} from '../entities/organization.entities';
import {
  ActionPlanActivityEntity,
  ActionPlanEntity,
  StrategicObjectiveEntity,
  StrategicPillarEntity,
  StrategicPlanEntity,
  StrategicPriorityEntity,
} from '../entities/planning.entities';
import {
  KpiCategoryEntity,
  KpiEntity,
  KpiMeasurementEntity,
  PerformanceReportEntity,
} from '../entities/kpi-reporting.entities';
import {
  AnnouncementEntity,
  AuditAssignmentEntity,
  AuditFindingEntity,
  AuditScheduleEntity,
  AuditScopeEntity,
  CorrectiveActionEntity,
  DecisionRecordEntity,
  DonorEntity,
  DonorProjectEntity,
  IntegrationSourceEntity,
  NotificationEntity,
  SuggestionEntity,
  SurveyEntity,
  SurveyQuestionEntity,
  SystemSettingEntity,
} from '../entities/donor-audit-engagement.entities';
import {
  EngagementActivityEntity,
  StudentProfileEntity,
} from '../entities/student-engagement.entities';

const ROLE_DESCRIPTIONS: Record<CoreActorRole, string> = {
  [CoreActorRole.SYSTEM_ADMINISTRATOR]: 'System administration, RBAC policies, org units, reporting cycles & integrations',
  [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT]: 'Institutional executive oversight & decision support',
  [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE]: 'Central strategic planning, KPI governance, reporting consolidation & analytics',
  [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD]: 'College or directorate oversight and subordinate unit report review',
  [CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON]: 'Department KPI actuals, action plan activities, evidence & report submission',
  [CoreActorRole.DONOR_PROJECT_COORDINATOR]: 'Donor grants, budget allocations, expenditures & physical milestones',
  [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR]: 'Independent report inspection, evidence verification, findings & corrective actions',
  [CoreActorRole.STUDENT]: 'Public strategic plans, campus surveys, suggestions & announcements',
};

const ROLE_PERMISSIONS_MAP: Record<CoreActorRole, string[]> = {
  [CoreActorRole.SYSTEM_ADMINISTRATOR]: [
    'users:view', 'users:create', 'users:update', 'users:delete', 'users:approve', 'users:export',
    'roles:view', 'roles:create', 'roles:update',
    'org_units:view', 'org_units:create', 'org_units:update',
    'reporting_cycles:view', 'reporting_cycles:create', 'reporting_cycles:update',
    'system_config:view', 'system_config:update',
    'audit_logs:view', 'audit_logs:export',
    'integrations:view', 'integrations:create', 'integrations:update',
    'notifications:view', 'notifications:update',
  ],
  [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT]: [
    'strategic_plans:view', 'strategic_plans:review', 'strategic_plans:approve', 'strategic_plans:export',
    'pillars:view', 'objectives:view', 'action_plans:view', 'kpis:view', 'kpis:export',
    'reports:view', 'reports:review', 'reports:approve', 'reports:export',
    'org_units:view', 'donor_projects:view', 'donor_projects:review', 'donor_projects:approve', 'donor_projects:export',
    'decision_support:view', 'decision_support:create', 'decision_support:update', 'decision_support:approve', 'decision_support:export',
    'audit_planning:view', 'audit_planning:approve',
    'audit_reports:view', 'audit_reports:review', 'audit_reports:approve',
    'suggestions:view', 'suggestions:review',
    'consultations:view', 'consultations:create', 'consultations:update',
    'announcements:view', 'announcements:create', 'announcements:update',
    'notifications:view', 'notifications:update',
  ],
  [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE]: [
    'strategic_plans:view', 'strategic_plans:create', 'strategic_plans:update', 'strategic_plans:submit', 'strategic_plans:approve', 'strategic_plans:export',
    'pillars:view', 'pillars:create', 'pillars:update',
    'objectives:view', 'objectives:create', 'objectives:update',
    'action_plans:view', 'action_plans:create', 'action_plans:update',
    'kpis:view', 'kpis:create', 'kpis:update', 'kpis:export',
    'reports:view', 'reports:create', 'reports:review', 'reports:approve', 'reports:export',
    'reporting_cycles:view', 'reporting_cycles:create', 'reporting_cycles:update',
    'org_units:view', 'donor_projects:view', 'donor_projects:review', 'donor_projects:approve', 'donor_projects:export',
    'decision_support:view', 'decision_support:create',
    'audit_reports:view', 'audit_reports:review',
    'surveys:view', 'surveys:create', 'suggestions:view', 'suggestions:review',
    'consultations:view', 'consultations:create', 'consultations:update',
    'announcements:view', 'announcements:create', 'notifications:view',
  ],
  [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD]: [
    'org_units:view', 'org_units:update', 'users:view', 'strategic_plans:view', 'objectives:view', 'objectives:update',
    'action_plans:view', 'action_plans:create', 'action_plans:update', 'action_plans:review',
    'kpis:view', 'kpis:update', 'kpis:export',
    'reports:view', 'reports:create', 'reports:submit', 'reports:review', 'reports:approve', 'reports:export',
    'evidence:view', 'evidence:create', 'evidence:review',
    'audit_findings:view', 'audit_findings:update',
    'corrective_actions:view', 'corrective_actions:update',
    'suggestions:view', 'suggestions:review',
    'consultations:view', 'consultations:create', 'consultations:update', 'notifications:view',
  ],
  [CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON]: [
    'org_units:view', 'strategic_plans:view', 'objectives:view',
    'action_plans:view', 'action_plans:create', 'action_plans:update',
    'kpis:view', 'kpis:update',
    'reports:view', 'reports:create', 'reports:update', 'reports:submit', 'reports:export',
    'evidence:view', 'evidence:create',
    'audit_findings:view', 'audit_findings:update',
    'corrective_actions:view', 'corrective_actions:update',
    'suggestions:view', 'suggestions:review', 'notifications:view',
  ],
  [CoreActorRole.DONOR_PROJECT_COORDINATOR]: [
    'donor_projects:view', 'donor_projects:create', 'donor_projects:update', 'donor_projects:submit', 'donor_projects:export',
    'action_plans:view', 'action_plans:create', 'action_plans:update',
    'reports:view', 'reports:create', 'reports:update', 'reports:submit', 'reports:export',
    'evidence:view', 'evidence:create', 'evidence:update', 'kpis:view', 'kpis:update',
    'audit_findings:view', 'audit_findings:update', 'corrective_actions:view', 'corrective_actions:update',
    'notifications:view',
  ],
  [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR]: [
    'strategic_plans:view', 'objectives:view', 'action_plans:view', 'kpis:view',
    'reports:view', 'reports:review', 'reports:export',
    'evidence:view', 'evidence:review', 'evidence:approve',
    'audit_planning:view', 'audit_planning:create', 'audit_planning:update', 'audit_planning:approve',
    'audit_findings:view', 'audit_findings:create', 'audit_findings:update', 'audit_findings:approve', 'audit_findings:export',
    'corrective_actions:view', 'corrective_actions:create', 'corrective_actions:update', 'corrective_actions:approve',
    'audit_reports:view', 'audit_reports:create', 'audit_reports:update', 'audit_reports:submit', 'audit_reports:export',
    'audit_logs:view', 'audit_logs:export', 'donor_projects:view', 'donor_projects:review', 'notifications:view',
  ],
  [CoreActorRole.STUDENT]: [
    'strategic_plans:view', 'pillars:view', 'objectives:view',
    'surveys:view', 'surveys:submit',
    'suggestions:view', 'suggestions:create',
    'consultations:view', 'consultations:register',
    'announcements:view', 'notifications:view', 'notifications:update',
  ],
};

async function runSeed() {
  await AppDataSource.initialize();
  console.log('Connected to TiDB Cloud for seeding...');

  const isDev = process.env.NODE_ENV !== 'production';

  await AppDataSource.transaction(async (em) => {
    // 1. Roles
    const roleMap = new Map<CoreActorRole, RoleEntity>();
    for (const roleName of Object.values(CoreActorRole)) {
      let role = await em.findOne(RoleEntity, { where: { name: roleName } });
      if (!role) {
        role = em.create(RoleEntity, {
          id: uuid(),
          name: roleName,
          description: ROLE_DESCRIPTIONS[roleName],
          isActive: true,
        });
        await em.save(role);
      }
      roleMap.set(roleName, role);
    }

    // 2. Permissions & Role-Permission links
    const allPermKeys = Array.from(new Set(Object.values(ROLE_PERMISSIONS_MAP).flat()));
    const permMap = new Map<string, PermissionEntity>();
    for (const key of allPermKeys) {
      const [resource, action] = key.split(':');
      let perm = await em.findOne(PermissionEntity, { where: { resource, action } });
      if (!perm) {
        perm = em.create(PermissionEntity, {
          id: uuid(),
          name: `${resource}.${action}`,
          resource,
          action,
          description: `Allow ${action} on ${resource}`,
        });
        await em.save(perm);
      }
      permMap.set(key, perm);
    }

    for (const [roleName, keys] of Object.entries(ROLE_PERMISSIONS_MAP)) {
      const role = roleMap.get(roleName as CoreActorRole)!;
      for (const key of keys) {
        const perm = permMap.get(key)!;
        const exists = await em.findOne(RolePermissionEntity, {
          where: { roleId: role.id, permissionId: perm.id },
        });
        if (!exists) {
          await em.save(
            em.create(RolePermissionEntity, { id: uuid(), roleId: role.id, permissionId: perm.id })
          );
        }
      }
    }

    // 3. Org Unit Types
    for (const type of Object.values(OrgUnitType)) {
      const exists = await em.findOne(OrgUnitTypeEntity, { where: { code: type } });
      if (!exists) {
        await em.save(em.create(OrgUnitTypeEntity, { id: uuid(), code: type, label: type }));
      }
    }

    // 4. Organizational Units (Template hierarchy)
    const ensureUnit = async (
      code: string,
      name: string,
      type: OrgUnitType,
      parentId: string | null,
      headName: string,
      staffCount: number
    ) => {
      let unit = await em.findOne(OrgUnitEntity, { where: { code } });
      if (!unit) {
        unit = em.create(OrgUnitEntity, {
          id: uuid(),
          code,
          name,
          type,
          parentId,
          headName,
          staffCount,
          isActive: true,
        });
        await em.save(unit);
      }
      return unit;
    };

    const hu = await ensureUnit('HU-00', 'Haramaya University (Main Campus)', OrgUnitType.UNIVERSITY, null, 'Office of the President', 4250);
    const cci = await ensureUnit('COL-CCI', 'College of Computing and Informatics', OrgUnitType.COLLEGE, hu.id, 'College Dean', 215);
    const caes = await ensureUnit('COL-CAES', 'College of Agriculture and Environmental Sciences', OrgUnitType.COLLEGE, hu.id, 'College Dean', 480);
    const spdoUnit = await ensureUnit('OFF-SPDO', 'Strategic Planning & Development Office', OrgUnitType.OFFICE, hu.id, 'SPDO Director', 28);
    const ictUnit = await ensureUnit('DIR-ICT', 'ICT Directorate', OrgUnitType.DIRECTORATE, hu.id, 'ICT Director', 92);
    const grantsUnit = await ensureUnit('DIR-GRT', 'Grants & Donor Projects Directorate', OrgUnitType.DIRECTORATE, hu.id, 'Grants Director', 24);
    const auditUnit = await ensureUnit('DIR-AUD', 'Internal Audit & Quality Assurance Directorate', OrgUnitType.DIRECTORATE, hu.id, 'Principal Auditor', 19);
    const seDept = await ensureUnit('DEP-SE', 'Department of Software Engineering', OrgUnitType.DEPARTMENT, cci.id, 'Department Head', 46);
    const csDept = await ensureUnit('DEP-CS', 'Department of Computer Science', OrgUnitType.DEPARTMENT, cci.id, 'Department Head', 52);

    // 5. Initial System Administrator from Environment Variables
    const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@haramaya.edu.et';
    const adminPass = process.env.INITIAL_ADMIN_PASSWORD;
    if (adminPass) {
      let adminUser = await em.findOne(UserEntity, { where: { email: adminEmail } });
      if (!adminUser) {
        adminUser = em.create(UserEntity, {
          id: uuid(),
          fullName: 'HU System Administrator',
          email: adminEmail,
          username: 'sysadmin',
          passwordHash: await bcrypt.hash(adminPass, 10),
          phone: '+251 25 553 0311',
          title: 'Chief Systems Administrator',
          status: AccountStatus.ACTIVE,
          orgUnitId: ictUnit.id,
        });
        await em.save(adminUser);
        await em.save(
          em.create(UserRoleEntity, {
            id: uuid(),
            userId: adminUser.id,
            roleId: roleMap.get(CoreActorRole.SYSTEM_ADMINISTRATOR)!.id,
          })
        );
      }
    }

    // 6. Academic & Strategic Periods
    let ay = await em.findOne(AcademicYearEntity, { where: { label: '2026/27 (2019 E.C.)' } });
    if (!ay) {
      ay = em.create(AcademicYearEntity, {
        id: uuid(),
        label: '2026/27 (2019 E.C.)',
        startDate: '2026-07-01',
        endDate: '2027-06-30',
        isCurrent: true,
      });
      await em.save(ay);
    }

    let spPeriod = await em.findOne(StrategicPeriodEntity, { where: { name: '2025-2030 Strategic Period' } });
    if (!spPeriod) {
      spPeriod = em.create(StrategicPeriodEntity, {
        id: uuid(),
        name: '2025-2030 Strategic Period',
        startYear: 2025,
        endYear: 2030,
        status: PeriodStatus.OPEN,
      });
      await em.save(spPeriod);
    }

    const ensurePeriod = async (name: string, periodType: ReportingPeriodType, startDate: string, endDate: string, deadline: string, status: PeriodStatus) => {
      let rp = await em.findOne(ReportingPeriodEntity, { where: { academicYearId: ay!.id, periodType, name } });
      if (!rp) {
        rp = em.create(ReportingPeriodEntity, {
          id: uuid(),
          academicYearId: ay!.id,
          strategicPeriodId: spPeriod!.id,
          name,
          periodType,
          startDate,
          endDate,
          submissionDeadline: deadline,
          status,
        });
        await em.save(rp);
      }
      return rp;
    };

    const q2Period = await ensurePeriod('FY 2026/27 Quarter 2', ReportingPeriodType.QUARTERLY, '2026-10-01', '2026-12-31', '2027-01-10', PeriodStatus.OPEN);
    await ensurePeriod('FY 2026/27 Midterm Review', ReportingPeriodType.MIDTERM, '2026-07-01', '2027-01-31', '2027-02-10', PeriodStatus.OPEN);
    await ensurePeriod('FY 2026/27 Annual Cycle', ReportingPeriodType.ANNUAL, '2026-07-01', '2027-06-30', '2027-07-15', PeriodStatus.UPCOMING);

    // 7. System Settings & Integration Adapters
    const defaultSettings = [
      ['universityName', 'Haramaya University'],
      ['shortName', 'HU-SPMS'],
      ['currentAcademicYear', '2026/27 (2019 E.C.)'],
      ['currentQuarter', 'Q2'],
      ['requireEvidenceOnSubmit', 'true'],
      ['allowAnonymousSuggestions', 'true'],
    ];
    for (const [k, v] of defaultSettings) {
      const exists = await em.findOne(SystemSettingEntity, { where: { settingKey: k } });
      if (!exists) {
        await em.save(em.create(SystemSettingEntity, { id: uuid(), settingKey: k, settingValue: v }));
      }
    }

    const adapters = [
      ['adapter_hu_hris_v2', 'Haramaya HRIS (Human Resource Information System)', 'HRIS'],
      ['adapter_hu_sis_v1', 'Haramaya SIS (Student Information System)', 'SIS'],
      ['adapter_hu_fms_v1', 'IFMIS / University Financial Management System', 'FMS'],
      ['adapter_hu_lms_rest', 'Haramaya e-Learning (Moodle LMS)', 'LMS'],
    ];
    for (const [key, name, type] of adapters) {
      const exists = await em.findOne(IntegrationSourceEntity, { where: { adapterKey: key } });
      if (!exists) {
        await em.save(
          em.create(IntegrationSourceEntity, {
            id: uuid(),
            adapterKey: key,
            name,
            systemType: type,
            status: 'NOT_CONFIGURED',
            notes: 'Ready for authorized institutional API endpoint binding.',
          })
        );
      }
    }

    // 8. Optional Development Demo Data (never run uncontrolled demo accounts in production)
    if (isDev) {
      const demoPassHash = await bcrypt.hash('HuSpmsDev@2026', 10);
      const demoUsers: Array<[string, string, CoreActorRole, string, string]> = [
        ['Prof. Executive Demo', 'president@haramaya.edu.et', CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT, hu.id, 'University President'],
        ['Dr. Planning Demo', 'spdo@haramaya.edu.et', CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, spdoUnit.id, 'Director of Strategic Planning'],
        ['Dr. Dean Demo', 'dean.cci@haramaya.edu.et', CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD, cci.id, 'College Dean'],
        ['Dept Focal Demo', 'head.se@haramaya.edu.et', CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON, seDept.id, 'Department Head'],
        ['Donor Coord Demo', 'donor.coord@haramaya.edu.et', CoreActorRole.DONOR_PROJECT_COORDINATOR, grantsUnit.id, 'Donor Project Coordinator'],
        ['Auditor Demo', 'auditor@haramaya.edu.et', CoreActorRole.INTERNAL_AUDITOR_EVALUATOR, auditUnit.id, 'Internal Auditor'],
        ['Student Demo', 'student@student.haramaya.edu.et', CoreActorRole.STUDENT, seDept.id, 'Student Representative'],
      ];

      const userByRole = new Map<CoreActorRole, UserEntity>();
      for (const [fullName, email, roleEnum, unitId, title] of demoUsers) {
        let u = await em.findOne(UserEntity, { where: { email } });
        if (!u) {
          u = em.create(UserEntity, {
            id: uuid(),
            fullName,
            email,
            passwordHash: demoPassHash,
            title,
            status: AccountStatus.ACTIVE,
            orgUnitId: unitId,
          });
          await em.save(u);
          await em.save(
            em.create(UserRoleEntity, { id: uuid(), userId: u.id, roleId: roleMap.get(roleEnum)!.id })
          );
        }
        userByRole.set(roleEnum, u);
      }

      // Strategic Plan -> Pillars -> Objectives -> Action Plans -> KPIs -> Reports
      let plan = await em.findOne(StrategicPlanEntity, { where: { code: 'HU-SP-2025' } });
      if (!plan) {
        plan = em.create(StrategicPlanEntity, {
          id: uuid(),
          code: 'HU-SP-2025',
          title: 'Haramaya University Strategic Plan (2025–2030)',
          periodLabel: '2025–2030',
          startYear: 2025,
          endYear: 2030,
          status: StrategicPlanStatus.PUBLISHED,
          versionLabel: 'v2.1',
          ownerUnitId: spdoUnit.id,
          summary: 'Transformative 5-year institutional roadmap for academic excellence, research, agricultural innovation & digital governance.',
          publishedAt: new Date(),
        });
        await em.save(plan);

        const pil1 = await em.save(em.create(StrategicPillarEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          code: 'P1',
          title: 'Academic Excellence & Student Success',
          description: 'Outcome-based curricula, digital labs, and graduate competency.',
          weightPercent: 35,
          leadUnitId: cci.id,
        }));
        const pil2 = await em.save(em.create(StrategicPillarEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          code: 'P2',
          title: 'Research, Innovation & Community Extension',
          description: 'Problem-solving agricultural, health & engineering research.',
          weightPercent: 35,
          leadUnitId: caes.id,
        }));
        const pil3 = await em.save(em.create(StrategicPillarEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          code: 'P3',
          title: 'Digital Governance & Financial Sustainability',
          description: 'Integrated university ERP, donor accountability & modern campus.',
          weightPercent: 30,
          leadUnitId: ictUnit.id,
        }));

        const obj1 = await em.save(em.create(StrategicObjectiveEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          pillarId: pil1.id,
          code: 'SO-1.1',
          title: 'Improve National Exit Exam & Practical Competency Pass Rates',
          description: 'Structured tutorials, mock exams and industry capstone reviews.',
          expectedOutcome: '>= 88% first-attempt pass rate across graduating cohorts',
          assignedUnitId: seDept.id,
          targetPercent: 88,
        }));
        const obj2 = await em.save(em.create(StrategicObjectiveEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          pillarId: pil2.id,
          code: 'SO-2.1',
          title: 'Scale Climate-Smart Agricultural Extension Packages',
          description: 'Deploy improved seed varieties across partner woredas.',
          expectedOutcome: '18,000 farmers reached with drought-resilient technologies',
          assignedUnitId: caes.id,
          targetPercent: 85,
        }));
        const obj3 = await em.save(em.create(StrategicObjectiveEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          pillarId: pil3.id,
          code: 'SO-3.1',
          title: 'Integrate Campus HRIS, SIS and Financial Systems via Unified API',
          description: 'Automate institutional telemetry into HU-SPMS.',
          expectedOutcome: '5 core systems connected via REST adapters',
          assignedUnitId: ictUnit.id,
          targetPercent: 90,
        }));

        const ap1 = await em.save(em.create(ActionPlanEntity, {
          id: uuid(),
          objectiveId: obj1.id,
          orgUnitId: seDept.id,
          title: 'Software Engineering Exit Exam & Capstone Excellence Plan',
          description: 'Q2 departmental operational action plan.',
          periodType: ReportingPeriodType.QUARTERLY,
          reportingPeriodId: q2Period.id,
          plannedStart: '2026-10-01',
          plannedEnd: '2026-12-31',
          budgetAllocatedEtb: 850000,
          progressPercent: 91,
          status: 'ACTIVE',
        }));

        await em.save(em.create(ActionPlanActivityEntity, {
          id: uuid(),
          actionPlanId: ap1.id,
          orgUnitId: seDept.id,
          responsibleUserId: userByRole.get(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)?.id || null,
          title: 'Conduct 3 Mock Exit Exams for Graduating Batch',
          milestone: '142 graduating students assessed',
          deliverable: 'Diagnostic performance sheet',
          targetValue: '3 sessions',
          actualValue: '3 sessions',
          dueDate: '2026-12-10',
          status: 'COMPLETED',
        }));

        const cat = await em.save(em.create(KpiCategoryEntity, {
          id: uuid(),
          name: 'Academic Excellence',
          description: 'Teaching, learning and graduate outcomes',
        }));

        const kpi1 = await em.save(em.create(KpiEntity, {
          id: uuid(),
          code: 'KPI-ACE-01',
          name: 'National Exit Exam First-Attempt Pass Rate',
          description: 'Percentage of graduating students passing national exit exam on first attempt.',
          categoryId: cat.id,
          objectiveId: obj1.id,
          orgUnitId: seDept.id,
          measurementUnit: '%',
          measurementType: KpiMeasurementType.PERCENTAGE,
          direction: KpiDirection.HIGHER_IS_BETTER,
          baselineValue: 78,
          annualTarget: 88,
          q1Target: 80,
          q2Target: 85,
          q3Target: 87,
          q4Target: 88,
          currentActual: 91.5,
          achievementPercent: 107.65,
        }));

        await em.save(em.create(KpiEntity, {
          id: uuid(),
          code: 'KPI-COM-01',
          name: 'Smallholder Farmers Reached via Extension',
          description: 'Number of farmers adopting improved varieties.',
          categoryId: cat.id,
          objectiveId: obj2.id,
          orgUnitId: caes.id,
          measurementUnit: 'farmers',
          measurementType: KpiMeasurementType.NUMBER,
          direction: KpiDirection.HIGHER_IS_BETTER,
          baselineValue: 11200,
          annualTarget: 18000,
          q1Target: 4000,
          q2Target: 9000,
          q3Target: 14000,
          q4Target: 18000,
          currentActual: 8650,
          achievementPercent: 96.11,
        }));

        await em.save(em.create(KpiEntity, {
          id: uuid(),
          code: 'KPI-GOV-01',
          name: 'Institutional Systems Integrated via Unified API',
          description: 'Milestone count of HRIS/SIS/FMS/LMS connectors operational.',
          categoryId: cat.id,
          objectiveId: obj3.id,
          orgUnitId: ictUnit.id,
          measurementUnit: 'systems',
          measurementType: KpiMeasurementType.MILESTONE,
          direction: KpiDirection.HIGHER_IS_BETTER,
          baselineValue: 1,
          annualTarget: 5,
          q1Target: 2,
          q2Target: 3,
          q3Target: 4,
          q4Target: 5,
          currentActual: 1,
          achievementPercent: 33.33,
        }));

        const deptUser = userByRole.get(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)!;
        await em.save(em.create(KpiMeasurementEntity, {
          id: uuid(),
          kpiId: kpi1.id,
          reportingPeriodId: q2Period.id,
          periodLabel: 'FY 2026/27 Q2',
          recordedValue: 91.5,
          targetValue: 85,
          achievementPercent: 107.65,
          recordedById: deptUser.id,
          notes: 'Verified exit exam mock cohort scores.',
        }));

        await em.save(em.create(PerformanceReportEntity, {
          id: uuid(),
          code: 'RPT-Q2-SE-001',
          title: 'Q2 Software Engineering Performance & Exit-Exam Readiness Report',
          reportType: ReportingPeriodType.QUARTERLY,
          reportingPeriodId: q2Period.id,
          reportingPeriodLabel: 'FY 2026/27 Quarter 2',
          orgUnitId: seDept.id,
          objectiveId: obj1.id,
          kpiId: kpi1.id,
          plannedTarget: 85,
          actualAchievement: 91.5,
          achievementPercent: 107.65,
          activitiesCompleted: 'Conducted 3 mock exit exams and 28 industry capstone evaluations.',
          challenges: 'Minor lab compute contention during exam week.',
          gapReasons: 'Exceeded Q2 target by 6.5 percentage points.',
          correctiveMeasures: 'Provisioning additional container runners for Q3.',
          narrativeSummary: 'Strong Q2 performance verified by department committee.',
          status: ReportStatus.SUBMITTED,
          preparedById: deptUser.id,
          submittedAt: new Date(),
        }));

        const donor = await em.save(em.create(DonorEntity, {
          id: uuid(),
          code: 'WB-ACE',
          name: 'World Bank (ACE II / Eastern & Southern Africa)',
          country: 'Multilateral',
          contactPerson: 'Dr. Samuel Osei',
          contactEmail: 'sosei@worldbank-partner.org',
          focusArea: 'Climate-Smart Agriculture & Postgraduate Excellence',
          totalCommittedEtb: 145000000,
        }));

        await em.save(em.create(DonorProjectEntity, {
          id: uuid(),
          code: 'DP-2025-01',
          title: 'Africa Center of Excellence for Climate Smart Agriculture (ACE-CSA)',
          description: 'Postgraduate fellowships, genomic soil lab, and regional extension.',
          donorId: donor.id,
          orgUnitId: caes.id,
          coordinatorId: userByRole.get(CoreActorRole.DONOR_PROJECT_COORDINATOR)!.id,
          status: ProjectStatus.ACTIVE,
          approvedBudgetEtb: 95000000,
          allocatedBudgetEtb: 80000000,
          expenditureEtb: 61200000,
          physicalTargetPercent: 80,
          physicalActualPercent: 78,
          milestonesCompleted: 11,
          totalMilestones: 14,
          startDate: '2024-09-01',
          endDate: '2027-08-31',
        }));

        const auditor = userByRole.get(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)!;
        const presUser = userByRole.get(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT)!;
        const auditSchedule = await em.save(em.create(AuditScheduleEntity, {
          id: uuid(),
          code: 'ASCH-2026-001',
          title: 'FY 2026/27 Q2 Institutional Performance & Donor Compliance Audit',
          auditType: 'PERFORMANCE',
          academicYearId: ay!.id,
          strategicPeriodId: spPeriod!.id,
          reportingPeriodId: q2Period.id,
          plannedStartDate: '2026-12-01',
          plannedEndDate: '2027-01-20',
          actualStartDate: '2026-12-02',
          status: 'IN_PROGRESS' as any,
          leadAuditorId: auditor.id,
          description: 'Scheduled independent audit covering academic colleges, ICT integration and donor projects.',
          createdById: auditor.id,
        }));

        const auditAssignment = await em.save(em.create(AuditAssignmentEntity, {
          id: uuid(),
          code: 'AASN-2026-001',
          scheduleId: auditSchedule.id,
          title: 'CCI, CAES & ICT Q2 Performance & Evidence Audit',
          orgUnitId: hu.id,
          leadAuditorId: auditor.id,
          assignedAuditorIdsJson: [auditor.id],
          reviewerId: presUser.id,
          linkedEntityType: 'UNIT',
          reportingPeriodId: q2Period.id,
          allowConfidential: true,
          allowStudentRecords: false,
          status: 'IN_PROGRESS' as any,
          progressPercent: 60,
          dueDate: '2027-01-15',
          createdById: auditor.id,
        }));

        await em.save(em.create(AuditScopeEntity, {
          id: uuid(),
          assignmentId: auditAssignment.id,
          objectives: 'Verify Q2 KPI actuals, supporting evidence integrity, and donor financial-physical alignment.',
          organizationalCoverageJson: [hu.id, cci.id, caes.id, ictUnit.id, grantsUnit.id, seDept.id, csDept.id],
          recordsCovered: 'Q2 performance reports, KPI measurements, and donor expenditures',
          reportingPeriodLabel: 'FY 2026/27 Quarter 2',
          auditCriteria: 'HU Strategic Plan 2025–2030 & MoE Quality Assurance Standards',
          evaluationMethods: 'Sampling, source-record reconciliation, and document verification',
          applicablePolicies: 'HU Financial & Property Administration Regulation; Donor Grant Agreements',
          expectedDeliverables: 'Inspection logs, finding register, and Q2 Internal Audit Report',
          approvedById: presUser.id,
          approvedAt: new Date(),
          createdById: auditor.id,
        }));

        const finding = await em.save(em.create(AuditFindingEntity, {
          id: uuid(),
          code: 'AUD-2026-014',
          title: 'Missing Central Store GRV for CS Lab Workstations',
          orgUnitId: csDept.id,
          assignmentId: auditAssignment.id,
          findingCategory: 'EVIDENCE_GAP',
          severity: AuditSeverity.HIGH,
          status: FindingStatus.ISSUED,
          description: 'Countersigned store goods receiving voucher missing from submitted lab report.',
          auditCriteria: 'HU Asset Verification & Evidence Policy Sec. 4.2',
          observedCondition: 'Report claims lab workstations operational without attached GRV.',
          rootCause: 'Store delivery voucher retained in hardcopy without digital upload.',
          riskImpact: 'Unverified capital asset claims in Q2 institutional performance report.',
          recommendation: 'Attach signed GRV within 7 working days.',
          responsibleUnitId: csDept.id,
          findingDate: '2026-12-14',
          responseDeadline: '2026-12-28',
          auditorId: auditor.id,
        }));

        await em.save(em.create(CorrectiveActionEntity, {
          id: uuid(),
          findingId: finding.id,
          orgUnitId: csDept.id,
          title: 'Upload Countersigned Central Store GRV',
          assignedToName: 'CS Department Head',
          dueDate: '2026-12-28',
          status: CorrectiveActionStatus.PENDING,
        }));

        await em.save(em.create(DecisionRecordEntity, {
          id: uuid(),
          title: 'Accelerate ICT ERP Gateway Integration',
          category: 'RISK_MITIGATION',
          summary: 'Verified KPI-GOV-01 stands at 33.3% against Q2 target.',
          recommendation: 'Reallocate Q2 contingency to complete HRIS & IFMIS API connectors.',
          isAiAssisted: true,
          assignedUnitId: ictUnit.id,
          status: 'PENDING_REVIEW',
          meetingReference: 'Senate Executive Committee — 12 Dec 2026',
          assignedAction: 'Deliver HRIS and IFMIS API connector sprint',
          dueDate: '2027-02-15',
        }));

        const survey = await em.save(em.create(SurveyEntity, {
          id: uuid(),
          title: 'FY 2026/27 Student Strategic Priorities & Digital Campus Survey',
          description: 'Share feedback on campus laboratories, Wi-Fi reliability, library access, and digital learning.',
          purpose: 'Inform Q3 SPDO campus resource allocation and laboratory modernization.',
          instructions: 'Complete all required items honestly. Anonymous submissions do not store your identity.',
          category: 'Strategic Priorities',
          estimatedMinutes: 5,
          reportingPeriodLabel: 'FY 2026/27 Q2',
          status: 'ACTIVE',
          startDate: '2026-12-01',
          deadline: '2027-01-15',
          isAnonymous: true,
          allowMultipleSubmissions: false,
          allowResponseEdit: false,
          allowSaveProgress: false,
          showResultsSummary: true,
          targetAudience: 'ALL_STUDENTS',
        }));

        await em.save(em.create(SurveyQuestionEntity, {
          id: uuid(),
          surveyId: survey.id,
          prompt: 'Rate your satisfaction with campus computing & lab facilities (1-5).',
          questionType: 'RATING',
          isRequired: true,
          sortOrder: 1,
          scaleMin: 1,
          scaleMax: 5,
        }));
        await em.save(em.create(SurveyQuestionEntity, {
          id: uuid(),
          surveyId: survey.id,
          prompt: 'Which campus improvement should be prioritized first?',
          questionType: 'SINGLE_CHOICE',
          optionsJson: ['Extended Lab Hours', 'Library Seating & E-Resources', 'Campus Wi-Fi Upgrade', 'Academic Advising'],
          isRequired: true,
          sortOrder: 2,
        }));
        await em.save(em.create(SurveyQuestionEntity, {
          id: uuid(),
          surveyId: survey.id,
          prompt: 'Share any specific suggestions for your college or department.',
          questionType: 'LONG_ANSWER',
          isRequired: false,
          sortOrder: 3,
        }));

        const studentUser = userByRole.get(CoreActorRole.STUDENT)!;
        await em.save(em.create(StudentProfileEntity, {
          id: uuid(),
          userId: studentUser.id,
          program: 'B.Sc. in Software Engineering',
          degreeLevel: 'Undergraduate',
          studyMode: 'Regular',
          yearOfStudy: 4,
          semester: 'Semester I',
          admissionYear: '2023',
          academicStanding: 'Good Standing',
          advisorName: 'Dr. Tesfaye Lemma',
          campus: 'Main Campus (Haramaya)',
          collegeId: cci.id,
          departmentId: seDept.id,
        }));

        await em.save(em.create(StrategicPriorityEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          title: 'Digital Transformation & Smart Campus Infrastructure',
          description: 'Modernize campus fiber network, smart classrooms, and digital student services.',
          contributionSummary: 'Directly improves online course access, lab reliability, and campus Wi-Fi for students.',
          isPublicVisible: true,
        }));

        await em.save(em.create(SuggestionEntity, {
          id: uuid(),
          referenceNumber: 'SUG-2026-1001',
          title: 'Extend CCI Computer Lab Hours During Finals',
          category: 'Technology and Digital Services',
          description: 'Keep labs open until 10:00 PM during final exam weeks.',
          relevantArea: 'ICT Directorate & CCI Labs',
          assignedUnitId: cci.id,
          studentId: studentUser.id,
          isAnonymous: false,
          privacyPreference: 'IDENTIFIED',
          status: 'RESPONDED',
          officialResponse: 'Labs 102 and 104 are approved to remain open until 10:00 PM Monday–Saturday during exam weeks.',
          decisionOutcome: 'Approved for Implementation',
          respondingOffice: cci.name,
          respondedById: userByRole.get(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)?.id || null,
          respondedAt: new Date(),
        }));

        await em.save(em.create(EngagementActivityEntity, {
          id: uuid(),
          code: 'CON-2026-001',
          activityType: 'CONSULTATION',
          title: 'Student Town-Hall Consultation on 2025–2030 Digital Campus Priorities',
          description: 'Open institutional consultation with SPDO, ICT Directorate, and Student Union representatives.',
          purpose: 'Gather direct student feedback on lab hours, LMS modernization, and library resources.',
          eventDate: '2027-01-08',
          startTime: '14:00',
          endTime: '16:00',
          venue: 'Afran Qallo Hall, Main Campus',
          onlineLink: 'https://meet.haramaya.edu.et/spms-consultation',
          participationMode: 'HYBRID',
          organizerUnitId: spdoUnit.id,
          organizerName: spdoUnit.name,
          requirements: 'Valid Haramaya University Student ID.',
          instructions: 'Register online to reserve seating or receive the livestream link.',
          registrationRequired: true,
          registrationEnabled: true,
          maxCapacity: 250,
          registrationDeadline: '2027-01-07',
          targetAudience: 'ALL_STUDENTS',
          status: 'UPCOMING',
          createdById: userByRole.get(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)!.id,
          publishedById: userByRole.get(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)!.id,
          publishedAt: new Date(),
        }));

        await em.save(em.create(AnnouncementEntity, {
          id: uuid(),
          title: 'FY 2026/27 Q2 Performance Reporting Window Open',
          audience: 'ALL',
          category: 'Reporting Cycle',
          content: 'Submit verified Q2 accomplishment reports before Jan 10, 2027.',
          publishedById: userByRole.get(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)!.id,
          isPinned: true,
          status: 'PUBLISHED',
          createdAt: new Date(),
          publishedAt: new Date(),
          scheduledAt: null,
        }));

        await em.save(em.create(NotificationEntity, {
          id: uuid(),
          targetRole: CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
          title: 'Q2 Report Submitted',
          message: 'Department of Software Engineering submitted RPT-Q2-SE-001.',
          type: 'INFO',
          linkPath: '/planning/reports/pending',
        }));
      }
    }
  });

  console.log('HU-SPMS TiDB Cloud seed completed successfully.');
  await AppDataSource.destroy();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
