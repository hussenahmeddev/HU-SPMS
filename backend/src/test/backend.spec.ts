import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AccountStatus,
  AuditReportStatus,
  AuditSeverity,
  CoreActorRole,
  CorrectiveActionStatus,
  EngagementActivityStatus,
  EngagementActivityType,
  EngagementRegistrationStatus,
  FindingStatus,
  KpiDirection,
  KpiMeasurementType,
  OrgUnitType,
  PeriodStatus,
  ReportStatus,
  ReportingPeriodType,
  StrategicPlanStatus,
  SuggestionStatus,
  SurveyQuestionType,
  VerificationStatus,
} from '../common/enums/domain.enums';
import { OrgScopeGuard, PermissionsGuard, RolesGuard } from '../common/guards/auth.guards';
import { calculateKpiAchievement } from '../common/utilities/kpi-calculator';
import {
  filterAnnouncementsForUser,
  isAnnouncementVisible,
} from '../common/utilities/announcement-access';
import { AuditService } from '../modules/audit/audit.module';
import { AuthService } from '../modules/auth/auth.module';
import { DonorService } from '../modules/donor/donor.module';
import { KpiReportingService } from '../modules/kpi-reporting/kpi-reporting.module';
import { OperationsService } from '../modules/operations/operations.module';
import { PlanningService } from '../modules/planning/planning.module';
import {
  SurveyQuestionEntity,
  SurveyResponseEntity,
} from '../database/entities/donor-audit-engagement.entities';
import {
  EngagementRegistrationEntity,
  SurveyParticipationEntity,
} from '../database/entities/student-engagement.entities';
import { StudentService } from '../modules/student/student.module';
import { UsersOrgService } from '../modules/users-org/users-org.module';

function mockContext(user: any, params: any = {}, query: any = {}, body: any = {}): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user, params, query, body }),
    }),
  } as unknown as ExecutionContext;
}

describe('HU-SPMS Backend KPI Engine & Authorization Guards', () => {
  it('calculates higher-is-better percentage KPI achievement accurately', () => {
    const res = calculateKpiAchievement({
      measurementType: KpiMeasurementType.PERCENTAGE,
      direction: KpiDirection.HIGHER_IS_BETTER,
      baselineValue: 78,
      targetValue: 85,
      actualValue: 91.5,
    });
    expect(res.achievementPercent).toBeCloseTo(107.65, 1);
    expect(res.status).toBe('EXCEEDING');
  });

  it('calculates lower-is-better inverse KPI achievement from baseline & target', () => {
    const res = calculateKpiAchievement({
      measurementType: KpiMeasurementType.NUMBER,
      direction: KpiDirection.LOWER_IS_BETTER,
      baselineValue: 20,
      targetValue: 10,
      actualValue: 15,
    });
    expect(res.achievementPercent).toBe(50);
    expect(res.status).toBe('CRITICAL');
  });

  it('handles binary, milestone, and zero-target edge cases without NaN', () => {
    const binPass = calculateKpiAchievement({
      measurementType: KpiMeasurementType.BINARY,
      direction: KpiDirection.HIGHER_IS_BETTER,
      baselineValue: 0,
      targetValue: 1,
      actualValue: 1,
    });
    expect(binPass.achievementPercent).toBe(100);

    const zeroTarget = calculateKpiAchievement({
      measurementType: KpiMeasurementType.NUMBER,
      direction: KpiDirection.HIGHER_IS_BETTER,
      baselineValue: 0,
      targetValue: 0,
      actualValue: 5,
    });
    expect(zeroTarget.achievementPercent).toBe(100);
  });

  it('blocks Student from System Administrator role-guarded routes', () => {
    const reflector = {
      getAllAndOverride: () => [CoreActorRole.SYSTEM_ADMINISTRATOR],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        mockContext({
          userId: 'u-stu',
          roles: [CoreActorRole.STUDENT],
          permissions: [],
        })
      )
    ).toThrow();
  });

  it('enforces permission guard (Auditor lacks reports:update)', () => {
    const reflector = {
      getAllAndOverride: () => [{ resource: 'reports', action: 'update' }],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(() =>
      guard.canActivate(
        mockContext({
          userId: 'u-aud',
          roles: [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR],
          permissions: ['reports:view', 'evidence:review'],
        })
      )
    ).toThrow();
  });

  it('enforces organizational scope guard (Dept Head cannot access unrelated department)', () => {
    const reflector = {
      getAllAndOverride: () => true,
    } as unknown as Reflector;
    const guard = new OrgScopeGuard(reflector);

    expect(() =>
      guard.canActivate(
        mockContext(
          {
            userId: 'u-dept',
            roles: [CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON],
            orgUnitId: 'org-se',
            subordinateOrgUnitIds: [],
          },
          { orgUnitId: 'org-cs' }
        )
      )
    ).toThrow();

    expect(
      guard.canActivate(
        mockContext(
          {
            userId: 'u-dean',
            roles: [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD],
            orgUnitId: 'org-cci',
            subordinateOrgUnitIds: ['org-se', 'org-cs'],
          },
          { orgUnitId: 'org-se' }
        )
      )
    ).toBe(true);
  });
});

