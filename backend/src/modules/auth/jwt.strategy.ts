import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { AccountStatus } from '../../common/enums/domain.enums';
import {
  RolePermissionEntity,
  UserEntity,
  UserRoleEntity,
} from '../../database/entities/identity.entities';
import { OrgUnitEntity } from '../../database/entities/organization.entities';

export interface JwtPayload {
  sub: string;
  email: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(UserRoleEntity)
    private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RolePermissionEntity)
    private readonly rolePermRepo: Repository<RolePermissionEntity>,
    @InjectRepository(OrgUnitEntity)
    private readonly orgUnitRepo: Repository<OrgUnitEntity>
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('auth.accessSecret') || 'dev_access_secret_replace_me',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.userRepo.findOne({ where: { id: payload.sub } });
    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Account is inactive or unauthorized.');
    }

    const userRoles = await this.userRoleRepo.find({
      where: { userId: user.id },
      relations: ['role'],
    });
    const activeRoles = userRoles.filter((ur) => ur.role?.isActive).map((ur) => ur.role.name);
    const roleIds = userRoles.map((ur) => ur.roleId);

    let permissionStrings: string[] = [];
    if (roleIds.length > 0) {
      const rolePerms = await this.rolePermRepo
        .createQueryBuilder('rp')
        .leftJoinAndSelect('rp.permission', 'perm')
        .where('rp.roleId IN (:...roleIds)', { roleIds })
        .getMany();
      permissionStrings = Array.from(
        new Set(rolePerms.map((rp) => `${rp.permission.resource}:${rp.permission.action}`))
      );
    }

    let subordinateOrgUnitIds: string[] = [];
    if (user.orgUnitId) {
      const children = await this.orgUnitRepo.find({ where: { parentId: user.orgUnitId } });
      subordinateOrgUnitIds = children.map((c) => c.id);
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: activeRoles,
      permissions: permissionStrings,
      orgUnitId: user.orgUnitId,
      subordinateOrgUnitIds,
    };
  }
}
