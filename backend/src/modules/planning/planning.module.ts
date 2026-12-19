import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import {
  AuthenticatedUser,
  CurrentUser,
  OrgScoped,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CoreActorRole,
  ReportingPeriodType,
  StrategicPlanStatus,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import {
  ActionPlanActivityEntity,
  ActionPlanEntity,
  StrategicObjectiveEntity,
  StrategicPillarEntity,
  StrategicPlanEntity,
  StrategicPlanVersionEntity,
} from '../../database/entities/planning.entities';

export class CreateStrategicPlanDto {
  @IsString() code: string;
  @IsString() title: string;
  @IsString() periodLabel: string;
  @IsInt() startYear: number;
  @IsInt() endYear: number;
  @IsString() summary: string;
}

export class CreatePillarDto {
  @IsString() strategicPlanId: string;
  @IsString() code: string;
  @IsString() title: string;
  @IsString() description: string;
  @IsNumber() weightPercent: number;
  @IsOptional() @IsString() leadUnitId?: string;
}

export class CreateObjectiveDto {
  @IsString() strategicPlanId: string;
  @IsString() pillarId: string;
  @IsString() code: string;
  @IsString() title: string;
  @IsString() description: string;
  @IsString() expectedOutcome: string;
  @IsString() assignedUnitId: string;
  @IsNumber() targetPercent: number;
}

export class CreateActionPlanDto {
  @IsString() objectiveId: string;
  @IsString() orgUnitId: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsEnum(ReportingPeriodType) periodType: ReportingPeriodType;
  @IsString() plannedStart: string;
  @IsString() plannedEnd: string;
  @IsOptional() @IsNumber() budgetAllocatedEtb?: number;
}

export class CreateActivityDto {
  @IsString() actionPlanId: string;
  @IsString() orgUnitId: string;
  @IsString() title: string;
  @IsString() milestone: string;
  @IsString() deliverable: string;
  @IsString() targetValue: string;
  @IsOptional() @IsString() actualValue?: string;
  @IsString() dueDate: string;
  @IsOptional() @IsString() status?: string;
}

@Injectable()
export class PlanningService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StrategicPlanEntity) private readonly planRepo: Repository<StrategicPlanEntity>,
    @InjectRepository(StrategicPlanVersionEntity) private readonly versionRepo: Repository<StrategicPlanVersionEntity>,
    @InjectRepository(StrategicPillarEntity) private readonly pillarRepo: Repository<StrategicPillarEntity>,
    @InjectRepository(StrategicObjectiveEntity) private readonly objRepo: Repository<StrategicObjectiveEntity>,
    @InjectRepository(ActionPlanEntity) private readonly apRepo: Repository<ActionPlanEntity>,
    @InjectRepository(ActionPlanActivityEntity) private readonly actRepo: Repository<ActionPlanActivityEntity>,
    private readonly auditTrail: AuditTrailService
  ) {}

  async listPlans(user: AuthenticatedUser) {
    if (user.roles.includes(CoreActorRole.STUDENT)) {
      return this.planRepo.find({
        where: { status: StrategicPlanStatus.PUBLISHED },
        order: { startYear: 'DESC' },
      });
    }
    return this.planRepo.find({ order: { createdAt: 'DESC' } });
  }

  async getPlanHierarchy(id: string) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Strategic plan not found');
    const pillars = await this.pillarRepo.find({ where: { strategicPlanId: id } });
    const objectives = await this.objRepo.find({ where: { strategicPlanId: id } });
    const actionPlans = await this.apRepo.find();
    return { plan, pillars, objectives, actionPlans };
  }

  async createPlan(dto: CreateStrategicPlanDto, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (em) => {
      const plan = em.create(StrategicPlanEntity, {
        id: uuid(),
        ...dto,
        status: StrategicPlanStatus.DRAFT,
        versionLabel: 'v1.0',
        ownerUnitId: actor.orgUnitId,
      });
      await em.save(plan);
      await em.save(
        em.create(StrategicPlanVersionEntity, {
          id: uuid(),
          strategicPlanId: plan.id,
          versionLabel: plan.versionLabel,
          status: plan.status,
          changedById: actor.userId,
          remarks: 'Initial draft created',
        })
      );
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'STRATEGIC_PLAN_CREATED',
        resourceType: 'StrategicPlan',
        resourceId: plan.id,
        summary: `Created strategic plan ${plan.code}: ${plan.title}.`,
      });
      return plan;
    });
  }

  async transitionPlanStatus(
    id: string,
    nextStatus: StrategicPlanStatus,
    actor: AuthenticatedUser,
    remarks?: string
  ) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Strategic plan not found');

    const allowed: Record<StrategicPlanStatus, StrategicPlanStatus[]> = {
      [StrategicPlanStatus.DRAFT]: [StrategicPlanStatus.UNDER_REVIEW],
      [StrategicPlanStatus.UNDER_REVIEW]: [StrategicPlanStatus.APPROVED, StrategicPlanStatus.RETURNED],
      [StrategicPlanStatus.RETURNED]: [StrategicPlanStatus.UNDER_REVIEW],
      [StrategicPlanStatus.APPROVED]: [StrategicPlanStatus.PUBLISHED, StrategicPlanStatus.ARCHIVED],
      [StrategicPlanStatus.PUBLISHED]: [StrategicPlanStatus.ARCHIVED],
      [StrategicPlanStatus.ARCHIVED]: [],
    };

    if (!allowed[plan.status]?.includes(nextStatus)) {
      throw new BadRequestException(`Invalid plan transition from ${plan.status} to ${nextStatus}`);
    }

    plan.status = nextStatus;
    if (nextStatus === StrategicPlanStatus.APPROVED) plan.approvedById = actor.userId;
    if (nextStatus === StrategicPlanStatus.PUBLISHED) plan.publishedAt = new Date();
    await this.planRepo.save(plan);

    await this.versionRepo.save(
      this.versionRepo.create({
        id: uuid(),
        strategicPlanId: plan.id,
        versionLabel: plan.versionLabel,
        status: nextStatus,
        changedById: actor.userId,
        remarks: remarks || `Transitioned to ${nextStatus}`,
      })
    );
    return plan;
  }

  listPillars() {
    return this.pillarRepo.find();
  }

  async createPillar(dto: CreatePillarDto, actor: AuthenticatedUser) {
    const saved = await this.pillarRepo.save(this.pillarRepo.create({ id: uuid(), ...dto }));
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PILLAR_CREATED',
      resourceType: 'StrategicPillar',
      resourceId: saved.id,
      summary: `Created strategic pillar ${saved.code}: ${saved.title}.`,
    });
    return saved;
  }

  listObjectives() {
    return this.objRepo.find();
  }

  async createObjective(dto: CreateObjectiveDto, actor: AuthenticatedUser) {
    const saved = await this.objRepo.save(this.objRepo.create({ id: uuid(), ...dto }));
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'OBJECTIVE_CREATED',
      resourceType: 'StrategicObjective',
      resourceId: saved.id,
      summary: `Created objective ${saved.code}: ${saved.title}.`,
    });
    return saved;
  }

  listActionPlans() {
    return this.apRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createActionPlan(dto: CreateActionPlanDto, actor: AuthenticatedUser) {
    const saved = await this.apRepo.save(this.apRepo.create({ id: uuid(), ...dto }));
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACTION_PLAN_CREATED',
      resourceType: 'ActionPlan',
      resourceId: saved.id,
      summary: `Created action plan ${saved.title}.`,
    });
    return saved;
  }

  listActivities() {
    return this.actRepo.find();
  }

  async createActivity(dto: CreateActivityDto, actor: AuthenticatedUser) {
    const saved = await this.actRepo.save(
      this.actRepo.create({
        id: uuid(),
        ...dto,
        actualValue: dto.actualValue || '0',
        status: dto.status || 'IN_PROGRESS',
        responsibleUserId: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACTIVITY_CREATED',
      resourceType: 'PlanActivity',
      resourceId: saved.id,
      summary: `Added activity ${saved.title}.`,
    });
    return saved;
  }

  async updateActivityStatus(id: string, status: string, actualValue?: string, actor?: AuthenticatedUser) {
    const act = await this.actRepo.findOne({ where: { id } });
    if (!act) throw new NotFoundException('Activity not found');
    act.status = status;
    if (actualValue !== undefined) act.actualValue = actualValue;
    const saved = await this.actRepo.save(act);
    if (actor) {
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'ACTIVITY_UPDATED',
        resourceType: 'PlanActivity',
        resourceId: saved.id,
        summary: `Updated activity ${saved.title} status to ${status}.`,
      });
    }
    return saved;
  }
}

