import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { In, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  AccountStatus,
  CoreActorRole,
  OrgUnitType,
  PeriodStatus,
  ReportingPeriodType,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import {
  PermissionEntity,
  RoleEntity,
  RolePermissionEntity,
  UserEntity,
  UserRoleEntity,
} from '../../database/entities/identity.entities';
import {
  AcademicYearEntity,
  OrgUnitEntity,
  ReportingPeriodEntity,
  StrategicPeriodEntity,
} from '../../database/entities/organization.entities';
import {
  AuditLogEntity,
  NotificationEntity,
  SystemSettingEntity,
} from '../../database/entities/donor-audit-engagement.entities';

// Valid parent types for each organizational unit level.
const VALID_ORG_PARENT_TYPES: Record<OrgUnitType, OrgUnitType[]> = {
  [OrgUnitType.UNIVERSITY]: [],
  [OrgUnitType.COLLEGE]: [OrgUnitType.UNIVERSITY],
  [OrgUnitType.DIRECTORATE]: [OrgUnitType.UNIVERSITY],
  [OrgUnitType.DEPARTMENT]: [OrgUnitType.COLLEGE, OrgUnitType.DIRECTORATE],
  [OrgUnitType.OFFICE]: [
    OrgUnitType.UNIVERSITY,
    OrgUnitType.COLLEGE,
    OrgUnitType.DIRECTORATE,
    OrgUnitType.DEPARTMENT,
  ],
};

export class CreateUserDto {
  @IsString() @MinLength(2) fullName: string;
  @IsEmail() email: string;
  @IsOptional() @IsString() password?: string;
  @IsEnum(CoreActorRole) role: CoreActorRole;
  @IsOptional() @IsString() orgUnitId?: string;
  @IsOptional() @IsString() employeeOrStudentId?: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
}

export class UpdateUserDto {
  @IsOptional() @IsString() @MinLength(2) fullName?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() orgUnitId?: string | null;
  @IsOptional() @IsString() employeeOrStudentId?: string | null;
  @IsOptional() @IsString() title?: string | null;
  @IsOptional() @IsString() phone?: string | null;
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsEnum(CoreActorRole) role?: CoreActorRole;
}

export class AssignUserRoleDto {
  @IsEnum(CoreActorRole) role: CoreActorRole;
}

export class AdminResetPasswordDto {
  @IsString() @MinLength(8) newPassword: string;
}

export class UpdateUserStatusDto {
  @IsEnum(AccountStatus) status: AccountStatus;
}

export class CreateOrgUnitDto {
  @IsString() code: string;
  @IsString() name: string;
  @IsEnum(OrgUnitType) type: OrgUnitType;
  @IsOptional() @IsString() parentId?: string;
  @IsOptional() @IsString() headName?: string;
  @IsOptional() @IsInt() @Min(0) staffCount?: number;
}

export class UpdateOrgUnitDto {
  @IsOptional() @IsString() code?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEnum(OrgUnitType) type?: OrgUnitType;
  @IsOptional() @IsString() parentId?: string | null;
  @IsOptional() @IsString() headName?: string | null;
  @IsOptional() @IsInt() @Min(0) staffCount?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateAcademicYearDto {
  @IsString() label: string;
  @IsString() startDate: string;
  @IsString() endDate: string;
  @IsOptional() @IsBoolean() isCurrent?: boolean;
}

export class UpdateAcademicYearDto {
  @IsOptional() @IsString() label?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsBoolean() isCurrent?: boolean;
}

export class CreateStrategicPeriodDto {
  @IsString() name: string;
  @IsInt() startYear: number;
  @IsInt() endYear: number;
  @IsOptional() @IsEnum(PeriodStatus) status?: PeriodStatus;
}

export class UpdateStrategicPeriodDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsInt() startYear?: number;
  @IsOptional() @IsInt() endYear?: number;
  @IsOptional() @IsEnum(PeriodStatus) status?: PeriodStatus;
}

export class CreateReportingPeriodDto {
  @IsString() name: string;
  @IsEnum(ReportingPeriodType) periodType: ReportingPeriodType;
  @IsOptional() @IsString() academicYearId?: string;
  @IsOptional() @IsString() strategicPeriodId?: string;
  @IsString() startDate: string;
  @IsString() endDate: string;
  @IsString() submissionDeadline: string;
  @IsOptional() @IsEnum(PeriodStatus) status?: PeriodStatus;
}

export class UpdateReportingPeriodDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEnum(ReportingPeriodType) periodType?: ReportingPeriodType;
  @IsOptional() @IsString() academicYearId?: string;
  @IsOptional() @IsString() strategicPeriodId?: string | null;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsString() submissionDeadline?: string;
  @IsOptional() @IsEnum(PeriodStatus) status?: PeriodStatus;
}

