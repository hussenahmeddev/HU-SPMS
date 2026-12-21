import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Request } from 'express';
import * as crypto from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import { AuthenticatedUser, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { AccountStatus } from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import {
  LoginHistoryEntity,
  PasswordResetTokenEntity,
  RefreshTokenEntity,
  RolePermissionEntity,
  UserEntity,
  UserRoleEntity,
} from '../../database/entities/identity.entities';
import { OrgUnitEntity } from '../../database/entities/organization.entities';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(4)
  password: string;
}

export class RefreshTokenDto {
  @IsString()
  refreshToken: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(6)
  newPassword: string;
}

export class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @IsString()
  @MaxLength(120)
  title: string;

  @IsString()
  @MaxLength(40)
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(700000)
  profileImage?: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(4)
  currentPassword: string;

  @IsString()
  @MinLength(6)
  newPassword: string;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(UserRoleEntity) private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(RolePermissionEntity) private readonly rolePermRepo: Repository<RolePermissionEntity>,
    @InjectRepository(RefreshTokenEntity) private readonly refreshRepo: Repository<RefreshTokenEntity>,
    @InjectRepository(LoginHistoryEntity) private readonly loginHistoryRepo: Repository<LoginHistoryEntity>,
    @InjectRepository(PasswordResetTokenEntity) private readonly resetRepo: Repository<PasswordResetTokenEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgUnitRepo: Repository<OrgUnitEntity>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditTrail: AuditTrailService
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private async buildUserProfile(user: UserEntity) {
    const userRoles = await this.userRoleRepo.find({
      where: { userId: user.id },
      relations: ['role'],
    });
    const roles = userRoles.map((ur) => ur.role.name);
    const roleIds = userRoles.map((ur) => ur.roleId);
    const permissionsMatrix: Record<string, string[]> = {};

    if (roleIds.length > 0) {
      const rolePerms = await this.rolePermRepo
        .createQueryBuilder('rp')
        .leftJoinAndSelect('rp.permission', 'perm')
        .where('rp.roleId IN (:...roleIds)', { roleIds })
        .getMany();
      rolePerms.forEach((rp) => {
        if (!permissionsMatrix[rp.permission.resource]) {
          permissionsMatrix[rp.permission.resource] = [];
        }
        if (!permissionsMatrix[rp.permission.resource].includes(rp.permission.action)) {
          permissionsMatrix[rp.permission.resource].push(rp.permission.action);
        }
      });
    }

    const orgUnit = user.orgUnitId
      ? await this.orgUnitRepo.findOne({ where: { id: user.orgUnitId } })
      : null;

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      employeeOrStudentId: user.employeeOrStudentId || '',
      profileImage: user.profileImage || '',
      role: roles[0] || 'STUDENT',
      roles,
      status: user.status.toLowerCase(),
      orgUnitId: user.orgUnitId,
      orgUnitName: orgUnit?.name || 'Haramaya University',
      title: user.title || '',
      phone: user.phone || '',
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      permissions: permissionsMatrix,
    };
  }

  private async issueTokens(user: UserEntity) {
    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email },
      {
        secret: this.configService.get<string>('auth.accessSecret'),
        expiresIn: this.configService.get<string>('auth.accessExpiresIn') || '15m',
      }
    );

    const rawRefresh = uuid() + '.' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const tokenEntity = this.refreshRepo.create({
      id: uuid(),
      userId: user.id,
      tokenHash: this.hashToken(rawRefresh),
      expiresAt,
      revokedAt: null,
      replacedByTokenId: null,
    });
    await this.refreshRepo.save(tokenEntity);

    return { accessToken, refreshToken: rawRefresh, tokenId: tokenEntity.id };
  }

  async login(dto: LoginDto, ip: string, userAgent: string) {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('LOWER(u.email) = LOWER(:email)', { email: dto.email.trim() })
      .getOne();

    if (!user) {
      await this.loginHistoryRepo.save(
        this.loginHistoryRepo.create({
          id: uuid(),
          userId: null,
          email: dto.email,
          success: false,
          ipAddress: ip,
          userAgent,
          failureReason: 'Unknown email',
        })
      );
      throw new UnauthorizedException('Invalid credentials.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      await this.loginHistoryRepo.save(
        this.loginHistoryRepo.create({
          id: uuid(),
          userId: user.id,
          email: user.email,
          success: false,
          ipAddress: ip,
          userAgent,
          failureReason: 'Invalid password',
        })
      );
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException(`Account is ${user.status.toLowerCase()}.`);
    }

    user.lastLoginAt = new Date();
    await this.userRepo.save(user);

    await this.loginHistoryRepo.save(
      this.loginHistoryRepo.create({
        id: uuid(),
        userId: user.id,
        email: user.email,
        success: true,
        ipAddress: ip,
        userAgent,
      })
    );

    const tokens = await this.issueTokens(user);
    const profile = await this.buildUserProfile(user);

    await this.auditTrail.log({
      userId: user.id,
      actorName: user.fullName,
      action: 'USER_LOGIN',
      resourceType: 'AuthSession',
      resourceId: user.id,
      summary: `${user.fullName} signed in successfully.`,
      ipAddress: ip,
    });

    return {
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: profile,
      permissions: profile.permissions,
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const hash = this.hashToken(dto.refreshToken);
    const existing = await this.refreshRepo.findOne({ where: { tokenHash: hash } });

    if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired.');
    }

    const user = await this.userRepo.findOne({ where: { id: existing.userId } });
    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('User account is not active.');
    }

    const next = await this.issueTokens(user);
    existing.revokedAt = new Date();
    existing.replacedByTokenId = next.tokenId;
    await this.refreshRepo.save(existing);

    return {
      token: next.accessToken,
      refreshToken: next.refreshToken,
    };
  }

  async logout(userId: string) {
    await this.refreshRepo.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() }
    );
    return { loggedOut: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.userRepo.findOne({ where: { email: dto.email.trim() } });
    if (user) {
      const raw = crypto.randomBytes(24).toString('hex');
      await this.resetRepo.save(
        this.resetRepo.create({
          id: uuid(),
          userId: user.id,
          tokenHash: this.hashToken(raw),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        })
      );
    }
    return {
      message: `If an account exists for ${dto.email}, password recovery instructions have been issued.`,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const hash = this.hashToken(dto.token);
    const tokenRow = await this.resetRepo.findOne({ where: { tokenHash: hash } });
    if (!tokenRow || tokenRow.usedAt || tokenRow.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.userRepo.update({ id: tokenRow.userId }, { passwordHash });
    tokenRow.usedAt = new Date();
    await this.resetRepo.save(tokenRow);
    return { message: 'Password reset completed successfully.' };
  }

  async getMe(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const profile = await this.buildUserProfile(user);
    return { user: profile, permissions: profile.permissions };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const fullName = dto.fullName.trim();
    if (fullName.length < 2) {
      throw new BadRequestException('Full name must be at least 2 characters.');
    }
    if (dto.profileImage !== undefined) {
      const image = dto.profileImage.trim();
      if (image) {
        const isHttpUrl = /^https?:\/\/[^\s]+$/i.test(image) && image.length <= 2048;
        const isLocalPath = /^\/[^\s]+$/.test(image) && image.length <= 512;
        const isImageDataUrl =
          /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(image) &&
          image.length <= 700000;
        if (!isHttpUrl && !isLocalPath && !isImageDataUrl) {
          throw new BadRequestException(
            'Profile picture must be an http(s) image URL, a local /path, or an uploaded PNG/JPEG/WEBP/GIF image.'
          );
        }
      }
      user.profileImage = image || null;
    }
    user.fullName = fullName;
    user.title = dto.title.trim();
    user.phone = dto.phone.trim();
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: user.id,
      actorName: user.fullName,
      action: 'PROFILE_UPDATED',
      resourceType: 'User',
      resourceId: user.id,
      summary: `${user.fullName} updated personal profile settings.`,
    });
    return this.buildUserProfile(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOne();
    if (!user) throw new UnauthorizedException();

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Current password is incorrect.');
    }
    user.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.userRepo.save(user);
    await this.auditTrail.log({
      userId: user.id,
      actorName: user.fullName,
      action: 'PASSWORD_CHANGED',
      resourceType: 'AuthSession',
      resourceId: user.id,
      summary: `${user.fullName} changed account password.`,
    });
    return { message: 'Password updated successfully.' };
  }

  async getMyActivity(userId: string) {
    const logins = await this.loginHistoryRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 15,
    });
    return logins;
  }
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate user and issue JWT + refresh token' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, req.ip || '', req.headers['user-agent'] || '');
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active refresh tokens for current user' })
  logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.logout(user.userId);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile and RBAC permissions' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId);
  }

  @ApiBearerAuth()
  @Post('profile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update authenticated user personal profile' })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.userId, dto);
  }

  @ApiBearerAuth()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify current password and update password hash' })
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.userId, dto);
  }

  @ApiBearerAuth()
  @Get('activity')
  @ApiOperation({ summary: 'Get authenticated user recent login and security activity' })
  getMyActivity(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMyActivity(user.userId);
  }
}
