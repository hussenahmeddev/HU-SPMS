import { BadRequestException, ConflictException, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AccountStatus,
  CoreActorRole,
  KpiDirection,
  KpiMeasurementType,
  PeriodStatus,
  ReportingPeriodType,
} from '../common/enums/domain.enums';
import { OrgScopeGuard, PermissionsGuard, RolesGuard } from '../common/guards/auth.guards';
import { calculateKpiAchievement } from '../common/utilities/kpi-calculator';
import { AuthService } from '../modules/auth/auth.module';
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