@Injectable()
export class UsersOrgService {
  constructor(
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RoleEntity) private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(PermissionEntity) private readonly permRepo: Repository<PermissionEntity>,
    @InjectRepository(UserRoleEntity) private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RolePermissionEntity) private readonly rolePermRepo: Repository<RolePermissionEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgUnitRepo: Repository<OrgUnitEntity>,
    @InjectRepository(AcademicYearEntity) private readonly ayRepo: Repository<AcademicYearEntity>,
    @InjectRepository(StrategicPeriodEntity) private readonly spRepo: Repository<StrategicPeriodEntity>,
    @InjectRepository(ReportingPeriodEntity) private readonly rpRepo: Repository<ReportingPeriodEntity>,
    @InjectRepository(SystemSettingEntity) private readonly settingRepo: Repository<SystemSettingEntity>,
    @InjectRepository(AuditLogEntity) private readonly auditLogRepo: Repository<AuditLogEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    private readonly auditTrail: AuditTrailService
  ) {}

  private allowedUnitIds(actor?: AuthenticatedUser): Set<string> | null {
    if (!actor) return null;
    if (actor.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      return new Set([actor.orgUnitId, ...(actor.subordinateOrgUnitIds || [])].filter(Boolean) as string[]);
    }
    if (actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)) {
      return new Set(actor.orgUnitId ? [actor.orgUnitId] : []);
    }
    return null;
  }

  async listUsers(actor?: AuthenticatedUser) {
    const users = await this.userRepo.find({ order: { createdAt: 'DESC' } });
    const units = await this.orgUnitRepo.find();
    const unitMap = new Map(units.map((u) => [u.id, u.name]));
    const userRoles = await this.userRoleRepo.find({ relations: ['role'] });
    const allowed = this.allowedUnitIds(actor);
    const visibleUsers = allowed ? users.filter((u) => u.orgUnitId && allowed.has(u.orgUnitId)) : users;

    return visibleUsers.map((u) => {
      const role = userRoles.find((ur) => ur.userId === u.id)?.role?.name || CoreActorRole.STUDENT;
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        employeeOrStudentId: u.employeeOrStudentId || '',
        role,
        status: u.status,
        orgUnitId: u.orgUnitId,
        orgUnitName: (u.orgUnitId && unitMap.get(u.orgUnitId)) || 'Haramaya University',
        title: u.title || '',
        phone: u.phone || '',
        profileImage: u.profileImage || '',
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    });
  }

  async createUser(dto: CreateUserDto, actor: AuthenticatedUser) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userRepo.findOne({ where: { email: normalizedEmail } });
    if (existing) throw new ConflictException(`A user with email ${normalizedEmail} already exists.`);

    const role = await this.roleRepo.findOne({ where: { name: dto.role } });
    if (!role) throw new NotFoundException(`Role ${dto.role} not found`);

    const passwordHash = await bcrypt.hash(dto.password || 'HuSpms@2026Temp', 10);
    const user = this.userRepo.create({
      id: uuid(),
      fullName: dto.fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      employeeOrStudentId: dto.employeeOrStudentId?.trim() || null,
      orgUnitId: dto.orgUnitId || null,
      title: dto.title?.trim() || null,
      phone: dto.phone?.trim() || null,
      status: dto.status || AccountStatus.ACTIVE,
    });
    await this.userRepo.save(user);
    await this.userRoleRepo.save(
      this.userRoleRepo.create({ id: uuid(), userId: user.id, roleId: role.id })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'USER_CREATED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Created user ${user.fullName} (${user.email}) with role ${dto.role}.`,
    });
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      employeeOrStudentId: user.employeeOrStudentId || '',
      role: dto.role,
      status: user.status,
      orgUnitId: user.orgUnitId,
      title: user.title || '',
      phone: user.phone || '',
      createdAt: user.createdAt,
    };
  }

  async updateUser(id: string, dto: UpdateUserDto, actor: AuthenticatedUser) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    if (dto.email && dto.email.trim().toLowerCase() !== user.email) {
      const normalized = dto.email.trim().toLowerCase();
      const dup = await this.userRepo.findOne({ where: { email: normalized } });
      if (dup && dup.id !== id) {
        throw new ConflictException(`Email ${normalized} is already assigned to another account.`);
      }
      user.email = normalized;
    }

    if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
    if (dto.orgUnitId !== undefined) user.orgUnitId = dto.orgUnitId || null;
    if (dto.employeeOrStudentId !== undefined) {
      user.employeeOrStudentId = dto.employeeOrStudentId?.trim() || null;
    }
    if (dto.title !== undefined) user.title = dto.title?.trim() || null;
    if (dto.phone !== undefined) user.phone = dto.phone?.trim() || null;

    if (dto.status && dto.status !== user.status) {
      if (id === actor.userId && dto.status !== AccountStatus.ACTIVE) {
        throw new ForbiddenException('Administrators cannot deactivate or suspend their own active session account.');
      }
      user.status = dto.status;
    }

    await this.userRepo.save(user);

    let activeRole = CoreActorRole.STUDENT;
    if (dto.role) {
      await this.assignUserRole(id, dto.role, actor, false);
      activeRole = dto.role;
    } else {
      const currentUr = await this.userRoleRepo.findOne({ where: { userId: id }, relations: ['role'] });
      activeRole = currentUr?.role?.name || CoreActorRole.STUDENT;
    }

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'USER_UPDATED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Updated account details for ${user.fullName} (${user.email}).`,
    });

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      employeeOrStudentId: user.employeeOrStudentId || '',
      role: activeRole,
      status: user.status,
      orgUnitId: user.orgUnitId,
      title: user.title || '',
      phone: user.phone || '',
    };
  }

  async assignUserRole(
    id: string,
    roleName: CoreActorRole,
    actor: AuthenticatedUser,
    logSeparate = true
  ) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const targetRole = await this.roleRepo.findOne({ where: { name: roleName } });
    if (!targetRole) throw new NotFoundException(`Role ${roleName} not found`);

    const existingAssignments = await this.userRoleRepo.find({ where: { userId: id }, relations: ['role'] });
    const wasAdmin = existingAssignments.some((ur) => ur.role?.name === CoreActorRole.SYSTEM_ADMINISTRATOR);

    if (id === actor.userId && wasAdmin && roleName !== CoreActorRole.SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException('You cannot remove your own System Administrator role.');
    }

    if (wasAdmin && roleName !== CoreActorRole.SYSTEM_ADMINISTRATOR) {
      const adminRole = await this.roleRepo.findOne({ where: { name: CoreActorRole.SYSTEM_ADMINISTRATOR } });
      if (adminRole) {
        const allAdmins = await this.userRoleRepo.find({ where: { roleId: adminRole.id } });
        if (allAdmins.length <= 1) {
          throw new ForbiddenException('Cannot remove the last remaining System Administrator in the platform.');
        }
      }
    }

    if (existingAssignments.length > 0) {
      await this.userRoleRepo.remove(existingAssignments);
    }
    await this.userRoleRepo.save(
      this.userRoleRepo.create({ id: uuid(), userId: id, roleId: targetRole.id })
    );

    if (logSeparate) {
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'ROLE_ASSIGNED',
        resourceType: 'User',
        resourceId: id,
        summary: `Assigned role ${roleName} to ${user.fullName} (${user.email}).`,
      });
    }
    return { userId: id, role: roleName };
  }

  async resetUserPassword(id: string, newPassword: string, actor: AuthenticatedUser) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PASSWORD_RESET_BY_ADMIN',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Administrator reset credentials for ${user.email}.`,
    });
    return { reset: true, userId: user.id };
  }

  async updateUserStatus(id: string, status: AccountStatus, actor: AuthenticatedUser) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (id === actor.userId && status !== AccountStatus.ACTIVE) {
      throw new ForbiddenException('Administrators cannot suspend or deactivate their own account.');
    }
    if (user.status === AccountStatus.PENDING && status === AccountStatus.ACTIVE) {
      return this.approveUser(id, actor);
    }
    const previousStatus = user.status;
    user.status = status;
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'USER_STATUS_UPDATED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Changed user ${user.email} status from ${previousStatus} to ${status}.`,
    });
    return { id: user.id, status: user.status };
  }

  async approveUser(id: string, actor: AuthenticatedUser) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== AccountStatus.PENDING) {
      throw new BadRequestException(
        `Only pending accounts can be approved (current status: ${user.status}).`
      );
    }
    user.status = AccountStatus.ACTIVE;
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'USER_APPROVED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Approved account registration for ${user.fullName} (${user.email}).`,
    });
    return { id: user.id, status: user.status };
  }

  async rejectUser(id: string, actor: AuthenticatedUser) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== AccountStatus.PENDING) {
      throw new BadRequestException(
        `Only pending accounts can be rejected (current status: ${user.status}).`
      );
    }
    user.status = AccountStatus.INACTIVE;
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'USER_REJECTED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `Rejected account registration for ${user.fullName} (${user.email}).`,
    });
    return { id: user.id, status: user.status };
  }

  async listRoles() {
    const roles = await this.roleRepo.find({ order: { name: 'ASC' } });
    const rolePerms = await this.rolePermRepo.find({ relations: ['permission'] });
    const userRoles = await this.userRoleRepo.find();
    return roles.map((r) => ({
      ...r,
      assignedUsersCount: userRoles.filter((ur) => ur.roleId === r.id).length,
      permissions: rolePerms
        .filter((rp) => rp.roleId === r.id && rp.permission)
        .map((rp) => `${rp.permission.resource}:${rp.permission.action}`),
    }));
  }

  listPermissions() {
    return this.permRepo.find({ order: { resource: 'ASC', action: 'ASC' } });
  }

  async listRolePermissionsMap() {
    const roles = await this.roleRepo.find();
    const rolePerms = await this.rolePermRepo.find({ relations: ['permission'] });
    const map: Record<string, string[]> = {};
    for (const r of roles) {
      map[r.name] = rolePerms
        .filter((rp) => rp.roleId === r.id && rp.permission)
        .map((rp) => `${rp.permission.resource}:${rp.permission.action}`);
    }
    return map;
  }

  async toggleRolePermission(
    roleName: CoreActorRole,
    resource: string,
    action: string,
    actor: AuthenticatedUser
  ) {
    const role = await this.roleRepo.findOne({ where: { name: roleName } });
    const perm = await this.permRepo.findOne({ where: { resource, action } });
    if (!role || !perm) throw new NotFoundException('Role or Permission not found');

    const protectedAdminPerms = new Set([
      'users:view',
      'users:update',
      'users:approve',
      'roles:view',
      'roles:update',
    ]);
    const existing = await this.rolePermRepo.findOne({
      where: { roleId: role.id, permissionId: perm.id },
    });

    if (existing) {
      if (
        roleName === CoreActorRole.SYSTEM_ADMINISTRATOR &&
        protectedAdminPerms.has(`${resource}:${action}`)
      ) {
        throw new ForbiddenException(
          `Cannot revoke core administrative permission ${resource}:${action} from System Administrator.`
        );
      }
      await this.rolePermRepo.remove(existing);
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'ROLE_PERMISSION_REVOKED',
        resourceType: 'RolePermission',
        resourceId: role.id,
        summary: `Revoked ${resource}:${action} from role ${roleName}.`,
      });
      return { enabled: false, permission: `${resource}:${action}` };
    }

    await this.rolePermRepo.save(
      this.rolePermRepo.create({ id: uuid(), roleId: role.id, permissionId: perm.id })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ROLE_PERMISSION_GRANTED',
      resourceType: 'RolePermission',
      resourceId: role.id,
      summary: `Granted ${resource}:${action} to role ${roleName}.`,
    });
    return { enabled: true, permission: `${resource}:${action}` };
  }

  listRoleHistory() {
    return this.auditLogRepo.find({
      where: {
        action: In([
          'ROLE_ASSIGNED',
          'ROLE_PERMISSION_GRANTED',
          'ROLE_PERMISSION_REVOKED',
          'USER_CREATED',
          'USER_STATUS_UPDATED',
          'USER_APPROVED',
          'USER_REJECTED',
        ]),
      },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async listOrgUnits(actor?: AuthenticatedUser) {
    const units = await this.orgUnitRepo.find({ order: { type: 'ASC', name: 'ASC' } });
    const allowed = this.allowedUnitIds(actor);
    return allowed ? units.filter((u) => allowed.has(u.id)) : units;
  }

  private async validateOrgUnitPlacement(
    type: OrgUnitType,
    parentId: string | null,
    unitId?: string
  ): Promise<void> {
    if (type === OrgUnitType.UNIVERSITY) {
      if (parentId) {
        throw new BadRequestException('The university root cannot have a parent unit.');
      }
      const existingUniversity = await this.orgUnitRepo.findOne({
        where: { type: OrgUnitType.UNIVERSITY },
      });
      if (existingUniversity && existingUniversity.id !== unitId) {
        throw new ConflictException('A university root already exists. Only one university root is allowed.');
      }
      return;
    }

    const allowedParents = VALID_ORG_PARENT_TYPES[type];
    if (!parentId) {
      throw new BadRequestException(
        `A parent unit (${allowedParents.map((t) => t.toLowerCase()).join(' or ')}) is required for a ${type.toLowerCase()}.`
      );
    }
    if (unitId && parentId === unitId) {
      throw new BadRequestException('An organizational unit cannot be its own parent.');
    }
    const parent = await this.orgUnitRepo.findOne({ where: { id: parentId } });
    if (!parent) throw new NotFoundException('Parent organizational unit not found.');
    if (unitId) {
      const allUnits = await this.orgUnitRepo.find();
      const byId = new Map(allUnits.map((u) => [u.id, u]));
      let cursor: string | null = parent.parentId || null;
      while (cursor) {
        if (cursor === unitId) {
          throw new BadRequestException('A unit cannot be moved under one of its own descendant units.');
        }
        cursor = byId.get(cursor)?.parentId || null;
      }
    }
    if (!allowedParents.includes(parent.type)) {
      throw new BadRequestException(
        `Cannot place a ${type.toLowerCase()} unit under a ${parent.type.toLowerCase()} unit. Allowed parents: ${allowedParents
          .map((t) => t.toLowerCase())
          .join(', ')}.`
      );
    }
  }

  async createOrgUnit(dto: CreateOrgUnitDto, actor: AuthenticatedUser) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const dup = await this.orgUnitRepo.findOne({ where: { code: normalizedCode } });
    if (dup) throw new ConflictException(`Organizational unit code ${normalizedCode} already exists.`);

    await this.validateOrgUnitPlacement(dto.type, dto.parentId || null);

    const unit = this.orgUnitRepo.create({
      id: uuid(),
      code: normalizedCode,
      name: dto.name.trim(),
      type: dto.type,
      parentId: dto.parentId || null,
      headName: dto.headName?.trim() || null,
      staffCount: dto.staffCount || 0,
      isActive: true,
    });
    await this.orgUnitRepo.save(unit);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ORG_UNIT_CREATED',
      resourceType: 'OrganizationalUnit',
      resourceId: unit.id,
      summary: `Created organizational unit ${unit.code} - ${unit.name}.`,
    });
    return unit;
  }

  async updateOrgUnit(id: string, dto: UpdateOrgUnitDto, actor: AuthenticatedUser) {
    const unit = await this.orgUnitRepo.findOne({ where: { id } });
    if (!unit) throw new NotFoundException('Organizational unit not found');

    const allowed = this.allowedUnitIds(actor);
    if (allowed) {
      if (!allowed.has(id)) {
        throw new ForbiddenException('You can only update your own organizational unit or authorised subordinate units.');
      }
      // Deans / department heads may maintain descriptive details only; structural
      // fields (code, type, parent, activation) remain centrally controlled.
      if (dto.type !== undefined || dto.parentId !== undefined || dto.code !== undefined || dto.isActive !== undefined) {
        throw new ForbiddenException(
          'Structural organizational unit changes (code, type, parent or activation) require central administrator authority.'
        );
      }
    }

    if (dto.type !== undefined || dto.parentId !== undefined) {
      const nextType = dto.type ?? unit.type;
      const nextParentId = dto.parentId !== undefined ? dto.parentId || null : unit.parentId || null;
      await this.validateOrgUnitPlacement(nextType, nextParentId, id);
    }

    if (dto.code && dto.code.trim().toUpperCase() !== unit.code) {
      const normalizedCode = dto.code.trim().toUpperCase();
      const dup = await this.orgUnitRepo.findOne({ where: { code: normalizedCode } });
      if (dup && dup.id !== id) {
        throw new ConflictException(`Organizational unit code ${normalizedCode} is already in use.`);
      }
      unit.code = normalizedCode;
    }

    if (dto.parentId !== undefined) {
      unit.parentId = dto.parentId || null;
    }

    if (dto.name !== undefined) unit.name = dto.name.trim();
    if (dto.type !== undefined) unit.type = dto.type;
    if (dto.headName !== undefined) unit.headName = dto.headName?.trim() || null;
    if (dto.staffCount !== undefined) unit.staffCount = dto.staffCount;
    if (dto.isActive !== undefined) unit.isActive = dto.isActive;

    await this.orgUnitRepo.save(unit);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ORG_UNIT_UPDATED',
      resourceType: 'OrganizationalUnit',
      resourceId: unit.id,
      summary: `Updated organizational unit ${unit.code} - ${unit.name}.`,
    });
    return unit;
  }

  // Academic Years
  private static readonly ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  private toIsoDate(value: string | Date): string {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value || '').slice(0, 10);
  }

  private assertIsoDate(value: string | undefined | null, fieldLabel: string): string {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    if (!UsersOrgService.ISO_DATE_PATTERN.test(trimmed)) {
      throw new BadRequestException(`${fieldLabel} must be a valid date in YYYY-MM-DD format.`);
    }
    const [year, month, day] = trimmed.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException(`${fieldLabel} is not a valid calendar date.`);
    }
    return trimmed;
  }

  private async validateReportingPeriodLinkage(
    academicYearId: string,
    strategicPeriodId: string | null
  ): Promise<void> {
    const ay = await this.ayRepo.findOne({ where: { id: academicYearId } });
    if (!ay) throw new BadRequestException('Selected academic year does not exist.');
    if (!strategicPeriodId) return;
    const sp = await this.spRepo.findOne({ where: { id: strategicPeriodId } });
    if (!sp) throw new BadRequestException('Selected strategic period does not exist.');
    const ayStartYear = Number(this.toIsoDate(ay.startDate).slice(0, 4));
    const ayEndYear = Number(this.toIsoDate(ay.endDate).slice(0, 4));
    if (ayStartYear < sp.startYear || ayEndYear > sp.endYear) {
      throw new BadRequestException(
        `Academic year ${ay.label} (${ayStartYear}-${ayEndYear}) is outside strategic period ${sp.name} (${sp.startYear}-${sp.endYear}).`
      );
    }
  }

  private async assertUniqueReportingPeriodName(
    periodType: ReportingPeriodType,
    name: string,
    excludeId?: string
  ): Promise<void> {
    const sameType = await this.rpRepo.find({ where: { periodType } });
    const wanted = name.trim().toLowerCase();
    const duplicate = sameType.find(
      (p) => p.id !== excludeId && p.name.trim().toLowerCase() === wanted
    );
    if (duplicate) {
      throw new ConflictException(`A ${periodType} reporting period named ${name.trim()} already exists.`);
    }
  }

  private async assertNoReportingPeriodOverlap(
    periodType: ReportingPeriodType,
    startDate: string,
    endDate: string,
    excludeId?: string
  ): Promise<void> {
    const sameType = await this.rpRepo.find({ where: { periodType } });
    const clash = sameType.find(
      (p) =>
        p.id !== excludeId &&
        startDate <= this.toIsoDate(p.endDate) &&
        endDate >= this.toIsoDate(p.startDate)
    );
    if (clash) {
      throw new ConflictException(
        `The ${periodType} dates ${startDate} to ${endDate} overlap "${clash.name}" (${this.toIsoDate(clash.startDate)} to ${this.toIsoDate(clash.endDate)}).`
      );
    }
  }

  private async notifyReportingPeriodAudience(
    rp: ReportingPeriodEntity,
    title: string,
    message: string
  ): Promise<void> {
    if (rp.status !== PeriodStatus.OPEN) return;
    const targetRoles = [
      CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
      CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD,
      CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
    ];
    await this.notifRepo.save(
      targetRoles.map((targetRole) =>
        this.notifRepo.create({
          id: uuid(),
          targetRole,
          title,
          message,
          type: 'DEADLINE',
          linkPath: '/',
          isRead: false,
        })
      )
    );
  }

  listAcademicYears() {
    return this.ayRepo.find({ order: { startDate: 'DESC' } });
  }

  async createAcademicYear(dto: CreateAcademicYearDto, actor: AuthenticatedUser) {
    const label = (dto.label || '').trim();
    if (!label) throw new BadRequestException('Academic year label is required.');
    const startDate = this.assertIsoDate(dto.startDate, 'Academic year start date');
    const endDate = this.assertIsoDate(dto.endDate, 'Academic year end date');
    if (endDate <= startDate) {
      throw new BadRequestException('Academic year end date must be after start date.');
    }

    const all = await this.ayRepo.find();
    if (all.some((a) => a.label.trim().toLowerCase() === label.toLowerCase())) {
      throw new ConflictException(`Academic year ${label} already exists.`);
    }
    const overlaps = all.find(
      (a) => startDate < this.toIsoDate(a.endDate) && endDate > this.toIsoDate(a.startDate)
    );
    if (overlaps) {
      throw new BadRequestException(
        `Academic year dates ${startDate} to ${endDate} overlap "${overlaps.label}" (${this.toIsoDate(overlaps.startDate)} to ${this.toIsoDate(overlaps.endDate)}).`
      );
    }

    if (dto.isCurrent) {
      await this.ayRepo.update({}, { isCurrent: false });
    }
    const created = await this.ayRepo.save(
      this.ayRepo.create({
        id: uuid(),
        label,
        startDate,
        endDate,
        isCurrent: Boolean(dto.isCurrent),
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACADEMIC_YEAR_CREATED',
      resourceType: 'AcademicYear',
      resourceId: created.id,
      summary: `Configured academic year ${created.label}.`,
    });
    return created;
  }

  async updateAcademicYear(id: string, dto: UpdateAcademicYearDto, actor: AuthenticatedUser) {
    const ay = await this.ayRepo.findOne({ where: { id } });
    if (!ay) throw new NotFoundException('Academic year not found');

    const all = await this.ayRepo.find();
    const startDate =
      dto.startDate !== undefined
        ? this.assertIsoDate(dto.startDate, 'Academic year start date')
        : this.toIsoDate(ay.startDate);
    const endDate =
      dto.endDate !== undefined
        ? this.assertIsoDate(dto.endDate, 'Academic year end date')
        : this.toIsoDate(ay.endDate);
    if (endDate <= startDate) {
      throw new BadRequestException('Academic year end date must be after start date.');
    }
    const label = dto.label !== undefined ? dto.label.trim() : ay.label;
    if (!label) throw new BadRequestException('Academic year label is required.');
    if (all.some((a) => a.id !== id && a.label.trim().toLowerCase() === label.toLowerCase())) {
      throw new ConflictException(`Academic year ${label} already exists.`);
    }
    const overlaps = all.find(
      (a) =>
        a.id !== id &&
        startDate < this.toIsoDate(a.endDate) &&
        endDate > this.toIsoDate(a.startDate)
    );
    if (overlaps) {
      throw new BadRequestException(
        `Academic year dates ${startDate} to ${endDate} overlap "${overlaps.label}" (${this.toIsoDate(overlaps.startDate)} to ${this.toIsoDate(overlaps.endDate)}).`
      );
    }
    const linkedPeriods = await this.rpRepo.find({ where: { academicYearId: id } });
    const outside = linkedPeriods.find(
      (p) => this.toIsoDate(p.startDate) < startDate || this.toIsoDate(p.endDate) > endDate
    );
    if (outside) {
      throw new BadRequestException(
        `Academic year window must contain its reporting period "${outside.name}" (${this.toIsoDate(outside.startDate)} to ${this.toIsoDate(outside.endDate)}).`
      );
    }

    ay.label = label;
    ay.startDate = startDate;
    ay.endDate = endDate;
    if (dto.isCurrent !== undefined) {
      if (dto.isCurrent) {
        await this.ayRepo.update({}, { isCurrent: false });
      }
      ay.isCurrent = dto.isCurrent;
    }
    await this.ayRepo.save(ay);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACADEMIC_YEAR_UPDATED',
      resourceType: 'AcademicYear',
      resourceId: ay.id,
      summary: `Updated academic year ${ay.label}.`,
    });
    return ay;
  }

  async deleteAcademicYear(id: string, actor: AuthenticatedUser) {
    const ay = await this.ayRepo.findOne({ where: { id } });
    if (!ay) throw new NotFoundException('Academic year not found');
    const linked = await this.rpRepo.count({ where: { academicYearId: id } });
    if (linked > 0) {
      throw new BadRequestException('Cannot delete an academic year that has reporting periods.');
    }
    await this.ayRepo.remove(ay);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACADEMIC_YEAR_DELETED',
      resourceType: 'AcademicYear',
      resourceId: id,
      summary: `Deleted unused academic year ${ay.label}.`,
    });
    return { deleted: true, id };
  }

  // Strategic Periods
  listStrategicPeriods() {
    return this.spRepo.find({ order: { startYear: 'DESC' } });
  }

  async createStrategicPeriod(dto: CreateStrategicPeriodDto, actor: AuthenticatedUser) {
    const name = (dto.name || '').trim();
    if (!name) throw new BadRequestException('Strategic period name is required.');
    if (!Number.isInteger(dto.startYear) || !Number.isInteger(dto.endYear)) {
      throw new BadRequestException('Strategic period start and end years must be whole calendar years.');
    }
    if (dto.endYear <= dto.startYear) {
      throw new BadRequestException('Strategic period end year must be greater than start year.');
    }
    if (dto.startYear < 1900 || dto.endYear > 2200) {
      throw new BadRequestException('Strategic period years must fall between 1900 and 2200.');
    }

    const all = await this.spRepo.find();
    if (all.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new ConflictException(`Strategic period ${name} already exists.`);
    }
    const overlaps = all.find((p) => p.startYear <= dto.endYear && p.endYear >= dto.startYear);
    if (overlaps) {
      throw new ConflictException(
        `Strategic period years ${dto.startYear}-${dto.endYear} overlap "${overlaps.name}" (${overlaps.startYear}-${overlaps.endYear}).`
      );
    }

    const created = await this.spRepo.save(
      this.spRepo.create({
        id: uuid(),
        name,
        startYear: dto.startYear,
        endYear: dto.endYear,
        status: dto.status || PeriodStatus.OPEN,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'STRATEGIC_PERIOD_CREATED',
      resourceType: 'StrategicPeriod',
      resourceId: created.id,
      summary: `Created strategic planning period ${created.name} (${created.startYear}-${created.endYear}).`,
    });
    return created;
  }

  async updateStrategicPeriod(id: string, dto: UpdateStrategicPeriodDto, actor: AuthenticatedUser) {
    const sp = await this.spRepo.findOne({ where: { id } });
    if (!sp) throw new NotFoundException('Strategic period not found');
    const all = await this.spRepo.find();
    const startYear = dto.startYear ?? sp.startYear;
    const endYear = dto.endYear ?? sp.endYear;
    if (!Number.isInteger(startYear) || !Number.isInteger(endYear)) {
      throw new BadRequestException('Strategic period start and end years must be whole calendar years.');
    }
    if (endYear <= startYear) {
      throw new BadRequestException('Strategic period end year must be greater than start year.');
    }
    if (startYear < 1900 || endYear > 2200) {
      throw new BadRequestException('Strategic period years must fall between 1900 and 2200.');
    }
    const name = dto.name !== undefined ? dto.name.trim() : sp.name;
    if (!name) throw new BadRequestException('Strategic period name is required.');
    if (all.some((p) => p.id !== id && p.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new ConflictException(`Strategic period ${name} already exists.`);
    }
    const overlaps = all.find(
      (p) => p.id !== id && p.startYear <= endYear && p.endYear >= startYear
    );
    if (overlaps) {
      throw new ConflictException(
        `Strategic period years ${startYear}-${endYear} overlap "${overlaps.name}" (${overlaps.startYear}-${overlaps.endYear}).`
      );
    }
    const linkedPeriods = await this.rpRepo.find({ where: { strategicPeriodId: id } });
    const detached = linkedPeriods.find((p) => {
      const startYearOfPeriod = Number(this.toIsoDate(p.startDate).slice(0, 4));
      const endYearOfPeriod = Number(this.toIsoDate(p.endDate).slice(0, 4));
      return startYearOfPeriod < startYear || endYearOfPeriod > endYear;
    });
    if (detached) {
      throw new BadRequestException(
        `Strategic period window must contain its linked reporting period "${detached.name}" (${this.toIsoDate(detached.startDate)} to ${this.toIsoDate(detached.endDate)}).`
      );
    }

    sp.name = name;
    sp.startYear = startYear;
    sp.endYear = endYear;
    if (dto.status !== undefined) sp.status = dto.status;
    await this.spRepo.save(sp);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'STRATEGIC_PERIOD_UPDATED',
      resourceType: 'StrategicPeriod',
      resourceId: sp.id,
      summary: `Updated strategic planning period ${sp.name}.`,
    });
    return sp;
  }

  async deleteStrategicPeriod(id: string, actor: AuthenticatedUser) {
    const sp = await this.spRepo.findOne({ where: { id } });
    if (!sp) throw new NotFoundException('Strategic period not found');
    const linked = await this.rpRepo.count({ where: { strategicPeriodId: id } });
    if (linked > 0) {
      sp.status = PeriodStatus.CLOSED;
      await this.spRepo.save(sp);
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'STRATEGIC_PERIOD_ARCHIVED',
        resourceType: 'StrategicPeriod',
        resourceId: id,
        summary: `Archived strategic period ${sp.name} (${linked} linked reporting period(s) preserved).`,
      });
      return { archived: true, period: sp };
    }
    await this.spRepo.remove(sp);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'STRATEGIC_PERIOD_DELETED',
      resourceType: 'StrategicPeriod',
      resourceId: id,
      summary: `Deleted strategic period ${sp.name}.`,
    });
    return { deleted: true, id };
  }

  // Reporting Periods
  async listReportingPeriods() {
    return this.rpRepo.find({ order: { startDate: 'DESC' } });
  }

  async createReportingPeriod(dto: CreateReportingPeriodDto, actor: AuthenticatedUser) {
    const name = (dto.name || '').trim();
    if (!name) throw new BadRequestException('Reporting period name is required.');
    const startDate = this.assertIsoDate(dto.startDate, 'Reporting period start date');
    const endDate = this.assertIsoDate(dto.endDate, 'Reporting period end date');
    const submissionDeadline = this.assertIsoDate(dto.submissionDeadline, 'Submission deadline');
    if (endDate <= startDate) {
      throw new BadRequestException('Reporting period end date must be after start date.');
    }
    if (submissionDeadline < startDate) {
      throw new BadRequestException('Submission deadline cannot precede the reporting period start date.');
    }

    const requestedAcademicYearId = dto.academicYearId?.trim();
    const ay = requestedAcademicYearId
      ? await this.ayRepo.findOne({ where: { id: requestedAcademicYearId } })
      : await this.ayRepo.findOne({ where: { isCurrent: true } });
    if (requestedAcademicYearId && !ay) {
      throw new BadRequestException('Selected academic year does not exist.');
    }
    if (!ay) {
      throw new BadRequestException(
        'No academic year is configured. Create an academic year before configuring reporting periods.'
      );
    }

    const strategicPeriodId = dto.strategicPeriodId?.trim() || null;
    await this.validateReportingPeriodLinkage(ay.id, strategicPeriodId);
    await this.assertUniqueReportingPeriodName(dto.periodType, name);
    await this.assertNoReportingPeriodOverlap(dto.periodType, startDate, endDate);

    const status = dto.status || PeriodStatus.OPEN;
    const rp = await this.rpRepo.save(
      this.rpRepo.create({
        id: uuid(),
        academicYearId: ay.id,
        strategicPeriodId,
        name,
        periodType: dto.periodType,
        startDate,
        endDate,
        submissionDeadline,
        status,
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORTING_PERIOD_CREATED',
      resourceType: 'ReportingPeriod',
      resourceId: rp.id,
      summary: `Created ${rp.periodType} reporting cycle ${rp.name} (deadline ${rp.submissionDeadline}).`,
    });

    await this.notifyReportingPeriodAudience(
      rp,
      `Reporting Window Opened: ${rp.name}`,
      `${rp.periodType} reporting cycle ${rp.name} is now open. Submission deadline: ${rp.submissionDeadline}.`
    );
    return rp;
  }

  async updateReportingPeriod(id: string, dto: UpdateReportingPeriodDto, actor: AuthenticatedUser) {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reporting period not found');

    const previousStatus = rp.status;
    const previousDeadline = this.toIsoDate(rp.submissionDeadline);

    const startDate =
      dto.startDate !== undefined
        ? this.assertIsoDate(dto.startDate, 'Reporting period start date')
        : this.toIsoDate(rp.startDate);
    const endDate =
      dto.endDate !== undefined
        ? this.assertIsoDate(dto.endDate, 'Reporting period end date')
        : this.toIsoDate(rp.endDate);
    const deadline =
      dto.submissionDeadline !== undefined
        ? this.assertIsoDate(dto.submissionDeadline, 'Submission deadline')
        : previousDeadline;
    if (endDate <= startDate) {
      throw new BadRequestException('Reporting period end date must be after start date.');
    }
    if (deadline < startDate) {
      throw new BadRequestException('Submission deadline cannot precede the reporting period start date.');
    }

    const name = dto.name !== undefined ? dto.name.trim() : rp.name;
    if (!name) throw new BadRequestException('Reporting period name is required.');
    const periodType = dto.periodType ?? rp.periodType;

    if (dto.academicYearId !== undefined) {
      const nextAyId = dto.academicYearId?.trim();
      if (!nextAyId) {
        throw new BadRequestException('Academic year is required for a reporting period.');
      }
      const exists = await this.ayRepo.findOne({ where: { id: nextAyId } });
      if (!exists) throw new BadRequestException('Selected academic year does not exist.');
      rp.academicYearId = nextAyId;
    }
    if (dto.strategicPeriodId !== undefined || dto.academicYearId !== undefined) {
      const nextSpId =
        dto.strategicPeriodId !== undefined
          ? dto.strategicPeriodId?.trim() || null
          : rp.strategicPeriodId;
      await this.validateReportingPeriodLinkage(rp.academicYearId, nextSpId);
      rp.strategicPeriodId = nextSpId;
    }

    await this.assertUniqueReportingPeriodName(periodType, name, id);
    await this.assertNoReportingPeriodOverlap(periodType, startDate, endDate, id);

    rp.name = name;
    rp.periodType = periodType;
    rp.startDate = startDate;
    rp.endDate = endDate;
    rp.submissionDeadline = deadline;
    if (dto.status !== undefined) rp.status = dto.status;

    await this.rpRepo.save(rp);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORTING_PERIOD_UPDATED',
      resourceType: 'ReportingPeriod',
      resourceId: rp.id,
      summary: `Updated reporting period ${rp.name} (status: ${rp.status}, deadline: ${rp.submissionDeadline}).`,
    });

    const openedNow = rp.status === PeriodStatus.OPEN && previousStatus !== PeriodStatus.OPEN;
    const deadlineChangedWhileOpen =
      rp.status === PeriodStatus.OPEN && deadline !== previousDeadline;
    if (openedNow || deadlineChangedWhileOpen) {
      await this.notifyReportingPeriodAudience(
        rp,
        openedNow ? `Reporting Window Opened: ${rp.name}` : `Reporting Deadline Updated: ${rp.name}`,
        `${rp.periodType} reporting cycle ${rp.name} submission deadline: ${rp.submissionDeadline}.`
      );
    }
    return rp;
  }

  async deleteReportingPeriod(id: string, actor: AuthenticatedUser) {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reporting period not found');
    rp.status = PeriodStatus.CLOSED;
    await this.rpRepo.save(rp);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORTING_PERIOD_CLOSED',
      resourceType: 'ReportingPeriod',
      resourceId: rp.id,
      summary: `Closed/archived reporting period ${rp.name}.`,
    });
    return rp;
  }

  async remindReportingPeriod(id: string, actor: AuthenticatedUser) {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reporting period not found');
    if (rp.status !== PeriodStatus.OPEN) {
      throw new BadRequestException('Reminders can only be sent for open reporting periods.');
    }
    const deadline = this.toIsoDate(rp.submissionDeadline);
    await this.notifyReportingPeriodAudience(
      rp,
      `Submission Reminder: ${rp.name}`,
      `Reminder: ${rp.periodType} reporting cycle ${rp.name} is open and submissions are due by ${deadline}. Please submit or update your unit performance report.`
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORTING_PERIOD_REMINDER_SENT',
      resourceType: 'ReportingPeriod',
      resourceId: rp.id,
      summary: `Sent submission reminder for reporting period ${rp.name} (deadline ${deadline}).`,
    });
    return { id: rp.id, name: rp.name, submissionDeadline: deadline, remindersSent: 3 };
  }

  private static readonly PUBLIC_SETTING_KEYS = new Set([
    'universityName',
    'shortName',
    'motto',
    'universityCode',
    'address',
    'website',
    'contactEmail',
    'contactPhone',
    'logoUrl',
    'accentColor',
    'footerText',
    'currentAcademicYear',
    'currentQuarter',
    'primaryColor',
    'emailNotificationsEnabled',
    'autoLockAfterDeadline',
    'sessionTimeoutMinutes',
    'requireEvidenceOnSubmit',
    'passwordMinLength',
    'maxFailedLoginAttempts',
    'requireMfaForAdmins',
    'auditRetentionDays',
    'deadlineReminderDays',
    'digestFrequency',
    'allowAnonymousSuggestions',
  ]);

  // Internal rows such as per-user notification preferences or integration secrets must never leak.
  private static readonly SENSITIVE_SETTING_PATTERN = /(secret|password|token|private_key|db_|notif_prefs_)/i;
  private static readonly SAFE_SENSITIVE_KEYS = new Set(['passwordMinLength']);
  private static readonly NUMERIC_SETTING_BOUNDS: Record<string, [number, number]> = {
    sessionTimeoutMinutes: [5, 480],
    passwordMinLength: [8, 64],
    maxFailedLoginAttempts: [3, 20],
    auditRetentionDays: [90, 3650],
    deadlineReminderDays: [1, 30],
  };

  private static isExposedSettingKey(key: string): boolean {
    return (
      UsersOrgService.PUBLIC_SETTING_KEYS.has(key) &&
      (!UsersOrgService.SENSITIVE_SETTING_PATTERN.test(key) ||
        UsersOrgService.SAFE_SENSITIVE_KEYS.has(key))
    );
  }

  async getSettings() {
    const rows = await this.settingRepo.find();
    return rows.reduce<Record<string, string>>((acc, r) => {
      if (UsersOrgService.isExposedSettingKey(r.settingKey)) {
        acc[r.settingKey] = r.settingValue;
      }
      return acc;
    }, {});
  }

  async updateSettings(payload: Record<string, string | boolean | number>, actor: AuthenticatedUser) {
    const normalized: Record<string, string> = {};
    for (const [k, rawValue] of Object.entries(payload || {})) {
      if (!UsersOrgService.PUBLIC_SETTING_KEYS.has(k)) {
        throw new BadRequestException(`Setting key ${k} is not a recognized configurable setting.`);
      }
      if (
        UsersOrgService.SENSITIVE_SETTING_PATTERN.test(k) &&
        !UsersOrgService.SAFE_SENSITIVE_KEYS.has(k)
      ) {
        throw new BadRequestException(`Setting key ${k} cannot be modified through general settings.`);
      }
      if (rawValue === undefined || rawValue === null || typeof rawValue === 'object') {
        throw new BadRequestException(`Setting ${k} must be a string, number, or boolean value.`);
      }
      let value = String(rawValue).trim();
      const bounds = UsersOrgService.NUMERIC_SETTING_BOUNDS[k];
      if (bounds) {
        const numeric = Number(value);
        if (!Number.isInteger(numeric) || numeric < bounds[0] || numeric > bounds[1]) {
          throw new BadRequestException(
            `Setting ${k} must be an integer between ${bounds[0]} and ${bounds[1]}.`
          );
        }
        value = String(numeric);
      }
      if (['universityName', 'shortName', 'motto', 'currentAcademicYear'].includes(k) && !value) {
        throw new BadRequestException(`Setting ${k} cannot be empty.`);
      }
      if (k === 'currentQuarter' && !/^Q[1-4]$/.test(value)) {
        throw new BadRequestException('Setting currentQuarter must be one of Q1, Q2, Q3, or Q4.');
      }
      if (k === 'digestFrequency' && !['immediate', 'daily', 'weekly'].includes(value)) {
        throw new BadRequestException('Setting digestFrequency must be immediate, daily, or weekly.');
      }
      if ((k === 'primaryColor' || k === 'accentColor') && !/^#[0-9A-Fa-f]{6}$/.test(value)) {
        throw new BadRequestException(`Setting ${k} must be a valid hex color (#RRGGBB).`);
      }
      if (value.length > 1000) {
        throw new BadRequestException(`Setting ${k} value is too long.`);
      }
      normalized[k] = value;
    }

    const updatedKeys: string[] = [];
    for (const [k, v] of Object.entries(normalized)) {
      let row = await this.settingRepo.findOne({ where: { settingKey: k } });
      if (!row) {
        row = this.settingRepo.create({ id: uuid(), settingKey: k, settingValue: v });
      } else {
        row.settingValue = v;
      }
      await this.settingRepo.save(row);
      updatedKeys.push(k);
    }
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'SYSTEM_SETTINGS_UPDATED',
      resourceType: 'SystemSetting',
      summary: `Updated institutional configuration keys: ${updatedKeys.join(', ') || 'none'}.`,
    });
    return this.getSettings();
  }
}

