import { BadRequestException, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  CoreActorRole,
  KpiDirection,
  KpiMeasurementType,
} from '../common/enums/domain.enums';
import { OrgScopeGuard, PermissionsGuard, RolesGuard } from '../common/guards/auth.guards';
import { calculateKpiAchievement } from '../common/utilities/kpi-calculator';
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
