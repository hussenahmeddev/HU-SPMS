import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import {
  AuthenticatedUser,
  IS_PUBLIC_KEY,
  ORG_SCOPED_KEY,
  PERMISSIONS_KEY,
  RequiredPermission,
  ROLES_KEY,
} from '@/common/decorators/auth.decorators';
import { CoreActorRole } from '@/common/enums/domain.enums';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<CoreActorRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!user) throw new ForbiddenException('Missing authenticated user context');

    const hasRole = requiredRoles.some((r) => user.roles.includes(r));
    if (!hasRole) {
      throw new ForbiddenException(
        `Role authorization failed. Required one of: ${requiredRoles.join(', ')}`
      );
    }
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<RequiredPermission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()]
    );
    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!user) throw new ForbiddenException('Missing authenticated user context');

    const missing = requiredPermissions.filter(
      (p) => !user.permissions.includes(`${p.resource}:${p.action}`)
    );

    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required permissions: ${missing.map((m) => `${m.resource}:${m.action}`).join(', ')}`
      );
    }
    return true;
  }
}

@Injectable()
export class OrgScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isScoped = this.reflector.getAllAndOverride<boolean>(ORG_SCOPED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isScoped) return true;

    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      params?: Record<string, string>;
      query?: Record<string, string>;
      body?: Record<string, string>;
    }>();
    const user = request.user;
    if (!user) throw new ForbiddenException('Authentication required');

    // Institution-wide oversight actors
    const globalRoles = [
      CoreActorRole.SYSTEM_ADMINISTRATOR,
      CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
      CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
      CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
    ];
    if (user.roles.some((r) => globalRoles.includes(r))) {
      return true;
    }

    const requestedUnitId =
      request.params?.orgUnitId || request.query?.orgUnitId || request.body?.orgUnitId;
    if (!requestedUnitId) return true;

    const allowedUnits = new Set([
      ...(user.orgUnitId ? [user.orgUnitId] : []),
      ...(user.subordinateOrgUnitIds || []),
    ]);

    if (!allowedUnits.has(requestedUnitId)) {
      throw new ForbiddenException(
        'Organizational scope violation: you are not authorized to access this organizational unit.'
      );
    }
    return true;
  }
}
