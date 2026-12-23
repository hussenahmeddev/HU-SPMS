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
import { IsArray, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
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
  @IsInt() @Min(1990) @Max(2200) startYear: number;
  @IsInt() @Min(1990) @Max(2200) endYear: number;
  @IsString() summary: string;
  @IsOptional() @IsString() vision?: string;
  @IsOptional() @IsString() mission?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) goals?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) priorities?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) outcomes?: string[];
}

export class UpdateStrategicPlanDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() periodLabel?: string;
  @IsOptional() @IsInt() @Min(1990) @Max(2200) startYear?: number;
  @IsOptional() @IsInt() @Min(1990) @Max(2200) endYear?: number;
  @IsOptional() @IsString() summary?: string;
  @IsOptional() @IsString() vision?: string;
  @IsOptional() @IsString() mission?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) goals?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) priorities?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) outcomes?: string[];
  @IsOptional() @IsString() changeSummary?: string;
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
  @IsNumber() @Min(0) @Max(100) targetPercent: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) baselinePercent?: number;
  @IsOptional() @IsString() deadline?: string;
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
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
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

  private planSnapshot(plan: StrategicPlanEntity): Record<string, unknown> {
    return {
      title: plan.title,
      periodLabel: plan.periodLabel,
      summary: plan.summary,
      vision: plan.vision || '',
      mission: plan.mission || '',
      goals: plan.goals || [],
      status: plan.status,
      version: plan.versionLabel,
    };
  }

  private bumpVersion(label: string): string {
    const match = /^v(\d+)\.(\d+)/i.exec(label || '');
    if (!match) return 'v1.1';
    return `v${match[1]}.${Number(match[2]) + 1}`;
  }

  async createPlan(dto: CreateStrategicPlanDto, actor: AuthenticatedUser) {
    if (!dto.code?.trim() || !dto.title?.trim() || !dto.summary?.trim()) {
      throw new BadRequestException('Plan code, title and summary are required.');
    }
    if (dto.endYear <= dto.startYear) {
      throw new BadRequestException('End year must be greater than start year.');
    }
    return this.dataSource.transaction(async (em) => {
      const plan = em.create(StrategicPlanEntity, {
        id: uuid(),
        code: dto.code.trim(),
        title: dto.title.trim(),
        periodLabel: dto.periodLabel || `${dto.startYear}–${dto.endYear}`,
        startYear: dto.startYear,
        endYear: dto.endYear,
        summary: dto.summary.trim(),
        vision: dto.vision?.trim() || null,
        mission: dto.mission?.trim() || null,
        goals: dto.goals?.map((g) => g.trim()).filter(Boolean) || null,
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
          snapshotJson: this.planSnapshot(plan),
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

  async updatePlan(id: string, dto: UpdateStrategicPlanDto, actor: AuthenticatedUser) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Strategic plan not found');
    if (![StrategicPlanStatus.DRAFT, StrategicPlanStatus.RETURNED].includes(plan.status)) {
      throw new BadRequestException(
        'Only draft or returned strategic plans can be edited. Approved and published plans are locked for version integrity.'
      );
    }
    if (dto.title !== undefined) {
      if (!dto.title.trim()) throw new BadRequestException('Plan title cannot be empty.');
      plan.title = dto.title.trim();
    }
    if (dto.periodLabel !== undefined) plan.periodLabel = dto.periodLabel.trim();
    if (dto.summary !== undefined) {
      if (!dto.summary.trim()) throw new BadRequestException('Plan summary cannot be empty.');
      plan.summary = dto.summary.trim();
    }
    if (dto.startYear !== undefined) plan.startYear = dto.startYear;
    if (dto.endYear !== undefined) plan.endYear = dto.endYear;
    if (plan.endYear <= plan.startYear) {
      throw new BadRequestException('End year must be greater than start year.');
    }
    if (dto.vision !== undefined) plan.vision = dto.vision.trim() || null;
    if (dto.mission !== undefined) plan.mission = dto.mission.trim() || null;
    if (dto.goals !== undefined) plan.goals = dto.goals.map((g) => g.trim()).filter(Boolean);
    plan.versionLabel = this.bumpVersion(plan.versionLabel);
    return this.dataSource.transaction(async (em) => {
      const saved = await em.save(plan);
      await em.save(
        em.create(StrategicPlanVersionEntity, {
          id: uuid(),
          strategicPlanId: saved.id,
          versionLabel: saved.versionLabel,
          status: saved.status,
          changedById: actor.userId,
          remarks: dto.changeSummary?.trim() || 'Plan details updated',
          snapshotJson: this.planSnapshot(saved),
        })
      );
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'STRATEGIC_PLAN_UPDATED',
        resourceType: 'StrategicPlan',
        resourceId: saved.id,
        summary: `Updated strategic plan ${saved.code} to ${saved.versionLabel}.`,
      });
      return saved;
    });
  }

  async listPlanVersions(id: string) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Strategic plan not found');
    return this.versionRepo.find({
      where: { strategicPlanId: id },
      order: { createdAt: 'DESC' },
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
    const note = remarks?.trim();
    if (nextStatus === StrategicPlanStatus.RETURNED && (!note || note.length < 5)) {
      throw new BadRequestException('A review comment of at least 5 characters is required to return a plan.');
    }

    plan.status = nextStatus;
    if (nextStatus === StrategicPlanStatus.APPROVED) plan.approvedById = actor.userId;
    if (nextStatus === StrategicPlanStatus.PUBLISHED) plan.publishedAt = new Date();
    if (nextStatus === StrategicPlanStatus.RETURNED) plan.reviewComment = note || null;
    if (nextStatus === StrategicPlanStatus.UNDER_REVIEW) plan.reviewComment = null;
    await this.planRepo.save(plan);

    await this.versionRepo.save(
      this.versionRepo.create({
        id: uuid(),
        strategicPlanId: plan.id,
        versionLabel: plan.versionLabel,
        status: nextStatus,
        changedById: actor.userId,
        remarks: note || `Transitioned to ${nextStatus}`,
        snapshotJson: this.planSnapshot(plan),
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `STRATEGIC_PLAN_${nextStatus}`,
      resourceType: 'StrategicPlan',
      resourceId: plan.id,
      summary: `Strategic plan ${plan.code} transitioned to ${nextStatus}${note ? `: ${note}` : '.'}`,
    });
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
    if (!dto.code?.trim() || !dto.title?.trim()) {
      throw new BadRequestException('Objective code and title are required.');
    }
    if (dto.deadline && Number.isNaN(new Date(dto.deadline).getTime())) {
      throw new BadRequestException('Objective deadline must be a valid date (YYYY-MM-DD).');
    }
    const saved = await this.objRepo.save(
      this.objRepo.create({
        id: uuid(),
        ...dto,
        baselinePercent: dto.baselinePercent ?? null,
        deadline: dto.deadline || null,
      })
    );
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
        progressPercent: dto.progressPercent ?? (dto.status === 'COMPLETED' ? 100 : 0),
        evidenceJson: dto.evidenceIds?.length ? dto.evidenceIds : null,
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

  async updateActivityStatus(
    id: string,
    status: string,
    actualValue?: string,
    actor?: AuthenticatedUser,
    extras?: { progressPercent?: number; evidenceIds?: string[]; verified?: boolean }
  ) {
    const act = await this.actRepo.findOne({ where: { id } });
    if (!act) throw new NotFoundException('Activity not found');
    const normalizedStatus = String(status || '').toUpperCase();
    if (!['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE'].includes(normalizedStatus)) {
      throw new BadRequestException('Invalid activity status.');
    }
    act.status = normalizedStatus;
    if (actualValue !== undefined) act.actualValue = actualValue;
    if (extras?.progressPercent !== undefined) {
      act.progressPercent = extras.progressPercent;
    } else if (normalizedStatus === 'COMPLETED') {
      act.progressPercent = 100;
    }
    if (extras?.evidenceIds !== undefined) {
      act.evidenceJson = extras.evidenceIds.length ? extras.evidenceIds : null;
    }
    if (extras?.verified && actor) {
      act.verifiedById = actor.userId;
      act.verifiedAt = new Date();
    }
    const saved = await this.actRepo.save(act);
    if (actor) {
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: extras?.verified ? 'ACTIVITY_VERIFIED' : 'ACTIVITY_UPDATED',
        resourceType: 'PlanActivity',
        resourceId: saved.id,
        summary: `${extras?.verified ? 'Verified' : 'Updated'} activity ${saved.title} (${normalizedStatus}).`,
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

  @Get('strategic-plans/:id/versions')
  listPlanVersions(@Param('id') id: string) {
    return this.service.listPlanVersions(id);
  }

  @Patch('strategic-plans/:id')
  @RequirePermissions({ resource: 'strategic_plans', action: 'update' })
  updatePlan(
    @Param('id') id: string,
    @Body() dto: UpdateStrategicPlanDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updatePlan(id, dto, user);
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
  returnPlan(@Param('id') id: string, @Body() body: { remarks?: string; comment?: string }, @CurrentUser() user: AuthenticatedUser) {
    return this.service.transitionPlanStatus(id, StrategicPlanStatus.RETURNED, user, body.remarks ?? body.comment);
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
    @Body()
    body: {
      status: string;
      actualValue?: string;
      progressPercent?: number;
      evidenceIds?: string[];
      verified?: boolean;
    },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateActivityStatus(id, body.status, body.actualValue, user, {
      progressPercent: body.progressPercent,
      evidenceIds: body.evidenceIds,
      verified: body.verified,
    });
  }
}