@ApiTags('Users, RBAC & Organization')
@ApiBearerAuth()
@Controller()
export class UsersOrgController {
  constructor(private readonly service: UsersOrgService) {}

  @Get('users')
  @RequirePermissions({ resource: 'users', action: 'view' })
  listUsers(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listUsers(user);
  }

  @Post('users')
  @RequirePermissions({ resource: 'users', action: 'create' })
  createUser(@Body() dto: CreateUserDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createUser(dto, user);
  }

  @Patch('users/:id')
  @RequirePermissions({ resource: 'users', action: 'update' })
  updateUser(@Param('id') id: string, @Body() dto: UpdateUserDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateUser(id, dto, user);
  }

  @Patch('users/:id/role')
  @RequirePermissions({ resource: 'users', action: 'update' })
  assignRolePatch(
    @Param('id') id: string,
    @Body() dto: AssignUserRoleDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.assignUserRole(id, dto.role, user);
  }

  @Post('users/:id/roles')
  @RequirePermissions({ resource: 'users', action: 'update' })
  assignRolePost(
    @Param('id') id: string,
    @Body() dto: AssignUserRoleDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.assignUserRole(id, dto.role, user);
  }

  @Post('users/:id/reset-password')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  resetPassword(
    @Param('id') id: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.resetUserPassword(id, dto.newPassword, user);
  }