describe('HU-SPMS System Settings Contract', () => {
  function buildService(seed: Array<{ settingKey: string; settingValue: string }> = []) {
    const rows = seed.map((row, index) => ({ id: `row-${index}`, ...row }));
    const settingRepo = {
      find: jest.fn(async () => rows.map((row) => ({ ...row }))),
      findOne: jest.fn(
        async ({ where }: { where: { settingKey: string } }) =>
          rows.find((row) => row.settingKey === where.settingKey) || null
      ),
      create: jest.fn((data: { settingKey: string; settingValue: string }) => ({ ...data })),
      save: jest.fn(async (row: { id?: string; settingKey: string; settingValue: string }) => {
        const existing = rows.find((item) => item.settingKey === row.settingKey);
        if (existing) {
          existing.settingValue = row.settingValue;
          return existing;
        }
        const created = { id: row.id || 'row-new', ...row };
        rows.push(created);
        return created;
      }),
    };
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unusedRepo = {};
    const service = new UsersOrgService(
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      settingRepo as any,
      unusedRepo as any,
      unusedRepo as any,
      auditTrail as any
    );
    return { service, settingRepo, auditTrail, rows };
  }

  it('only exposes allowlisted, non-sensitive settings from the database', async () => {
    const { service } = buildService([
      { settingKey: 'universityName', settingValue: 'Haramaya University' },
      { settingKey: 'passwordMinLength', settingValue: '10' },
      { settingKey: 'notif_prefs_user-1', settingValue: '{"deadlineAlerts":true}' },
      { settingKey: 'jwtSecret', settingValue: 'super-secret' },
      { settingKey: 'smtpPassword', settingValue: 'mail-password' },
      { settingKey: 'integrationToken', settingValue: 'token-123' },
      { settingKey: 'arbitraryUnknownKey', settingValue: 'should-not-leak' },
    ]);

    const settings = await service.getSettings();
    expect(settings).toEqual({
      universityName: 'Haramaya University',
      passwordMinLength: '10',
    });
  });

  it('rejects unknown keys and unsafe setting mutations before writing', async () => {
    const { service, settingRepo } = buildService();
    const actor = { userId: 'u-admin', fullName: 'System Administrator' } as any;

    await expect(service.updateSettings({ arbitraryKey: 'x' }, actor)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(service.updateSettings({ notif_prefs_u1: '{}' }, actor)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(service.updateSettings({ smtpPassword: 'secret' }, actor)).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  it('enforces numeric bounds and domain formats', async () => {
    const { service, settingRepo } = buildService();
    const actor = { userId: 'u-admin', fullName: 'System Administrator' } as any;

    const invalidPatches: Array<Record<string, string | number | boolean>> = [
      { sessionTimeoutMinutes: 4 },
      { sessionTimeoutMinutes: 481 },
      { passwordMinLength: 7 },
      { passwordMinLength: 65 },
      { maxFailedLoginAttempts: 2 },
      { auditRetentionDays: 89 },
      { deadlineReminderDays: 31 },
      { sessionTimeoutMinutes: 30.5 },
      { universityName: '   ' },
      { currentQuarter: 'Q5' },
      { digestFrequency: 'hourly' },
      { primaryColor: 'blue' },
      { accentColor: '#12345' },
      { motto: 'x'.repeat(1001) },
    ];

    for (const patch of invalidPatches) {
      await expect(service.updateSettings(patch, actor)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(settingRepo.save).not.toHaveBeenCalled();
  });

  it('normalizes valid values, persists them, and writes an audit summary', async () => {
    const { service, settingRepo, auditTrail } = buildService([
      { settingKey: 'universityName', settingValue: 'Old Name' },
    ]);
    const actor = { userId: 'u-admin', fullName: 'System Administrator' } as any;

    const result = await service.updateSettings(
      {
        universityName: '  Haramaya University  ',
        sessionTimeoutMinutes: '45' as unknown as number,
        passwordMinLength: 12,
        currentQuarter: 'Q3',
        digestFrequency: 'weekly',
        primaryColor: '#1166A5',
        emailNotificationsEnabled: true,
      },
      actor
    );

    expect(result).toMatchObject({
      universityName: 'Haramaya University',
      sessionTimeoutMinutes: '45',
      passwordMinLength: '12',
      currentQuarter: 'Q3',
      digestFrequency: 'weekly',
      primaryColor: '#1166A5',
      emailNotificationsEnabled: 'true',
    });
    expect(settingRepo.save).toHaveBeenCalledTimes(7);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SYSTEM_SETTINGS_UPDATED',
        resourceType: 'SystemSetting',
        summary: expect.stringContaining('universityName'),
      })
    );
  });
});

type Row = Record<string, any>;

function createMockRepo<T extends Row>(initial: T[] = []) {
  const rows: T[] = initial.map((row) => ({ ...row }));
  const matches = (row: Row, where: Row = {}) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  return {
    rows,
    find: jest.fn(async (opts?: { where?: Row }) =>
      rows.filter((row) => matches(row, opts?.where)).map((row) => ({ ...row }))
    ),
    findOne: jest.fn(async (opts?: { where?: Row }) => {
      const found = rows.find((row) => matches(row, opts?.where));
      return found ? { ...found } : null;
    }),
    count: jest.fn(async (opts?: { where?: Row }) =>
      rows.filter((row) => matches(row, opts?.where)).length
    ),
    create: jest.fn((data: Row) => ({ ...data })),
    save: jest.fn(async (input: Row | Row[]) => {
      const list = Array.isArray(input) ? input : [input];
      const saved = list.map((entity) => {
        const existing = rows.find((row) => row.id === entity.id);
        if (existing) {
          Object.assign(existing, entity);
          return existing;
        }
        const created = { ...entity } as T;
        rows.push(created);
        return created;
      });
      return Array.isArray(input) ? saved : saved[0];
    }),
    remove: jest.fn(async (entity: Row) => {
      const index = rows.findIndex((row) => row.id === entity.id);
      if (index >= 0) rows.splice(index, 1);
      return entity;
    }),
    update: jest.fn(async (criteria: Row, patch: Row) => {
      rows.forEach((row) => {
        if (matches(row, criteria)) Object.assign(row, patch);
      });
    }),
  };
}

function buildAdminService(
  seed: {
    users?: Row[];
    academicYears?: Row[];
    strategicPeriods?: Row[];
    reportingPeriods?: Row[];
  } = {}
) {
  const repos = {
    users: createMockRepo(seed.users ?? []),
    roles: createMockRepo(),
    perms: createMockRepo(),
    userRoles: createMockRepo(),
    rolePerms: createMockRepo(),
    orgUnits: createMockRepo(),
    academicYears: createMockRepo(seed.academicYears ?? []),
    strategicPeriods: createMockRepo(seed.strategicPeriods ?? []),
    reportingPeriods: createMockRepo(seed.reportingPeriods ?? []),
    settings: createMockRepo(),
    auditLogs: createMockRepo(),
    notifications: createMockRepo(),
  };
  const auditTrail = { log: jest.fn(async () => undefined) };
  const service = new UsersOrgService(
    repos.users as any,
    repos.roles as any,
    repos.perms as any,
    repos.userRoles as any,
    repos.rolePerms as any,
    repos.orgUnits as any,
    repos.academicYears as any,
    repos.strategicPeriods as any,
    repos.reportingPeriods as any,
    repos.settings as any,
    repos.auditLogs as any,
    repos.notifications as any,
    auditTrail as any
  );
  return { service, auditTrail, ...repos };
}

describe('HU-SPMS Admin Approval Decisions & Academic Reporting Validation', () => {
  const actor = { userId: 'u-admin', fullName: 'System Administrator' } as any;

  it('approves and rejects only pending registrations with explicit audit actions', async () => {
    const { service, auditTrail, users } = buildAdminService({
      users: [
        { id: 'u-pending-1', email: 'p1@haramaya.edu.et', fullName: 'Pending One', status: AccountStatus.PENDING },
        { id: 'u-pending-2', email: 'p2@haramaya.edu.et', fullName: 'Pending Two', status: AccountStatus.PENDING },
        { id: 'u-pending-3', email: 'p3@haramaya.edu.et', fullName: 'Pending Three', status: AccountStatus.PENDING },
        { id: 'u-active', email: 'a@haramaya.edu.et', fullName: 'Active User', status: AccountStatus.ACTIVE },
      ],
    });

    await expect(service.approveUser('u-pending-1', actor)).resolves.toEqual({
      id: 'u-pending-1',
      status: AccountStatus.ACTIVE,
    });
    expect(users.rows.find((u) => u.id === 'u-pending-1')?.status).toBe(AccountStatus.ACTIVE);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_APPROVED', resourceId: 'u-pending-1' })
    );

    await expect(service.rejectUser('u-pending-2', actor)).resolves.toEqual({
      id: 'u-pending-2',
      status: AccountStatus.INACTIVE,
    });
    expect(users.rows.find((u) => u.id === 'u-pending-2')?.status).toBe(AccountStatus.INACTIVE);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_REJECTED', resourceId: 'u-pending-2' })
    );

    // Generic pending->active status updates route through the explicit approval flow
    await service.updateUserStatus('u-pending-3', AccountStatus.ACTIVE, actor);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_APPROVED', resourceId: 'u-pending-3' })
    );

    await expect(service.approveUser('u-active', actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.rejectUser('u-active', actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.approveUser('missing', actor)).rejects.toThrow('User not found');
  });

  it('validates academic year linkage, ISO dates, and reporting period overlaps', async () => {
    const { service, notifications, reportingPeriods } = buildAdminService({
      academicYears: [
        { id: 'ay-1', label: '2026/27', startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
      ],
      strategicPeriods: [
        { id: 'sp-1', name: '2025-2030 Plan', startYear: 2025, endYear: 2030, status: PeriodStatus.OPEN },
        { id: 'sp-2', name: '2027-2030 Plan', startYear: 2027, endYear: 2030, status: PeriodStatus.OPEN },
      ],
      reportingPeriods: [
        {
          id: 'rp-1',
          academicYearId: 'ay-1',
          strategicPeriodId: 'sp-1',
          name: 'Q2 FY 2026/27',
          periodType: ReportingPeriodType.QUARTERLY,
          startDate: '2026-10-01',
          endDate: '2026-12-31',
          submissionDeadline: '2027-01-10',
          status: PeriodStatus.OPEN,
        },
      ],
    });
    const base = {
      name: 'New Window',
      periodType: ReportingPeriodType.QUARTERLY,
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      submissionDeadline: '2027-04-15',
      academicYearId: 'ay-1',
      strategicPeriodId: 'sp-1',
      status: PeriodStatus.OPEN,
    };

    await expect(
      service.createReportingPeriod({ ...base, startDate: '2026-02-30' }, actor)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createReportingPeriod({ ...base, academicYearId: 'ay-missing' }, actor)
    ).rejects.toThrow(/academic year does not exist/i);
    await expect(
      service.createReportingPeriod({ ...base, strategicPeriodId: 'sp-missing' }, actor)
    ).rejects.toThrow(/strategic period does not exist/i);
    await expect(
      service.createReportingPeriod({ ...base, strategicPeriodId: 'sp-2' }, actor)
    ).rejects.toThrow(/outside strategic period/i);
    await expect(
      service.createReportingPeriod({ ...base, startDate: '2026-12-15', endDate: '2027-01-31' }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
    expect(reportingPeriods.rows).toHaveLength(1);
    expect(notifications.save).not.toHaveBeenCalled();

    // Different period types may share calendar dates and OPEN cycles notify participants
    const midterm = await service.createReportingPeriod(
      {
        ...base,
        name: 'Semester One Midterm',
        periodType: ReportingPeriodType.MIDTERM,
        startDate: '2026-10-01',
        endDate: '2026-12-31',
        submissionDeadline: '2027-01-05',
      },
      actor
    );
    expect(midterm.periodType).toBe(ReportingPeriodType.MIDTERM);
    expect(notifications.save).toHaveBeenCalledTimes(1);
    expect(notifications.rows).toHaveLength(3);
    expect(notifications.rows.every((n) => n.type === 'DEADLINE')).toBe(true);

    // Deadline changes on an OPEN cycle notify; closing does not
    notifications.save.mockClear();
    await expect(
      service.updateReportingPeriod('rp-1', { endDate: '2027-13-40' }, actor)
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.updateReportingPeriod('rp-1', { submissionDeadline: '2027-01-20' }, actor);
    expect(notifications.save).toHaveBeenCalledTimes(1);
    notifications.save.mockClear();
    await service.updateReportingPeriod('rp-1', { status: PeriodStatus.CLOSED }, actor);
    expect(notifications.save).not.toHaveBeenCalled();

    // Duplicate names within the same period type are rejected on update
    await service.createReportingPeriod({ ...base, name: 'Q3 FY 2026/27' }, actor);
    await expect(
      service.updateReportingPeriod('rp-1', { name: 'Q3 FY 2026/27' }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to auto-create academic years when configuring reporting periods', async () => {
    const { service } = buildAdminService({ academicYears: [] });
    await expect(
      service.createReportingPeriod(
        {
          name: 'Orphan Cycle',
          periodType: ReportingPeriodType.ANNUAL,
          startDate: '2027-07-01',
          endDate: '2028-06-30',
          submissionDeadline: '2028-07-15',
          status: PeriodStatus.UPCOMING,
        },
        actor
      )
    ).rejects.toThrow(/No academic year is configured/i);
  });

  it('validates strategic period overlaps/names and archives linked periods with audit trail', async () => {
    const { service, auditTrail, strategicPeriods } = buildAdminService({
      academicYears: [
        { id: 'ay-1', label: '2026/27', startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
      ],
      strategicPeriods: [
        { id: 'sp-1', name: '2025-2030 Plan', startYear: 2025, endYear: 2030, status: PeriodStatus.OPEN },
        { id: 'sp-3', name: '2031-2035 Plan', startYear: 2031, endYear: 2035, status: PeriodStatus.OPEN },
      ],
      reportingPeriods: [
        {
          id: 'rp-1',
          academicYearId: 'ay-1',
          strategicPeriodId: 'sp-1',
          name: 'Q2',
          periodType: ReportingPeriodType.QUARTERLY,
          startDate: '2026-10-01',
          endDate: '2026-12-31',
          submissionDeadline: '2027-01-10',
          status: PeriodStatus.OPEN,
        },
      ],
    });

    await expect(
      service.createStrategicPeriod({ name: 'Overlapping Plan', startYear: 2028, endYear: 2032 }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.createStrategicPeriod({ name: '2025-2030 Plan', startYear: 2040, endYear: 2045 }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.updateStrategicPeriod('sp-3', { name: '2025-2030 Plan' }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.updateStrategicPeriod('sp-3', { startYear: 2036, endYear: 2034 }, actor)
    ).rejects.toBeInstanceOf(BadRequestException);

    const archived = await service.deleteStrategicPeriod('sp-1', actor);
    expect(archived).toMatchObject({ archived: true });
    expect(strategicPeriods.rows.find((s) => s.id === 'sp-1')?.status).toBe(PeriodStatus.CLOSED);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STRATEGIC_PERIOD_ARCHIVED', resourceId: 'sp-1' })
    );

    const removed = await service.deleteStrategicPeriod('sp-3', actor);
    expect(removed).toMatchObject({ deleted: true, id: 'sp-3' });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STRATEGIC_PERIOD_DELETED', resourceId: 'sp-3' })
    );
  });

  it('validates academic year ISO dates, duplicates, overlaps and linked period windows', async () => {
    const { service } = buildAdminService({
      academicYears: [
        { id: 'ay-1', label: '2026/27', startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true },
        { id: 'ay-2', label: '2027/28', startDate: '2027-07-01', endDate: '2028-06-30', isCurrent: false },
      ],
      reportingPeriods: [
        {
          id: 'rp-1',
          academicYearId: 'ay-1',
          strategicPeriodId: null,
          name: 'Annual 2026/27',
          periodType: ReportingPeriodType.ANNUAL,
          startDate: '2026-07-01',
          endDate: '2027-06-30',
          submissionDeadline: '2027-07-15',
          status: PeriodStatus.UPCOMING,
        },
      ],
    });

    await expect(
      service.createAcademicYear(
        { label: '2028/29', startDate: '2028-02-30', endDate: '2029-06-30', isCurrent: false },
        actor
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createAcademicYear(
        { label: '2027/28', startDate: '2028-07-01', endDate: '2029-06-30', isCurrent: false },
        actor
      )
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.createAcademicYear(
        { label: '2028/29', startDate: '2028-01-01', endDate: '2028-12-31', isCurrent: false },
        actor
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateAcademicYear('ay-1', { label: '2027/28' }, actor)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.updateAcademicYear('ay-1', { startDate: '2026-07-15' }, actor)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateAcademicYear('ay-1', { endDate: '2027-02-30' }, actor)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.deleteAcademicYear('ay-1', actor)).rejects.toBeInstanceOf(BadRequestException);

    const updated = await service.updateAcademicYear('ay-2', { endDate: '2028-07-15' }, actor);
    expect(updated.endDate).toBe('2028-07-15');
  });
});

describe('HU-SPMS Profile Picture Validation', () => {
  function buildAuthService() {
    const user: Row = {
      id: 'u-1',
      fullName: 'Abebe Kebede',
      email: 'abebe@haramaya.edu.et',
      title: 'Coordinator',
      phone: '+251900000000',
      profileImage: '/hu-logo.jpg',
      orgUnitId: 'org-hu',
      status: 'ACTIVE',
      lastLoginAt: null,
      createdAt: new Date(),
    };
    const userRepo = createMockRepo([user]);
    const userRoleRepo = { find: jest.fn(async () => []) };
    const orgUnitRepo = { findOne: jest.fn(async () => ({ id: 'org-hu', name: 'Haramaya University' })) };
    const auditTrail = { log: jest.fn(async () => undefined) };
    const service = new AuthService(
      userRepo as any,
      userRoleRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      orgUnitRepo as any,
      {} as any,
      {} as any,
      auditTrail as any
    );
    return { service, userRepo, auditTrail };
  }

  it('accepts URL, local path, and uploaded image data URLs, and persists the picture', async () => {
    const { service, userRepo } = buildAuthService();
    const updated = await service.updateProfile('u-1', {
      fullName: 'Abebe Kebede',
      title: 'Coordinator',
      phone: '+251900000000',
      profileImage: '/uploads/avatars/abebe.png',
    });
    expect(updated.profileImage).toBe('/uploads/avatars/abebe.png');
    expect(userRepo.rows[0].profileImage).toBe('/uploads/avatars/abebe.png');

    const withDataUrl = await service.updateProfile('u-1', {
      fullName: 'Abebe Kebede',
      title: 'Coordinator',
      phone: '+251900000000',
      profileImage:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    });
    expect(withDataUrl.profileImage.startsWith('data:image/png;base64,')).toBe(true);

    const cleared = await service.updateProfile('u-1', {
      fullName: 'Abebe Kebede',
      title: 'Coordinator',
      phone: '+251900000000',
      profileImage: '',
    });
    expect(cleared.profileImage).toBe('');
    expect(userRepo.rows[0].profileImage).toBeNull();
  });

  it('rejects unsafe or malformed profile image values without persisting', async () => {
    const { service, userRepo, auditTrail } = buildAuthService();
    const before = userRepo.rows[0].profileImage;
    for (const profileImage of [
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'https://haramaya.edu.et/avatar image.png',
      `/uploads/${'a'.repeat(600)}.png`,
      `data:image/png;base64,${'A'.repeat(700001)}`,
    ]) {
      await expect(
        service.updateProfile('u-1', {
          fullName: 'Abebe Kebede',
          title: 'Coordinator',
          phone: '+251900000000',
          profileImage,
        })
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(userRepo.rows[0].profileImage).toBe(before);
    expect(userRepo.save).not.toHaveBeenCalled();
    expect(auditTrail.log).not.toHaveBeenCalled();
  });
});

function buildOperationsService(seed: { decisions?: Row[]; announcements?: Row[] } = {}) {
  const repos = {
    decRepo: createMockRepo(seed.decisions ?? []),
    annRepo: createMockRepo(seed.announcements ?? []),
    notifRepo: createMockRepo(),
  };
  const auditTrail = { log: jest.fn(async () => undefined) };
  const unused = {} as any;
  const service = new OperationsService(
    unused, // dataSource
    unused, // donorRepo
    unused, // projectRepo
    unused, // expRepo
    unused, // physRepo
    unused, // docRepo
    unused, // findingRepo
    unused, // caRepo
    unused, // logRepo
    unused, // intRepo
    unused, // intLogRepo
    repos.decRepo as any,
    unused, // surveyRepo
    unused, // surveyRespRepo
    unused, // sugRepo
    repos.annRepo as any,
    repos.notifRepo as any,
    unused, // loginHistoryRepo
    unused, // settingRepo
    auditTrail as any
  );
  return { service, auditTrail, ...repos };
}

describe('HU-SPMS Executive Decision Support', () => {
  const president = {
    userId: 'u-pres',
    fullName: 'Prof. Jemal Yousuf',
    roles: [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
    permissions: ['decision_support:view', 'decision_support:create', 'decision_support:update', 'decision_support:approve'],
  } as any;

  it('creates validated decision briefs with responsible unit, follow-up fields and audit trail', async () => {
    const { service, auditTrail, decRepo } = buildOperationsService();
    const base = {
      title: 'Accelerate ICT ERP Gateway Integration',
      category: 'RISK_MITIGATION',
      summary: 'Verified KPI-GOV-01 stands at 33.3% against the Q2 target.',
      recommendation: 'Reallocate Q2 contingency to complete API connectors.',
      assignedUnitId: 'org-ict',
    };

    await expect(service.createDecision({ ...base, title: '   ' }, president)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(
      service.createDecision({ ...base, assignedUnitId: '' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createDecision({ ...base, dueDate: '15/02/2027' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(decRepo.save).not.toHaveBeenCalled();

    const created = await service.createDecision(
      {
        ...base,
        isAiAssisted: true,
        meetingReference: ' Senate Executive Committee — 12 Dec 2026 ',
        assignedAction: ' Deliver HRIS and IFMIS API connectors ',
        dueDate: '2027-02-15',
      },
      president
    );
    expect(created).toMatchObject({
      title: base.title,
      assignedUnitId: 'org-ict',
      status: 'PENDING_REVIEW',
      isAiAssisted: true,
      meetingReference: 'Senate Executive Committee — 12 Dec 2026',
      assignedAction: 'Deliver HRIS and IFMIS API connectors',
      dueDate: '2027-02-15',
    });
    expect(decRepo.rows).toHaveLength(1);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DECISION_CREATED',
        resourceType: 'DecisionRecord',
        resourceId: created.id,
      })
    );
  });

  it('records decisions with required rationale, status and follow-up metadata and appends comments', async () => {
    const { service, auditTrail, decRepo } = buildOperationsService({
      decisions: [
        {
          id: 'dec-1',
          title: 'Existing brief',
          category: 'RISK_MITIGATION',
          summary: 'Summary',
          recommendation: 'Recommendation',
          assignedUnitId: 'org-ict',
          status: 'PENDING_REVIEW',
          decisionNote: null,
        },
      ],
    });

    await expect(
      service.recordDecision('missing', { status: 'DECIDED', decisionNote: 'ok' }, president)
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.recordDecision('dec-1', { status: 'PENDING', decisionNote: 'Rationale' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.recordDecision('dec-1', { status: 'DECIDED', decisionNote: '   ' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.recordDecision(
        'dec-1',
        { status: 'DECIDED', decisionNote: 'Rationale', dueDate: '2027-13-40' },
        president
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(decRepo.save).not.toHaveBeenCalled();

    const recorded = await service.recordDecision(
      'dec-1',
      {
        status: 'in_execution',
        decisionNote: ' Approved with conditions ',
        meetingReference: 'Academic Council — 14 Dec 2026',
        assignedAction: 'Launch clinic by March',
        dueDate: '2027-03-01',
      },
      president
    );
    expect(recorded).toMatchObject({
      status: 'IN_EXECUTION',
      decisionNote: 'Approved with conditions',
      decidedById: 'u-pres',
      meetingReference: 'Academic Council — 14 Dec 2026',
      assignedAction: 'Launch clinic by March',
      dueDate: '2027-03-01',
    });
    expect(recorded.decidedAt).toBeInstanceOf(Date);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DECISION_RECORDED', resourceId: 'dec-1' })
    );

    await expect(service.commentDecision('dec-1', '   ', president)).rejects.toBeInstanceOf(
      BadRequestException
    );
    const commented = await service.commentDecision('dec-1', 'Request weekly progress note', president);
    expect(commented.decisionNote).toContain('Approved with conditions');
    expect(commented.decisionNote).toContain('Prof. Jemal Yousuf: Request weekly progress note');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DECISION_COMMENT_ADDED', resourceId: 'dec-1' })
    );
  });
});

describe('HU-SPMS Announcement Lifecycle, Visibility & Notifications', () => {
  const president = {
    userId: 'u-pres',
    fullName: 'Prof. Jemal Yousuf',
    roles: [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
    permissions: ['announcements:view', 'announcements:create', 'announcements:update'],
  } as any;

  it('manages draft -> schedule -> publish -> archive lifecycle with validation, audit and audience notifications', async () => {
    const { service, auditTrail, annRepo, notifRepo } = buildOperationsService();
    const base = {
      title: 'Annual Performance Review Briefing',
      audience: 'STUDENTS',
      category: 'Academic',
      content: 'All students are invited to the annual review briefing.',
      isPinned: false,
    };

    await expect(
      service.createAnnouncement({ ...base, title: '  ' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createAnnouncement({ ...base, status: 'ARCHIVED' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createAnnouncement({ ...base, status: 'SCHEDULED' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createAnnouncement(
        { ...base, status: 'SCHEDULED', scheduledAt: '2020-01-01T00:00:00.000Z' },
        president
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(annRepo.save).not.toHaveBeenCalled();

    const draft = await service.createAnnouncement({ ...base, status: 'DRAFT' }, president);
    expect(draft).toMatchObject({ status: 'DRAFT', publishedAt: null, scheduledAt: null });
    expect(notifRepo.save).not.toHaveBeenCalled();
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ANNOUNCEMENT_CREATED', resourceId: draft.id })
    );

    const updated = await service.updateAnnouncement(
      draft.id,
      { ...base, title: 'Annual Performance Review Briefing (Updated)', isPinned: true },
      president
    );
    expect(updated).toMatchObject({ title: 'Annual Performance Review Briefing (Updated)', isPinned: true });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ANNOUNCEMENT_UPDATED', resourceId: draft.id })
    );

    const future = new Date(Date.now() + 86_400_000).toISOString();
    await expect(
      service.scheduleAnnouncement(draft.id, { scheduledAt: '2020-01-01T00:00:00.000Z' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    const scheduled = await service.scheduleAnnouncement(draft.id, { scheduledAt: future }, president);
    expect(scheduled.status).toBe('SCHEDULED');
    expect(scheduled.publishedAt).toBeNull();
    expect(scheduled.scheduledAt?.toISOString()).toBe(future);
    expect(notifRepo.rows.some((n) => n.targetRole === CoreActorRole.STUDENT && n.type === 'INFO')).toBe(true);
    expect(notifRepo.rows.every((n) => String(n.message).includes('scheduled'))).toBe(true);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ANNOUNCEMENT_SCHEDULED', resourceId: draft.id })
    );

    notifRepo.save.mockClear();
    const published = await service.publishAnnouncement(draft.id, president);
    expect(published.status).toBe('PUBLISHED');
    expect(published.scheduledAt).toBeNull();
    expect(published.publishedAt).toBeInstanceOf(Date);
    expect(notifRepo.rows.some((n) => n.targetRole === CoreActorRole.STUDENT)).toBe(true);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ANNOUNCEMENT_PUBLISHED', resourceId: draft.id })
    );

    // Publishing an already published announcement is idempotent and does not re-notify
    const notificationCount = notifRepo.rows.length;
    await service.publishAnnouncement(draft.id, president);
    expect(notifRepo.rows.length).toBe(notificationCount);

    const archived = await service.archiveAnnouncement(draft.id, president);
    expect(archived.status).toBe('ARCHIVED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ANNOUNCEMENT_ARCHIVED', resourceId: draft.id })
    );
    await expect(
      service.updateAnnouncement(draft.id, base, president)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.publishAnnouncement(draft.id, president)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(
      service.scheduleAnnouncement(draft.id, { scheduledAt: future }, president)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces audience and lifecycle visibility for students, staff and announcement editors', () => {
    const now = new Date('2026-12-22T12:00:00.000Z');
    const past = new Date('2026-12-20T12:00:00.000Z');
    const future = new Date('2026-12-25T12:00:00.000Z');
    const announcements = [
      { id: 'a-pub-all', audience: 'ALL', status: 'PUBLISHED', scheduledAt: null },
      { id: 'a-pub-students', audience: 'STUDENTS', status: 'PUBLISHED', scheduledAt: null },
      { id: 'a-pub-staff', audience: 'STAFF', status: 'PUBLISHED', scheduledAt: null },
      { id: 'a-pub-exec', audience: 'EXECUTIVES', status: 'PUBLISHED', scheduledAt: null },
      { id: 'a-draft', audience: 'ALL', status: 'DRAFT', scheduledAt: null },
      { id: 'a-sched-past', audience: 'ALL', status: 'SCHEDULED', scheduledAt: past },
      { id: 'a-sched-future', audience: 'ALL', status: 'SCHEDULED', scheduledAt: future },
      { id: 'a-archived', audience: 'ALL', status: 'ARCHIVED', scheduledAt: null },
    ];
    const student = { roles: [CoreActorRole.STUDENT], permissions: ['announcements:view'] };
    const dean = {
      roles: [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD],
      permissions: ['announcements:view'],
    };
    const editor = {
      roles: [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
      permissions: ['announcements:view', 'announcements:update'],
    };

    expect(filterAnnouncementsForUser(announcements, student, now).map((a) => a.id)).toEqual([
      'a-pub-all',
      'a-pub-students',
      'a-sched-past',
    ]);
    expect(filterAnnouncementsForUser(announcements, dean, now).map((a) => a.id)).toEqual([
      'a-pub-all',
      'a-pub-staff',
      'a-pub-exec',
      'a-sched-past',
    ]);
    expect(filterAnnouncementsForUser(announcements, editor, now).map((a) => a.id)).toEqual([
      'a-pub-all',
      'a-pub-students',
      'a-pub-staff',
      'a-pub-exec',
      'a-draft',
      'a-sched-past',
      'a-sched-future',
      'a-archived',
    ]);
    expect(
      isAnnouncementVisible(
        { audience: 'ALL', status: 'SCHEDULED', scheduledAt: future },
        student,
        new Date('2026-12-26T00:00:00.000Z')
      )
    ).toBe(true);
    expect(
      isAnnouncementVisible(
        { audience: 'ALL', status: 'DRAFT', scheduledAt: null },
        student,
        now
      )
    ).toBe(false);
  });
});

describe('HU-SPMS Report Review Authorization & Versioning', () => {
  function buildReportingService(reports: Row[]) {
    const reportRepo = createMockRepo(reports);
    const reviewRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const em = {
      save: jest.fn(async (entity: Row) => {
        if (entity && entity.id) {
          const existing = reportRepo.rows.find((row) => row.id === entity.id);
          if (existing) Object.assign(existing, entity);
        }
        return entity;
      }),
      create: jest.fn((_entity: unknown, data: Row) => {
        const created = { ...data };
        reviewRepo.rows.push(created);
        return created;
      }),
    };
    const dataSource = {
      transaction: jest.fn(async (cb: (manager: typeof em) => Promise<unknown>) => cb(em)),
    };
    const service = new KpiReportingService(
      dataSource as any,
      createMockRepo() as any,
      createMockRepo() as any,
      reportRepo as any,
      createMockRepo() as any,
      reviewRepo as any,
      createMockRepo() as any,
      auditTrail as any
    );
    return { service, reportRepo, reviewRepo, auditTrail, em, dataSource };
  }

  const submittedReport = () => ({
    id: 'rep-1',
    code: 'RPT-Q2-001',
    title: 'Q2 Software Engineering Report',
    status: ReportStatus.SUBMITTED,
    orgUnitId: 'org-se',
    reviewedById: null,
    reviewedAt: null,
    reviewerComment: null,
  });

  it('requires reports:approve for approval/rejection and reports:review for review actions', async () => {
    const { service, reportRepo, reviewRepo, auditTrail } = buildReportingService([submittedReport()]);
    const reviewerOnly = {
      userId: 'u-spdo',
      fullName: 'SPDO Reviewer',
      roles: [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE],
      permissions: ['reports:view', 'reports:review'],
      orgUnitId: 'org-spdo',
    } as any;

    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.APPROVED, comment: 'Looks good' }, reviewerOnly)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.REJECTED, comment: 'Insufficient evidence' }, reviewerOnly)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reportRepo.rows[0].status).toBe(ReportStatus.SUBMITTED);

    const readOnly = { ...reviewerOnly, permissions: ['reports:view'] };
    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.UNDER_REVIEW }, readOnly)
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Returning requires a substantive comment
    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.RETURNED, comment: ' fix ' }, reviewerOnly)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.RETURNED }, reviewerOnly)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reviewRepo.rows).toHaveLength(0);

    const returned = await service.reviewReport(
      'rep-1',
      { decision: ReportStatus.RETURNED, comment: '  Attach signed attendance log  ' },
      reviewerOnly
    );
    expect(returned).toMatchObject({
      status: ReportStatus.RETURNED,
      reviewedById: 'u-spdo',
      reviewerComment: 'Attach signed attendance log',
    });
    expect(returned.reviewedAt).toBeInstanceOf(Date);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'REPORT_RETURNED',
        resourceType: 'PerformanceReport',
        resourceId: 'rep-1',
      })
    );
    expect(reviewRepo.rows).toHaveLength(1);
    expect(reviewRepo.rows[0]).toMatchObject({
      reportId: 'rep-1',
      reviewerId: 'u-spdo',
      decision: ReportStatus.RETURNED,
      comment: 'Attach signed attendance log',
    });
  });

  it('lets the President approve submitted/resubmitted reports globally with review history', async () => {
    const { service, reportRepo, reviewRepo, auditTrail } = buildReportingService([
      { ...submittedReport(), id: 'rep-1', status: ReportStatus.RESUBMITTED },
      { ...submittedReport(), id: 'rep-2', orgUnitId: 'org-cs', status: ReportStatus.SUBMITTED },
    ]);
    const president = {
      userId: 'u-pres',
      fullName: 'Prof. Jemal Yousuf',
      roles: [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
      permissions: ['reports:view', 'reports:review', 'reports:approve', 'reports:export'],
      orgUnitId: 'org-hu',
    } as any;

    const approved = await service.reviewReport(
      'rep-1',
      { decision: ReportStatus.APPROVED, comment: ' Verified against evidence ' },
      president
    );
    expect(approved.status).toBe(ReportStatus.APPROVED);
    expect(approved.reviewerComment).toBe('Verified against evidence');
    expect(approved.reviewedById).toBe('u-pres');
    expect(reviewRepo.rows[0]).toMatchObject({
      reportId: 'rep-1',
      reviewerId: 'u-pres',
      decision: ReportStatus.APPROVED,
    });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_APPROVED', resourceId: 'rep-1' })
    );

    // Finalized reports cannot be reviewed again (versioning/correction workflow required)
    await expect(
      service.reviewReport('rep-1', { decision: ReportStatus.RETURNED, comment: 'Reopen please' }, president)
    ).rejects.toBeInstanceOf(BadRequestException);

    // President has global scope and can approve another college's report
    const otherCollege = await service.reviewReport(
      'rep-2',
      { decision: ReportStatus.APPROVED, comment: 'Approved at executive level' },
      president
    );
    expect(otherCollege.status).toBe(ReportStatus.APPROVED);
    expect(reportRepo.rows.find((r) => r.id === 'rep-2')?.status).toBe(ReportStatus.APPROVED);
  });

  it('enforces organizational scope for college-level approvers and validates report state', async () => {
    const { service, reportRepo } = buildReportingService([
      { ...submittedReport(), id: 'rep-se', orgUnitId: 'org-se' },
      { ...submittedReport(), id: 'rep-other', orgUnitId: 'org-other' },
      { ...submittedReport(), id: 'rep-draft', status: ReportStatus.DRAFT },
    ]);
    const dean = {
      userId: 'u-dean',
      fullName: 'Dr. Dean',
      roles: [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD],
      permissions: ['reports:view', 'reports:review', 'reports:approve'],
      orgUnitId: 'org-cci',
      subordinateOrgUnitIds: ['org-se'],
    } as any;

    await expect(
      service.reviewReport('rep-other', { decision: ReportStatus.APPROVED, comment: 'Out of scope' }, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reportRepo.rows.find((r) => r.id === 'rep-other')?.status).toBe(ReportStatus.SUBMITTED);

    const approved = await service.reviewReport(
      'rep-se',
      { decision: ReportStatus.APPROVED, comment: 'Verified within college' },
      dean
    );
    expect(approved.status).toBe(ReportStatus.APPROVED);

    await expect(
      service.reviewReport('rep-draft', { decision: ReportStatus.APPROVED }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.reviewReport('missing', { decision: ReportStatus.APPROVED }, dean)
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.reviewReport('rep-draft', { decision: 'PUBLISHED' as ReportStatus }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('HU-SPMS Student Engagement Lifecycle', () => {
  function buildEngagementService(
    seed: {
      surveys?: Row[];
      questions?: Row[];
      responses?: Row[];
      suggestions?: Row[];
    } = {}
  ) {
    const surveyRepo = createMockRepo(seed.surveys ?? []);
    const questionRepo = createMockRepo(seed.questions ?? []);
    const surveyRespRepo = createMockRepo(seed.responses ?? []);
    const sugRepo = createMockRepo(seed.suggestions ?? []);
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = {} as any;
    const dataSource = {
      getRepository: jest.fn((entity: unknown) => {
        if (entity === SurveyQuestionEntity) return questionRepo;
        throw new Error('Unexpected repository request');
      }),
    };
    const service = new OperationsService(
      dataSource as any,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      surveyRepo as any,
      surveyRespRepo as any,
      sugRepo as any,
      unused,
      unused,
      unused,
      unused,
      auditTrail as any
    );
    return { service, surveyRepo, questionRepo, surveyRespRepo, sugRepo, auditTrail };
  }

  const spdo = {
    userId: 'u-spdo',
    fullName: 'SPDO Analyst',
    roles: [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE],
    permissions: ['surveys:create', 'suggestions:review'],
  } as any;

  const surveyDto = () => ({
    title: 'FY 2026/27 Student Advising Experience Survey',
    description: 'Collect structured feedback on academic advising quality and response times.',
    reportingPeriod: 'FY 2026/27 Quarter 2',
    deadline: '2027-01-15',
    questions: [
      { prompt: 'How satisfied are you with academic advising?', type: 'rating' },
      { prompt: 'What improvement should the university prioritise?', type: 'text' },
    ],
  });

  it('creates validated surveys with questions, rejects duplicates and audits the action', async () => {
    const { service, surveyRepo, questionRepo, auditTrail } = buildEngagementService();

    await expect(
      service.createSurvey({ ...surveyDto(), title: 'Hi' }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createSurvey({ ...surveyDto(), deadline: '15/01/2027' }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createSurvey({ ...surveyDto(), questions: [] }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createSurvey({ ...surveyDto(), questions: [{ prompt: 'abc', type: 'rating' }] }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(surveyRepo.save).not.toHaveBeenCalled();

    const created = await service.createSurvey(surveyDto(), spdo);
    expect(created).toMatchObject({
      title: surveyDto().title,
      reportingPeriodLabel: 'FY 2026/27 Quarter 2',
      status: 'ACTIVE',
      createdById: 'u-spdo',
    });
    expect(created.questions).toHaveLength(2);
    expect(questionRepo.rows.map((q) => q.questionType)).toEqual(['RATING', 'TEXT']);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SURVEY_CREATED', resourceType: 'Survey' })
    );

    await expect(service.createSurvey(surveyDto(), spdo)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('closes and reopens surveys with lifecycle validation and audit logging', async () => {
    const { service, surveyRepo, auditTrail } = buildEngagementService({
      surveys: [
        {
          id: 'srv-1',
          title: 'Existing survey',
          description: 'Description text',
          reportingPeriodLabel: 'FY 2026/27 Q2',
          status: 'ACTIVE',
          deadline: '2027-01-05',
        },
      ],
    });

    await expect(service.updateSurveyStatus('missing', 'CLOSED', spdo)).rejects.toBeInstanceOf(
      NotFoundException
    );
    await expect(service.updateSurveyStatus('srv-1', 'ARCHIVED', spdo)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(service.updateSurveyStatus('srv-1', 'ACTIVE', spdo)).rejects.toBeInstanceOf(
      BadRequestException
    );

    const closed = await service.updateSurveyStatus('srv-1', 'closed', spdo);
    expect(closed.status).toBe('CLOSED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SURVEY_CLOSED', resourceId: 'srv-1' })
    );

    const reopened = await service.updateSurveyStatus('srv-1', 'ACTIVE', spdo);
    expect(reopened.status).toBe('ACTIVE');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SURVEY_REOPENED', resourceId: 'srv-1' })
    );
    expect(surveyRepo.rows[0].status).toBe('ACTIVE');
  });

  it('returns anonymised aggregate survey results without respondent identities', async () => {
    const { service } = buildEngagementService({
      surveys: [
        {
          id: 'srv-1',
          title: 'Student survey',
          status: 'ACTIVE',
          deadline: '2027-01-05',
        },
      ],
      questions: [
        { id: 'q1', surveyId: 'srv-1', prompt: 'Satisfaction?', questionType: 'RATING' },
        { id: 'q2', surveyId: 'srv-1', prompt: 'Suggestions?', questionType: 'TEXT' },
      ],
      responses: [
        { id: 'r1', surveyId: 'srv-1', studentId: 'stu-1', answersJson: { q1: 5, q2: 'More labs' } },
        { id: 'r2', surveyId: 'srv-1', studentId: 'stu-2', answersJson: { q1: 3, q2: 'Longer library hours' } },
        { id: 'r3', surveyId: 'srv-1', studentId: 'stu-3', answersJson: { q1: 4 } },
      ],
    });

    await expect(service.getSurveyResults('missing')).rejects.toBeInstanceOf(NotFoundException);
    const results = await service.getSurveyResults('srv-1');
    expect(results.totalResponses).toBe(3);
    expect(results.title).toBe('Student survey');
    expect(results.questions[0]).toMatchObject({
      id: 'q1',
      type: 'rating',
      responseCount: 3,
      averageRating: 4,
    });
    expect(results.questions[0].distribution).toMatchObject({ '3': 1, '4': 1, '5': 1 });
    expect(results.questions[1]).toMatchObject({ id: 'q2', type: 'text', responseCount: 2 });
    expect(results.questions[1].textResponses).toEqual(['More labs', 'Longer library hours']);
    expect(JSON.stringify(results)).not.toContain('stu-1');
    expect(JSON.stringify(results)).not.toContain('studentId');
  });

  it('manages suggestion review status with response requirements and audit trail', async () => {
    const { service, sugRepo, auditTrail } = buildEngagementService({
      suggestions: [
        {
          id: 'sug-1',
          title: 'Extend library hours',
          description: 'Students need evening access during exams.',
          status: 'SUBMITTED',
          officialResponse: null,
          respondedById: null,
        },
      ],
    });

    await expect(
      service.updateSuggestionStatus('missing', { status: 'UNDER_REVIEW' }, spdo)
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.updateSuggestionStatus('sug-1', { status: 'CLOSED' }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateSuggestionStatus('sug-1', { status: 'IMPLEMENTED' }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);

    const underReview = await service.updateSuggestionStatus('sug-1', { status: 'under_review' }, spdo);
    expect(underReview.status).toBe('UNDER_REVIEW');

    await expect(
      service.updateSuggestionStatus('sug-1', { status: 'RESPONDED', officialResponse: 'short' }, spdo)
    ).rejects.toBeInstanceOf(BadRequestException);

    const responded = await service.updateSuggestionStatus(
      'sug-1',
      { status: 'RESPONDED', officialResponse: 'Library hours extended to 10 PM during exam weeks.' },
      spdo
    );
    expect(responded).toMatchObject({
      status: 'RESPONDED',
      respondedById: 'u-spdo',
      officialResponse: 'Library hours extended to 10 PM during exam weeks.',
    });

    const implemented = await service.updateSuggestionStatus('sug-1', { status: 'IMPLEMENTED' }, spdo);
    expect(implemented.status).toBe('IMPLEMENTED');
    expect(sugRepo.rows[0].status).toBe('IMPLEMENTED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUGGESTION_STATUS_UPDATED', resourceId: 'sug-1' })
    );
  });
});

describe('HU-SPMS College Dean Workspace Scope & Workflows', () => {
  const deanActor = () =>
    ({
      userId: 'u-dean',
      fullName: 'Dr. Chaltu Regassa',
      roles: [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD],
      permissions: [
        'objectives:update',
        'action_plans:review',
        'kpis:update',
        'reports:approve',
        'documents:verify',
      ],
      orgUnitId: 'org-cci',
      subordinateOrgUnitIds: ['org-se', 'org-cs', 'org-is'],
    }) as any;

  function buildPlanning(seed: { objectives?: Row[]; activities?: Row[] } = {}) {
    const objRepo = createMockRepo(seed.objectives ?? []);
    const actRepo = createMockRepo(seed.activities ?? []);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = createMockRepo();
    const service = new PlanningService(
      {} as any,
      unused as any,
      unused as any,
      unused as any,
      objRepo as any,
      unused as any,
      actRepo as any,
      auditTrail as any,
      notifRepo as any
    );
    return { service, objRepo, actRepo, notifRepo, auditTrail };
  }

  it('records objective progress and activity feedback only within Dean scope with validation and audit', async () => {
    const { service, objRepo, actRepo, notifRepo, auditTrail } = buildPlanning({
      objectives: [
        { id: 'obj-cci', code: 'OBJ-CCI', title: 'Digital learning', assignedUnitId: 'org-cci', achievementPercent: 40 },
        { id: 'obj-out', code: 'OBJ-OTHER', title: 'Other college', assignedUnitId: 'org-caes', achievementPercent: 30 },
      ],
      activities: [
        { id: 'act-se', title: 'Lab upgrade', orgUnitId: 'org-se', status: 'IN_PROGRESS' },
        { id: 'act-out', title: 'Farm survey', orgUnitId: 'org-caes', status: 'IN_PROGRESS' },
      ],
    });
    const dean = deanActor();

    await expect(
      service.updateObjectiveProgress('obj-out', { progressPercent: 60 }, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateObjectiveProgress('obj-cci', { progressPercent: 120 }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateObjectiveProgress('obj-cci', { progressPercent: 50, comment: ' x ' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateObjectiveProgress('missing', { progressPercent: 50 }, dean)
    ).rejects.toBeInstanceOf(NotFoundException);

    const updated = await service.updateObjectiveProgress(
      'obj-cci',
      { progressPercent: 88, comment: '  Accelerate lab rollout  ' },
      dean
    );
    expect(updated).toMatchObject({
      achievementPercent: 88,
      progressStatus: 'on_track',
      managementComment: 'Accelerate lab rollout',
      progressUpdatedById: 'u-dean',
    });
    expect(updated.progressUpdatedAt).toBeInstanceOf(Date);
    expect(objRepo.rows.find((row) => row.id === 'obj-cci')?.achievementPercent).toBe(88);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'OBJECTIVE_PROGRESS_UPDATED', resourceId: 'obj-cci' })
    );
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    ).toBe(true);

    await expect(
      service.sendActivityFeedback('act-out', { type: 'corrective_action', comment: 'Out of scope action' }, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.sendActivityFeedback('act-se', { type: 'invalid', comment: 'Valid length comment' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.sendActivityFeedback('act-se', { type: 'progress_update', comment: 'hey' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);

    const feedback = await service.sendActivityFeedback(
      'act-se',
      { type: 'corrective_action', comment: '  Provide a revised completion timeline  ' },
      dean
    );
    expect(feedback).toMatchObject({
      managerComment: 'Provide a revised completion timeline',
      feedbackType: 'corrective_action',
      feedbackById: 'u-dean',
    });
    expect(feedback.feedbackAt).toBeInstanceOf(Date);
    expect(actRepo.rows.find((row) => row.id === 'act-se')?.feedbackType).toBe('corrective_action');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACTIVITY_CORRECTIVE_ACTION', resourceId: 'act-se' })
    );

    const progressFeedback = await service.sendActivityFeedback(
      'act-se',
      { type: 'progress_update', comment: 'Share weekly progress update' },
      dean
    );
    expect(progressFeedback.feedbackType).toBe('progress_update');
  });

  function buildDeanReporting(
    seed: { kpis?: Row[]; measurements?: Row[]; reports?: Row[]; reviews?: Row[]; versions?: Row[] } = {}
  ) {
    const kpiRepo = createMockRepo(seed.kpis ?? []);
    const measRepo = createMockRepo(seed.measurements ?? []);
    const reportRepo = createMockRepo(seed.reports ?? []);
    const versionRepo = createMockRepo(seed.versions ?? []);
    const reviewRepo = createMockRepo(seed.reviews ?? []);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const em = { save: jest.fn(), create: jest.fn(), findOne: jest.fn() };
    const dataSource = { transaction: jest.fn(async (cb: (manager: typeof em) => Promise<unknown>) => cb(em)) };
    const service = new KpiReportingService(
      dataSource as any,
      kpiRepo as any,
      measRepo as any,
      reportRepo as any,
      versionRepo as any,
      reviewRepo as any,
      createMockRepo() as any,
      auditTrail as any,
      notifRepo as any
    );
    return { service, kpiRepo, measRepo, reportRepo, versionRepo, reviewRepo, notifRepo, auditTrail };
  }

  it('validates or returns KPI actuals with comments, recomputes KPIs and enforces Dean scope', async () => {
    const { service, kpiRepo, measRepo, notifRepo, auditTrail } = buildDeanReporting({
      kpis: [
        {
          id: 'kpi-1',
          code: 'KPI-ACE-01',
          name: 'Exit Exam Pass Rate',
          orgUnitId: 'org-se',
          baselineValue: 50,
          currentActual: 80,
          achievementPercent: 100,
          status: 'exceeding',
        },
        { id: 'kpi-out', code: 'KPI-OTHER', name: 'Other KPI', orgUnitId: 'org-caes', baselineValue: 10, currentActual: 20, achievementPercent: 200 },
      ],
      measurements: [
        {
          id: 'km-old',
          kpiId: 'kpi-1',
          periodLabel: 'FY 2026/27 Q1',
          recordedValue: 60,
          achievementPercent: 75,
          verificationStatus: 'VALIDATED',
          recordedAt: '2026-09-01',
        },
        {
          id: 'km-new',
          kpiId: 'kpi-1',
          periodLabel: 'FY 2026/27 Q2',
          recordedValue: 80,
          achievementPercent: 100,
          verificationStatus: 'PENDING',
          recordedAt: '2026-12-01',
        },
      ],
    });
    const dean = deanActor();

    await expect(
      service.validateMeasurement('kpi-out', { decision: 'validated' }, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.validateMeasurement('kpi-1', { decision: 'approved' as any }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.validateMeasurement('kpi-1', { decision: 'returned', comment: ' bad ', measurementId: 'km-new' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.validateMeasurement('kpi-1', { decision: 'validated', measurementId: 'missing' }, dean)
    ).rejects.toBeInstanceOf(NotFoundException);

    const returned = await service.validateMeasurement(
      'kpi-1',
      { decision: 'returned', comment: '  Recalculate cohort denominator  ', measurementId: 'km-new' },
      dean
    );
    expect(returned.measurement).toMatchObject({
      id: 'km-new',
      verificationStatus: 'RETURNED',
      verifiedById: 'u-dean',
      reviewComment: 'Recalculate cohort denominator',
    });
    expect(returned.measurement.verifiedAt).toBeInstanceOf(Date);
    expect(returned.kpi).toMatchObject({ currentActual: 60, achievementPercent: 75 });
    expect(measRepo.rows.find((row) => row.id === 'km-new')?.verificationStatus).toBe('RETURNED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'KPI_ACTUAL_RETURNED', resourceId: 'kpi-1' })
    );
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    ).toBe(true);

    const validated = await service.validateMeasurement(
      'kpi-1',
      { decision: 'validated', comment: 'Verified with corrected sheet', measurementId: 'km-new' },
      dean
    );
    expect(validated.measurement.verificationStatus).toBe('VALIDATED');
    expect(validated.kpi).toMatchObject({ currentActual: 80, achievementPercent: 100 });
    expect(kpiRepo.rows.find((row) => row.id === 'kpi-1')?.currentActual).toBe(80);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'KPI_ACTUAL_VALIDATED', resourceId: 'kpi-1' })
    );

    await expect(
      service.validateMeasurement('kpi-1', { decision: 'validated', measurementId: 'km-new' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('consolidates in-scope submitted/approved reports, rejects invalid sources, and guards report history', async () => {
    const { service, reportRepo, versionRepo, auditTrail, notifRepo } = buildDeanReporting({
      reports: [
        { id: 'rep-se', code: 'RPT-SE', title: 'SE Q2 Report', status: ReportStatus.SUBMITTED, orgUnitId: 'org-se', plannedTarget: 100, actualAchievement: 90, achievementPercent: 90 },
        { id: 'rep-cci', code: 'RPT-CCI', title: 'CCI Annual Report', status: ReportStatus.APPROVED, orgUnitId: 'org-cci', plannedTarget: 200, actualAchievement: 150, achievementPercent: 75 },
        { id: 'rep-draft', code: 'RPT-DRAFT', title: 'Draft Report', status: ReportStatus.DRAFT, orgUnitId: 'org-se', plannedTarget: 50, actualAchievement: 25, achievementPercent: 50 },
        { id: 'rep-out', code: 'RPT-OUT', title: 'Other College Report', status: ReportStatus.SUBMITTED, orgUnitId: 'org-caes', plannedTarget: 80, actualAchievement: 40, achievementPercent: 50 },
      ],
      reviews: [
        { id: 'rev-1', reportId: 'rep-se', reviewerId: 'u-dean', decision: ReportStatus.RETURNED, comment: 'Earlier review note', reviewedAt: new Date('2026-11-01') },
      ],
      versions: [
        { id: 'ver-1', reportId: 'rep-se', versionNumber: 1, status: ReportStatus.SUBMITTED, snapshotJson: { title: 'SE Q2 Report' }, changedById: 'u-head-se', createdAt: new Date('2026-12-01') },
      ],
    });
    const dean = deanActor();
    const baseDto = {
      title: 'College Q2 Consolidated Report',
      reportType: ReportingPeriodType.QUARTERLY,
      reportingPeriodLabel: 'FY 2026/27 Q2',
      objectiveId: 'obj-1',
      kpiId: 'kpi-1',
    };

    await expect(
      service.consolidateReports({ ...baseDto, sourceReportIds: [] }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.consolidateReports({ ...baseDto, sourceReportIds: ['rep-out'] }, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.consolidateReports({ ...baseDto, sourceReportIds: ['rep-draft'] }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.consolidateReports({ ...baseDto, sourceReportIds: ['missing'] }, dean)
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.consolidateReports({ ...baseDto, title: '   ', sourceReportIds: ['rep-se'] }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows).toHaveLength(4);

    const consolidated = await service.consolidateReports(
      {
        ...baseDto,
        sourceReportIds: ['rep-se', 'rep-cci', 'rep-se'],
        narrativeSummary: '  Consolidated college performance for Q2.  ',
      },
      dean
    );
    expect(consolidated).toMatchObject({
      title: 'College Q2 Consolidated Report',
      status: ReportStatus.SUBMITTED,
      orgUnitId: 'org-cci',
      plannedTarget: 300,
      actualAchievement: 240,
      achievementPercent: 80,
      consolidatedFrom: ['rep-se', 'rep-cci'],
      versionNumber: 1,
      narrativeSummary: 'Consolidated college performance for Q2.',
    });
    expect(reportRepo.rows.some((row) => row.id === consolidated.id)).toBe(true);
    expect(versionRepo.rows.find((row) => row.reportId === consolidated.id)).toMatchObject({
      versionNumber: 1,
      status: ReportStatus.SUBMITTED,
    });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_CONSOLIDATED', resourceId: consolidated.id })
    );
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)
    ).toBe(true);

    const history = await service.getReportHistory('rep-se', dean);
    expect(history.reportId).toBe('rep-se');
    expect(history.versions).toHaveLength(1);
    expect(history.reviews).toHaveLength(1);
    expect(history.reviews[0]).toMatchObject({ reviewerId: 'u-dean', comment: 'Earlier review note' });

    await expect(service.getReportHistory('rep-out', dean)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getReportHistory('missing', dean)).rejects.toBeInstanceOf(NotFoundException);
  });

  function buildOperations(docs: Row[]) {
    const docRepo = createMockRepo(docs);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = createMockRepo();
    const service = new OperationsService(
      {} as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      docRepo as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      notifRepo as any,
      unused as any,
      unused as any,
      auditTrail as any
    );
    return { service, docRepo, notifRepo, auditTrail };
  }

  it('versions, verifies, downloads and scopes evidence records for Deans', async () => {
    const { service, docRepo, notifRepo, auditTrail } = buildOperations([
      {
        id: 'ev-se',
        title: 'Exit Exam Sheet',
        originalFilename: 'exit-sheet.pdf',
        storagePath: 'metadata/exit-sheet.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 120000,
        orgUnitId: 'org-se',
        version: 1,
        reportId: null,
        versionHistory: null,
        uploadedById: 'u-head-se',
        uploadedAt: '2026-10-01',
        verificationStatus: 'PENDING',
        notes: 'Original upload',
      },
      {
        id: 'ev-out',
        title: 'Farm Survey',
        originalFilename: 'farm.pdf',
        storagePath: 'metadata/farm.pdf',
        orgUnitId: 'org-caes',
        version: 1,
        verificationStatus: 'PENDING',
      },
    ]);
    const dean = deanActor();

    await expect(
      service.saveDocumentMetadata(
        { title: 'Out of scope evidence', fileName: 'x.pdf', orgUnitId: 'org-caes' },
        dean
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.saveDocumentMetadata({ title: ' ', fileName: 'x.pdf', orgUnitId: 'org-se' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);

    const v2 = await service.saveDocumentMetadata(
      {
        title: 'Exit Exam Sheet',
        fileName: 'exit-sheet-v2.pdf',
        fileType: 'application/pdf',
        sizeKb: 140,
        orgUnitId: 'org-se',
        periodLabel: 'FY 2026/27 Q2',
        description: 'Resubmitted with moderation signatures',
      },
      dean
    );
    expect(v2).toMatchObject({ version: 2, orgUnitId: 'org-se', verificationStatus: 'PENDING' });
    expect((v2.versionHistory as Row[])).toHaveLength(1);
    expect((v2.versionHistory as Row[])[0]).toMatchObject({ version: 1, fileName: 'exit-sheet.pdf', uploadedBy: 'u-head-se' });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EVIDENCE_UPLOADED', resourceId: v2.id })
    );

    await expect(
      service.verifyDocument('ev-out', 'VERIFIED' as any, undefined, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.verifyDocument('ev-se', 'PENDING' as any, undefined, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.verifyDocument('ev-se', 'REJECTED' as any, ' bad ', dean)
    ).rejects.toBeInstanceOf(BadRequestException);

    const rejected = await service.verifyDocument('ev-se', 'REJECTED' as any, '  Illegible moderation page  ', dean);
    expect(rejected).toMatchObject({
      verificationStatus: 'REJECTED',
      verifiedById: 'u-dean',
      reviewComment: 'Illegible moderation page',
      notes: 'Illegible moderation page',
    });
    expect(rejected.verifiedAt).toBeInstanceOf(Date);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EVIDENCE_REJECTED', resourceId: 'ev-se' })
    );
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    ).toBe(true);

    const verified = await service.verifyDocument('ev-se', 'VERIFIED' as any, 'Re-uploaded and verified', dean);
    expect(verified.verificationStatus).toBe('VERIFIED');
    expect(docRepo.rows.find((row) => row.id === 'ev-se')?.verificationStatus).toBe('VERIFIED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EVIDENCE_VERIFIED', resourceId: 'ev-se' })
    );

    const outRes = { setHeader: jest.fn(), send: jest.fn() };
    await expect(service.downloadDocument('ev-out', dean, outRes as any)).rejects.toBeInstanceOf(
      ForbiddenException
    );
    await expect(service.downloadDocument('missing', dean, outRes as any)).rejects.toBeInstanceOf(
      NotFoundException
    );

    const res = { setHeader: jest.fn(), send: jest.fn() };
    await service.downloadDocument('ev-se', dean, res as any);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/plain; charset=utf-8');
    const body = String(res.send.mock.calls[0][0]);
    expect(body).toContain('Exit Exam Sheet');
    expect(body).toContain('Version: v1');
    expect(body).toContain('Verification Status: VERIFIED');
  });

  function buildUsersOrgForUnits(units: Row[]) {
    const orgUnitRepo = createMockRepo(units);
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = createMockRepo();
    const service = new UsersOrgService(
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      orgUnitRepo as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      auditTrail as any
    );
    return { service, orgUnitRepo, auditTrail };
  }

  it('scopes org-unit listings/updates for Deans and blocks structural changes', async () => {
    const { service, orgUnitRepo, auditTrail } = buildUsersOrgForUnits([
      { id: 'org-hu', code: 'HU-00', name: 'Haramaya University', type: 'UNIVERSITY', parentId: null, isActive: true },
      { id: 'org-cci', code: 'COL-CCI', name: 'College of Computing and Informatics', type: 'COLLEGE', parentId: 'org-hu', isActive: true, headName: 'Dr. Chaltu Regassa', staffCount: 215 },
      { id: 'org-se', code: 'DEP-SE', name: 'Department of Software Engineering', type: 'DEPARTMENT', parentId: 'org-cci', isActive: true },
      { id: 'org-caes', code: 'COL-CAES', name: 'College of Agriculture and Environmental Sciences', type: 'COLLEGE', parentId: 'org-hu', isActive: true },
    ]);
    const dean = deanActor();

    const visibleUnits = await service.listOrgUnits(dean);
    expect(visibleUnits.map((unit: Row) => unit.id).sort()).toEqual(['org-cci', 'org-se']);

    await expect(
      service.updateOrgUnit('org-caes', { name: 'Out of scope rename' } as any, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateOrgUnit('org-cci', { code: 'COL-NEW' } as any, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateOrgUnit('org-cci', { type: 'DIRECTORATE' } as any, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateOrgUnit('org-cci', { parentId: 'org-caes' } as any, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateOrgUnit('org-cci', { isActive: false } as any, dean)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(orgUnitRepo.rows.find((row) => row.id === 'org-caes')?.name).toBe(
      'College of Agriculture and Environmental Sciences'
    );

    const updated = await service.updateOrgUnit(
      'org-cci',
      { name: '  College of Computing & Informatics  ', headName: '  Dr. New Dean  ', staffCount: 240 } as any,
      dean
    );
    expect(updated).toMatchObject({
      name: 'College of Computing & Informatics',
      headName: 'Dr. New Dean',
      staffCount: 240,
    });
    expect(orgUnitRepo.rows.find((row) => row.id === 'org-cci')?.name).toBe('College of Computing & Informatics');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ORG_UNIT_UPDATED', resourceId: 'org-cci' })
    );
  });
});

describe('HU-SPMS Department Head Workspace Scope & Workflows', () => {
  const deptActor = (overrides: Row = {}) =>
    ({
      userId: 'u-dept-se',
      fullName: 'Mr. Dawit Bekele',
      roles: [CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON],
      permissions: [
        'action_plans:create',
        'action_plans:update',
        'kpis:update',
        'reports:create',
        'reports:submit',
        'documents:upload',
        'documents:view',
      ],
      orgUnitId: 'org-se',
      subordinateOrgUnitIds: [],
      ...overrides,
    }) as any;

  const deanActor = (overrides: Row = {}) =>
    ({
      userId: 'u-dean-cci',
      fullName: 'Dr. Chaltu Regassa',
      roles: [CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD],
      permissions: ['reports:review', 'reports:approve', 'documents:verify', 'kpis:update'],
      orgUnitId: 'org-cci',
      subordinateOrgUnitIds: ['org-se', 'org-cs'],
      ...overrides,
    }) as any;

  const narrative = {
    activitiesCompleted: 'Completed curriculum review and lab upgrade',
    challenges: 'Shortage of lab demonstrators',
    gapReasons: 'Practical sessions ran below plan',
    correctiveMeasures: 'Recruit two part-time demonstrators',
    narrativeSummary: 'Overall performance is on track with minor gaps.',
  };

  function buildDeptPlanning(
    seed: {
      actionPlans?: Row[];
      activities?: Row[];
      documents?: Row[];
      users?: Row[];
      auditLogs?: Row[];
    } = {}
  ) {
    const apRepo = createMockRepo(seed.actionPlans ?? []);
    const actRepo = createMockRepo(seed.activities ?? []);
    const docRepo = createMockRepo(seed.documents ?? []);
    const userRepo = createMockRepo(seed.users ?? []);
    const auditLogRepo = createMockRepo(seed.auditLogs ?? []);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = createMockRepo();
    const service = new PlanningService(
      {} as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      apRepo as any,
      actRepo as any,
      auditTrail as any,
      notifRepo as any,
      docRepo as any,
      userRepo as any,
      auditLogRepo as any
    );
    return { service, apRepo, actRepo, docRepo, userRepo, auditLogRepo, notifRepo, auditTrail };
  }

  function buildDeptReporting(
    seed: {
      kpis?: Row[];
      measurements?: Row[];
      reports?: Row[];
      versions?: Row[];
      reviews?: Row[];
      documents?: Row[];
      periods?: Row[];
      objectives?: Row[];
    } = {}
  ) {
    const kpiRepo = createMockRepo(seed.kpis ?? []);
    const measRepo = createMockRepo(seed.measurements ?? []);
    const reportRepo = createMockRepo(seed.reports ?? []);
    const versionRepo = createMockRepo(seed.versions ?? []);
    const reviewRepo = createMockRepo(seed.reviews ?? []);
    const docRepo = createMockRepo(seed.documents ?? []);
    const rpRepo = createMockRepo(seed.periods ?? []);
    const objRepo = createMockRepo(seed.objectives ?? []);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const em = {
      create: jest.fn((_entity: unknown, data: Row) => ({ ...data })),
      save: jest.fn(async (entity: Row) => {
        if (!entity) return entity;
        if ('decision' in entity && 'reviewerId' in entity) {
          reviewRepo.rows.push({ ...entity });
          return entity;
        }
        if ('reportType' in entity) {
          const existing = reportRepo.rows.find((row) => row.id === entity.id);
          if (existing) {
            Object.assign(existing, entity);
            return existing;
          }
          reportRepo.rows.push({ ...entity });
          return entity;
        }
        if ('periodLabel' in entity && 'recordedValue' in entity) {
          measRepo.rows.push({ ...entity });
          return entity;
        }
        const kpi = kpiRepo.rows.find((row) => row.id === entity.id);
        if (kpi) {
          Object.assign(kpi, entity);
          return kpi;
        }
        return entity;
      }),
      findOne: jest.fn(async (_entity: unknown, opts: { where?: Row }) => {
        const where = opts?.where || {};
        const found = reportRepo.rows.find((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value)
        );
        return found ? { ...found } : null;
      }),
    };
    const dataSource = {
      transaction: jest.fn(async (cb: (manager: typeof em) => Promise<unknown>) => cb(em)),
    };
    const service = new KpiReportingService(
      dataSource as any,
      kpiRepo as any,
      measRepo as any,
      reportRepo as any,
      versionRepo as any,
      reviewRepo as any,
      createMockRepo() as any,
      auditTrail as any,
      notifRepo as any,
      docRepo as any,
      rpRepo as any,
      objRepo as any
    );
    return {
      service,
      kpiRepo,
      measRepo,
      reportRepo,
      versionRepo,
      reviewRepo,
      docRepo,
      rpRepo,
      objRepo,
      notifRepo,
      auditTrail,
      em,
      dataSource,
    };
  }

  function buildDeptOperations(
    seed: { documents?: Row[]; reports?: Row[]; kpis?: Row[]; objectives?: Row[]; activities?: Row[] } = {}
  ) {
    const docRepo = createMockRepo(seed.documents ?? []);
    const reportRepo = createMockRepo(seed.reports ?? []);
    const kpiRepo = createMockRepo(seed.kpis ?? []);
    const objRepo = createMockRepo(seed.objectives ?? []);
    const actRepo = createMockRepo(seed.activities ?? []);
    const notifRepo = createMockRepo();
    const auditTrail = { log: jest.fn(async () => undefined) };
    const unused = createMockRepo();
    const service = new OperationsService(
      {} as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      docRepo as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      unused as any,
      notifRepo as any,
      unused as any,
      unused as any,
      auditTrail as any,
      reportRepo as any,
      kpiRepo as any,
      objRepo as any,
      actRepo as any
    );
    return { service, docRepo, reportRepo, kpiRepo, objRepo, actRepo, notifRepo, auditTrail };
  }

  it('creates and updates departmental activities within own-unit scope with assignment, completion rules, history and audit', async () => {
    const { service, apRepo, actRepo, auditTrail } = buildDeptPlanning({
      actionPlans: [
        { id: 'ap-se', orgUnitId: 'org-se', title: 'SE Lab Plan', plannedStart: '2026-07-01', plannedEnd: '2027-06-30', progressPercent: 0, status: 'ACTIVE' },
        { id: 'ap-other', orgUnitId: 'org-caes', title: 'Other Plan', plannedStart: '2026-07-01', plannedEnd: '2027-06-30', progressPercent: 0, status: 'ACTIVE' },
      ],
      activities: [
        { id: 'act-se', actionPlanId: 'ap-se', orgUnitId: 'org-se', title: 'Lab upgrade', milestone: 'Lab ready', deliverable: 'Lab', targetValue: '10', actualValue: '0', dueDate: '2026-12-31', status: 'PENDING', progressPercent: 0, evidenceJson: null, completionNotes: null },
        { id: 'act-out', actionPlanId: 'ap-other', orgUnitId: 'org-caes', title: 'Farm survey', milestone: 'Survey', deliverable: 'Report', targetValue: '5', actualValue: '0', dueDate: '2026-12-31', status: 'IN_PROGRESS', progressPercent: 20 },
      ],
      documents: [
        { id: 'doc-se', orgUnitId: 'org-se', title: 'Lab Photo', verificationStatus: 'VERIFIED' },
        { id: 'doc-rej', orgUnitId: 'org-se', title: 'Draft Photo', verificationStatus: 'REJECTED' },
        { id: 'doc-out', orgUnitId: 'org-caes', title: 'Other Doc', verificationStatus: 'VERIFIED' },
      ],
      users: [
        { id: 'usr-se', orgUnitId: 'org-se', status: 'ACTIVE', fullName: 'SE Staff' },
        { id: 'usr-out', orgUnitId: 'org-caes', status: 'ACTIVE', fullName: 'Other Staff' },
        { id: 'usr-susp', orgUnitId: 'org-se', status: 'SUSPENDED', fullName: 'Suspended Staff' },
      ],
      auditLogs: [
        { id: 'al-1', resourceType: 'PlanActivity', resourceId: 'act-se', action: 'ACTIVITY_COMPLETED', createdAt: new Date('2026-12-01') },
        { id: 'al-2', resourceType: 'PlanActivity', resourceId: 'act-out', action: 'ACTIVITY_CREATED', createdAt: new Date('2026-12-02') },
        { id: 'al-3', resourceType: 'PerformanceReport', resourceId: 'act-se', action: 'REPORT_CREATED', createdAt: new Date('2026-12-03') },
      ],
    });
    const dept = deptActor();
    const dean = deanActor();
    const baseCreate = {
      actionPlanId: 'ap-se',
      orgUnitId: 'org-se',
      title: 'Deploy exam software',
      milestone: 'Software deployed',
      deliverable: 'Lab deployment report',
      targetValue: '5 labs',
      dueDate: '2027-01-15',
    };

    // Scope, existence and field validation.
    await expect(service.createActivity({ ...baseCreate, orgUnitId: 'org-caes' }, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createActivity({ ...baseCreate, actionPlanId: 'ap-other' }, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createActivity({ ...baseCreate, title: ' ' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, milestone: '' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, actionPlanId: 'missing' }, dept)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.createActivity({ ...baseCreate, dueDate: '15/01/2027' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, startDate: '2027-02-01' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, status: 'WAITING' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, responsibleUserId: 'usr-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, responsibleUserId: 'usr-susp' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, evidenceIds: ['doc-out'] }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createActivity({ ...baseCreate, evidenceIds: ['doc-rej'] }, dept)).rejects.toBeInstanceOf(BadRequestException);
    expect(actRepo.rows).toHaveLength(2);

    // Department completion rules: completion notes + evidence + actual value.
    await expect(
      service.createActivity({ ...baseCreate, status: 'COMPLETED', actualValue: '5' }, dept)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createActivity(
        { ...baseCreate, status: 'COMPLETED', actualValue: '5', completionNotes: 'All five labs deployed' },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createActivity(
        { ...baseCreate, status: 'COMPLETED', actualValue: '0', completionNotes: 'All five labs deployed', evidenceIds: ['doc-se'] },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(actRepo.rows).toHaveLength(2);

    // Valid creation with assignment, start date and evidence.
    const created = await service.createActivity(
      {
        ...baseCreate,
        responsibleUserId: 'usr-se',
        status: 'in progress',
        progressPercent: 40,
        startDate: '2026-12-01',
        evidenceIds: ['doc-se', 'doc-se'],
      },
      dept
    );
    expect(created).toMatchObject({
      actionPlanId: 'ap-se',
      orgUnitId: 'org-se',
      responsibleUserId: 'usr-se',
      title: 'Deploy exam software',
      status: 'IN_PROGRESS',
      progressPercent: 40,
      actualValue: '0',
      startDate: '2026-12-01',
      dueDate: '2027-01-15',
    });
    expect(created.evidenceJson).toEqual(['doc-se']);
    expect(apRepo.rows.find((row) => row.id === 'ap-se')?.progressPercent).toBe(20);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACTIVITY_CREATED', resourceId: created.id, resourceType: 'PlanActivity' })
    );

    const completedCreate = await service.createActivity(
      {
        ...baseCreate,
        title: 'Commission smart boards',
        status: 'Completed',
        actualValue: '5',
        completionNotes: 'Smart boards commissioned and tested',
        evidenceIds: ['doc-se'],
      },
      dept
    );
    expect(completedCreate.status).toBe('COMPLETED');
    expect(completedCreate.progressPercent).toBe(100);
    expect(completedCreate.completedAt).toBeInstanceOf(Date);

    // Update scope, validation and completion guards.
    await expect(service.updateActivityStatus('act-out', 'IN_PROGRESS', undefined, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updateActivityStatus('missing', 'IN_PROGRESS', undefined, dept)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateActivityStatus('act-se', 'UNKNOWN', undefined, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateActivityStatus('act-se', undefined, undefined, dept, { title: 'ab' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateActivityStatus('act-se', 'IN_PROGRESS', undefined, dept, { dueDate: '2026-11-01', startDate: '2026-12-01' })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateActivityStatus('act-se', 'IN_PROGRESS', undefined, dept, { responsibleUserId: 'usr-out' })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateActivityStatus('act-se', 'IN_PROGRESS', undefined, dept, { evidenceIds: ['doc-out'] })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateActivityStatus('act-se', 'COMPLETED', '0', dept, { completionNotes: 'Completed lab upgrade', evidenceIds: ['doc-se'] })
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateActivityStatus('act-se', 'COMPLETED', '10', dept, { completionNotes: 'Completed lab upgrade' })
    ).rejects.toBeInstanceOf(BadRequestException);

    const started = await service.updateActivityStatus('act-se', 'IN PROGRESS', '3', dept, {
      progressPercent: 50,
      startDate: '2026-12-01',
      challenges: '  Vendor delay  ',
      correctiveActions: 'Escalate to vendor',
    });
    expect(started).toMatchObject({
      status: 'IN_PROGRESS',
      progressPercent: 50,
      actualValue: '3',
      challenges: 'Vendor delay',
      correctiveActions: 'Escalate to vendor',
    });
    expect(started.completedAt).toBeNull();
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACTIVITY_UPDATED', resourceId: 'act-se' })
    );
    // Parent plan completion is the average of its activities: (40 + 100 + 50) / 3.
    expect(apRepo.rows.find((row) => row.id === 'ap-se')?.progressPercent).toBe(63.33);

    const done = await service.updateActivityStatus('act-se', 'completed', '10', dept, {
      completionNotes: 'All ten workstations upgraded and verified',
      evidenceIds: ['doc-se'],
    });
    expect(done).toMatchObject({
      status: 'COMPLETED',
      progressPercent: 100,
      actualValue: '10',
      completionNotes: 'All ten workstations upgraded and verified',
      evidenceJson: ['doc-se'],
    });
    expect(done.completedAt).toBeInstanceOf(Date);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACTIVITY_COMPLETED', resourceId: 'act-se' })
    );

    const verified = await service.updateActivityStatus('act-se', undefined, undefined, dean, { verified: true });
    expect(verified.verifiedById).toBe('u-dean-cci');
    expect(verified.verifiedAt).toBeInstanceOf(Date);
    expect(verified.status).toBe('COMPLETED');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ACTIVITY_VERIFIED', resourceId: 'act-se' })
    );

    // Activity history is scoped and filtered to the activity being inspected.
    await expect(service.getActivityHistory('act-out', dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getActivityHistory('missing', dept)).rejects.toBeInstanceOf(NotFoundException);
    const history = await service.getActivityHistory('act-se', dept);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ id: 'al-1', resourceType: 'PlanActivity', resourceId: 'act-se' });
  });

  it('records KPI measurements only for own-department KPIs and periods, blocks duplicates and supports returned-measurement corrections', async () => {
    const { service, kpiRepo, measRepo, auditTrail } = buildDeptReporting({
      kpis: [
        {
          id: 'kpi-1',
          code: 'SE-KPI-01',
          name: 'Graduation Rate',
          orgUnitId: 'org-se',
          objectiveId: 'obj-se',
          measurementType: KpiMeasurementType.NUMBER,
          direction: KpiDirection.HIGHER_IS_BETTER,
          baselineValue: 0,
          currentActual: 0,
          achievementPercent: 0,
          status: 'critical',
        },
        {
          id: 'kpi-out',
          code: 'AG-KPI-01',
          name: 'Other KPI',
          orgUnitId: 'org-caes',
          objectiveId: 'obj-out',
          measurementType: KpiMeasurementType.NUMBER,
          direction: KpiDirection.HIGHER_IS_BETTER,
          baselineValue: 0,
          currentActual: 0,
          achievementPercent: 0,
        },
      ],
      measurements: [
        { id: 'km-q1-returned', kpiId: 'kpi-1', periodLabel: 'FY 2026/27 Q1', recordedValue: 60, targetValue: 100, achievementPercent: 60, verificationStatus: 'RETURNED', recordedAt: '2026-10-05', reviewComment: 'Recalculate cohort' },
        { id: 'km-q1-validated', kpiId: 'kpi-1', periodLabel: 'FY 2026/27 Q1', recordedValue: 70, targetValue: 100, achievementPercent: 70, verificationStatus: 'VALIDATED', recordedAt: '2026-06-30' },
      ],
      documents: [
        { id: 'doc-se', orgUnitId: 'org-se', title: 'Cohort Sheet', verificationStatus: 'VERIFIED' },
        { id: 'doc-rej', orgUnitId: 'org-se', title: 'Rejected Sheet', verificationStatus: 'REJECTED' },
        { id: 'doc-out', orgUnitId: 'org-caes', title: 'Other Sheet', verificationStatus: 'PENDING' },
      ],
      periods: [
        { id: 'rp-q1', name: 'FY 2026/27 Q1', status: 'OPEN' },
        { id: 'rp-q2', name: 'FY 2026/27 Q2', status: 'OPEN' },
        { id: 'rp-q3', name: 'FY 2026/27 Q3', status: 'CLOSED' },
      ],
    });
    const dept = deptActor();
    const dto = { periodLabel: 'FY 2026/27 Q2', recordedValue: 50, targetValue: 100, notes: '  Mid-year cohort  ' };

    await expect(service.recordMeasurement('kpi-out', dto, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.recordMeasurement('missing', dto, dept)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, periodLabel: 'FY 2099/00 Q9' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, reportingPeriodId: 'rp-q3' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, recordedValue: -5 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, targetValue: -1 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, evidenceId: 'doc-missing' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, evidenceId: 'doc-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.recordMeasurement('kpi-1', { ...dto, evidenceId: 'doc-rej' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    expect(measRepo.rows).toHaveLength(2);

    const recorded = await service.recordMeasurement(
      'kpi-1',
      { ...dto, reportingPeriodId: 'rp-q2', evidenceId: 'doc-se' },
      dept
    );
    expect(recorded.measurement).toMatchObject({
      kpiId: 'kpi-1',
      periodLabel: 'FY 2026/27 Q2',
      reportingPeriodId: 'rp-q2',
      recordedValue: 50,
      targetValue: 100,
      achievementPercent: 50,
      verificationStatus: 'PENDING',
      recordedById: 'u-dept-se',
      notes: 'Mid-year cohort',
      evidenceId: 'doc-se',
      supersedesId: null,
    });
    expect(recorded.variance).toBe(-50);
    expect(recorded.status).toBe('CRITICAL');
    expect(recorded.kpi).toMatchObject({ currentActual: 50, achievementPercent: 50 });
    expect(kpiRepo.rows.find((row) => row.id === 'kpi-1')).toMatchObject({ currentActual: 50, achievementPercent: 50 });
    expect(measRepo.rows).toHaveLength(3);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'KPI_MEASURED', resourceId: 'kpi-1', resourceType: 'KPI' })
    );
    const q2MeasurementId = (recorded.measurement as Row).id;

    // Duplicate KPI + period measurements are rejected unless correcting a returned measurement.
    await expect(
      service.recordMeasurement('kpi-1', { ...dto, periodLabel: '  fy 2026/27   Q2 ' }, dept)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.recordMeasurement('kpi-1', { ...dto, correctionOfId: q2MeasurementId }, dept)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.recordMeasurement('kpi-1', { ...dto, correctionOfId: 'km-q1-returned' }, dept)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.recordMeasurement('kpi-1', { ...dto, periodLabel: 'FY 2026/27 Q1' }, dept)
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.recordMeasurement('kpi-1', { ...dto, periodLabel: 'FY 2026/27 Q1', correctionOfId: 'km-q1-validated' }, dept)
    ).rejects.toBeInstanceOf(ConflictException);
    expect(measRepo.rows).toHaveLength(3);

    const corrected = await service.recordMeasurement(
      'kpi-1',
      {
        periodLabel: 'FY 2026/27 Q1',
        recordedValue: 80,
        targetValue: 100,
        correctionOfId: 'km-q1-returned',
        notes: 'Corrected cohort denominator',
      },
      dept
    );
    expect(corrected.measurement).toMatchObject({
      kpiId: 'kpi-1',
      periodLabel: 'FY 2026/27 Q1',
      recordedValue: 80,
      targetValue: 100,
      achievementPercent: 80,
      verificationStatus: 'PENDING',
      supersedesId: 'km-q1-returned',
      recordedById: 'u-dept-se',
    });
    expect(corrected.status).toBe('ON_TRACK');
    expect(corrected.kpi).toMatchObject({ currentActual: 80, achievementPercent: 80 });
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'KPI_MEASUREMENT_REVISED', resourceId: 'kpi-1' })
    );

    // A returned measurement can only be superseded once.
    await expect(
      service.recordMeasurement(
        'kpi-1',
        { periodLabel: 'FY 2026/27 Q1', recordedValue: 85, targetValue: 100, correctionOfId: 'km-q1-returned' },
        dept
      )
    ).rejects.toBeInstanceOf(ConflictException);
    expect(measRepo.rows).toHaveLength(4);

    await expect(service.getKpiHistory('kpi-out', dept)).rejects.toBeInstanceOf(ForbiddenException);
    const history = await service.getKpiHistory('kpi-1', dept);
    expect(history).toHaveLength(4);
    expect(history.map((row: Row) => row.id)).toEqual(
      expect.arrayContaining(['km-q1-returned', 'km-q1-validated', q2MeasurementId])
    );
  });

  it('runs the full report workflow draft -> submit -> return -> correct -> resubmit -> approve with validation, read-only guards, versioning, notifications and export audit', async () => {
    const seedReport = (over: Row): Row => ({
      orgUnitId: 'org-se',
      objectiveId: 'obj-se',
      kpiId: 'kpi-1',
      plannedTarget: 100,
      actualAchievement: 80,
      achievementPercent: 80,
      versionNumber: 1,
      preparedById: 'u-dept-se',
      submittedBy: 'Mr. Dawit Bekele',
      submittedAt: null,
      reviewedById: null,
      reviewedAt: null,
      reviewerComment: null,
      reportingOfficer: 'Mr. Dawit Bekele',
      reportingDate: '2026-10-10',
      evidenceRefs: null,
      evidenceIds: [],
      ...narrative,
      ...over,
    });
    const { service, reportRepo, versionRepo, reviewRepo, docRepo, notifRepo, auditTrail } = buildDeptReporting({
      kpis: [
        { id: 'kpi-1', code: 'SE-KPI-01', name: 'Graduation Rate', orgUnitId: 'org-se', objectiveId: 'obj-se' },
        { id: 'kpi-out', code: 'AG-KPI-01', name: 'Other KPI', orgUnitId: 'org-caes', objectiveId: 'obj-out' },
        { id: 'kpi-misaligned', code: 'SE-KPI-02', name: 'Misaligned KPI', orgUnitId: 'org-se', objectiveId: 'obj-se-other' },
      ],
      objectives: [
        { id: 'obj-se', code: 'OBJ-SE', title: 'SE Objective', assignedUnitId: 'org-se' },
        { id: 'obj-out', code: 'OBJ-AG', title: 'AG Objective', assignedUnitId: 'org-caes' },
        { id: 'obj-se-other', code: 'OBJ-SE-2', title: 'Other SE Objective', assignedUnitId: 'org-se' },
      ],
      periods: [
        { id: 'rp-q1', name: 'FY 2026/27 Q1', status: 'OPEN' },
        { id: 'rp-q2', name: 'FY 2026/27 Q2', status: 'OPEN' },
        { id: 'rp-q3', name: 'FY 2026/27 Q3', status: 'CLOSED' },
      ],
      documents: [
        { id: 'doc-rep-se', orgUnitId: 'org-se', title: 'Q1 Evidence', originalFilename: 'q1.pdf', verificationStatus: 'VERIFIED', reportId: 'rep-se-draft' },
        { id: 'doc-se', orgUnitId: 'org-se', title: 'Curriculum Review Minutes', originalFilename: 'minutes.pdf', verificationStatus: 'PENDING', reportId: null },
        { id: 'doc-rej', orgUnitId: 'org-se', title: 'Rejected Doc', verificationStatus: 'REJECTED', reportId: null },
        { id: 'doc-out', orgUnitId: 'org-caes', title: 'Other Dept Doc', verificationStatus: 'PENDING', reportId: null },
      ],
      reports: [
        seedReport({
          id: 'rep-se-draft',
          code: 'RPT-SE-D1',
          title: 'SE Midterm Self Assessment',
          reportType: ReportingPeriodType.MIDTERM,
          reportingPeriodLabel: 'FY 2026/27 Q1',
          status: ReportStatus.DRAFT,
        }),
        seedReport({
          id: 'rep-se-approved',
          code: 'RPT-SE-A1',
          title: 'SE Annual Report 2025/26',
          reportType: ReportingPeriodType.ANNUAL,
          reportingPeriodLabel: 'FY 2025/26 Q4',
          status: ReportStatus.APPROVED,
          actualAchievement: 95,
          achievementPercent: 95,
          versionNumber: 3,
        }),
        seedReport({
          id: 'rep-se-noev',
          code: 'RPT-SE-N1',
          title: 'SE Midterm Without Evidence',
          reportType: ReportingPeriodType.MIDTERM,
          reportingPeriodLabel: 'FY 2026/27 Q2',
          status: ReportStatus.DRAFT,
        }),
        seedReport({
          id: 'rep-se-empty',
          code: 'RPT-SE-E1',
          title: 'SE Annual With Missing Narrative',
          reportType: ReportingPeriodType.ANNUAL,
          reportingPeriodLabel: 'FY 2026/27 Q1',
          status: ReportStatus.DRAFT,
          challenges: '   ',
          evidenceRefs: ['Signed minutes ref 2026/01'],
        }),
        seedReport({
          id: 'rep-out',
          code: 'RPT-AG-D1',
          title: 'AG Draft Report',
          reportType: ReportingPeriodType.QUARTERLY,
          reportingPeriodLabel: 'FY 2026/27 Q2',
          orgUnitId: 'org-caes',
          objectiveId: 'obj-out',
          kpiId: 'kpi-out',
          plannedTarget: 50,
          actualAchievement: 20,
          achievementPercent: 40,
          preparedById: 'u-dept-ag',
          status: ReportStatus.DRAFT,
        }),
      ],
      versions: [
        { id: 'ver-se-1', reportId: 'rep-se-draft', versionNumber: 1, status: ReportStatus.DRAFT, snapshotJson: { title: 'SE Midterm Self Assessment' }, changedById: 'u-dept-se', createdAt: new Date('2026-10-01') },
      ],
    });
    const dept = deptActor();
    const dean = deanActor();
    const validDto = () => ({
      title: 'SE Quarterly Performance Report',
      reportType: ReportingPeriodType.QUARTERLY,
      reportingPeriodLabel: 'FY 2026/27 Q2',
      objectiveId: 'obj-se',
      kpiId: 'kpi-1',
      plannedTarget: 200,
      actualAchievement: 150,
      ...narrative,
      reportingOfficer: '  Mr. Dawit Bekele  ',
      reportingDate: '2026-12-20',
      baselineValue: 40,
      previousAchievement: 70,
      implementationProgress: 60,
      remarks: '  Ready for review  ',
    });

    // ---------------------------------------------------------------
    // Field, period, alignment and evidence validation
    // ---------------------------------------------------------------
    await expect(service.saveOrUpdateReport({ ...validDto(), title: 'Hey' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), reportingPeriodLabel: 'Not A Period' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), plannedTarget: 0 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), actualAchievement: -1 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    for (const field of ['activitiesCompleted', 'challenges', 'gapReasons', 'correctiveMeasures', 'narrativeSummary'] as const) {
      await expect(service.saveOrUpdateReport({ ...validDto(), [field]: '   ' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(service.saveOrUpdateReport({ ...validDto(), reportingDate: '2026-13-05' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), baselineValue: -2 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), previousAchievement: 250 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), performanceStatus: 'amazing' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), objectiveId: 'obj-out' }, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveOrUpdateReport({ ...validDto(), kpiId: 'kpi-out' }, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveOrUpdateReport({ ...validDto(), kpiId: 'kpi-misaligned' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), evidenceIds: ['doc-out'] }, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveOrUpdateReport({ ...validDto(), evidenceIds: ['doc-rej'] }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOrUpdateReport({ ...validDto(), evidenceIds: ['doc-missing'] }, dept)).rejects.toBeInstanceOf(BadRequestException);
    // Closed reporting periods cannot receive new reports.
    await expect(
      service.saveOrUpdateReport({ ...validDto(), reportingPeriodLabel: 'FY 2026/27 Q3' }, dept)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows).toHaveLength(5);

    // ---------------------------------------------------------------
    // Duplicate guard and valid draft creation
    // ---------------------------------------------------------------
    await expect(
      service.saveOrUpdateReport(
        {
          ...validDto(),
          title: 'Duplicate Midterm Report',
          reportType: ReportingPeriodType.MIDTERM,
          reportingPeriodLabel: 'FY 2026/27 Q1',
        },
        dept
      )
    ).rejects.toBeInstanceOf(ConflictException);

    const created = await service.saveOrUpdateReport(
      { ...validDto(), evidenceIds: ['doc-se'], evidenceRefs: ['Minutes ref 2026/12'] },
      dept
    );
    expect(created).toMatchObject({
      title: 'SE Quarterly Performance Report',
      reportType: ReportingPeriodType.QUARTERLY,
      reportingPeriodLabel: 'FY 2026/27 Q2',
      orgUnitId: 'org-se',
      objectiveId: 'obj-se',
      kpiId: 'kpi-1',
      status: ReportStatus.DRAFT,
      plannedTarget: 200,
      actualAchievement: 150,
      achievementPercent: 75,
      versionNumber: 1,
      reportingOfficer: 'Mr. Dawit Bekele',
      reportingDate: '2026-12-20',
      baselineValue: 40,
      previousAchievement: 70,
      implementationProgress: 60,
      performanceStatus: 'at_risk',
      preparedById: 'u-dept-se',
      remarks: 'Ready for review',
    });
    expect((created as Row).evidenceRefs).toEqual(['Minutes ref 2026/12']);
    const createdId = (created as Row).id as string;
    expect(reportRepo.rows.some((row) => row.id === createdId)).toBe(true);
    expect(versionRepo.rows.filter((row) => row.reportId === createdId)).toHaveLength(1);
    expect(docRepo.rows.find((row) => row.id === 'doc-se')?.reportId).toBe(createdId);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_CREATED', resourceId: createdId, resourceType: 'PerformanceReport' })
    );
    await expect(service.saveOrUpdateReport(validDto(), dept)).rejects.toBeInstanceOf(ConflictException);

    // ---------------------------------------------------------------
    // Draft edit, out-of-scope and immutable record guards
    // ---------------------------------------------------------------
    const draftEditDto = {
      ...validDto(),
      id: 'rep-se-draft',
      title: 'SE Midterm Self Assessment (Revised)',
      reportType: ReportingPeriodType.MIDTERM,
      reportingPeriodLabel: 'FY 2026/27 Q1',
      plannedTarget: 100,
      actualAchievement: 85,
      reportingOfficer: '',
      reportingDate: '',
      baselineValue: undefined,
      previousAchievement: undefined,
      implementationProgress: undefined,
      remarks: '',
    };
    const edited = await service.saveOrUpdateReport(draftEditDto, dept);
    expect(edited).toMatchObject({
      id: 'rep-se-draft',
      status: ReportStatus.DRAFT,
      actualAchievement: 85,
      achievementPercent: 85,
      versionNumber: 2,
      performanceStatus: 'on_track',
    });
    expect(versionRepo.rows.filter((row) => row.reportId === 'rep-se-draft')).toHaveLength(2);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_UPDATED', resourceId: 'rep-se-draft' })
    );

    await expect(
      service.saveOrUpdateReport({ ...draftEditDto, id: 'rep-out', title: 'Cross-department edit attempt' }, dept)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-out')?.title).toBe('AG Draft Report');
    await expect(
      service.saveOrUpdateReport(
        { ...draftEditDto, id: 'rep-se-approved', title: 'Attempt to rewrite approved report' },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-approved')?.title).toBe('SE Annual Report 2025/26');
    await expect(
      service.saveOrUpdateReport({ ...draftEditDto, id: 'missing-report', title: 'Missing report update' }, dept)
    ).rejects.toBeInstanceOf(NotFoundException);

    // ---------------------------------------------------------------
    // Submission validation, read-only after submission, no self review
    // ---------------------------------------------------------------
    await expect(service.submitReport('missing', dept)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.submitReport('rep-out', dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.submitReport('rep-se-approved', dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.submitReport('rep-se-noev', dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.submitReport('rep-se-empty', dept)).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.status).toBe(ReportStatus.DRAFT);

    const submitted = await service.submitReport('rep-se-draft', dept);
    expect(submitted).toMatchObject({ id: 'rep-se-draft', status: ReportStatus.SUBMITTED });
    expect((submitted as Row).submittedAt).toBeInstanceOf(Date);
    expect((submitted as Row).reviewedById).toBeNull();
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.status).toBe(ReportStatus.SUBMITTED);
    expect(
      versionRepo.rows.filter((row) => row.reportId === 'rep-se-draft' && row.status === ReportStatus.SUBMITTED)
    ).toHaveLength(1);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_SUBMITTED', resourceId: 'rep-se-draft' })
    );
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)
    ).toBe(true);
    expect(
      notifRepo.rows.some((row) => row.targetRole === CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)
    ).toBe(true);

    // Submitted reports are read-only until returned.
    await expect(
      service.saveOrUpdateReport({ ...draftEditDto, actualAchievement: 90, title: 'Edit after submission' }, dept)
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.actualAchievement).toBe(85);
    await expect(service.submitReport('rep-se-draft', dept)).rejects.toBeInstanceOf(BadRequestException);

    // Department Heads can never review or approve their own reports.
    await expect(
      service.reviewReport('rep-se-draft', { decision: ReportStatus.APPROVED, comment: 'Self approval attempt' }, dept)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.reviewReport('rep-se-draft', { decision: ReportStatus.RETURNED, comment: 'Self return attempt' }, dept)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.status).toBe(ReportStatus.SUBMITTED);

    // ---------------------------------------------------------------
    // Dean review -> returned for correction
    // ---------------------------------------------------------------
    await expect(
      service.reviewReport('rep-se-draft', { decision: ReportStatus.RETURNED, comment: ' bad ' }, dean)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.reviewReport(
        'rep-se-draft',
        { decision: ReportStatus.APPROVED, comment: 'Out of scope approval' },
        deanActor({ orgUnitId: 'org-caes', subordinateOrgUnitIds: [] })
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.status).toBe(ReportStatus.SUBMITTED);

    const returned = await service.reviewReport(
      'rep-se-draft',
      { decision: ReportStatus.RETURNED, comment: '  Clarify Q1 variance in the narrative.  ' },
      dean
    );
    expect(returned).toMatchObject({
      status: ReportStatus.RETURNED,
      reviewedById: 'u-dean-cci',
      reviewerComment: 'Clarify Q1 variance in the narrative.',
    });
    expect((returned as Row).reviewedAt).toBeInstanceOf(Date);
    expect(reviewRepo.rows.filter((row) => row.reportId === 'rep-se-draft')).toHaveLength(1);
    expect(reviewRepo.rows[0]).toMatchObject({
      reviewerId: 'u-dean-cci',
      decision: ReportStatus.RETURNED,
      comment: 'Clarify Q1 variance in the narrative.',
    });
    expect(
      versionRepo.rows.some((row) => row.reportId === 'rep-se-draft' && row.status === ReportStatus.RETURNED)
    ).toBe(true);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_RETURNED', resourceId: 'rep-se-draft' })
    );
    expect(
      notifRepo.rows.some(
        (row) =>
          row.targetRole === CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON &&
          row.title === 'Report Returned for Correction'
      )
    ).toBe(true);

    // ---------------------------------------------------------------
    // Correct returned report and resubmit (version preserved)
    // ---------------------------------------------------------------
    const corrected = await service.saveOrUpdateReport(
      {
        ...draftEditDto,
        title: 'SE Midterm Self Assessment (Corrected)',
        actualAchievement: 88,
        challenges: 'Shortage of lab demonstrators; Q1 practical sessions delayed by two weeks.',
      },
      dept
    );
    expect(corrected).toMatchObject({
      id: 'rep-se-draft',
      status: ReportStatus.RETURNED,
      actualAchievement: 88,
      achievementPercent: 88,
      versionNumber: 3,
    });
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')?.status).toBe(ReportStatus.RETURNED);

    const resubmitted = await service.submitReport('rep-se-draft', dept);
    expect(resubmitted).toMatchObject({
      id: 'rep-se-draft',
      status: ReportStatus.RESUBMITTED,
      reviewedById: null,
      reviewedAt: null,
      reviewerComment: null,
    });
    expect(versionRepo.rows.some((row) => row.reportId === 'rep-se-draft' && row.status === ReportStatus.RESUBMITTED)).toBe(true);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_RESUBMITTED', resourceId: 'rep-se-draft' })
    );
    await expect(service.submitReport('rep-se-draft', dept)).rejects.toBeInstanceOf(BadRequestException);

    // ---------------------------------------------------------------
    // Review permissions, under-review, approval and post-approval immutability
    // ---------------------------------------------------------------
    const reviewerOnly = deanActor({ permissions: ['reports:view', 'reports:review'] });
    await expect(
      service.reviewReport(
        'rep-se-draft',
        { decision: ReportStatus.APPROVED, comment: 'Approval without approve permission' },
        reviewerOnly
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.reviewReport(
        'rep-se-draft',
        { decision: ReportStatus.APPROVED, comment: 'Preparer self approval' },
        deanActor({ userId: 'u-dept-se' })
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    const underReview = await service.reviewReport('rep-se-draft', { decision: ReportStatus.UNDER_REVIEW }, dean);
    expect(underReview).toMatchObject({ status: ReportStatus.UNDER_REVIEW, reviewedById: 'u-dean-cci' });

    const approved = await service.reviewReport(
      'rep-se-draft',
      { decision: ReportStatus.APPROVED, comment: 'Verified and approved for SPDO consolidation.' },
      dean
    );
    expect(approved).toMatchObject({ status: ReportStatus.APPROVED, reviewedById: 'u-dean-cci' });
    expect(versionRepo.rows.some((row) => row.reportId === 'rep-se-draft' && row.status === ReportStatus.APPROVED)).toBe(true);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_APPROVED', resourceId: 'rep-se-draft' })
    );

    // Approved records are immutable and cannot be re-submitted or edited.
    await expect(
      service.saveOrUpdateReport({ ...draftEditDto, actualAchievement: 99, title: 'Post-approval edit attempt' }, dept)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.submitReport('rep-se-draft', dept)).rejects.toBeInstanceOf(BadRequestException);
    expect(reportRepo.rows.find((row) => row.id === 'rep-se-draft')).toMatchObject({
      status: ReportStatus.APPROVED,
      actualAchievement: 88,
      title: 'SE Midterm Self Assessment (Corrected)',
    });

    // ---------------------------------------------------------------
    // History, version traceability and scoped exports with audit
    // ---------------------------------------------------------------
    const history = await service.getReportHistory('rep-se-draft', dept);
    expect(history.reportId).toBe('rep-se-draft');
    expect(history.versions.map((row: Row) => row.status)).toEqual(
      expect.arrayContaining([
        ReportStatus.DRAFT,
        ReportStatus.SUBMITTED,
        ReportStatus.RETURNED,
        ReportStatus.RESUBMITTED,
        ReportStatus.UNDER_REVIEW,
        ReportStatus.APPROVED,
      ])
    );
    expect(history.reviews).toHaveLength(3);
    expect(history.reviews.map((row: Row) => row.decision)).toEqual(
      expect.arrayContaining([ReportStatus.RETURNED, ReportStatus.UNDER_REVIEW, ReportStatus.APPROVED])
    );
    await expect(service.getReportHistory('rep-out', dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getReportHistory('missing', dept)).rejects.toBeInstanceOf(NotFoundException);

    const csvRes = { setHeader: jest.fn(), send: jest.fn() };
    await expect(service.exportReportFile('rep-out', 'csv', csvRes as any, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.exportReportFile('missing', 'csv', csvRes as any, dept)).rejects.toBeInstanceOf(NotFoundException);
    await service.exportReportFile('rep-se-draft', 'csv', csvRes as any, dept);
    expect(csvRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv');
    expect(String(csvRes.send.mock.calls[0][0])).toContain('SE Midterm Self Assessment (Corrected)');
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'REPORT_EXPORTED',
        resourceId: 'rep-se-draft',
        summary: expect.stringContaining('CSV'),
      })
    );

    const xlsxRes = { setHeader: jest.fn(), send: jest.fn() };
    await service.exportReportFile('rep-se-draft', 'xlsx', xlsxRes as any, dept);
    expect(xlsxRes.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(xlsxRes.send).toHaveBeenCalled();
  });

  it('validates, versions, sanitizes, verifies and scopes departmental evidence including milestone links', async () => {
    const seedDoc = (over: Row): Row => ({
      orgUnitId: 'org-se',
      version: 1,
      versionHistory: null,
      uploadedById: 'u-dept-se',
      uploadedAt: '2026-10-01T10:00:00.000Z',
      verificationStatus: 'PENDING',
      notes: null,
      reviewComment: null,
      reportId: null,
      ...over,
    });
    const { service, docRepo, notifRepo, auditTrail } = buildDeptOperations({
      documents: [
        seedDoc({
          id: 'doc-existing',
          title: 'Lab Equipment Photo',
          originalFilename: 'lab.jpg',
          storagePath: 'metadata/secret-lab.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 102400,
        }),
        seedDoc({
          id: 'doc-under-review',
          title: 'Review Doc',
          originalFilename: 'review.pdf',
          storagePath: 'metadata/review.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 50000,
          uploadedById: 'u-other-uploader',
        }),
        seedDoc({
          id: 'doc-out',
          title: 'AG Field Photo',
          originalFilename: 'field.jpg',
          storagePath: 'metadata/field.jpg',
          orgUnitId: 'org-caes',
          uploadedById: 'u-dept-ag',
        }),
      ],
      reports: [
        { id: 'rep-se', orgUnitId: 'org-se', title: 'SE Report' },
        { id: 'rep-approved', orgUnitId: 'org-se', title: 'SE Approved Report', status: 'APPROVED' },
        { id: 'rep-out', orgUnitId: 'org-caes', title: 'AG Report' },
      ],
      kpis: [
        { id: 'kpi-se', orgUnitId: 'org-se', objectiveId: 'obj-se' },
        { id: 'kpi-out', orgUnitId: 'org-caes', objectiveId: 'obj-out' },
      ],
      objectives: [
        { id: 'obj-se', assignedUnitId: 'org-se', title: 'SE Objective' },
        { id: 'obj-out', assignedUnitId: 'org-caes', title: 'AG Objective' },
      ],
      activities: [
        { id: 'act-se', orgUnitId: 'org-se', title: 'SE Activity' },
        { id: 'act-out', orgUnitId: 'org-caes', title: 'AG Activity' },
      ],
    });
    const dept = deptActor();
    const dean = deanActor();

    // Scope and metadata validation.
    await expect(
      service.saveDocumentMetadata({ title: 'Out of scope upload', fileName: 'x.pdf', orgUnitId: 'org-caes' }, dept)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveDocumentMetadata({ title: '   ', fileName: 'x.pdf' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'No file name', fileName: '  ' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'x'.repeat(201), fileName: 'x.pdf' }, dept)).rejects.toBeInstanceOf(BadRequestException);

    // File type, MIME type and size limits.
    await expect(service.saveDocumentMetadata({ title: 'Executable', fileName: 'setup.exe' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Script', fileName: 'notes.pdf', fileType: 'application/x-msdownload' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Empty File', fileName: 'notes.pdf', sizeKb: 0 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Too Large', fileName: 'notes.pdf', sizeKb: 20000 }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Negative Size', fileName: 'notes.pdf', sizeKb: -3 }, dept)).rejects.toBeInstanceOf(BadRequestException);

    // Linked records must exist and belong to the same department.
    await expect(service.saveDocumentMetadata({ title: 'Cross-unit report', fileName: 'x.pdf', reportId: 'rep-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Cross-unit KPI', fileName: 'x.pdf', kpiId: 'kpi-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Cross-unit objective', fileName: 'x.pdf', objectiveId: 'obj-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Cross-unit activity', fileName: 'x.pdf', activityId: 'act-out' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveDocumentMetadata({ title: 'Missing KPI', fileName: 'x.pdf', kpiId: 'kpi-missing' }, dept)).rejects.toBeInstanceOf(BadRequestException);
    expect(docRepo.rows).toHaveLength(3);

    // Valid registration with links and milestone; internal storage path is never returned.
    const uploaded = await service.saveDocumentMetadata(
      {
        title: 'Quarterly Lab Report',
        fileName: 'lab-report.pdf',
        fileType: 'application/pdf',
        sizeKb: 256,
        orgUnitId: 'org-se',
        reportId: 'rep-se',
        kpiId: 'kpi-se',
        objectiveId: 'obj-se',
        activityId: 'act-se',
        milestone: '  Lab phase 1 complete  ',
        periodLabel: 'FY 2026/27 Q2',
        description: 'Signed lab report',
      },
      dept
    );
    expect(uploaded).toMatchObject({
      title: 'Quarterly Lab Report',
      originalFilename: 'lab-report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 256 * 1024,
      orgUnitId: 'org-se',
      reportId: 'rep-se',
      kpiId: 'kpi-se',
      objectiveId: 'obj-se',
      activityId: 'act-se',
      milestone: 'Lab phase 1 complete',
      periodLabel: 'FY 2026/27 Q2',
      version: 1,
      versionHistory: null,
      uploadedById: 'u-dept-se',
      verificationStatus: 'PENDING',
    });
    expect('storagePath' in (uploaded as Row)).toBe(false);
    expect(docRepo.rows.find((row) => row.id === (uploaded as Row).id)?.storagePath).toMatch(/^metadata\//);
    expect(auditTrail.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'EVIDENCE_UPLOADED',
        resourceType: 'Document',
        resourceId: (uploaded as Row).id,
      })
    );

    // Re-uploading the same evidence title for the same report creates a new version and keeps history.
    const v2 = await service.saveDocumentMetadata(
      {
        title: 'Quarterly Lab Report',
        fileName: 'lab-report-v2.pdf',
        fileType: 'application/pdf',
        sizeKb: 300,
        reportId: 'rep-se',
        notes: '  Updated with external examiner signature  ',
      },
      dept
    );
    expect(v2).toMatchObject({
      version: 2,
      originalFilename: 'lab-report-v2.pdf',
      verificationStatus: 'PENDING',
      notes: 'Updated with external examiner signature',
    });
    expect('storagePath' in (v2 as Row)).toBe(false);
    const versionHistory = (v2 as Row).versionHistory as Row[];
    expect(versionHistory).toHaveLength(1);
    expect(versionHistory[0]).toMatchObject({ version: 1, fileName: 'lab-report.pdf', uploadedBy: 'u-dept-se' });

    // Listing is department scoped and sanitized.
    const listed = await service.listDocuments(dept);
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((doc: Row) => doc.orgUnitId === 'org-se')).toBe(true);
    expect(listed.some((doc: Row) => doc.id === 'doc-out')).toBe(false);
    expect(listed.every((doc: Row) => !('storagePath' in doc))).toBe(true);
    expect(listed.some((doc: Row) => doc.title === 'Quarterly Lab Report' && doc.version === 2)).toBe(true);

    // Binary upload path validates files, checks links and returns sanitized metadata.
    await expect(
      service.saveUploadedDocument(
        { originalname: 'payload.exe', mimetype: 'application/octet-stream', size: 1024, path: 'tmp/payload.exe' } as any,
        { title: 'Bad file' },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.saveUploadedDocument(
        { originalname: 'evidence.pdf', mimetype: 'application/pdf', size: 2048, path: 'tmp/evidence.pdf' } as any,
        { title: '   ' },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.saveUploadedDocument(
        { originalname: 'evidence.pdf', mimetype: 'application/pdf', size: 2048, path: 'tmp/evidence.pdf' } as any,
        { title: 'Cross-unit upload', reportId: 'rep-out' },
        dept
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    const fileDoc = await service.saveUploadedDocument(
      { originalname: 'signed-sheet.pdf', mimetype: 'application/pdf', size: 2048, path: 'uploads/private/signed-sheet.pdf' } as any,
      { title: 'Signed Sheet', reportId: 'rep-se', milestone: 'Signed by HoD' },
      dept
    );
    expect(fileDoc).toMatchObject({
      title: 'Signed Sheet',
      originalFilename: 'signed-sheet.pdf',
      reportId: 'rep-se',
      milestone: 'Signed by HoD',
      orgUnitId: 'org-se',
      verificationStatus: 'PENDING',
    });
    expect('storagePath' in (fileDoc as Row)).toBe(false);
    expect(docRepo.rows.find((row) => row.id === (fileDoc as Row).id)?.storagePath).toBe(
      'uploads/private/signed-sheet.pdf'
    );

    // Department Heads cannot verify evidence they uploaded themselves or anything out of scope.
    await expect(service.verifyDocument('doc-out', 'VERIFIED' as any, undefined, dept)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.verifyDocument('missing', 'VERIFIED' as any, undefined, dept)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.verifyDocument('doc-existing', 'VERIFIED' as any, undefined, dept)).rejects.toBeInstanceOf(ForbiddenException);
    expect(docRepo.rows.find((row) => row.id === 'doc-existing')?.verificationStatus).toBe('PENDING');
    await expect(service.verifyDocument('doc-under-review', 'PENDING' as any, undefined, dept)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.verifyDocument('doc-under-review', 'REJECTED' as any, ' bad ', dept)).rejects.toBeInstanceOf(BadRequestException);
    const rejected = await service.verifyDocument('doc-under-review', 'REJECTED' as any, '  Illegible signature page  ', dept);
    expect(rejected).toMatchObject({
      verificationStatus: 'REJECTED',
      verifiedById: 'u-dept-se',
      reviewComment: 'Illegible signature page',
      notes: 'Illegible signature page',
    });
    expect('storagePath' in (rejected as Row)).toBe(false);

    // Dean verification of department evidence notifies the Department Head.
    const verified = await service.verifyDocument('doc-existing', 'VERIFIED' as any, '  Verified against original  ', dean);
    expect(verified).toMatchObject({
      verificationStatus: 'VERIFIED',
      verifiedById: 'u-dean-cci',
      reviewComment: 'Verified against original',
    });
    expect(
      notifRepo.rows.some(
        (row) =>
          row.targetRole === CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON &&
          row.title === 'Evidence Verified'
      )
    ).toBe(true);

    // Downloads are department scoped and never expose the private storage path.
    const outRes = { setHeader: jest.fn(), send: jest.fn() };
    await expect(service.downloadDocument('doc-out', dept, outRes as any)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.downloadDocument('missing', dept, outRes as any)).rejects.toBeInstanceOf(NotFoundException);
    const res = { setHeader: jest.fn(), send: jest.fn() };
    await service.downloadDocument('doc-existing', dept, res as any);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/plain; charset=utf-8');
    const body = String(res.send.mock.calls[0][0]);
    expect(body).toContain('Lab Equipment Photo');
    expect(body).toContain('Version: v1');
    expect(body).toContain('Verification Status: VERIFIED');
    expect(body).not.toContain('secret-lab.jpg');
  });
});

describe('HU-SPMS Actor 6: DonorService Governance, Scoping & Financial Integrity', () => {
  function buildDonorService() {
    const createRepo = (initial: any[] = []) => {
      const rows = initial.map((r) => ({ ...r }));
      return {
        rows,
        create: jest.fn((data: any) => ({ ...data })),
        save: jest.fn(async (entity: any) => {
          const idx = rows.findIndex((r) => r.id === entity.id);
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...entity };
            return rows[idx];
          }
          rows.push({ ...entity });
          return rows[rows.length - 1];
        }),
        find: jest.fn(async (opts?: any) => {
          if (!opts?.where) return rows.map((r) => ({ ...r }));
          return rows.filter((r) =>
            Object.entries(opts.where).every(([k, v]) => r[k] === v)
          );
        }),
        findOne: jest.fn(async (opts?: any) => {
          if (!opts?.where) return rows[0] ? { ...rows[0] } : null;
          return (
            rows.find((r) =>
              Object.entries(opts.where).every(([k, v]) => r[k] === v)
            ) || null
          );
        }),
      } as any;
    };

    const donorRepo = createRepo([
      {
        id: 'don-1',
        code: 'USAID',
        name: 'USAID Ethiopia Mission',
        category: 'Bilateral',
        country: 'USA',
        contactPerson: 'Mulugeta',
        contactEmail: 'grants@usaid.gov',
        focusArea: 'Agriculture',
        totalCommittedEtb: 45000000,
        status: 'ACTIVE',
        createdById: 'u-donor-1',
      },
      {
        id: 'don-2',
        code: 'OTHER',
        name: 'Other Coordinator Donor',
        category: 'Foundation',
        country: 'Germany',
        contactPerson: 'Klaus',
        contactEmail: 'klaus@other.org',
        focusArea: 'Energy',
        totalCommittedEtb: 10000000,
        status: 'ACTIVE',
        createdById: 'u-donor-2',
      },
    ]);
    const projectRepo = createRepo([
      {
        id: 'proj-1',
        code: 'DP-2026-01',
        title: 'Haramaya Climate Seed Innovation',
        donorId: 'don-1',
        orgUnitId: 'org-res',
        coordinatorId: 'u-donor-1',
        coordinatorName: 'Selamawit Bekele',
        status: 'ACTIVE',
        currency: 'USD',
        exchangeRateToEtb: 120,
        approvedBudgetEtb: 24000000,
        approvedBudgetNative: 200000,
        fundingReceivedEtb: 12000000,
        fundingReceivedNative: 100000,
        allocatedBudgetEtb: 12000000,
        committedAmountEtb: 0,
        expenditureEtb: 0,
        physicalTargetPercent: 60,
        physicalActualPercent: 25,
        startDate: '2026-01-01',
        endDate: '2028-12-31',
        milestonesCompleted: 0,
        totalMilestones: 4,
      },
      {
        id: 'proj-other',
        code: 'DP-2026-99',
        title: 'Restricted Other Coordinator Project',
        donorId: 'don-2',
        orgUnitId: 'org-eng',
        coordinatorId: 'u-donor-2',
        coordinatorName: 'Other Coordinator',
        status: 'ACTIVE',
        currency: 'ETB',
        exchangeRateToEtb: 1,
        approvedBudgetEtb: 10000000,
        fundingReceivedEtb: 5000000,
        allocatedBudgetEtb: 5000000,
        committedAmountEtb: 0,
        expenditureEtb: 0,
        physicalTargetPercent: 50,
        physicalActualPercent: 30,
        startDate: '2026-01-01',
        endDate: '2027-12-31',
        milestonesCompleted: 0,
        totalMilestones: 4,
      },
    ]);
    const wpRepo = createRepo();
    const actRepo = createRepo();
    const milestoneRepo = createRepo();
    const deliverableRepo = createRepo();
    const allocRepo = createRepo();
    const revRepo = createRepo();
    const expRepo = createRepo();
    const indRepo = createRepo();
    const physRepo = createRepo();
    const docRepo = createRepo([
      {
        id: 'doc-1',
        title: 'Signed Grant Agreement',
        fileName: 'agreement.pdf',
        orgUnitId: 'org-res',
        projectId: 'proj-1',
        verificationStatus: 'VERIFIED',
      },
    ]);
    const reportRepo = createRepo();
    const orgUnitRepo = createRepo([
      { id: 'org-res', name: 'Research Directorate', type: 'DIRECTORATE' },
      { id: 'org-eng', name: 'Engineering College', type: 'COLLEGE' },
    ]);
    const objRepo = createRepo([{ id: 'obj-3', code: 'SO-3', title: 'Research Excellence' }]);
    const notifRepo = createRepo();
    const logRepo = createRepo();
    const auditTrail = { log: jest.fn(async () => undefined) } as any;
    const repoFor = (entity: any) => {
      const name = typeof entity === 'function' ? entity.name : entity?.constructor?.name || '';
      if (name.includes('DonorProject') || entity?.approvedBudgetEtb !== undefined) return projectRepo;
      if (name.includes('ProjectBudgetAllocation') || entity?.allocatedAmount !== undefined) return allocRepo;
      if (name.includes('ProjectBudgetRevision') || entity?.revisionType !== undefined) return revRepo;
      if (name.includes('ProjectExpenditure') || entity?.amountEtb !== undefined) return expRepo;
      return donorRepo;
    };
    const manager = {
      getRepository: jest.fn((entity: any) => repoFor(entity)),
      find: jest.fn((entity: any, opts?: any) => repoFor(entity).find(opts)),
      findOne: jest.fn((entity: any, opts?: any) => repoFor(entity).findOne(opts)),
      create: jest.fn((entity: any, data: any) => repoFor(entity).create(data)),
      save: jest.fn((entityOrRecord: any, maybeRecord?: any) =>
        maybeRecord ? repoFor(entityOrRecord).save(maybeRecord) : repoFor(entityOrRecord).save(entityOrRecord)
      ),
    };
    const dataSource = {
      transaction: jest.fn(async (cb: any) => cb(manager)),
    } as any;

    const service = new DonorService(
      dataSource,
      donorRepo,
      projectRepo,
      wpRepo,
      actRepo,
      milestoneRepo,
      deliverableRepo,
      allocRepo,
      revRepo,
      expRepo,
      indRepo,
      physRepo,
      docRepo,
      reportRepo,
      orgUnitRepo,
      objRepo,
      notifRepo,
      logRepo,
      auditTrail
    );

    return {
      service,
      donorRepo,
      projectRepo,
      actRepo,
      allocRepo,
      expRepo,
      indRepo,
      notifRepo,
      auditTrail,
    };
  }

  const coordinator = {
    userId: 'u-donor-1',
    fullName: 'Selamawit Bekele',
    roles: [CoreActorRole.DONOR_PROJECT_COORDINATOR],
    permissions: [
      'donor_projects:view',
      'donor_projects:create',
      'donor_projects:update',
      'donor_projects:submit',
    ],
  } as any;

  const spdo = {
    userId: 'u-spdo',
    fullName: 'Dr. Bereket Alemu',
    roles: [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE],
    permissions: [
      'donor_projects:view',
      'donor_projects:review',
      'donor_projects:approve',
    ],
  } as any;

  const auditor = {
    userId: 'u-aud',
    fullName: 'Meron Tadele',
    roles: [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR],
    permissions: ['donor_projects:view', 'donor_projects:review'],
  } as any;

  const student = {
    userId: 'u-student',
    fullName: 'Student User',
    roles: [CoreActorRole.STUDENT],
    permissions: ['announcements:view'],
  } as any;

  it('isolates coordinator scope, blocks student access, and prevents duplicate donors/projects', async () => {
    const { service } = buildDonorService();

    const scopedProjects = await service.listProjects(coordinator);
    expect(scopedProjects.map((p: any) => p.id)).toEqual(['proj-1']);

    await expect(service.listProjects(student)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.assertProjectAccess('proj-other', coordinator)).rejects.toBeInstanceOf(
      ForbiddenException
    );

    await expect(
      service.createDonor(
        {
          code: 'USAID',
          name: 'Duplicate USAID',
          country: 'USA',
          contactPerson: 'Jane',
          contactEmail: 'jane@usaid.gov',
          focusArea: 'Agriculture',
          totalCommittedEtb: 100000,
        },
        coordinator
      )
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('separates coordinator execution from SPDO/President approvals, budget ceilings, activity evidence & auditor expenditure verification', async () => {
    const { service, auditTrail } = buildDonorService();

    const draftProj: any = await service.createProject(
      {
        code: 'DP-2026-50',
        title: 'Water Harvesting Innovation',
        donorId: 'don-1',
        orgUnitId: 'org-res',
        approvedBudgetEtb: 1000000,
        allocatedBudgetEtb: 500000,
        totalMilestones: 4,
        currency: 'ETB',
        startDate: '2026-06-01',
        endDate: '2028-06-01',
      },
      coordinator
    );
    expect(draftProj.status).toBe('DRAFT');

    await service.submitProjectForApproval(draftProj.id, coordinator);

    // Coordinator cannot self-approve registration
    await expect(
      service.approveProject(draftProj.id, { decision: 'APPROVED' }, coordinator)
    ).rejects.toBeInstanceOf(ForbiddenException);

    const approvedProj: any = await service.approveProject(
      draftProj.id,
      { decision: 'APPROVED', comment: 'Approved by SPDO' },
      spdo
    );
    expect(approvedProj.status).toBe('APPROVED');

    // Budget allocation exceeding approved budget is blocked
    await expect(
      service.createAllocation(
        'proj-1',
        { category: 'Excessive Line', allocatedAmount: 500000, currency: 'USD', exchangeRateToEtb: 120 },
        coordinator
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    // Activity cannot be marked COMPLETED without evidenceIds
    const act: any = await service.createProjectActivity(
      'proj-1',
      {
        orgUnitId: 'org-res',
        responsiblePerson: 'Dr. Dawit',
        title: 'Install Automated Weather Station',
        startDate: '2026-12-01',
        dueDate: '2027-02-01',
        status: 'IN_PROGRESS',
        progressPercent: 50,
      },
      coordinator
    );
    await expect(
      service.updateProjectActivity(act.id, { status: 'COMPLETED', progressPercent: 100 }, coordinator)
    ).rejects.toBeInstanceOf(BadRequestException);

    // Expenditure verification blocked for coordinator; Auditor verifies; adjustment preserves original
    const expRes: any = await service.recordExpenditure(
      'proj-1',
      {
        periodLabel: '2026-Q4',
        category: 'Equipment',
        transactionDate: '2026-12-15',
        referenceNumber: 'PV-USD-101',
        currency: 'USD',
        originalAmount: 5000,
        exchangeRate: 120,
        amountEtb: 600000,
        description: 'Automated Weather Hardware',
        documentId: 'doc-1',
      },
      coordinator
    );
    expect(expRes.expenditure.verificationStatus).toBe('PENDING');

    await expect(
      service.verifyExpenditure(expRes.expenditure.id, { decision: 'VERIFIED' }, coordinator)
    ).rejects.toBeInstanceOf(ForbiddenException);

    const verifiedExp: any = await service.verifyExpenditure(
      expRes.expenditure.id,
      { decision: 'VERIFIED', comment: 'Voucher verified.' },
      auditor
    );
    expect(verifiedExp.expenditure.verificationStatus).toBe('VERIFIED');

    // Duplicate reference fails
    await expect(
      service.recordExpenditure(
        'proj-1',
        {
          periodLabel: '2026-Q4',
          category: 'Equipment',
          transactionDate: '2026-12-15',
          referenceNumber: 'PV-USD-101',
          amountEtb: 600000,
          description: 'Duplicate entry',
        },
        coordinator
      )
    ).rejects.toBeInstanceOf(ConflictException);

    // Indicator calculation respects LOWER_IS_BETTER vs HIGHER_IS_BETTER
    const lowerInd: any = await service.createIndicator(
      'proj-1',
      {
        code: 'IND-LOW-1',
        name: 'Processing Delay Days',
        unit: 'days',
        measurementMethod: 'NUMBER',
        direction: 'LOWER_IS_BETTER',
        baselineValue: 20,
        targetValue: 10,
      },
      coordinator
    );
    expect(lowerInd.direction).toBe(KpiDirection.LOWER_IS_BETTER);

    const phys: any = await service.recordPhysicalAccomplishment(
      'proj-1',
      {
        indicatorId: lowerInd.id,
        quantityAchieved: 15,
        physicalActualPercent: 70,
        milestonesCompleted: 2,
        deliverablesSummary: 'Reduced processing delay halfway from 20 to 15 days.',
        documentId: 'doc-1',
      },
      coordinator
    );
    // LOWER_IS_BETTER (baseline 20 -> target 10, actual 15) = 50% achievement
    expect(phys.accomplishment.physicalActualPercent).toBe(50);
    expect(auditTrail.log).toHaveBeenCalled();
  });
});

describe('HU-SPMS Actor 7: Internal Auditor Governance, Scoping & Audit Lifecycle', () => {
  function buildAuditService() {
    const scheduleRepo = createMockRepo([
      {
        id: 'sch-1',
        code: 'ASCH-2026-001',
        title: 'Q2 Institutional Audit',
        auditType: 'PERFORMANCE',
        plannedStartDate: '2026-12-01',
        plannedEndDate: '2027-01-20',
        status: 'IN_PROGRESS',
        leadAuditorId: 'u-aud',
        createdById: 'u-aud',
      },
    ]);
    const assignmentRepo = createMockRepo([
      {
        id: 'asn-1',
        code: 'AASN-2026-001',
        scheduleId: 'sch-1',
        title: 'CCI Q2 Audit',
        orgUnitId: 'org-cci',
        leadAuditorId: 'u-aud',
        assignedAuditorIdsJson: ['u-aud'],
        reviewerId: 'u-pres',
        allowConfidential: false,
        allowStudentRecords: false,
        status: 'IN_PROGRESS',
        progressPercent: 50,
        dueDate: '2027-01-15',
        createdById: 'u-aud',
      },
    ]);
    const scopeRepo = createMockRepo([
      {
        id: 'sc-1',
        assignmentId: 'asn-1',
        objectives: 'Verify CCI Q2 KPIs and reports',
        organizationalCoverageJson: ['org-cci', 'org-se'],
        recordsCovered: 'Q2 Reports & KPIs',
        auditCriteria: 'HU SP 2025-2030',
        evaluationMethods: 'Sampling & Verification',
        applicablePolicies: 'HU Policy',
        expectedDeliverables: 'Audit Report',
        createdById: 'u-aud',
      },
    ]);
    const evalRepo = createMockRepo<any>([]);
    const inspectionRepo = createMockRepo<any>([]);
    const evVerifRepo = createMockRepo<any>([]);
    const auditReportRepo = createMockRepo<any>([]);
    const auditReportVerRepo = createMockRepo<any>([]);
    const findingRepo = createMockRepo<any>([]);
    const caRepo = createMockRepo<any>([]);
    const docRepo = createMockRepo([
      {
        id: 'doc-se',
        title: 'SE Exam Sheet',
        orgUnitId: 'org-se',
        reportId: 'rep-se',
        isConfidential: false,
        uploadedById: 'u-dept',
        verificationStatus: VerificationStatus.PENDING,
      },
      {
        id: 'doc-conf',
        title: 'Confidential Grant Voucher',
        orgUnitId: 'org-se',
        reportId: 'rep-se',
        isConfidential: true,
        uploadedById: 'u-dept',
        verificationStatus: VerificationStatus.PENDING,
      },
      {
        id: 'doc-out',
        title: 'Unassigned CBE Document',
        orgUnitId: 'org-cbe',
        isConfidential: false,
        uploadedById: 'u-cbe',
        verificationStatus: VerificationStatus.PENDING,
      },
    ]);
    const reportRepo = createMockRepo([
      {
        id: 'rep-se',
        code: 'RPT-Q2-SE-001',
        title: 'SE Q2 Report',
        orgUnitId: 'org-se',
        reportingPeriodLabel: 'FY 2026/27 Quarter 2',
        status: ReportStatus.SUBMITTED,
        preparedById: 'u-dept',
        submittedAt: new Date('2026-12-15T10:00:00Z'),
      },
      {
        id: 'rep-cbe',
        code: 'RPT-Q2-CBE-001',
        title: 'CBE Q2 Report',
        orgUnitId: 'org-cbe',
        reportingPeriodLabel: 'FY 2026/27 Quarter 2',
        status: ReportStatus.SUBMITTED,
        preparedById: 'u-cbe',
        submittedAt: new Date('2026-12-15T10:00:00Z'),
      },
    ]);
    const orgUnitRepo = createMockRepo([
      { id: 'org-hu', code: 'HU-00', name: 'Haramaya University', type: OrgUnitType.UNIVERSITY, parentId: null, isActive: true },
      { id: 'org-cci', code: 'COL-CCI', name: 'CCI', type: OrgUnitType.COLLEGE, parentId: 'org-hu', isActive: true },
      { id: 'org-se', code: 'DEP-SE', name: 'SE Dept', type: OrgUnitType.DEPARTMENT, parentId: 'org-cci', isActive: true },
      { id: 'org-cbe', code: 'COL-CBE', name: 'CBE', type: OrgUnitType.COLLEGE, parentId: 'org-hu', isActive: true },
    ]);
    const kpiRepo = createMockRepo([
      { id: 'kpi-1', code: 'KPI-1', orgUnitId: 'org-se', name: 'Exit Exam Pass Rate' },
    ]);
    const objRepo = createMockRepo([{ id: 'obj-1', code: 'SO-1', assignedUnitId: 'org-se' }]);
    const planRepo = createMockRepo([{ id: 'plan-1', code: 'HU-SP-2025' }]);
    const actionPlanRepo = createMockRepo([{ id: 'ap-1', orgUnitId: 'org-se' }]);
    const rpRepo = createMockRepo([
      {
        id: 'rp-q2',
        name: 'FY 2026/27 Quarter 2',
        periodType: ReportingPeriodType.QUARTERLY,
        submissionDeadline: '2027-01-10',
        status: PeriodStatus.OPEN,
      },
    ]);
    const logRepo = createMockRepo([]);
    const notifRepo = createMockRepo([]);
    const auditTrail = { log: jest.fn(async () => undefined) };
    const dataSource = {
      transaction: async (cb: (em: any) => Promise<any>) =>
        cb({
          findOne: async (entity: any, opts: any) => {
            if (entity.name === 'AuditReportEntity') return auditReportRepo.findOne(opts);
            return null;
          },
          create: (_entity: any, data: any) => ({ ...data }),
          save: async (data: any) => {
            if (data.auditReportId) return auditReportVerRepo.save(data);
            return auditReportRepo.save(data);
          },
        }),
    };

    const service = new AuditService(
      dataSource as any,
      scheduleRepo as any,
      assignmentRepo as any,
      scopeRepo as any,
      evalRepo as any,
      inspectionRepo as any,
      evVerifRepo as any,
      auditReportRepo as any,
      auditReportVerRepo as any,
      findingRepo as any,
      caRepo as any,
      docRepo as any,
      reportRepo as any,
      orgUnitRepo as any,
      kpiRepo as any,
      objRepo as any,
      planRepo as any,
      actionPlanRepo as any,
      rpRepo as any,
      logRepo as any,
      notifRepo as any,
      auditTrail as any
    );

    return {
      service,
      reportRepo,
      docRepo,
      evVerifRepo,
      findingRepo,
      caRepo,
      auditReportRepo,
      auditTrail,
    };
  }

  const auditor = {
    userId: 'u-aud',
    fullName: 'Dawit Hailemariam',
    roles: [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR],
    permissions: [
      'audit_planning:view',
      'audit_planning:create',
      'audit_planning:update',
      'audit_planning:approve',
      'audit_findings:view',
      'audit_findings:create',
      'audit_findings:update',
      'audit_findings:approve',
      'corrective_actions:view',
      'corrective_actions:create',
      'corrective_actions:update',
      'corrective_actions:approve',
      'audit_reports:view',
      'audit_reports:create',
      'audit_reports:update',
      'audit_reports:submit',
      'evidence:review',
    ],
  } as any;

  const deptHead = {
    userId: 'u-dept',
    fullName: 'Hussen Ahmed',
    orgUnitId: 'org-se',
    subordinateOrgUnitIds: [],
    roles: [CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON],
    permissions: ['audit_findings:update', 'corrective_actions:update'],
  } as any;

  const president = {
    userId: 'u-pres',
    fullName: 'Prof. Jemal Yousuf',
    roles: [CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
    permissions: ['audit_reports:view', 'audit_reports:review', 'audit_reports:approve', 'audit_planning:approve'],
  } as any;

  it('enforces assignment-based organizational scoping, confidential restrictions & read-only original records', async () => {
    const { service, reportRepo } = buildAuditService();

    // Auditor cannot inspect report outside authorized assignment coverage (org-cbe)
    await expect(
      service.inspectReport(
        'rep-cbe',
        { inspectionOutcome: 'VERIFIED_COMPLETE', observations: 'Out of scope check' },
        auditor
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Auditor cannot verify confidential document when assignment allowConfidential = false
    await expect(
      service.verifyEvidenceExtended(
        'doc-conf',
        { status: VerificationStatus.VERIFIED, comments: 'Attempted confidential access' },
        auditor
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Separate report inspection leaves original report status intact
    const insp: any = await service.inspectReport(
      'rep-se',
      {
        assignmentId: 'asn-1',
        inspectionOutcome: 'REQUIRES_FURTHER_REVIEW',
        observations: 'Minor variance found in diagnostic sheet.',
        flaggedForInvestigation: true,
      },
      auditor
    );
    expect(insp.flaggedForInvestigation).toBe(true);
    const originalReport = await reportRepo.findOne({ where: { id: 'rep-se' } });
    expect(originalReport!.status).toBe(ReportStatus.SUBMITTED);

    // Auditor cannot approve their own audit scope
    await expect(service.approveScope('asn-1', auditor)).rejects.toBeInstanceOf(ForbiddenException);
    const approvedScope: any = await service.approveScope('asn-1', president);
    expect(approvedScope.approvedById).toBe('u-pres');
  });

  it('enforces finding closure gates, corrective action independence, evidence history, compliance metrics & audit report approvals', async () => {
    const { service, evVerifRepo, findingRepo, auditReportRepo } = buildAuditService();

    // Evidence verification records immutable decision history
    await service.verifyEvidenceExtended(
      'doc-se',
      {
        status: VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        comments: 'Missing exam committee chair signature.',
      },
      auditor
    );
    const verifs = await evVerifRepo.find({ where: { documentId: 'doc-se' } });
    expect(verifs).toHaveLength(1);
    expect(verifs[0].decision).toBe(VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED);

    // Create finding & corrective action
    const finding: any = await service.createFindingExtended(
      {
        title: 'Missing Committee Signature',
        orgUnitId: 'org-se',
        assignmentId: 'asn-1',
        severity: AuditSeverity.HIGH,
        status: FindingStatus.ISSUED,
        description: 'Attendance annex unsigned.',
        recommendation: 'Upload countersigned sheet.',
      },
      auditor
    );

    const ca: any = await service.createCorrectiveActionExtended(
      {
        findingId: finding.id,
        orgUnitId: 'org-se',
        title: 'Upload Countersigned Attendance Sheet',
        assignedToName: 'Hussen Ahmed',
        dueDate: '2027-01-20',
      },
      auditor
    );

    // Auditor cannot record management response or complete unit corrective action
    await expect(
      service.recordManagementResponse(finding.id, { response: 'Self-response attempt.' }, auditor)
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.submitCorrectiveActionImplementation(
        ca.id,
        { completionNotes: 'Self-complete attempt', evidenceIds: ['doc-se'], submitForVerification: true },
        auditor
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Cannot verify corrective action before unit submits it with evidence
    await expect(
      service.verifyCorrectiveAction(ca.id, { decision: 'CLOSED', remarks: 'Premature close' }, auditor)
    ).rejects.toBeInstanceOf(BadRequestException);

    // Department Head records management response and submits implementation with evidence
    await service.recordManagementResponse(
      finding.id,
      { response: 'Department committee will sign and upload the annex.' },
      deptHead
    );
    await service.submitCorrectiveActionImplementation(
      ca.id,
      {
        completionNotes: 'Signed exam committee annex uploaded.',
        evidenceIds: ['doc-se'],
        submitForVerification: true,
      },
      deptHead
    );

    // Finding cannot close while linked corrective action is still unverified
    await expect(
      service.updateFinding(finding.id, { status: FindingStatus.CLOSED }, auditor)
    ).rejects.toBeInstanceOf(BadRequestException);

    // Auditor verifies corrective action and then closes finding
    const verifiedCa: any = await service.verifyCorrectiveAction(
      ca.id,
      { decision: 'CLOSED', remarks: 'Verified signed annex.' },
      auditor
    );
    expect(verifiedCa.status).toBe(CorrectiveActionStatus.CLOSED);

    await service.updateFinding(
      finding.id,
      { status: FindingStatus.CLOSED, supportingEvidenceIds: ['doc-se'], comment: 'Closed after verification' },
      auditor
    );
    const closedFinding = await findingRepo.findOne({ where: { id: finding.id } });
    expect(closedFinding!.status).toBe(FindingStatus.CLOSED);

    // Dashboard compliance metrics reflect obligation-based calculation (1/1 for org-cci/org-se: org-se met, org-cci no report = 50%)
    const dash = await service.getAuditorDashboardMetrics(auditor);
    expect(dash.kpis.reportingComplianceRate).toBe(50);
    expect(dash.kpis.totalAuditFindings).toBe(1);

    // Audit report draft -> submit -> self-approval blocked -> President approves
    const auditRpt: any = await service.saveAuditReport(
      {
        title: 'Q2 CCI Audit Report',
        auditType: 'ORGANIZATIONAL_PERFORMANCE',
        assignmentId: 'asn-1',
        auditPeriod: 'FY 2026/27 Quarter 2',
        auditObjectives: 'Verify Q2 performance.',
        auditScope: 'CCI and SE.',
        coveredOrgUnitIds: ['org-cci', 'org-se'],
        methodology: 'Inspection',
        evaluationCriteria: 'HU Policy',
        inspectedRecordsSummary: 'RPT-Q2-SE-001',
        executiveSummary: 'Controls effective.',
        keyObservations: '1 finding resolved.',
        findingIds: [finding.id],
        riskImpactAnalysis: 'Low',
        recommendations: 'Maintain controls',
        conclusion: 'Satisfactory',
      },
      auditor
    );
    await service.submitAuditReport(auditRpt.id, auditor);
    await expect(
      service.reviewAuditReport(auditRpt.id, { decision: AuditReportStatus.APPROVED }, auditor)
    ).rejects.toBeInstanceOf(ForbiddenException);

    const approvedRpt: any = await service.reviewAuditReport(
      auditRpt.id,
      { decision: AuditReportStatus.APPROVED, comment: 'Approved for institutional archive.' },
      president
    );
    expect(approvedRpt.status).toBe(AuditReportStatus.APPROVED);
    const storedRpt = await auditReportRepo.findOne({ where: { id: auditRpt.id } });
    expect(storedRpt!.approvedById).toBe('u-pres');
  });
});

describe('HU-SPMS Actor 8: Student Workspace, Privacy & Workflows', () => {
  function buildStudentService(seed: {
    users?: Row[];
    studentProfiles?: Row[];
    orgUnits?: Row[];
    academicYears?: Row[];
    plans?: Row[];
    pillars?: Row[];
    objectives?: Row[];
    priorities?: Row[];
    kpis?: Row[];
    reports?: Row[];
    projects?: Row[];
    donors?: Row[];
    surveys?: Row[];
    surveyQuestions?: Row[];
    surveyResponses?: Row[];
    surveyParticipations?: Row[];
    suggestions?: Row[];
    activities?: Row[];
    registrations?: Row[];
    announcements?: Row[];
    announcementReads?: Row[];
    notifications?: Row[];
    settings?: Row[];
  } = {}) {
    const createRichRepo = (initial: Row[] = []) => {
      const repo = createMockRepo(initial);
      const matchOne = (row: Row, cond: Row) =>
        Object.entries(cond).every(([k, v]) => row[k] === v);
      repo.find = jest.fn(async (opts?: { where?: Row | Row[] }) => {
        if (!opts?.where) return repo.rows.map((r) => ({ ...r }));
        const list = Array.isArray(opts.where) ? opts.where : [opts.where];
        return repo.rows
          .filter((r) => list.some((cond) => matchOne(r, cond)))
          .map((r) => ({ ...r }));
      });
      return repo;
    };

    const userRepo = createRichRepo(seed.users ?? []);
    const stuProfRepo = createRichRepo(seed.studentProfiles ?? []);
    const orgRepo = createRichRepo(seed.orgUnits ?? []);
    const ayRepo = createRichRepo(seed.academicYears ?? [{ id: 'ay-1', label: '2026/27', isCurrent: true }]);
    const planRepo = createRichRepo(seed.plans ?? []);
    const pillarRepo = createRichRepo(seed.pillars ?? []);
    const objRepo = createRichRepo(seed.objectives ?? []);
    const priorityRepo = createRichRepo(seed.priorities ?? []);
    const kpiRepo = createRichRepo(seed.kpis ?? []);
    const reportRepo = createRichRepo(seed.reports ?? []);
    const projectRepo = createRichRepo(seed.projects ?? []);
    const donorRepo = createRichRepo(seed.donors ?? []);
    const surveyRepo = createRichRepo(seed.surveys ?? []);
    const surveyQRepo = createRichRepo(seed.surveyQuestions ?? []);
    const surveyRespRepo = createRichRepo(seed.surveyResponses ?? []);
    const surveyPartRepo = createRichRepo(seed.surveyParticipations ?? []);
    const sugRepo = createRichRepo(seed.suggestions ?? []);
    const engRepo = createRichRepo(seed.activities ?? []);
    const engRegRepo = createRichRepo(seed.registrations ?? []);
    const annRepo = createRichRepo(seed.announcements ?? []);
    const annReadRepo = createRichRepo(seed.announcementReads ?? []);
    const notifRepo = createRichRepo(seed.notifications ?? []);
    const settingRepo = createRichRepo(seed.settings ?? []);
    const auditTrail = { log: jest.fn(async () => undefined) };

    const em = {
      getRepository: jest.fn((entityClass: unknown) => {
        if (entityClass === SurveyParticipationEntity) return surveyPartRepo;
        if (entityClass === SurveyResponseEntity) return surveyRespRepo;
        if (entityClass === EngagementRegistrationEntity) return engRegRepo;
        return createRichRepo();
      }),
    };
    const dataSource = {
      transaction: jest.fn(async (cb: (manager: typeof em) => Promise<unknown>) => cb(em)),
    };

    const service = new StudentService(
      dataSource as any,
      userRepo as any,
      stuProfRepo as any,
      orgRepo as any,
      ayRepo as any,
      planRepo as any,
      pillarRepo as any,
      objRepo as any,
      priorityRepo as any,
      kpiRepo as any,
      reportRepo as any,
      projectRepo as any,
      donorRepo as any,
      surveyRepo as any,
      surveyQRepo as any,
      surveyRespRepo as any,
      surveyPartRepo as any,
      sugRepo as any,
      engRepo as any,
      engRegRepo as any,
      annRepo as any,
      annReadRepo as any,
      notifRepo as any,
      settingRepo as any,
      auditTrail as any
    );

    return {
      service,
      userRepo,
      stuProfRepo,
      surveyRespRepo,
      surveyPartRepo,
      sugRepo,
      engRepo,
      engRegRepo,
      notifRepo,
      auditTrail,
    };
  }

  const studentUser = {
    userId: 'u-stu-1',
    fullName: 'Biftu Lemma',
    roles: [CoreActorRole.STUDENT],
    permissions: ['strategic_plans:view', 'surveys:view', 'surveys:create', 'suggestions:view', 'suggestions:create'],
    orgUnitId: 'org-se',
  } as any;

  const spdoUser = {
    userId: 'u-spdo',
    fullName: 'Dr. Dawit Tadesse',
    roles: [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE],
    permissions: ['suggestions:review', 'consultations:create'],
    orgUnitId: 'org-spdo',
  } as any;

  it('exposes only published/archived strategic plans, public objectives, and public KPIs/initiatives', async () => {
    const { service } = buildStudentService({
      orgUnits: [{ id: 'org-se', name: 'Software Engineering', type: 'DEPARTMENT' }],
      plans: [
        { id: 'pl-pub', code: 'HU-2030', title: 'Published 2025-2030', periodLabel: '2025-2030', startYear: 2025, endYear: 2030, status: StrategicPlanStatus.PUBLISHED, summary: 'Public roadmap', publishedAt: new Date() },
        { id: 'pl-arch', code: 'HU-2024', title: 'Archived 2020-2024', periodLabel: '2020-2024', startYear: 2020, endYear: 2024, status: StrategicPlanStatus.ARCHIVED, summary: 'Historical plan', publishedAt: new Date() },
        { id: 'pl-draft', code: 'HU-DRAFT', title: 'Internal Draft', periodLabel: '2031-2035', startYear: 2031, endYear: 2035, status: StrategicPlanStatus.DRAFT, summary: 'Confidential draft' },
        { id: 'pl-arch-unpub', code: 'HU-UNPUB', title: 'Unpublished Archive', periodLabel: '2015-2019', startYear: 2015, endYear: 2019, status: StrategicPlanStatus.ARCHIVED, publishedAt: null, approvedById: null },
      ],
      pillars: [
        { id: 'pil-1', strategicPlanId: 'pl-pub', code: 'P1', title: 'Academic Excellence', description: 'Teaching & learning' },
        { id: 'pil-draft', strategicPlanId: 'pl-draft', code: 'P9', title: 'Draft Pillar', description: 'Hidden' },
      ],
      objectives: [
        { id: 'obj-pub', strategicPlanId: 'pl-pub', pillarId: 'pil-1', code: 'O1', title: 'Public Objective', description: 'Public desc', expectedOutcome: 'Outcome', assignedUnitId: 'org-se', targetPercent: 85, achievementPercent: 80, isPublicVisible: true },
        { id: 'obj-priv', strategicPlanId: 'pl-pub', pillarId: 'pil-1', code: 'O2', title: 'Internal Objective', description: 'Internal desc', expectedOutcome: 'Internal', assignedUnitId: 'org-se', targetPercent: 90, isPublicVisible: false },
      ],
      kpis: [
        { id: 'kpi-pub', objectiveId: 'obj-pub', orgUnitId: 'org-se', code: 'K1', name: 'Student Satisfaction', measurementUnit: '%', annualTarget: 90, currentActual: 88, achievementPercent: 97, isActive: true, isPublicVisible: true },
        { id: 'kpi-priv', objectiveId: 'obj-pub', orgUnitId: 'org-se', code: 'K2', name: 'Internal Audit Budget', measurementUnit: 'ETB', annualTarget: 100, currentActual: 50, achievementPercent: 50, isActive: true, isPublicVisible: false },
      ],
      projects: [
        { id: 'pr-pub', donorId: 'd-1', orgUnitId: 'org-se', code: 'DP1', title: 'Smart Lab', description: 'Public initiative', status: 'ACTIVE', physicalActualPercent: 60, isPublicVisible: true },
      ],
      donors: [{ id: 'd-1', name: 'World Bank' }],
    });

    const result = await service.getPublicStrategicData();
    expect(result.plans.map((p) => p.id)).toEqual(['pl-pub', 'pl-arch']);
    expect(result.pillars.map((p) => p.id)).toEqual(['pil-1']);
    expect(result.objectives.map((o) => o.id)).toEqual(['obj-pub']);
    expect(result.publicHighlights.indicators.map((k) => k.id)).toEqual(['kpi-pub']);
    expect(result.publicHighlights.publicInitiatives).toHaveLength(1);
    expect((result.publicHighlights.publicInitiatives[0] as any).budgetAllocated).toBeUndefined();
  });

  it('enforces survey anonymity in storage, validates multi-type questions, and blocks duplicate submissions', async () => {
    const futureDeadline = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const { service, surveyRespRepo, surveyPartRepo } = buildStudentService({
      users: [{ id: 'u-stu-1', fullName: 'Biftu Lemma', orgUnitId: 'org-se' }],
      surveys: [
        {
          id: 'srv-anon',
          title: 'Campus Dining & Wifi Feedback',
          status: 'ACTIVE',
          isAnonymous: true,
          allowMultipleSubmissions: false,
          allowResponseEdit: true, // must be forced false when anonymous
          allowSaveProgress: true,
          showResultsSummary: true,
          targetAudience: 'ALL_STUDENTS',
          deadline: futureDeadline,
        },
        {
          id: 'srv-ident',
          title: 'Academic Advising Registration Survey',
          status: 'ACTIVE',
          isAnonymous: false,
          allowMultipleSubmissions: false,
          allowResponseEdit: true,
          allowSaveProgress: true,
          targetAudience: 'ALL_STUDENTS',
          deadline: futureDeadline,
        },
      ],
      surveyQuestions: [
        { id: 'q-1', surveyId: 'srv-anon', prompt: 'Wifi reliability', questionType: SurveyQuestionType.RATING, scaleMin: 1, scaleMax: 5, isRequired: true },
        { id: 'q-2', surveyId: 'srv-anon', prompt: 'Services used', questionType: SurveyQuestionType.MULTIPLE_SELECT, optionsJson: ['Wifi', 'Library', 'Cafeteria'], isRequired: true },
        { id: 'q-3', surveyId: 'srv-ident', prompt: 'Advisor feedback', questionType: SurveyQuestionType.SHORT_ANSWER, isRequired: true },
      ],
    });

    // Draft saving on anonymous survey is blocked to preserve anonymity
    await expect(
      service.submitStudentSurvey('srv-anon', { answers: { 'q-1': 4 }, isDraft: true }, studentUser)
    ).rejects.toBeInstanceOf(BadRequestException);

    // Missing required question fails validation
    await expect(
      service.submitStudentSurvey('srv-anon', { answers: { 'q-1': 4 } }, studentUser)
    ).rejects.toBeInstanceOf(BadRequestException);

    // Valid anonymous submission stores studentId: null and records participation separately
    const anonRes = await service.submitStudentSurvey(
      'srv-anon',
      { answers: { 'q-1': 5, 'q-2': ['Wifi', 'Library'] } },
      studentUser
    );
    expect(anonRes.anonymous).toBe(true);
    expect(surveyRespRepo.rows).toHaveLength(1);
    expect(surveyRespRepo.rows[0].studentId).toBeNull();
    expect(surveyPartRepo.rows).toHaveLength(1);
    expect(surveyPartRepo.rows[0]).toMatchObject({ surveyId: 'srv-anon', studentId: 'u-stu-1', isAnonymousSubmission: true });

    // Duplicate anonymous submission is rejected via SurveyParticipationEntity
    await expect(
      service.submitStudentSurvey('srv-anon', { answers: { 'q-1': 3, 'q-2': ['Library'] } }, studentUser)
    ).rejects.toBeInstanceOf(BadRequestException);

    // List surveys never exposes myResponse on anonymous surveys
    const listed = await service.listStudentSurveys(studentUser);
    const anonItem = listed.find((s) => s.id === 'srv-anon');
    expect(anonItem?.userParticipated).toBe(true);
    expect(anonItem?.myResponse).toBeNull();
    expect(anonItem?.allowResponseEdit).toBe(false);

    // Identified survey supports draft save -> final submit -> authorized edit when unlocked
    const draft = await service.submitStudentSurvey('srv-ident', { answers: {}, isDraft: true }, studentUser);
    expect(draft.status).toBe('draft');
    const submitted = await service.submitStudentSurvey(
      'srv-ident',
      { answers: { 'q-3': 'Helpful semester registration check-in' } },
      studentUser
    );
    expect(submitted.submitted).toBe(true);
    expect(surveyRespRepo.rows.find((r) => r.surveyId === 'srv-ident')?.studentId).toBe('u-stu-1');

    const edited = await service.submitStudentSurvey(
      'srv-ident',
      { answers: { 'q-3': 'Updated feedback: advisor hours are convenient' } },
      studentUser
    );
    expect(edited.message).toContain('updated');
  });

  it('enforces suggestion submission, institutional policy, workflow isolation, and authorized office responses', async () => {
    const { service, sugRepo } = buildStudentService({
      users: [
        { id: 'u-stu-1', fullName: 'Biftu Lemma', orgUnitId: 'org-se' },
        { id: 'u-stu-2', fullName: 'Dawit Bekele', orgUnitId: 'org-cs' },
        { id: 'u-spdo', fullName: 'Dr. Dawit Tadesse', orgUnitId: 'org-spdo' },
      ],
      orgUnits: [
        { id: 'org-se', name: 'Software Engineering', type: 'DEPARTMENT' },
        { id: 'org-ict', name: 'ICT Directorate', type: 'DIRECTORATE' },
      ],
      settings: [{ settingKey: 'allowAnonymousSuggestions', settingValue: 'false' }],
    });

    // Anonymous suggestion blocked when setting is false
    await expect(
      service.createStudentSuggestion(
        {
          title: 'Extend Wi-Fi to North Dorms',
          category: 'Technology and Digital Services',
          description: 'Signal drops in the evening study blocks.',
          isAnonymous: true,
        },
        studentUser
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    const created = await service.createStudentSuggestion(
      {
        title: 'Extend Library Weekend Hours',
        category: 'Student Services',
        description: 'Open main reading halls until midnight before final exams.',
        assignedUnitId: 'org-se',
      },
      studentUser
    );
    expect(created.referenceNumber).toMatch(/^SUG-/);
    expect(created.status).toBe('submitted');

    // Students cannot self-review or advance workflow
    await expect(
      service.advanceSuggestionWorkflow(
        created.id,
        { status: SuggestionStatus.IMPLEMENTED, officialResponse: 'Auto-implemented by student' },
        studentUser
      )
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Other students cannot see Biftu's suggestions
    const otherStudentSuggestions = await service.listMySuggestions({
      ...studentUser,
      userId: 'u-stu-2',
    });
    expect(otherStudentSuggestions).toHaveLength(0);

    // SPDO forwards to responsible office and records official response
    await service.advanceSuggestionWorkflow(
      created.id,
      { status: SuggestionStatus.FORWARDED_TO_RESPONSIBLE_OFFICE, assignedUnitId: 'org-ict' },
      spdoUser
    );
    const responded = await service.advanceSuggestionWorkflow(
      created.id,
      {
        status: SuggestionStatus.RESPONDED,
        officialResponse: 'ICT and Library Services have approved extended hours for exam weeks.',
        decisionOutcome: 'Approved for Finals Week',
      },
      spdoUser
    );
    expect(responded.status).toBe('responded');
    expect(responded.respondingOffice).toBe('ICT Directorate');
    expect(sugRepo.rows[0].historyJson.length).toBeGreaterThanOrEqual(3);
  });

  it('manages consultation/event registrations with duplicate & capacity guards and blocks protected profile edits', async () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const { service, engRegRepo } = buildStudentService({
      users: [
        { id: 'u-stu-1', fullName: 'Biftu Lemma', email: 'biftu@haramaya.edu.et', employeeOrStudentId: 'HU/1001/17', orgUnitId: 'org-se', status: 'ACTIVE' },
        { id: 'u-stu-2', fullName: 'Second Student', email: 's2@haramaya.edu.et', employeeOrStudentId: 'HU/1002/17', orgUnitId: 'org-se', status: 'ACTIVE' },
      ],
      studentProfiles: [
        { id: 'sp-stu-1', userId: 'u-stu-1', program: 'BSc Software Engineering', degreeLevel: 'Undergraduate', yearOfStudy: 3, campus: 'Main Campus' },
      ],
      orgUnits: [{ id: 'org-se', name: 'Software Engineering', type: 'DEPARTMENT' }],
      activities: [
        {
          id: 'act-1',
          title: 'Strategic Plan Student Town-Hall',
          activityType: EngagementActivityType.CONSULTATION,
          description: 'Open consultation with SPDO leadership.',
          eventDate: futureDate,
          startTime: '14:00',
          status: EngagementActivityStatus.PUBLISHED,
          isPublicVisible: true,
          registrationRequired: true,
          registrationEnabled: true,
          maxCapacity: 1,
          targetAudience: 'ALL_STUDENTS',
        },
      ],
    });

    // Protected institutional/academic fields cannot be modified by student
    await expect(
      service.updateStudentProfile(studentUser, { program: 'PhD Physics' })
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateStudentProfile(studentUser, { roles: ['SYSTEM_ADMINISTRATOR'] })
    ).rejects.toBeInstanceOf(ForbiddenException);

    const updatedProf = await service.updateStudentProfile(studentUser, {
      phone: '+251911223344',
      bio: 'Third year software engineering student',
    });
    expect(updatedProf.phone).toBe('+251911223344');
    expect(updatedProf.academicProfile.bio).toBe('Third year software engineering student');

    // Register student 1 -> ok
    const reg = await service.registerForActivity('act-1', 'Looking forward to Q&A', studentUser);
    expect(reg.registered).toBe(true);

    // Duplicate registration blocked
    await expect(service.registerForActivity('act-1', undefined, studentUser)).rejects.toBeInstanceOf(
      BadRequestException
    );

    // Capacity limit (maxCapacity: 1) blocks second student
    await expect(
      service.registerForActivity('act-1', undefined, {
        ...studentUser,
        userId: 'u-stu-2',
        fullName: 'Second Student',
      })
    ).rejects.toBeInstanceOf(BadRequestException);

    // Cancel frees seat for second student
    await service.cancelActivityRegistration('act-1', studentUser);
    expect(engRegRepo.rows[0].status).toBe(EngagementRegistrationStatus.CANCELLED);
    const reg2 = await service.registerForActivity('act-1', undefined, {
      ...studentUser,
      userId: 'u-stu-2',
      fullName: 'Second Student',
    });
    expect(reg2.registered).toBe(true);
  });
});
