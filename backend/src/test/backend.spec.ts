import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  CoreActorRole,
  KpiDirection,
  KpiMeasurementType,
} from '../common/enums/domain.enums';
import { OrgScopeGuard, PermissionsGuard, RolesGuard } from '../common/guards/auth.guards';
import { calculateKpiAchievement } from '../common/utilities/kpi-calculator';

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