  @Patch('users/:id/status')
  @RequirePermissions({ resource: 'users', action: 'update' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateUserStatus(id, dto.status, user);
  }

  @Post('users/:id/approve')
  @RequirePermissions({ resource: 'users', action: 'approve' })
  approveUser(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.approveUser(id, user);
  }

  @Post('users/:id/reject')
  @RequirePermissions({ resource: 'users', action: 'approve' })
  rejectUser(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.rejectUser(id, user);
  }

  @Get('roles')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR, CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)
  listRoles() {
    return this.service.listRoles();
  }

  @Get('roles/permissions-map')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  listRolePermissionsMap() {
    return this.service.listRolePermissionsMap();
  }

  @Get('roles/history')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  listRoleHistory() {
    return this.service.listRoleHistory();
  }

  @Get('permissions')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  listPermissions() {
    return this.service.listPermissions();
  }

  @Patch('roles/:role/permissions')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  togglePerm(
    @Param('role') role: CoreActorRole,
    @Body() body: { resource: string; action: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.toggleRolePermission(role, body.resource, body.action, user);
  }

  @Get('organization/units')
  listOrgUnits(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listOrgUnits(user);
  }

  @Post('organization/units')
  @RequirePermissions({ resource: 'org_units', action: 'create' })
  createOrgUnit(@Body() dto: CreateOrgUnitDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createOrgUnit(dto, user);
  }

  @Patch('organization/units/:id')
  @RequirePermissions({ resource: 'org_units', action: 'update' })
  updateOrgUnit(
    @Param('id') id: string,
    @Body() dto: UpdateOrgUnitDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateOrgUnit(id, dto, user);
  }

  @Get('academic-years')
  listAcademicYears() {
    return this.service.listAcademicYears();
  }

  @Post('academic-years')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'create' })
  createAcademicYear(@Body() dto: CreateAcademicYearDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createAcademicYear(dto, user);
  }

  @Patch('academic-years/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  updateAcademicYear(
    @Param('id') id: string,
    @Body() dto: UpdateAcademicYearDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateAcademicYear(id, dto, user);
  }

  @Delete('academic-years/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  deleteAcademicYear(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.deleteAcademicYear(id, user);
  }

  @Get('strategic-periods')
  listStrategicPeriods() {
    return this.service.listStrategicPeriods();
  }

  @Post('strategic-periods')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'create' })
  createStrategicPeriod(@Body() dto: CreateStrategicPeriodDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createStrategicPeriod(dto, user);
  }

  @Patch('strategic-periods/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  updateStrategicPeriod(
    @Param('id') id: string,
    @Body() dto: UpdateStrategicPeriodDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateStrategicPeriod(id, dto, user);
  }

  @Delete('strategic-periods/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  deleteStrategicPeriod(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.deleteStrategicPeriod(id, user);
  }

  @Get('reporting-cycles')
  listPeriods() {
    return this.service.listReportingPeriods();
  }

  @Post('reporting-cycles')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'create' })
  createPeriod(@Body() dto: CreateReportingPeriodDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createReportingPeriod(dto, user);
  }

  @Patch('reporting-cycles/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  updatePeriod(
    @Param('id') id: string,
    @Body() dto: UpdateReportingPeriodDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateReportingPeriod(id, dto, user);
  }

  @Delete('reporting-cycles/:id')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  deletePeriod(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.deleteReportingPeriod(id, user);
  }

  @Post('reporting-cycles/:id/remind')
  @RequirePermissions({ resource: 'reporting_cycles', action: 'update' })
  remindPeriod(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.remindReportingPeriod(id, user);
  }

  @Get('settings')
  getSettings() {
    return this.service.getSettings();
  }

  @Patch('settings')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  updateSettings(
    @Body() body: Record<string, string | boolean | number>,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateSettings(body, user);
  }
}