@ApiTags('Strategic Planning & Action Plans')
@ApiBearerAuth()
@Controller()
export class PlanningController {
  constructor(private readonly service: PlanningService) {}

  @Get('strategic-plans')
  listPlans(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listPlans(user);
  }

  @Get('strategic-plans/:id')
  getPlan(@Param('id') id: string) {
    return this.service.getPlanHierarchy(id);
  }

  @Post('strategic-plans')
  @RequirePermissions({ resource: 'strategic_plans', action: 'create' })
  createPlan(@Body() dto: CreateStrategicPlanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createPlan(dto, user);
  }

  @Post('strategic-plans/:id/submit')
  @RequirePermissions({ resource: 'strategic_plans', action: 'submit' })
  submitPlan(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.transitionPlanStatus(id, StrategicPlanStatus.UNDER_REVIEW, user);
  }

  @Post('strategic-plans/:id/approve')
  @RequirePermissions({ resource: 'strategic_plans', action: 'approve' })
  approvePlan(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.transitionPlanStatus(id, StrategicPlanStatus.APPROVED, user);
  }

  @Post('strategic-plans/:id/return')
  @RequirePermissions({ resource: 'strategic_plans', action: 'approve' })
  returnPlan(@Param('id') id: string, @Body() body: { remarks?: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.service.transitionPlanStatus(id, StrategicPlanStatus.RETURNED, user, body.remarks);
  }

  @Post('strategic-plans/:id/publish')
  @RequirePermissions({ resource: 'strategic_plans', action: 'approve' })
  publishPlan(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.transitionPlanStatus(id, StrategicPlanStatus.PUBLISHED, user);
  }

  @Patch('strategic-plans/:id/status')
  @RequirePermissions({ resource: 'strategic_plans', action: 'update' })
  transitionPlan(
    @Param('id') id: string,
    @Body() body: { status: StrategicPlanStatus; remarks?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.transitionPlanStatus(id, body.status, user, body.remarks);
  }

  @Get('strategic-pillars')
  listPillars() {
    return this.service.listPillars();
  }

  @Post('strategic-pillars')
  @RequirePermissions({ resource: 'pillars', action: 'create' })
  createPillar(@Body() dto: CreatePillarDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createPillar(dto, user);
  }

  @Get('strategic-objectives')
  listObjectives() {
    return this.service.listObjectives();
  }

  @Post('strategic-objectives')
  @RequirePermissions({ resource: 'objectives', action: 'create' })
  createObjective(@Body() dto: CreateObjectiveDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createObjective(dto, user);
  }

  @Get('action-plans')
  @OrgScoped()
  listActionPlans() {
    return this.service.listActionPlans();
  }

  @Post('action-plans')
  @OrgScoped()
  @RequirePermissions({ resource: 'action_plans', action: 'create' })
  createActionPlan(@Body() dto: CreateActionPlanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createActionPlan(dto, user);
  }

  @Get('activities')
  listActivities() {
    return this.service.listActivities();
  }

  @Post('activities')
  @RequirePermissions({ resource: 'action_plans', action: 'create' })
  createActivity(@Body() dto: CreateActivityDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createActivity(dto, user);
  }

  @Patch('activities/:id')
  @RequirePermissions({ resource: 'action_plans', action: 'update' })
  updateActivity(
    @Param('id') id: string,
    @Body() body: { status: string; actualValue?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateActivityStatus(id, body.status, body.actualValue, user);
  }
}
