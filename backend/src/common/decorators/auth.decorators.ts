import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { CoreActorRole } from '@/common/enums/domain.enums';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const PERMISSIONS_KEY = 'permissions';
export const ORG_SCOPED_KEY = 'orgScoped';

export interface RequiredPermission {
  resource: string;
  action: string;
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  fullName: string;
  roles: CoreActorRole[];
  permissions: string[]; // "resource:action"
  orgUnitId: string | null;
  subordinateOrgUnitIds: string[];
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: CoreActorRole[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermissions = (...permissions: RequiredPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
export const OrgScoped = () => SetMetadata(ORG_SCOPED_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  }
);
