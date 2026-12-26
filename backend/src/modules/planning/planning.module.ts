import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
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
import {
  AuditLogEntity,
  DocumentEntity,
  NotificationEntity,
} from '../../database/entities/donor-audit-engagement.entities';
import { UserEntity } from '../../database/entities/identity.entities';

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
  @IsOptional() @IsString() startDate?: string;
  @IsString() dueDate: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() responsibleUserId?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsString() challenges?: string;
  @IsOptional() @IsString() correctiveActions?: string;
  @IsOptional() @IsString() completionNotes?: string;
}

export class UpdateActivityDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() milestone?: string;
  @IsOptional() @IsString() deliverable?: string;
  @IsOptional() @IsString() targetValue?: string;
  @IsOptional() @IsString() actualValue?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() dueDate?: string;
  @IsOptional() @IsString() responsibleUserId?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsString() challenges?: string;
  @IsOptional() @IsString() correctiveActions?: string;
  @IsOptional() @IsString() completionNotes?: string;
  @IsOptional() @IsBoolean() verified?: boolean;
}

export class UpdateObjectiveProgressDto {
  @IsNumber() @Min(0) @Max(100) progressPercent: number;
  @IsOptional() @IsString() comment?: string;
}

export class ActivityFeedbackDto {
  @IsString() type: string;
  @IsString() comment: string;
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
    private readonly auditTrail: AuditTrailService,
    @InjectRepository(NotificationEntity) private readonly notifRepo?: Repository<NotificationEntity>,
    @Optional()
    @InjectRepository(DocumentEntity)
    private readonly docRepo?: Repository<DocumentEntity>,
    @Optional()
    @InjectRepository(UserEntity)
    private readonly userRepo?: Repository<UserEntity>,
    @Optional()
    @InjectRepository(AuditLogEntity)
    private readonly auditLogRepo?: Repository<AuditLogEntity>
  ) {}

  /**
   * Returns the organizational units the actor is permitted to manage.
   * Global oversight roles receive null (unrestricted). College Deans and
   * Department Heads are restricted to their unit and subordinate units.
   */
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

  private assertUnitInScope(actor: AuthenticatedUser | undefined, orgUnitId: string, action: string) {
    const allowed = this.allowedUnitIds(actor);
    if (allowed && !allowed.has(orgUnitId)) {
      throw new ForbiddenException(`You are not authorised to ${action} for an unrelated organizational unit.`);
    }
  }

  private async notifyDeptHeads(title: string, message: string, type: string, linkPath: string) {
    if (!this.notifRepo) return;
    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole: CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
        title,
        message,
        type,
        linkPath,
        isRead: false,
      })
    );
  }

  private isStudentOnly(user?: AuthenticatedUser): boolean {
    return Boolean(user && user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1);
  }

  async listPlans(user: AuthenticatedUser) {
    if (this.isStudentOnly(user)) {
      const plans = await this.planRepo.find({
        where: [
          { status: StrategicPlanStatus.PUBLISHED },
          { status: StrategicPlanStatus.ARCHIVED },
        ],
        order: { startYear: 'DESC' },
      });
      return plans
        .filter((p) => p.status === StrategicPlanStatus.PUBLISHED || Boolean(p.publishedAt) || Boolean(p.approvedById))
        .map(({ reviewComment: _rc, ...safe }) => safe);
    }
    return this.planRepo.find({ order: { createdAt: 'DESC' } });
  }

  async getPlanHierarchy(id: string, user?: AuthenticatedUser) {
    const plan = await this.planRepo.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('Strategic plan not found');
    if (this.isStudentOnly(user)) {
      const isPublic =
        plan.status === StrategicPlanStatus.PUBLISHED ||
        (plan.status === StrategicPlanStatus.ARCHIVED && (Boolean(plan.publishedAt) || Boolean(plan.approvedById)));
      if (!isPublic) {
        throw new ForbiddenException('Only approved and published strategic plans are accessible to students.');
      }
      const [pillars, objectives] = await Promise.all([
        this.pillarRepo.find({ where: { strategicPlanId: id } }),
        this.objRepo.find({ where: { strategicPlanId: id, isPublicVisible: true } }),
      ]);
      const { reviewComment: _rc, ...safePlan } = plan;
      return {
        plan: safePlan,
        pillars,
        objectives: objectives.map(({ managementComment: _mc, progressUpdatedById: _pb, ...safeObj }) => safeObj),
        actionPlans: [],
      };
    }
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

  async listPlanVersions(id: string, user?: AuthenticatedUser) {
    if (this.isStudentOnly(user)) {
      throw new ForbiddenException('Internal plan version history is restricted to authorized planning staff.');
    }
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

  async listPillars(user?: AuthenticatedUser) {
    const pillars = await this.pillarRepo.find();
    if (this.isStudentOnly(user)) {
      const publicPlans = await this.listPlans(user!);
      const publicPlanIds = new Set(publicPlans.map((p) => p.id));
      return pillars.filter((p) => publicPlanIds.has(p.strategicPlanId));
    }
    return pillars;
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

  async listObjectives(actor?: AuthenticatedUser) {
    const objectives = await this.objRepo.find();
    if (this.isStudentOnly(actor)) {
      const publicPlans = await this.listPlans(actor!);
      const publicPlanIds = new Set(publicPlans.map((p) => p.id));
      return objectives
        .filter((o) => publicPlanIds.has(o.strategicPlanId) && o.isPublicVisible !== false)
        .map(({ managementComment: _mc, progressUpdatedById: _pb, ...safe }) => safe);
    }
    const allowed = this.allowedUnitIds(actor);
    return allowed ? objectives.filter((o) => allowed.has(o.assignedUnitId)) : objectives;
  }

  async updateObjectiveProgress(id: string, dto: UpdateObjectiveProgressDto, actor: AuthenticatedUser) {
    const objective = await this.objRepo.findOne({ where: { id } });
    if (!objective) throw new NotFoundException('Strategic objective not found');
    this.assertUnitInScope(actor, objective.assignedUnitId, 'update objective progress');

    const progress = Number(dto.progressPercent);
    if (Number.isNaN(progress) || progress < 0 || progress > 100) {
      throw new BadRequestException('Progress percentage must be between 0 and 100.');
    }
    const comment = (dto.comment || '').trim();
    if (comment && comment.length < 3) {
      throw new BadRequestException('Management comment must be at least 3 characters when provided.');
    }

    objective.achievementPercent = progress;
    objective.progressStatus =
      progress >= 100 ? 'completed' : progress >= 85 ? 'on_track' : progress >= 70 ? 'at_risk' : 'delayed';
    if (comment) objective.managementComment = comment;
    objective.progressUpdatedById = actor.userId;
    objective.progressUpdatedAt = new Date();
    const saved = await this.objRepo.save(objective);

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'OBJECTIVE_PROGRESS_UPDATED',
      resourceType: 'StrategicObjective',
      resourceId: saved.id,
      summary: `Recorded progress ${progress}% for objective ${saved.code}${comment ? ` — ${comment}` : ''}.`,
    });
    await this.notifyDeptHeads(
      'Objective Progress Updated',
      `${actor.fullName} recorded ${progress}% progress on ${saved.code}: ${saved.title}.`,
      'INFO',
      '/department/objectives'
    );
    return saved;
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

  async listActionPlans(actor?: AuthenticatedUser) {
    if (this.isStudentOnly(actor)) return [];
    const plans = await this.apRepo.find({ order: { createdAt: 'DESC' } });
    const allowed = this.allowedUnitIds(actor);
    return allowed ? plans.filter((plan) => allowed.has(plan.orgUnitId)) : plans;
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

  async listActivities(actor?: AuthenticatedUser) {
    if (this.isStudentOnly(actor)) return [];
    const activities = await this.actRepo.find();
    const allowed = this.allowedUnitIds(actor);
    return allowed ? activities.filter((activity) => allowed.has(activity.orgUnitId)) : activities;
  }

  async sendActivityFeedback(id: string, dto: ActivityFeedbackDto, actor: AuthenticatedUser) {
    const activity = await this.actRepo.findOne({ where: { id } });
    if (!activity) throw new NotFoundException('Activity not found');
    this.assertUnitInScope(actor, activity.orgUnitId, 'send feedback on activity');

    const feedbackType = (dto.type || '').toLowerCase();
    if (!['progress_update', 'corrective_action'].includes(feedbackType)) {
      throw new BadRequestException('Feedback type must be progress_update or corrective_action.');
    }
    const comment = (dto.comment || '').trim();
    if (comment.length < 5) {
      throw new BadRequestException('Feedback comment must be at least 5 characters.');
    }

    activity.managerComment = comment;
    activity.feedbackType = feedbackType;
    activity.feedbackAt = new Date();
    activity.feedbackById = actor.userId;
    const saved = await this.actRepo.save(activity);

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: feedbackType === 'corrective_action' ? 'ACTIVITY_CORRECTIVE_ACTION' : 'ACTIVITY_UPDATE_REQUESTED',
      resourceType: 'PlanActivity',
      resourceId: saved.id,
      summary: `${feedbackType === 'corrective_action' ? 'Issued corrective action' : 'Requested progress update'} for activity ${saved.title}: ${comment}`,
    });
    await this.notifyDeptHeads(
      feedbackType === 'corrective_action' ? 'Corrective Action Required' : 'Progress Update Requested',
      `${actor.fullName} sent feedback on "${saved.title}": ${comment}`,
      'ACTION_REQUIRED',
      '/department/action-plans/activities'
    );
    return saved;
  }

  private static readonly ACTIVITY_STATUSES = [
    'PENDING',
    'IN_PROGRESS',
    'COMPLETED',
    'DELAYED',
    'OVERDUE',
    'CANCELLED',
  ];

  private normalizeActivityStatus(status?: string): string {
    const normalized = String(status || '').trim().toUpperCase().replace(/\s+/g, '_');
    const mapped = normalized === 'NOT_STARTED' ? 'PENDING' : normalized;
    if (!PlanningService.ACTIVITY_STATUSES.includes(mapped)) {
      throw new BadRequestException(
        'Activity status must be one of PENDING, IN_PROGRESS, COMPLETED, DELAYED, OVERDUE or CANCELLED.'
      );
    }
    return mapped;
  }

  private assertIsoDate(value: string, label: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
      throw new BadRequestException(`${label} must be a valid date (YYYY-MM-DD).`);
    }
  }

  private async assertEvidenceBelongsToUnit(evidenceIds: string[] | undefined, orgUnitId: string) {
    if (!evidenceIds || !evidenceIds.length) return;
    const unique = Array.from(new Set(evidenceIds.map((value) => String(value || '').trim()).filter(Boolean)));
    if (!unique.length || !this.docRepo) return;
    for (const evidenceId of unique) {
      const doc = await this.docRepo.findOne({ where: { id: evidenceId } });
      if (!doc) throw new BadRequestException(`Evidence document ${evidenceId} was not found.`);
      if (doc.orgUnitId !== orgUnitId) {
        throw new BadRequestException('Evidence documents must belong to the same department as the activity.');
      }
      if (String(doc.verificationStatus || '').toUpperCase() === 'REJECTED') {
        throw new BadRequestException(`Evidence document "${doc.title}" was rejected and cannot be linked.`);
      }
    }
  }

  private async resolveResponsibleUser(
    responsibleUserId: string | undefined,
    orgUnitId: string,
    fallbackUserId: string
  ): Promise<string> {
    const target = (responsibleUserId || '').trim() || fallbackUserId;
    if (target !== fallbackUserId && this.userRepo) {
      const account = await this.userRepo.findOne({ where: { id: target } });
      if (!account) throw new BadRequestException('Assigned staff member was not found.');
      if (account.orgUnitId !== orgUnitId) {
        throw new BadRequestException('Activities can only be assigned to staff in your own department.');
      }
      if (String(account.status || '').toUpperCase() === 'SUSPENDED') {
        throw new BadRequestException('Suspended staff accounts cannot be assigned activities.');
      }
    }
    return target;
  }

  /**
   * Department focal persons must supply completion notes, an actual achievement
   * value and at least one supporting evidence document before an activity can
   * be marked Completed.
   */
  private assertCompletionRequirements(params: {
    completionNotes?: string | null;
    evidenceIds?: string[] | null;
    actualValue?: string | null;
  }) {
    const notes = (params.completionNotes || '').trim();
    if (notes.length < 5) {
      throw new BadRequestException(
        'Completion notes (at least 5 characters) are required before marking an activity as completed.'
      );
    }
    if (!params.evidenceIds || params.evidenceIds.filter(Boolean).length === 0) {
      throw new BadRequestException(
        'At least one supporting evidence document must be linked before marking an activity as completed.'
      );
    }
    const actual = String(params.actualValue ?? '').trim();
    if (!actual || actual === '0') {
      throw new BadRequestException(
        'The actual achievement value is required before marking an activity as completed.'
      );
    }
  }

  private async syncParentPlan(planId: string) {
    const siblings = await this.actRepo.find({ where: { actionPlanId: planId } });
    if (!siblings.length) return;
    const avgProgress = Number(
      (siblings.reduce((sum, a) => sum + Number(a.progressPercent || 0), 0) / siblings.length).toFixed(2)
    );
    const plan = await this.apRepo.findOne({ where: { id: planId } });
    if (!plan) return;
    plan.progressPercent = avgProgress;
    const statuses = siblings.map((a) => String(a.status).toUpperCase());
    if (statuses.every((s) => s === 'COMPLETED' || s === 'CANCELLED')) {
      plan.status = 'COMPLETED';
    } else if (statuses.some((s) => s === 'OVERDUE')) {
      plan.status = 'OVERDUE';
    } else if (String(plan.status).toUpperCase() !== 'DRAFT') {
      plan.status = 'ACTIVE';
    }
    await this.apRepo.save(plan);
  }

  async createActivity(dto: CreateActivityDto, actor: AuthenticatedUser) {
    if (!dto.title?.trim() || !dto.milestone?.trim() || !dto.deliverable?.trim() || !dto.targetValue?.trim()) {
      throw new BadRequestException('Activity title, milestone, deliverable and target value are required.');
    }
    this.assertUnitInScope(actor, dto.orgUnitId, 'create activities');
    const plan = await this.apRepo.findOne({ where: { id: dto.actionPlanId } });
    if (!plan) throw new NotFoundException('Action plan not found');
    this.assertUnitInScope(actor, plan.orgUnitId, 'create activities');
    if (plan.orgUnitId !== dto.orgUnitId) {
      throw new BadRequestException('Activity must be created under an action plan of your own department.');
    }

    const status = this.normalizeActivityStatus(
      dto.status || (dto.progressPercent && dto.progressPercent > 0 ? 'IN_PROGRESS' : 'PENDING')
    );
    this.assertIsoDate(dto.dueDate, 'Due date');
    if (dto.startDate) {
      this.assertIsoDate(dto.startDate, 'Start date');
      if (dto.startDate > dto.dueDate) {
        throw new BadRequestException('Start date cannot be after the due date.');
      }
    }
    await this.assertEvidenceBelongsToUnit(dto.evidenceIds, plan.orgUnitId);
    const responsibleUserId = await this.resolveResponsibleUser(dto.responsibleUserId, plan.orgUnitId, actor.userId);
    const evidenceIds = Array.from(new Set((dto.evidenceIds || []).filter(Boolean)));

    if (
      status === 'COMPLETED' &&
      actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    ) {
      this.assertCompletionRequirements({
        completionNotes: dto.completionNotes,
        evidenceIds,
        actualValue: dto.actualValue,
      });
    }

    const planStart = plan.plannedStart ? String(plan.plannedStart).slice(0, 10) : null;
    const saved = await this.actRepo.save(
      this.actRepo.create({
        id: uuid(),
        actionPlanId: plan.id,
        orgUnitId: dto.orgUnitId,
        responsibleUserId,
        title: dto.title.trim(),
        milestone: dto.milestone.trim(),
        deliverable: dto.deliverable.trim(),
        targetValue: dto.targetValue.trim(),
        actualValue: dto.actualValue?.trim() || '0',
        startDate: dto.startDate || planStart,
        dueDate: dto.dueDate,
        status,
        progressPercent: dto.progressPercent ?? (status === 'COMPLETED' ? 100 : 0),
        evidenceJson: evidenceIds.length ? evidenceIds : null,
        challenges: dto.challenges?.trim() || null,
        correctiveActions: dto.correctiveActions?.trim() || null,
        completionNotes: dto.completionNotes?.trim() || null,
        completedAt: status === 'COMPLETED' ? new Date() : null,
        verifiedById: null,
        verifiedAt: null,
        managerComment: null,
        feedbackType: null,
        feedbackAt: null,
        feedbackById: null,
      })
    );
    await this.syncParentPlan(plan.id);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ACTIVITY_CREATED',
      resourceType: 'PlanActivity',
      resourceId: saved.id,
      summary: `Added activity ${saved.title} (${status}) due ${saved.dueDate}.`,
    });
    return saved;
  }

  async updateActivityStatus(
    id: string,
    status: string | undefined,
    actualValue?: string,
    actor?: AuthenticatedUser,
    extras?: {
      progressPercent?: number;
      evidenceIds?: string[];
      verified?: boolean;
      title?: string;
      milestone?: string;
      deliverable?: string;
      targetValue?: string;
      startDate?: string;
      dueDate?: string;
      responsibleUserId?: string;
      challenges?: string;
      correctiveActions?: string;
      completionNotes?: string;
    }
  ) {
    const act = await this.actRepo.findOne({ where: { id } });
    if (!act) throw new NotFoundException('Activity not found');
    if (actor) this.assertUnitInScope(actor, act.orgUnitId, 'update activity');

    const hasStatus = status !== undefined && status !== null && String(status).trim() !== '';
    const normalizedStatus = hasStatus
      ? this.normalizeActivityStatus(status)
      : String(act.status || 'PENDING').toUpperCase();

    const nextTitle = extras?.title !== undefined ? extras.title.trim() : act.title;
    if (nextTitle.length < 3) throw new BadRequestException('Activity title must be at least 3 characters.');
    const nextMilestone = extras?.milestone !== undefined ? extras.milestone.trim() : act.milestone;
    if (!nextMilestone) throw new BadRequestException('Activity milestone is required.');
    const nextDeliverable = extras?.deliverable !== undefined ? extras.deliverable.trim() : act.deliverable;
    if (!nextDeliverable) throw new BadRequestException('Activity deliverable is required.');
    const nextTarget = extras?.targetValue !== undefined ? extras.targetValue.trim() : act.targetValue;
    if (!nextTarget) throw new BadRequestException('Activity target value is required.');

    const nextStart = extras?.startDate !== undefined ? extras.startDate : act.startDate;
    const nextDue = extras?.dueDate !== undefined ? extras.dueDate : act.dueDate;
    if (nextDue) this.assertIsoDate(String(nextDue).slice(0, 10), 'Due date');
    const startIso = nextStart ? String(nextStart).slice(0, 10) : null;
    const dueIso = nextDue ? String(nextDue).slice(0, 10) : null;
    if (startIso) {
      this.assertIsoDate(startIso, 'Start date');
      if (dueIso && startIso > dueIso) {
        throw new BadRequestException('Start date cannot be after the due date.');
      }
    }

    if (extras?.evidenceIds !== undefined) {
      await this.assertEvidenceBelongsToUnit(extras.evidenceIds, act.orgUnitId);
    }
    const nextEvidence =
      extras?.evidenceIds !== undefined
        ? Array.from(new Set(extras.evidenceIds.filter(Boolean)))
        : ((act.evidenceJson as string[] | null) || []).filter(Boolean);
    const nextActual = actualValue !== undefined ? String(actualValue).trim() : String(act.actualValue || '0');
    const nextNotes =
      extras?.completionNotes !== undefined ? String(extras.completionNotes).trim() : (act.completionNotes || '');

    let nextResponsible = act.responsibleUserId;
    if (extras?.responsibleUserId !== undefined && actor) {
      nextResponsible = await this.resolveResponsibleUser(extras.responsibleUserId, act.orgUnitId, actor.userId);
    }

    const isDeptHead = Boolean(
      actor?.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    );
    if (normalizedStatus === 'COMPLETED' && isDeptHead) {
      this.assertCompletionRequirements({
        completionNotes: nextNotes,
        evidenceIds: nextEvidence,
        actualValue: nextActual,
      });
    }

    Object.assign(act, {
      status: normalizedStatus,
      title: nextTitle,
      milestone: nextMilestone,
      deliverable: nextDeliverable,
      targetValue: nextTarget,
      actualValue: nextActual || '0',
      startDate: startIso,
      dueDate: dueIso || act.dueDate,
      responsibleUserId: nextResponsible,
      completionNotes: nextNotes || null,
      challenges:
        extras?.challenges !== undefined ? extras.challenges.trim() || null : act.challenges,
      correctiveActions:
        extras?.correctiveActions !== undefined
          ? extras.correctiveActions.trim() || null
          : act.correctiveActions,
      evidenceJson: nextEvidence.length ? nextEvidence : null,
    });

    if (extras?.progressPercent !== undefined) {
      act.progressPercent = extras.progressPercent;
    } else if (normalizedStatus === 'COMPLETED') {
      act.progressPercent = 100;
    }
    if (normalizedStatus === 'COMPLETED') {
      act.completedAt = act.completedAt || new Date();
    } else {
      act.completedAt = null;
    }
    if (extras?.verified && actor) {
      act.verifiedById = actor.userId;
      act.verifiedAt = new Date();
    }
    const saved = await this.actRepo.save(act);

    // Keep the parent action plan completion aligned with its activities.
    await this.syncParentPlan(saved.actionPlanId);

    if (actor) {
      const action = extras?.verified
        ? 'ACTIVITY_VERIFIED'
        : normalizedStatus === 'COMPLETED' && hasStatus
          ? 'ACTIVITY_COMPLETED'
          : 'ACTIVITY_UPDATED';
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action,
        resourceType: 'PlanActivity',
        resourceId: saved.id,
        summary: `${extras?.verified ? 'Verified' : 'Updated'} activity ${saved.title} (${normalizedStatus}, ${Number(saved.progressPercent || 0)}%)${nextNotes && extras?.completionNotes !== undefined ? ` - ${nextNotes}` : ''}.`,
      });
    }
    return saved;
  }

  async getActivityHistory(id: string, actor: AuthenticatedUser) {
    const act = await this.actRepo.findOne({ where: { id } });
    if (!act) throw new NotFoundException('Activity not found');
    this.assertUnitInScope(actor, act.orgUnitId, 'view activity history');
    if (!this.auditLogRepo) return [];
    return this.auditLogRepo.find({
      where: { resourceType: 'PlanActivity', resourceId: id },
      order: { createdAt: 'DESC' },
    });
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
  getPlan(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getPlanHierarchy(id, user);
  }

  @Post('strategic-plans')
  @RequirePermissions({ resource: 'strategic_plans', action: 'create' })
  createPlan(@Body() dto: CreateStrategicPlanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createPlan(dto, user);
  }

  @Get('strategic-plans/:id/versions')
  listPlanVersions(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.listPlanVersions(id, user);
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
  listPillars(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listPillars(user);
  }

  @Post('strategic-pillars')
  @RequirePermissions({ resource: 'pillars', action: 'create' })
  createPillar(@Body() dto: CreatePillarDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createPillar(dto, user);
  }

  @Get('strategic-objectives')
  listObjectives(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listObjectives(user);
  }

  @Post('strategic-objectives')
  @RequirePermissions({ resource: 'objectives', action: 'create' })
  createObjective(@Body() dto: CreateObjectiveDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createObjective(dto, user);
  }

  @Patch('strategic-objectives/:id/progress')
  @RequirePermissions({ resource: 'objectives', action: 'update' })
  updateObjectiveProgress(
    @Param('id') id: string,
    @Body() dto: UpdateObjectiveProgressDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateObjectiveProgress(id, dto, user);
  }

  @Get('action-plans')
  @OrgScoped()
  listActionPlans(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listActionPlans(user);
  }

  @Post('action-plans')
  @OrgScoped()
  @RequirePermissions({ resource: 'action_plans', action: 'create' })
  createActionPlan(@Body() dto: CreateActionPlanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createActionPlan(dto, user);
  }

  @Get('activities')
  listActivities(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listActivities(user);
  }

  @Post('activities')
  @OrgScoped()
  @RequirePermissions({ resource: 'action_plans', action: 'create' })
  createActivity(@Body() dto: CreateActivityDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createActivity(dto, user);
  }

  @Post('activities/:id/feedback')
  @RequirePermissions({ resource: 'action_plans', action: 'review' })
  sendActivityFeedback(
    @Param('id') id: string,
    @Body() dto: ActivityFeedbackDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.sendActivityFeedback(id, dto, user);
  }

  @Get('activities/:id/history')
  getActivityHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getActivityHistory(id, user);
  }

  @Patch('activities/:id')
  @RequirePermissions({ resource: 'action_plans', action: 'update' })
  updateActivity(
    @Param('id') id: string,
    @Body() body: UpdateActivityDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateActivityStatus(id, body.status, body.actualValue, user, {
      progressPercent: body.progressPercent,
      evidenceIds: body.evidenceIds,
      verified: body.verified,
      title: body.title,
      milestone: body.milestone,
      deliverable: body.deliverable,
      targetValue: body.targetValue,
      startDate: body.startDate,
      dueDate: body.dueDate,
      responsibleUserId: body.responsibleUserId,
      challenges: body.challenges,
      correctiveActions: body.correctiveActions,
      completionNotes: body.completionNotes,
    });
  }
}
