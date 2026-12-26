import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  JwtAuthGuard,
  OrgScopeGuard,
  PermissionsGuard,
  RolesGuard,
} from './common/guards/auth.guards';
import { Public } from './common/decorators/auth.decorators';
import { AuditTrailService } from './common/utilities/audit-trail.service';
import { appConfig, authConfig, storageConfig } from './config/app.config';
import { databaseConfig } from './config/database.config';
import { ALL_ENTITIES } from './database/data-source';
import { AuditController, AuditService } from './modules/audit/audit.module';
import { AuthController, AuthService } from './modules/auth/auth.module';
import { JwtStrategy } from './modules/auth/jwt.strategy';
import { DashboardsController, DashboardsService } from './modules/dashboards/dashboards.module';
import { DonorController, DonorService } from './modules/donor/donor.module';
import { KpiReportingController, KpiReportingService } from './modules/kpi-reporting/kpi-reporting.module';
import { OperationsController, OperationsService } from './modules/operations/operations.module';
import { PlanningController, PlanningService } from './modules/planning/planning.module';
import { StudentController, StudentService } from './modules/student/student.module';
import { UsersOrgController, UsersOrgService } from './modules/users-org/users-org.module';

@Controller()
export class HealthController {
  @Public()
  @Get('health')
  health() {
    return {
      ok: true,
      service: 'hu-spms-backend',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, authConfig, storageConfig, databaseConfig],
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...config.get<Record<string, unknown>>('database'),
        entities: ALL_ENTITIES,
        retryAttempts: process.env.VERCEL ? 1 : 3,
        retryDelay: process.env.VERCEL ? 500 : 2000,
      }),
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('auth.accessSecret'),
        signOptions: { expiresIn: config.get<string>('auth.accessExpiresIn') || '15m' },
      }),
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    UsersOrgController,
    PlanningController,
    KpiReportingController,
    OperationsController,
    DonorController,
    AuditController,
    StudentController,
    DashboardsController,
  ],
  providers: [
    AuditTrailService,
    JwtStrategy,
    AuthService,
    UsersOrgService,
    PlanningService,
    KpiReportingService,
    OperationsService,
    DonorService,
    AuditService,
    StudentService,
    DashboardsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: OrgScopeGuard },
  ],
})
export class AppModule {}
