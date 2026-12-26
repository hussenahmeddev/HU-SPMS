import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Response } from 'express';
const PDFDocument = require('pdfkit') as typeof import('pdfkit');
import { DataSource, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import * as XLSX from 'xlsx';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  AuditAssignmentStatus,
  AuditReportStatus,
  AuditScheduleStatus,
  AuditSeverity,
  CoreActorRole,
  CorrectiveActionStatus,
  FindingStatus,
  OrgUnitType,
  PeriodStatus,
  ReportStatus,
  ReportingPeriodType,
  VerificationStatus,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import {
  AcademicYearEntity,
  OrgUnitEntity,
  ReportingPeriodEntity,
  StrategicPeriodEntity,
} from '../../database/entities/organization.entities';
import { LoginHistoryEntity, UserEntity } from '../../database/entities/identity.entities';
import {
  ActionPlanEntity,
  StrategicObjectiveEntity,
  StrategicPlanEntity,
  StrategicPlanVersionEntity,
} from '../../database/entities/planning.entities';
import {
  KpiEntity,
  PerformanceReportEntity,
  ReportReviewEntity,
} from '../../database/entities/kpi-reporting.entities';
import {
  AuditAssignmentEntity,
  AuditFindingEntity,
  AuditLogEntity,
  AuditReportEntity,
  AuditReportVersionEntity,
  AuditScheduleEntity,
  AuditScopeEntity,
  CorrectiveActionEntity,
  DecisionRecordEntity,
  DocumentEntity,
  DonorProjectEntity,
  EvidenceVerificationEntity,
  NotificationEntity,
  PerformanceEvaluationEntity,
  ProjectBudgetRevisionEntity,
  ReportInspectionEntity,
} from '../../database/entities/donor-audit-engagement.entities';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertIsoDate(value: string, label: string): string {
  const trimmed = String(value || '').trim();
  if (!ISO_DATE_RE.test(trimmed)) {
    throw new BadRequestException(`${label} must use YYYY-MM-DD format.`);
  }
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new BadRequestException(`${label} is not a valid calendar date.`);
  }
  return trimmed;
}

export class CreateAuditScheduleDto {
  @IsOptional() @IsString() code?: string;
  @IsString() title: string;
  @IsString() auditType: string;
  @IsOptional() @IsString() academicYearId?: string;
  @IsOptional() @IsString() strategicPeriodId?: string;
  @IsOptional() @IsString() reportingPeriodId?: string;
  @IsString() plannedStartDate: string;
  @IsString() plannedEndDate: string;
  @IsOptional() @IsString() leadAuditorId?: string;
  @IsOptional() @IsString() description?: string;
}

export class UpdateAuditScheduleDto {
  @IsOptional() @IsEnum(AuditScheduleStatus) status?: AuditScheduleStatus;
  @IsOptional() @IsString() actualStartDate?: string;
  @IsOptional() @IsString() actualEndDate?: string;
  @IsOptional() @IsString() description?: string;
}

export class CreateAuditAssignmentDto {
  @IsString() scheduleId: string;
  @IsString() title: string;
  @IsString() orgUnitId: string;
  @IsOptional() @IsString() leadAuditorId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) assignedAuditorIds?: string[];
  @IsOptional() @IsString() reviewerId?: string;
  @IsOptional() @IsString() linkedEntityType?: string;
  @IsOptional() @IsString() linkedEntityId?: string;
  @IsOptional() @IsString() reportingPeriodId?: string;
  @IsOptional() @IsBoolean() allowConfidential?: boolean;
  @IsOptional() @IsBoolean() allowStudentRecords?: boolean;
  @IsString() dueDate: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateAuditAssignmentDto {
  @IsOptional() @IsEnum(AuditAssignmentStatus) status?: AuditAssignmentStatus;
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @IsOptional() @IsString() reviewerId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) assignedAuditorIds?: string[];
  @IsOptional() @IsString() notes?: string;
}

export class SaveAuditScopeDto {
  @IsString() objectives: string;
  @IsArray() @IsString({ each: true }) organizationalCoverage: string[];
  @IsString() recordsCovered: string;
  @IsOptional() @IsString() reportingPeriodLabel?: string;
  @IsString() auditCriteria: string;
  @IsString() evaluationMethods: string;
  @IsString() applicablePolicies: string;
  @IsOptional() @IsString() scopeLimitations?: string;
  @IsString() expectedDeliverables: string;
}

export class CreatePerformanceEvaluationDto {
  @IsOptional() @IsString() assignmentId?: string;
  @IsString() evaluationType: 'STRATEGIC_PLAN' | 'KPI' | 'OBJECTIVE' | 'ACTION_PLAN';
  @IsString() targetEntityId: string;
  @IsString() orgUnitId: string;
  @IsOptional() @IsString() reportingPeriodLabel?: string;
  @IsString() rating: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) alignmentScore?: number;
  @IsOptional() @IsString() verifiedActual?: string;
  @IsOptional() @IsString() reportedActual?: string;
  @IsOptional() @IsBoolean() calculationVerified?: boolean;
  @IsOptional() @IsBoolean() evidenceSufficient?: boolean;
  @IsString() observations: string;
  @IsOptional() @IsString() gapsIdentified?: string;
  @IsString() recommendations: string;
}

export class InspectReportDto {
  @IsOptional() @IsString() assignmentId?: string;
  @IsString() inspectionOutcome: string;
  @IsOptional() @IsBoolean() completenessVerified?: boolean;
  @IsOptional() @IsBoolean() periodVerified?: boolean;
  @IsOptional() @IsBoolean() sourceConsistencyVerified?: boolean;
  @IsString() observations: string;
  @IsOptional() @IsString() inconsistenciesFound?: string;
  @IsOptional() @IsBoolean() flaggedForInvestigation?: boolean;
}

export class VerifyEvidenceExtendedDto {
  @IsEnum(VerificationStatus) status: VerificationStatus;
  @IsOptional() @IsString() comments?: string;
  @IsOptional() @IsString() supportingObservations?: string;
  @IsOptional() @IsString() linkedRecordType?: string;
  @IsOptional() @IsString() linkedRecordId?: string;
}

export class CreateFindingExtendedDto {
  @IsString() title: string;
  @IsString() orgUnitId: string;
  @IsOptional() @IsString() assignmentId?: string;
  @IsOptional() @IsString() reportId?: string;
  @IsOptional() @IsString() relatedEntityType?: string;
  @IsOptional() @IsString() relatedEntityId?: string;
  @IsOptional() @IsString() findingCategory?: string;
  @IsEnum(AuditSeverity) severity: AuditSeverity;
  @IsOptional() @IsEnum(FindingStatus) status?: FindingStatus;
  @IsString() description: string;
  @IsOptional() @IsString() auditCriteria?: string;
  @IsOptional() @IsString() observedCondition?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) supportingEvidenceIds?: string[];
  @IsOptional() @IsString() rootCause?: string;
  @IsOptional() @IsString() riskImpact?: string;
  @IsString() recommendation: string;
  @IsOptional() @IsString() responsibleUnitId?: string;
  @IsOptional() @IsString() assignedPersonId?: string;
  @IsOptional() @IsString() assignedPersonName?: string;
  @IsOptional() @IsString() findingDate?: string;
  @IsOptional() @IsString() responseDeadline?: string;
}

export class UpdateFindingExtendedDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsEnum(AuditSeverity) severity?: AuditSeverity;
  @IsOptional() @IsEnum(FindingStatus) status?: FindingStatus;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() auditCriteria?: string;
  @IsOptional() @IsString() observedCondition?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) supportingEvidenceIds?: string[];
  @IsOptional() @IsString() rootCause?: string;
  @IsOptional() @IsString() riskImpact?: string;
  @IsOptional() @IsString() recommendation?: string;
  @IsOptional() @IsString() responseDeadline?: string;
  @IsOptional() @IsString() comment?: string;
}

export class ManagementResponseDto {
  @IsString() response: string;
  @IsOptional() @IsString() assignedPersonName?: string;
}

export class CreateCorrectiveActionExtendedDto {
  @IsString() findingId: string;
  @IsString() orgUnitId: string;
  @IsString() title: string;
  @IsOptional() @IsString() actionDescription?: string;
  @IsOptional() @IsString() expectedOutcome?: string;
  @IsOptional() @IsString() assignedToUserId?: string;
  @IsString() assignedToName: string;
  @IsOptional() @IsString() startDate?: string;
  @IsString() dueDate: string;
  @IsOptional() @IsString() priority?: string;
}

export class SubmitCorrectiveImplementationDto {
  @IsOptional() @IsNumber() @Min(0) @Max(100) progressPercent?: number;
  @IsOptional() @IsString() completionNotes?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsBoolean() submitForVerification?: boolean;
}

export class VerifyCorrectiveActionDto {
  @IsString() decision: 'VERIFIED' | 'CLOSED' | 'RETURNED_FOR_ACTION';
  @IsOptional() @IsString() remarks?: string;
}

export class SaveAuditReportDto {
  @IsOptional() @IsString() id?: string;
  @IsString() title: string;
  @IsString() auditType: string;
  @IsOptional() @IsString() assignmentId?: string;
  @IsString() auditPeriod: string;
  @IsString() auditObjectives: string;
  @IsString() auditScope: string;
  @IsArray() @IsString({ each: true }) coveredOrgUnitIds: string[];
  @IsString() methodology: string;
  @IsString() evaluationCriteria: string;
  @IsString() inspectedRecordsSummary: string;
  @IsString() executiveSummary: string;
  @IsString() keyObservations: string;
  @IsOptional() @IsArray() @IsString({ each: true }) findingIds?: string[];
  @IsString() riskImpactAnalysis: string;
  @IsString() recommendations: string;
  @IsOptional() @IsString() managementResponsesSummary?: string;
  @IsOptional() @IsString() correctiveActionSummary?: string;
  @IsString() conclusion: string;
  @IsOptional() @IsArray() @IsString({ each: true }) supportingEvidenceIds?: string[];
}

export class ReviewAuditReportDto {
  @IsEnum(AuditReportStatus) decision: AuditReportStatus;
  @IsOptional() @IsString() comment?: string;
}

export interface AuthorizedAuditScope {
  unrestricted: boolean;
  allowedUnitIds: Set<string>;
  allowConfidential: boolean;
  allowStudentRecords: boolean;
  assignments: AuditAssignmentEntity[];
}

@Injectable()
export class AuditService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AuditScheduleEntity) private readonly scheduleRepo: Repository<AuditScheduleEntity>,
    @InjectRepository(AuditAssignmentEntity) private readonly assignmentRepo: Repository<AuditAssignmentEntity>,
    @InjectRepository(AuditScopeEntity) private readonly scopeRepo: Repository<AuditScopeEntity>,
    @InjectRepository(PerformanceEvaluationEntity) private readonly evalRepo: Repository<PerformanceEvaluationEntity>,
    @InjectRepository(ReportInspectionEntity) private readonly inspectionRepo: Repository<ReportInspectionEntity>,
    @InjectRepository(EvidenceVerificationEntity) private readonly evVerifRepo: Repository<EvidenceVerificationEntity>,
    @InjectRepository(AuditReportEntity) private readonly auditReportRepo: Repository<AuditReportEntity>,
    @InjectRepository(AuditReportVersionEntity) private readonly auditReportVerRepo: Repository<AuditReportVersionEntity>,
    @InjectRepository(AuditFindingEntity) private readonly findingRepo: Repository<AuditFindingEntity>,
    @InjectRepository(CorrectiveActionEntity) private readonly caRepo: Repository<CorrectiveActionEntity>,
    @InjectRepository(DocumentEntity) private readonly docRepo: Repository<DocumentEntity>,
    @InjectRepository(PerformanceReportEntity) private readonly reportRepo: Repository<PerformanceReportEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgUnitRepo: Repository<OrgUnitEntity>,
    @InjectRepository(KpiEntity) private readonly kpiRepo: Repository<KpiEntity>,
    @InjectRepository(StrategicObjectiveEntity) private readonly objRepo: Repository<StrategicObjectiveEntity>,
    @InjectRepository(StrategicPlanEntity) private readonly planRepo: Repository<StrategicPlanEntity>,
    @InjectRepository(ActionPlanEntity) private readonly actionPlanRepo: Repository<ActionPlanEntity>,
    @InjectRepository(ReportingPeriodEntity) private readonly rpRepo: Repository<ReportingPeriodEntity>,
    @InjectRepository(AuditLogEntity) private readonly logRepo: Repository<AuditLogEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    private readonly auditTrail: AuditTrailService,
    @Optional() @InjectRepository(UserEntity) private readonly userRepo?: Repository<UserEntity>,
    @Optional() @InjectRepository(DonorProjectEntity) private readonly projectRepo?: Repository<DonorProjectEntity>,
    @Optional() @InjectRepository(AcademicYearEntity) private readonly ayRepo?: Repository<AcademicYearEntity>,
    @Optional() @InjectRepository(StrategicPeriodEntity) private readonly spRepo?: Repository<StrategicPeriodEntity>,
    @Optional() @InjectRepository(LoginHistoryEntity) private readonly loginRepo?: Repository<LoginHistoryEntity>,
    @Optional() @InjectRepository(ReportReviewEntity) private readonly reportReviewRepo?: Repository<ReportReviewEntity>,
    @Optional() @InjectRepository(StrategicPlanVersionEntity) private readonly planVerRepo?: Repository<StrategicPlanVersionEntity>,
    @Optional() @InjectRepository(DecisionRecordEntity) private readonly decRepo?: Repository<DecisionRecordEntity>,
    @Optional() @InjectRepository(ProjectBudgetRevisionEntity) private readonly revRepo?: Repository<ProjectBudgetRevisionEntity>
  ) {}

  private async expandWithDescendants(rootIds: string[]): Promise<Set<string>> {
    const units = await this.orgUnitRepo.find();
    const childrenByParent = new Map<string, string[]>();
    for (const u of units) {
      if (u.parentId) {
        childrenByParent.set(u.parentId, [...(childrenByParent.get(u.parentId) || []), u.id]);
      }
    }
    const result = new Set<string>();
    const queue = [...rootIds];
    while (queue.length) {
      const id = queue.pop()!;
      if (result.has(id)) continue;
      result.add(id);
      for (const childId of childrenByParent.get(id) || []) {
        if (!result.has(childId)) queue.push(childId);
      }
    }
    return result;
  }

  async getAuthorizedAuditScope(actor: AuthenticatedUser): Promise<AuthorizedAuditScope> {
    if (
      actor.roles.some((r) =>
        [
          CoreActorRole.SYSTEM_ADMINISTRATOR,
          CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
          CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        ].includes(r)
      )
    ) {
      const units = await this.orgUnitRepo.find();
      return {
        unrestricted: true,
        allowedUnitIds: new Set(units.map((u) => u.id)),
        allowConfidential: true,
        allowStudentRecords: false,
        assignments: await this.assignmentRepo.find(),
      };
    }

    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      const allAssignments = await this.assignmentRepo.find({ order: { createdAt: 'DESC' } });
      const mine = allAssignments.filter(
        (a) =>
          a.leadAuditorId === actor.userId ||
          a.reviewerId === actor.userId ||
          a.createdById === actor.userId ||
          (Array.isArray(a.assignedAuditorIdsJson) && a.assignedAuditorIdsJson.includes(actor.userId))
      );

      // If no explicit assignments have been created in the environment yet, keep
      // auditor unit scope empty until assigned; if assignments exist, derive
      // authorized units from assignments & scopes.
      const myIds = mine.map((m) => m.id);
      const scopes = myIds.length ? await this.scopeRepo.find() : [];
      const myScopes = scopes.filter((s) => myIds.includes(s.assignmentId));

      const rawUnitIds = new Set<string>();
      for (const a of mine) {
        if (a.orgUnitId) rawUnitIds.add(a.orgUnitId);
      }
      for (const s of myScopes) {
        for (const uid of s.organizationalCoverageJson || []) {
          if (uid) rawUnitIds.add(uid);
        }
      }
      const expanded = rawUnitIds.size ? await this.expandWithDescendants(Array.from(rawUnitIds)) : new Set<string>();
      return {
        unrestricted: false,
        allowedUnitIds: expanded,
        allowConfidential: mine.some((m) => Boolean(m.allowConfidential)),
        allowStudentRecords: mine.some((m) => Boolean(m.allowStudentRecords)),
        assignments: mine,
      };
    }

    // Auditee unit roles: scoped to their own unit + subordinates
    const baseUnits = [actor.orgUnitId, ...(actor.subordinateOrgUnitIds || [])].filter(Boolean) as string[];
    const expanded = baseUnits.length ? await this.expandWithDescendants(baseUnits) : new Set<string>();
    return {
      unrestricted: false,
      allowedUnitIds: expanded,
      allowConfidential: false,
      allowStudentRecords: false,
      assignments: [],
    };
  }

  private assertUnitAuthorized(scope: AuthorizedAuditScope, orgUnitId: string, action: string) {
    if (scope.unrestricted) return;
    if (!scope.allowedUnitIds.has(orgUnitId)) {
      throw new ForbiddenException(
        `Audit authorization denied: organizational unit ${orgUnitId} is outside your assigned scope for ${action}.`
      );
    }
  }

  private async notifyRole(
    targetRole: CoreActorRole,
    title: string,
    message: string,
    type: string,
    linkPath: string
  ) {
    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole,
        title: title.slice(0, 180),
        message,
        type,
        linkPath,
        isRead: false,
      })
    );
  }

  private appendHistory(
    existing: Array<Record<string, unknown>> | null | undefined,
    actor: AuthenticatedUser,
    action: string,
    details: string
  ): Array<Record<string, unknown>> {
    return [
      {
        timestamp: new Date().toISOString(),
        actorId: actor.userId,
        actorName: actor.fullName,
        action,
        details,
      },
      ...(Array.isArray(existing) ? existing : []),
    ];
  }

  // =========================================================================
  // 1. AUDIT PLANNING (SCHEDULES, ASSIGNMENTS, SCOPES)
  // =========================================================================
  async listSchedules(actor: AuthenticatedUser) {
    const schedules = await this.scheduleRepo.find({ order: { plannedStartDate: 'DESC' } });
    const today = new Date().toISOString().slice(0, 10);
    return schedules.map((s) => {
      const isDelayed =
        s.status !== AuditScheduleStatus.COMPLETED &&
        s.status !== AuditScheduleStatus.CANCELLED &&
        s.plannedEndDate < today;
      return {
        ...s,
        isDelayed,
        effectiveStatus: isDelayed && s.status !== AuditScheduleStatus.DELAYED ? AuditScheduleStatus.DELAYED : s.status,
      };
    });
  }

  async createSchedule(dto: CreateAuditScheduleDto, actor: AuthenticatedUser) {
    if (!dto.title?.trim()) throw new BadRequestException('Schedule title is required.');
    const start = assertIsoDate(dto.plannedStartDate, 'Planned start date');
    const end = assertIsoDate(dto.plannedEndDate, 'Planned end date');
    if (end < start) throw new BadRequestException('Planned end date cannot precede start date.');

    const code = (dto.code || `ASCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`).trim();
    const dup = await this.scheduleRepo.findOne({ where: { code } });
    if (dup) throw new ConflictException(`Audit schedule code ${code} already exists.`);

    const saved = await this.scheduleRepo.save(
      this.scheduleRepo.create({
        id: uuid(),
        code,
        title: dto.title.trim(),
        auditType: (dto.auditType || 'PERFORMANCE').toUpperCase(),
        academicYearId: dto.academicYearId || null,
        strategicPeriodId: dto.strategicPeriodId || null,
        reportingPeriodId: dto.reportingPeriodId || null,
        plannedStartDate: start,
        plannedEndDate: end,
        status: AuditScheduleStatus.PLANNED,
        leadAuditorId: dto.leadAuditorId || actor.userId,
        description: dto.description?.trim() || null,
        createdById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_SCHEDULE_CREATED',
      resourceType: 'AuditSchedule',
      resourceId: saved.id,
      summary: `Created audit schedule ${saved.code}: ${saved.title} (${start} to ${end}).`,
      updatedValues: { code: saved.code, title: saved.title, plannedStartDate: start, plannedEndDate: end },
    });
    await this.notifyRole(
      CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
      'New Audit Schedule Published',
      `${saved.code}: ${saved.title} scheduled for ${start} – ${end}.`,
      'INFO',
      '/auditor/planning/schedule'
    );
    return saved;
  }

  async updateSchedule(id: string, dto: UpdateAuditScheduleDto, actor: AuthenticatedUser) {
    const schedule = await this.scheduleRepo.findOne({ where: { id } });
    if (!schedule) throw new NotFoundException('Audit schedule not found');
    const prev = { status: schedule.status, actualStartDate: schedule.actualStartDate, actualEndDate: schedule.actualEndDate };
    if (dto.status) schedule.status = dto.status;
    if (dto.actualStartDate) schedule.actualStartDate = assertIsoDate(dto.actualStartDate, 'Actual start date');
    if (dto.actualEndDate) schedule.actualEndDate = assertIsoDate(dto.actualEndDate, 'Actual end date');
    if (dto.description !== undefined) schedule.description = dto.description.trim() || null;
    const saved = await this.scheduleRepo.save(schedule);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_SCHEDULE_UPDATED',
      resourceType: 'AuditSchedule',
      resourceId: saved.id,
      summary: `Updated audit schedule ${saved.code} status to ${saved.status}.`,
      previousValues: prev,
      updatedValues: { status: saved.status, actualStartDate: saved.actualStartDate, actualEndDate: saved.actualEndDate },
    });
    return saved;
  }

  async listAssignments(actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const allScopes = await this.scopeRepo.find();
    const scopeByAssignment = new Map(allScopes.map((s) => [s.assignmentId, s]));
    const assignments = scope.unrestricted
      ? await this.assignmentRepo.find({ order: { createdAt: 'DESC' } })
      : scope.assignments;
    return assignments.map((a) => ({
      ...a,
      scope: scopeByAssignment.get(a.id) || null,
    }));
  }

  async createAssignment(dto: CreateAuditAssignmentDto, actor: AuthenticatedUser) {
    const schedule = await this.scheduleRepo.findOne({ where: { id: dto.scheduleId } });
    if (!schedule) throw new NotFoundException('Audit schedule not found');
    const unit = await this.orgUnitRepo.findOne({ where: { id: dto.orgUnitId } });
    if (!unit) throw new BadRequestException('Selected organizational unit was not found.');
    if (!dto.title?.trim()) throw new BadRequestException('Assignment title is required.');
    const dueDate = assertIsoDate(dto.dueDate, 'Assignment due date');
    const leadAuditorId = dto.leadAuditorId || actor.userId;
    if (dto.reviewerId && dto.reviewerId === leadAuditorId) {
      throw new BadRequestException('The independent reviewer must be different from the lead auditor.');
    }

    const assignedIds = Array.from(
      new Set([...(dto.assignedAuditorIds || []), leadAuditorId].filter(Boolean))
    );
    const code = `AASN-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
    const saved = await this.assignmentRepo.save(
      this.assignmentRepo.create({
        id: uuid(),
        code,
        scheduleId: schedule.id,
        title: dto.title.trim(),
        orgUnitId: unit.id,
        leadAuditorId,
        assignedAuditorIdsJson: assignedIds,
        reviewerId: dto.reviewerId || null,
        linkedEntityType: (dto.linkedEntityType || 'UNIT').toUpperCase(),
        linkedEntityId: dto.linkedEntityId || null,
        reportingPeriodId: dto.reportingPeriodId || null,
        allowConfidential: Boolean(dto.allowConfidential),
        allowStudentRecords: Boolean(dto.allowStudentRecords),
        status: AuditAssignmentStatus.ASSIGNED,
        progressPercent: 0,
        dueDate,
        notes: dto.notes?.trim() || null,
        historyJson: this.appendHistory(null, actor, 'ASSIGNED', `Assigned to ${unit.name} (due ${dueDate}).`),
        createdById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_ASSIGNMENT_CREATED',
      resourceType: 'AuditAssignment',
      resourceId: saved.id,
      summary: `Created audit assignment ${saved.code} for ${unit.name}: ${saved.title}.`,
      updatedValues: { code: saved.code, orgUnitId: unit.id, dueDate },
    });
    await this.notifyRole(
      CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
      'New Audit Assignment',
      `Assigned ${saved.code}: ${saved.title} for ${unit.name} (due ${dueDate}).`,
      'ACTION_REQUIRED',
      '/auditor/planning/assignments'
    );
    return saved;
  }

  async updateAssignment(id: string, dto: UpdateAuditAssignmentDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const assignment = await this.assignmentRepo.findOne({ where: { id } });
    if (!assignment) throw new NotFoundException('Audit assignment not found');
    const isMine =
      scope.unrestricted ||
      assignment.leadAuditorId === actor.userId ||
      assignment.reviewerId === actor.userId ||
      (assignment.assignedAuditorIdsJson || []).includes(actor.userId);
    if (!isMine) throw new ForbiddenException('You are not authorized to update this audit assignment.');

    const prev = { status: assignment.status, progressPercent: assignment.progressPercent };
    if (dto.reviewerId !== undefined) {
      if (dto.reviewerId && dto.reviewerId === assignment.leadAuditorId) {
        throw new BadRequestException('The independent reviewer cannot be the same as the lead auditor.');
      }
      assignment.reviewerId = dto.reviewerId || null;
    }
    if (dto.assignedAuditorIds) {
      assignment.assignedAuditorIdsJson = Array.from(new Set(dto.assignedAuditorIds.filter(Boolean)));
    }
    if (dto.progressPercent !== undefined) assignment.progressPercent = dto.progressPercent;
    if (dto.notes !== undefined) assignment.notes = dto.notes.trim() || null;
    if (dto.status) {
      if (
        dto.status === AuditAssignmentStatus.COMPLETED &&
        assignment.reviewerId &&
        assignment.reviewerId !== actor.userId &&
        assignment.leadAuditorId === actor.userId &&
        assignment.status !== AuditAssignmentStatus.UNDER_REVIEW
      ) {
        // Enforce review flow when an independent reviewer is designated
        assignment.status = AuditAssignmentStatus.UNDER_REVIEW;
      } else {
        assignment.status = dto.status;
      }
      if (assignment.status === AuditAssignmentStatus.COMPLETED) {
        assignment.completedAt = new Date();
        assignment.progressPercent = 100;
      }
    }
    assignment.historyJson = this.appendHistory(
      assignment.historyJson,
      actor,
      `STATUS_${assignment.status}`,
      `Progress ${assignment.progressPercent}%${dto.notes ? ` — ${dto.notes}` : ''}`
    );
    const saved = await this.assignmentRepo.save(assignment);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_ASSIGNMENT_UPDATED',
      resourceType: 'AuditAssignment',
      resourceId: saved.id,
      summary: `Updated audit assignment ${saved.code} to ${saved.status} (${saved.progressPercent}%).`,
      previousValues: prev,
      updatedValues: { status: saved.status, progressPercent: saved.progressPercent },
    });
    return saved;
  }

  async saveScope(assignmentId: string, dto: SaveAuditScopeDto, actor: AuthenticatedUser) {
    const scopeAuth = await this.getAuthorizedAuditScope(actor);
    const assignment = await this.assignmentRepo.findOne({ where: { id: assignmentId } });
    if (!assignment) throw new NotFoundException('Audit assignment not found');
    const isMine =
      scopeAuth.unrestricted ||
      assignment.leadAuditorId === actor.userId ||
      (assignment.assignedAuditorIdsJson || []).includes(actor.userId);
    if (!isMine) throw new ForbiddenException('You are not authorized to define scope for this assignment.');

    if (!dto.objectives?.trim() || !dto.auditCriteria?.trim() || !dto.evaluationMethods?.trim() || !dto.applicablePolicies?.trim() || !dto.expectedDeliverables?.trim()) {
      throw new BadRequestException('Objectives, criteria, evaluation methods, policies, and deliverables are required.');
    }
    const coverage = Array.from(new Set((dto.organizationalCoverage || [assignment.orgUnitId]).filter(Boolean)));
    if (!coverage.length) throw new BadRequestException('At least one organizational unit must be in coverage.');

    let record = await this.scopeRepo.findOne({ where: { assignmentId } });
    const isUpdate = Boolean(record);
    if (!record) {
      record = this.scopeRepo.create({
        id: uuid(),
        assignmentId,
        objectives: dto.objectives.trim(),
        organizationalCoverageJson: coverage,
        recordsCovered: dto.recordsCovered.trim(),
        reportingPeriodLabel: dto.reportingPeriodLabel?.trim() || null,
        auditCriteria: dto.auditCriteria.trim(),
        evaluationMethods: dto.evaluationMethods.trim(),
        applicablePolicies: dto.applicablePolicies.trim(),
        scopeLimitations: dto.scopeLimitations?.trim() || null,
        expectedDeliverables: dto.expectedDeliverables.trim(),
        createdById: actor.userId,
      });
    } else {
      record.objectives = dto.objectives.trim();
      record.organizationalCoverageJson = coverage;
      record.recordsCovered = dto.recordsCovered.trim();
      record.reportingPeriodLabel = dto.reportingPeriodLabel?.trim() || null;
      record.auditCriteria = dto.auditCriteria.trim();
      record.evaluationMethods = dto.evaluationMethods.trim();
      record.applicablePolicies = dto.applicablePolicies.trim();
      record.scopeLimitations = dto.scopeLimitations?.trim() || null;
      record.expectedDeliverables = dto.expectedDeliverables.trim();
    }
    const saved = await this.scopeRepo.save(record);
    assignment.historyJson = this.appendHistory(
      assignment.historyJson,
      actor,
      isUpdate ? 'SCOPE_UPDATED' : 'SCOPE_DEFINED',
      `Audit scope defined covering ${coverage.length} unit(s).`
    );
    await this.assignmentRepo.save(assignment);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: isUpdate ? 'AUDIT_SCOPE_UPDATED' : 'AUDIT_SCOPE_CREATED',
      resourceType: 'AuditScope',
      resourceId: saved.id,
      summary: `${isUpdate ? 'Updated' : 'Defined'} audit scope for assignment ${assignment.code}.`,
    });
    return saved;
  }

  async approveScope(assignmentId: string, actor: AuthenticatedUser) {
    const scope = await this.scopeRepo.findOne({ where: { assignmentId } });
    if (!scope) throw new NotFoundException('Audit scope has not been defined for this assignment.');
    if (scope.createdById === actor.userId) {
      throw new ForbiddenException('Segregation of duties: you cannot approve an audit scope that you authored.');
    }
    scope.approvedById = actor.userId;
    scope.approvedAt = new Date();
    const saved = await this.scopeRepo.save(scope);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_SCOPE_APPROVED',
      resourceType: 'AuditScope',
      resourceId: saved.id,
      summary: `Approved audit scope for assignment ${assignmentId}.`,
    });
    return saved;
  }

  // =========================================================================
  // 2. PERFORMANCE EVALUATIONS (READ-ONLY ON TARGETS)
  // =========================================================================
  async listEvaluations(actor: AuthenticatedUser, evaluationType?: string) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const rows = await this.evalRepo.find({ order: { createdAt: 'DESC' } });
    return rows.filter((e) => {
      if (!scope.unrestricted && !scope.allowedUnitIds.has(e.orgUnitId)) return false;
      if (evaluationType && e.evaluationType !== evaluationType.toUpperCase()) return false;
      return true;
    });
  }

  async createEvaluation(dto: CreatePerformanceEvaluationDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    this.assertUnitAuthorized(scope, dto.orgUnitId, 'record performance evaluation');

    const evalType = String(dto.evaluationType || '').toUpperCase();
    if (!['STRATEGIC_PLAN', 'KPI', 'OBJECTIVE', 'ACTION_PLAN'].includes(evalType)) {
      throw new BadRequestException('Evaluation type must be STRATEGIC_PLAN, KPI, OBJECTIVE, or ACTION_PLAN.');
    }
    if (!dto.observations?.trim() || !dto.recommendations?.trim()) {
      throw new BadRequestException('Evaluation observations and recommendations are required.');
    }

    // Verify target entity exists without modifying it
    if (evalType === 'STRATEGIC_PLAN') {
      const plan = await this.planRepo.findOne({ where: { id: dto.targetEntityId } });
      if (!plan) throw new BadRequestException('Target strategic plan was not found.');
    } else if (evalType === 'KPI') {
      const kpi = await this.kpiRepo.findOne({ where: { id: dto.targetEntityId } });
      if (!kpi) throw new BadRequestException('Target KPI was not found.');
    } else if (evalType === 'OBJECTIVE') {
      const obj = await this.objRepo.findOne({ where: { id: dto.targetEntityId } });
      if (!obj) throw new BadRequestException('Target strategic objective was not found.');
    } else if (evalType === 'ACTION_PLAN') {
      const ap = await this.actionPlanRepo.findOne({ where: { id: dto.targetEntityId } });
      if (!ap) throw new BadRequestException('Target action plan was not found.');
    }

    const code = `EVAL-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
    const saved = await this.evalRepo.save(
      this.evalRepo.create({
        id: uuid(),
        code,
        assignmentId: dto.assignmentId || null,
        evaluationType: evalType,
        targetEntityId: dto.targetEntityId,
        orgUnitId: dto.orgUnitId,
        reportingPeriodLabel: dto.reportingPeriodLabel?.trim() || null,
        rating: (dto.rating || 'SATISFACTORY').toUpperCase(),
        alignmentScore: dto.alignmentScore ?? null,
        verifiedActual: dto.verifiedActual?.trim() || null,
        reportedActual: dto.reportedActual?.trim() || null,
        calculationVerified: dto.calculationVerified ?? true,
        evidenceSufficient: dto.evidenceSufficient ?? true,
        observations: dto.observations.trim(),
        gapsIdentified: dto.gapsIdentified?.trim() || null,
        recommendations: dto.recommendations.trim(),
        evaluatorId: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PERFORMANCE_EVALUATION_RECORDED',
      resourceType: 'PerformanceEvaluation',
      resourceId: saved.id,
      summary: `Recorded ${evalType} evaluation ${saved.code} (${saved.rating}) without modifying source record.`,
    });
    return saved;
  }

  // =========================================================================
  // 3. REPORT INSPECTION (SEPARATE OBSERVATIONS, READ-ONLY ON ORIGINALS)
  // =========================================================================
  async listInspections(actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const rows = await this.inspectionRepo.find({ order: { inspectedAt: 'DESC' } });
    return scope.unrestricted ? rows : rows.filter((r) => scope.allowedUnitIds.has(r.orgUnitId));
  }

  async inspectReport(reportId: string, dto: InspectReportDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const report = await this.reportRepo.findOne({ where: { id: reportId } });
    if (!report) throw new NotFoundException('Performance report not found');
    this.assertUnitAuthorized(scope, report.orgUnitId, 'inspect performance reports');
    if (report.preparedById === actor.userId) {
      throw new ForbiddenException('Segregation of duties: you cannot inspect a report that you prepared.');
    }
    const outcome = String(dto.inspectionOutcome || '').toUpperCase();
    if (
      !['VERIFIED_COMPLETE', 'REQUIRES_FURTHER_REVIEW', 'INCONSISTENT_DATA', 'INSUFFICIENT_EVIDENCE'].includes(
        outcome
      )
    ) {
      throw new BadRequestException('Invalid inspection outcome.');
    }
    if (!dto.observations?.trim()) {
      throw new BadRequestException('Audit inspection observations are required.');
    }

    const existing = await this.inspectionRepo.findOne({ where: { reportId } });
    const historyEntry = {
      timestamp: new Date().toISOString(),
      inspectorId: actor.userId,
      inspectorName: actor.fullName,
      outcome,
      observations: dto.observations.trim(),
      flagged: Boolean(dto.flaggedForInvestigation || outcome !== 'VERIFIED_COMPLETE'),
    };
    const flagged = Boolean(dto.flaggedForInvestigation || outcome !== 'VERIFIED_COMPLETE');
    const saved = existing
      ? await this.inspectionRepo.save({
          ...existing,
          assignmentId: dto.assignmentId ?? existing.assignmentId,
          inspectionOutcome: outcome,
          completenessVerified: dto.completenessVerified ?? existing.completenessVerified,
          periodVerified: dto.periodVerified ?? existing.periodVerified,
          sourceConsistencyVerified: dto.sourceConsistencyVerified ?? existing.sourceConsistencyVerified,
          observations: dto.observations.trim(),
          inconsistenciesFound: dto.inconsistenciesFound?.trim() || null,
          flaggedForInvestigation: flagged,
          inspectorId: actor.userId,
          inspectedAt: new Date(),
          historyJson: [historyEntry, ...(existing.historyJson || [])],
        })
      : await this.inspectionRepo.save(
          this.inspectionRepo.create({
            id: uuid(),
            reportId: report.id,
            assignmentId: dto.assignmentId || null,
            orgUnitId: report.orgUnitId,
            inspectionOutcome: outcome,
            completenessVerified: dto.completenessVerified ?? true,
            periodVerified: dto.periodVerified ?? true,
            sourceConsistencyVerified: dto.sourceConsistencyVerified ?? true,
            observations: dto.observations.trim(),
            inconsistenciesFound: dto.inconsistenciesFound?.trim() || null,
            flaggedForInvestigation: flagged,
            inspectorId: actor.userId,
            inspectedAt: new Date(),
            historyJson: [historyEntry],
          })
        );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: flagged ? 'REPORT_FLAGGED_FOR_INVESTIGATION' : 'REPORT_INSPECTED',
      resourceType: 'ReportInspection',
      resourceId: saved.id,
      summary: `Inspected report ${report.code} -> ${outcome}${flagged ? ' (Flagged for investigation)' : ''}.`,
    });
    if (flagged) {
      await this.notifyRole(
        CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        'Report Flagged by Internal Audit',
        `${report.code} (${report.title}) was flagged for ${outcome.replace(/_/g, ' ')}: ${dto.observations.trim()}`,
        'WARNING',
        '/planning/reports'
      );
    }
    return saved;
  }

  // =========================================================================
  // 4. EVIDENCE VERIFICATION (FULL STATUSES & IMMUTABLE HISTORY)
  // =========================================================================
  async verifyEvidenceExtended(docId: string, dto: VerifyEvidenceExtendedDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Evidence document not found');
    this.assertUnitAuthorized(scope, doc.orgUnitId, 'verify evidence');
    if (doc.isConfidential && !scope.allowConfidential) {
      throw new ForbiddenException('Your active audit assignments do not authorize confidential evidence verification.');
    }
    if (doc.uploadedById === actor.userId) {
      throw new ForbiddenException('Segregation of duties: you cannot verify evidence that you uploaded.');
    }

    const comment = (dto.comments || '').trim();
    if (
      [
        VerificationStatus.REJECTED,
        VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        VerificationStatus.MISSING,
      ].includes(dto.status) &&
      comment.length < 5
    ) {
      throw new BadRequestException('Verification comments (at least 5 characters) are required for this decision.');
    }

    const prevStatus = doc.verificationStatus;
    doc.verificationStatus = dto.status;
    doc.verifiedById = actor.userId;
    doc.verifiedAt = new Date();
    doc.reviewComment = comment || null;
    if (comment) doc.notes = comment;
    const savedDoc = await this.docRepo.save(doc);

    const history = await this.evVerifRepo.save(
      this.evVerifRepo.create({
        id: uuid(),
        documentId: doc.id,
        linkedRecordType: dto.linkedRecordType || (doc.reportId ? 'REPORT' : doc.projectId ? 'PROJECT' : null),
        linkedRecordId: dto.linkedRecordId || doc.reportId || doc.projectId || null,
        decision: dto.status,
        auditorId: actor.userId,
        comments: comment || null,
        supportingObservations: dto.supportingObservations?.trim() || null,
        verifiedAt: new Date(),
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `EVIDENCE_${dto.status}`,
      resourceType: 'Document',
      resourceId: doc.id,
      summary: `Evidence "${doc.title}" marked ${dto.status} by ${actor.fullName}${comment ? ` — ${comment}` : ''}.`,
      previousValues: { verificationStatus: prevStatus },
      updatedValues: { verificationStatus: dto.status },
      modificationReason: comment || null,
    });

    if (dto.status === VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED || dto.status === VerificationStatus.REJECTED) {
      await this.notifyRole(
        CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
        dto.status === VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED
          ? 'Additional Evidence Requested by Internal Audit'
          : 'Evidence Rejected by Internal Audit',
        `"${doc.title}" requires attention: ${comment}`,
        'ACTION_REQUIRED',
        '/department/evidence/documents'
      );
    }

    return { document: savedDoc, verificationRecord: history };
  }

  async getEvidenceVerificationHistory(docId: string, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Evidence document not found');
    this.assertUnitAuthorized(scope, doc.orgUnitId, 'view evidence verification history');
    return this.evVerifRepo.find({ where: { documentId: docId }, order: { verifiedAt: 'DESC' } });
  }

  // =========================================================================
  // 5. AUDIT FINDINGS & MANAGEMENT RESPONSES
  // =========================================================================
  async listFindings(actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const rows = await this.findingRepo.find({ order: { createdAt: 'DESC' } });
    return scope.unrestricted ? rows : rows.filter((f) => scope.allowedUnitIds.has(f.orgUnitId));
  }

  async createFindingExtended(dto: CreateFindingExtendedDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    this.assertUnitAuthorized(scope, dto.orgUnitId, 'create audit findings');
    if (!dto.title?.trim() || !dto.description?.trim() || !dto.recommendation?.trim()) {
      throw new BadRequestException('Finding title, description, and recommendation are required.');
    }

    const findingDate = dto.findingDate
      ? assertIsoDate(dto.findingDate, 'Finding date')
      : new Date().toISOString().slice(0, 10);
    const responseDeadline = dto.responseDeadline
      ? assertIsoDate(dto.responseDeadline, 'Response deadline')
      : null;
    if (responseDeadline && responseDeadline < findingDate) {
      throw new BadRequestException('Response deadline cannot precede the finding date.');
    }

    const evidenceIds = Array.from(new Set((dto.supportingEvidenceIds || []).filter(Boolean)));
    for (const evId of evidenceIds) {
      const doc = await this.docRepo.findOne({ where: { id: evId } });
      if (!doc) throw new BadRequestException(`Supporting evidence ${evId} was not found.`);
    }

    const status = dto.status || FindingStatus.ISSUED;
    const code = `AUD-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
    const saved = await this.findingRepo.save(
      this.findingRepo.create({
        id: uuid(),
        code,
        title: dto.title.trim(),
        orgUnitId: dto.orgUnitId,
        assignmentId: dto.assignmentId || null,
        reportId: dto.reportId || null,
        relatedEntityType: dto.relatedEntityType || (dto.reportId ? 'REPORT' : null),
        relatedEntityId: dto.relatedEntityId || dto.reportId || null,
        findingCategory: (dto.findingCategory || 'COMPLIANCE').toUpperCase(),
        severity: dto.severity,
        status,
        description: dto.description.trim(),
        auditCriteria: dto.auditCriteria?.trim() || null,
        observedCondition: dto.observedCondition?.trim() || null,
        supportingEvidenceIdsJson: evidenceIds.length ? evidenceIds : null,
        rootCause: dto.rootCause?.trim() || null,
        riskImpact: dto.riskImpact?.trim() || null,
        recommendation: dto.recommendation.trim(),
        responsibleUnitId: dto.responsibleUnitId || dto.orgUnitId,
        assignedPersonId: dto.assignedPersonId || null,
        assignedPersonName: dto.assignedPersonName?.trim() || null,
        findingDate,
        responseDeadline,
        historyJson: this.appendHistory(null, actor, `FINDING_${status}`, `Created ${dto.severity} finding ${code}.`),
        auditorId: actor.userId,
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_FINDING_CREATED',
      resourceType: 'AuditFinding',
      resourceId: saved.id,
      summary: `Created ${dto.severity} audit finding ${saved.code}: ${saved.title}.`,
      updatedValues: { code: saved.code, severity: saved.severity, status: saved.status },
    });

    if (dto.severity === AuditSeverity.CRITICAL) {
      await this.notifyRole(
        CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
        'Critical Audit Finding Issued',
        `${saved.code}: ${saved.title}`,
        'WARNING',
        '/executive/risks'
      );
    }
    if (status !== FindingStatus.DRAFT) {
      await this.notifyRole(
        CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD,
        'New Audit Finding Issued',
        `${saved.code}: ${saved.title} requires management response.`,
        'ACTION_REQUIRED',
        '/dean'
      );
    }
    return saved;
  }

  async updateFinding(id: string, dto: UpdateFindingExtendedDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const finding = await this.findingRepo.findOne({ where: { id } });
    if (!finding) throw new NotFoundException('Audit finding not found');
    this.assertUnitAuthorized(scope, finding.orgUnitId, 'update audit finding');

    const prev = { status: finding.status, severity: finding.severity };

    if (dto.status === FindingStatus.RESOLVED || dto.status === FindingStatus.CLOSED) {
      const evidenceCount = (dto.supportingEvidenceIds || finding.supportingEvidenceIdsJson || []).length;
      const linkedActions = await this.caRepo.find({ where: { findingId: finding.id } });
      const verifiedActionWithEvidence = linkedActions.some(
        (ca) =>
          (ca.status === CorrectiveActionStatus.VERIFIED || ca.status === CorrectiveActionStatus.CLOSED) &&
          (ca.evidenceIdsJson?.length || 0) > 0
      );
      if (evidenceCount === 0 && !verifiedActionWithEvidence) {
        throw new BadRequestException(
          'A finding cannot be marked resolved or closed without supporting evidence and independent verification.'
        );
      }
      const unverifiedActions = linkedActions.filter(
        (ca) =>
          ca.status !== CorrectiveActionStatus.VERIFIED && ca.status !== CorrectiveActionStatus.CLOSED
      );
      if (unverifiedActions.length > 0) {
        throw new BadRequestException(
          `Cannot close finding while ${unverifiedActions.length} linked corrective action(s) remain unverified.`
        );
      }
      if (dto.status === FindingStatus.CLOSED) {
        finding.closedById = actor.userId;
        finding.closedAt = new Date();
      }
    }

    if (dto.title !== undefined) finding.title = dto.title.trim();
    if (dto.severity !== undefined) finding.severity = dto.severity;
    if (dto.status !== undefined) finding.status = dto.status;
    if (dto.description !== undefined) finding.description = dto.description.trim();
    if (dto.auditCriteria !== undefined) finding.auditCriteria = dto.auditCriteria.trim() || null;
    if (dto.observedCondition !== undefined) finding.observedCondition = dto.observedCondition.trim() || null;
    if (dto.supportingEvidenceIds !== undefined) finding.supportingEvidenceIdsJson = dto.supportingEvidenceIds;
    if (dto.rootCause !== undefined) finding.rootCause = dto.rootCause.trim() || null;
    if (dto.riskImpact !== undefined) finding.riskImpact = dto.riskImpact.trim() || null;
    if (dto.recommendation !== undefined) finding.recommendation = dto.recommendation.trim();
    if (dto.responseDeadline !== undefined) {
      finding.responseDeadline = dto.responseDeadline ? assertIsoDate(dto.responseDeadline, 'Response deadline') : null;
    }

    finding.historyJson = this.appendHistory(
      finding.historyJson,
      actor,
      `FINDING_${finding.status}`,
      dto.comment?.trim() || `Updated finding to ${finding.status}.`
    );
    const saved = await this.findingRepo.save(finding);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_FINDING_UPDATED',
      resourceType: 'AuditFinding',
      resourceId: saved.id,
      summary: `Updated finding ${saved.code} (${prev.status} -> ${saved.status}).`,
      previousValues: prev,
      updatedValues: { status: saved.status, severity: saved.severity },
      modificationReason: dto.comment?.trim() || null,
    });
    return saved;
  }

  async recordManagementResponse(id: string, dto: ManagementResponseDto, actor: AuthenticatedUser) {
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException(
        'Independence violation: Internal Auditors cannot record management responses on behalf of the audited organizational unit.'
      );
    }
    const scope = await this.getAuthorizedAuditScope(actor);
    const finding = await this.findingRepo.findOne({ where: { id } });
    if (!finding) throw new NotFoundException('Audit finding not found');
    this.assertUnitAuthorized(scope, finding.responsibleUnitId || finding.orgUnitId, 'respond to audit finding');

    const responseText = (dto.response || '').trim();
    if (responseText.length < 10) {
      throw new BadRequestException('Management response must be at least 10 characters.');
    }

    finding.managementResponse = responseText;
    finding.managementRespondedById = actor.userId;
    finding.managementRespondedAt = new Date();
    if (dto.assignedPersonName?.trim()) finding.assignedPersonName = dto.assignedPersonName.trim();
    if (
      [
        FindingStatus.OPEN,
        FindingStatus.ISSUED,
        FindingStatus.MANAGEMENT_RESPONSE_PENDING,
      ].includes(finding.status)
    ) {
      finding.status = FindingStatus.CORRECTIVE_ACTION_PENDING;
    }
    finding.historyJson = this.appendHistory(
      finding.historyJson,
      actor,
      'MANAGEMENT_RESPONSE_RECORDED',
      responseText
    );
    const saved = await this.findingRepo.save(finding);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'FINDING_MANAGEMENT_RESPONSE',
      resourceType: 'AuditFinding',
      resourceId: saved.id,
      summary: `Management response recorded for ${saved.code} by ${actor.fullName}.`,
    });
    await this.notifyRole(
      CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
      'New Management Response Received',
      `${actor.fullName} responded to finding ${saved.code}: ${saved.title}.`,
      'INFO',
      '/auditor/findings'
    );
    return saved;
  }

  // =========================================================================
  // 6. CORRECTIVE ACTIONS (INDEPENDENCE ENFORCED)
  // =========================================================================
  async listCorrectiveActions(actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const rows = await this.caRepo.find({ order: { createdAt: 'DESC' } });
    return scope.unrestricted ? rows : rows.filter((c) => scope.allowedUnitIds.has(c.orgUnitId));
  }

  async createCorrectiveActionExtended(dto: CreateCorrectiveActionExtendedDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const finding = await this.findingRepo.findOne({ where: { id: dto.findingId } });
    if (!finding) throw new NotFoundException('Related audit finding not found');
    this.assertUnitAuthorized(scope, dto.orgUnitId, 'assign corrective action');
    const dueDate = assertIsoDate(dto.dueDate, 'Due date');
    const startDate = dto.startDate ? assertIsoDate(dto.startDate, 'Start date') : null;
    if (startDate && dueDate < startDate) {
      throw new BadRequestException('Due date cannot precede start date.');
    }

    const saved = await this.caRepo.save(
      this.caRepo.create({
        id: uuid(),
        findingId: finding.id,
        orgUnitId: dto.orgUnitId,
        title: dto.title.trim(),
        actionDescription: dto.actionDescription?.trim() || null,
        expectedOutcome: dto.expectedOutcome?.trim() || null,
        assignedToUserId: dto.assignedToUserId || null,
        assignedToName: dto.assignedToName.trim(),
        startDate,
        dueDate,
        priority: (dto.priority || 'MEDIUM').toUpperCase(),
        progressPercent: 0,
        verificationStatus: 'PENDING',
        status: CorrectiveActionStatus.ASSIGNED,
        historyJson: this.appendHistory(null, actor, 'ACTION_ASSIGNED', `Assigned to ${dto.assignedToName} (due ${dueDate}).`),
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'CORRECTIVE_ACTION_CREATED',
      resourceType: 'CorrectiveAction',
      resourceId: saved.id,
      summary: `Created corrective action "${saved.title}" for finding ${finding.code} (due ${dueDate}).`,
    });
    return saved;
  }

  async submitCorrectiveActionImplementation(
    id: string,
    dto: SubmitCorrectiveImplementationDto,
    actor: AuthenticatedUser
  ) {
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException(
        'Independence violation: Internal Auditors cannot implement or mark unit corrective actions as completed on behalf of the responsible unit.'
      );
    }
    const scope = await this.getAuthorizedAuditScope(actor);
    const action = await this.caRepo.findOne({ where: { id } });
    if (!action) throw new NotFoundException('Corrective action not found');
    this.assertUnitAuthorized(scope, action.orgUnitId, 'update corrective action implementation');

    if (
      action.status === CorrectiveActionStatus.VERIFIED ||
      action.status === CorrectiveActionStatus.CLOSED
    ) {
      throw new BadRequestException('Verified and closed corrective actions cannot be altered.');
    }

    const evidenceIds = Array.from(
      new Set([...(dto.evidenceIds || []), ...(action.evidenceIdsJson || [])].filter(Boolean))
    );
    for (const evId of evidenceIds) {
      const doc = await this.docRepo.findOne({ where: { id: evId } });
      if (!doc) throw new BadRequestException(`Completion evidence ${evId} was not found.`);
      if (doc.orgUnitId !== action.orgUnitId) {
        throw new BadRequestException('Completion evidence must belong to the responsible organizational unit.');
      }
    }

    if (dto.submitForVerification) {
      const notes = (dto.completionNotes || action.completionNotes || '').trim();
      if (notes.length < 5) {
        throw new BadRequestException(
          'Completion notes (at least 5 characters) are required when submitting a corrective action for verification.'
        );
      }
      if (evidenceIds.length === 0) {
        throw new BadRequestException(
          'At least one supporting completion evidence document is required before submitting for auditor verification.'
        );
      }
      action.status = CorrectiveActionStatus.SUBMITTED_FOR_VERIFICATION;
      action.progressPercent = 100;
      action.completionDate = new Date().toISOString().slice(0, 10);
      action.submittedById = actor.userId;
      action.submittedAt = new Date();
      action.verificationStatus = 'UNDER_REVIEW';
    } else {
      action.status = CorrectiveActionStatus.IN_PROGRESS;
      if (dto.progressPercent !== undefined) action.progressPercent = dto.progressPercent;
    }

    if (dto.completionNotes !== undefined) action.completionNotes = dto.completionNotes.trim() || null;
    if (evidenceIds.length) action.evidenceIdsJson = evidenceIds;
    action.historyJson = this.appendHistory(
      action.historyJson,
      actor,
      dto.submitForVerification ? 'SUBMITTED_FOR_VERIFICATION' : 'IMPLEMENTATION_PROGRESS_UPDATED',
      dto.completionNotes?.trim() || `Progress updated to ${action.progressPercent}%.`
    );

    const saved = await this.caRepo.save(action);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: dto.submitForVerification ? 'CORRECTIVE_ACTION_SUBMITTED' : 'CORRECTIVE_ACTION_UPDATED',
      resourceType: 'CorrectiveAction',
      resourceId: saved.id,
      summary: `${actor.fullName} ${dto.submitForVerification ? 'submitted for verification' : 'updated progress on'} "${saved.title}".`,
    });
    if (dto.submitForVerification) {
      await this.notifyRole(
        CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
        'Corrective Action Submitted for Verification',
        `"${saved.title}" was submitted with completion evidence and awaits independent verification.`,
        'ACTION_REQUIRED',
        '/auditor/corrective/completed'
      );
    }
    return saved;
  }

  async verifyCorrectiveAction(id: string, dto: VerifyCorrectiveActionDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const action = await this.caRepo.findOne({ where: { id } });
    if (!action) throw new NotFoundException('Corrective action not found');
    this.assertUnitAuthorized(scope, action.orgUnitId, 'verify corrective action');

    if (action.submittedById === actor.userId || action.assignedToUserId === actor.userId) {
      throw new ForbiddenException(
        'Segregation of duties: you cannot verify a corrective action that you implemented or were assigned to execute.'
      );
    }

    const decision = String(dto.decision || '').toUpperCase();
    if (!['VERIFIED', 'CLOSED', 'RETURNED_FOR_ACTION'].includes(decision)) {
      throw new BadRequestException('Decision must be VERIFIED, CLOSED, or RETURNED_FOR_ACTION.');
    }
    const remarks = (dto.remarks || '').trim();
    if (decision === 'RETURNED_FOR_ACTION' && remarks.length < 5) {
      throw new BadRequestException('Remarks (at least 5 characters) are required when returning a corrective action.');
    }

    if (decision === 'VERIFIED' || decision === 'CLOSED') {
      if (!action.evidenceIdsJson || action.evidenceIdsJson.length === 0) {
        throw new BadRequestException(
          'Corrective action cannot be verified or closed without attached completion evidence.'
        );
      }
      if (
        ![
          CorrectiveActionStatus.SUBMITTED_FOR_VERIFICATION,
          CorrectiveActionStatus.COMPLETED,
          CorrectiveActionStatus.VERIFIED,
        ].includes(action.status)
      ) {
        throw new BadRequestException(
          'Corrective action must be submitted for verification by the responsible unit before independent auditor closure.'
        );
      }
      action.status = decision === 'CLOSED' ? CorrectiveActionStatus.CLOSED : CorrectiveActionStatus.VERIFIED;
      action.verificationStatus = 'VERIFIED';
      action.verifiedById = actor.userId;
      action.verifiedAt = new Date();
    } else {
      action.status = CorrectiveActionStatus.RETURNED_FOR_ACTION;
      action.verificationStatus = 'RETURNED';
    }

    if (remarks) action.auditorRemarks = remarks;
    action.historyJson = this.appendHistory(
      action.historyJson,
      actor,
      `AUDITOR_${decision}`,
      remarks || `Marked ${decision} by ${actor.fullName}.`
    );
    const saved = await this.caRepo.save(action);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `CORRECTIVE_ACTION_${decision}`,
      resourceType: 'CorrectiveAction',
      resourceId: saved.id,
      summary: `Auditor ${actor.fullName} set corrective action "${saved.title}" to ${decision}.`,
      modificationReason: remarks || null,
    });
    if (decision === 'RETURNED_FOR_ACTION') {
      await this.notifyRole(
        CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
        'Corrective Action Returned by Audit',
        `"${saved.title}" was returned for further action: ${remarks}`,
        'ACTION_REQUIRED',
        '/department'
      );
    }
    return saved;
  }

  // =========================================================================
  // 7. AUDIT TRAIL (READ-ONLY: ACTIVITY, MODIFICATIONS, APPROVALS)
  // =========================================================================
  async getAuditTrail(
    tab: 'activity' | 'modifications' | 'approvals',
    filters?: { search?: string; action?: string; from?: string; to?: string }
  ) {
    const q = (filters?.search || '').trim().toLowerCase();
    const withinRange = (dt: Date | string) => {
      const iso = new Date(dt).toISOString().slice(0, 10);
      if (filters?.from && iso < filters.from) return false;
      if (filters?.to && iso > filters.to) return false;
      return true;
    };

    if (tab === 'approvals') {
      const [reviews, planVersions, auditReportVersions, logs] = await Promise.all([
        this.reportReviewRepo ? this.reportReviewRepo.find({ order: { reviewedAt: 'DESC' }, take: 200 }) : Promise.resolve([]),
        this.planVerRepo ? this.planVerRepo.find({ order: { createdAt: 'DESC' }, take: 150 }) : Promise.resolve([]),
        this.auditReportVerRepo.find({ order: { createdAt: 'DESC' }, take: 150 }),
        this.logRepo.find({ order: { createdAt: 'DESC' }, take: 300 }),
      ]);
      const users = this.userRepo ? await this.userRepo.find() : [];
      const userById = new Map(users.map((u) => [u.id, u.fullName]));

      const approvalItems = [
        ...reviews.map((r) => ({
          id: `rev-${r.id}`,
          recordType: 'PerformanceReport',
          recordId: r.reportId,
          decision: r.decision,
          reviewerName: userById.get(r.reviewerId) || r.reviewerId,
          timestamp: r.reviewedAt,
          comments: r.comment || 'Decision recorded',
          transition: `Reviewed -> ${r.decision}`,
        })),
        ...planVersions.map((pv) => ({
          id: `spv-${pv.id}`,
          recordType: 'StrategicPlan',
          recordId: pv.strategicPlanId,
          decision: pv.status,
          reviewerName: userById.get(pv.changedById) || pv.changedById,
          timestamp: pv.createdAt,
          comments: pv.remarks || `Version ${pv.versionLabel}`,
          transition: `Plan ${pv.versionLabel} -> ${pv.status}`,
        })),
        ...auditReportVersions.map((arv) => ({
          id: `arv-${arv.id}`,
          recordType: 'AuditReport',
          recordId: arv.auditReportId,
          decision: arv.status,
          reviewerName: userById.get(arv.changedById) || arv.changedById,
          timestamp: arv.createdAt,
          comments: arv.comment || `Version ${arv.versionNumber}`,
          transition: `Audit Report v${arv.versionNumber} -> ${arv.status}`,
        })),
        ...logs
          .filter((l) => /(APPROV|REJECT|RETURN|SUBMIT|VERIF|CLOSE|DECISION)/i.test(l.action))
          .map((l) => ({
            id: `log-${l.id}`,
            recordType: l.resourceType,
            recordId: l.resourceId || '—',
            decision: l.action,
            reviewerName: l.actorName,
            timestamp: l.createdAt,
            comments: l.summary,
            transition: l.action,
          })),
      ]
        .filter((item) => withinRange(item.timestamp))
        .filter((item) =>
          !q
            ? true
            : item.recordType.toLowerCase().includes(q) ||
              item.decision.toLowerCase().includes(q) ||
              item.reviewerName.toLowerCase().includes(q) ||
              item.comments.toLowerCase().includes(q)
        )
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return approvalItems;
    }

    const logs = await this.logRepo.find({ order: { createdAt: 'DESC' }, take: 300 });
    if (tab === 'modifications') {
      return logs
        .filter((l) =>
          /(CREATE|UPDATE|EDIT|MODIFY|VERSION|REVISE|SUSPEND|ROLE|SETTINGS)/i.test(l.action) ||
          l.previousValuesJson ||
          l.updatedValuesJson
        )
        .filter((l) => withinRange(l.createdAt))
        .filter((l) =>
          !q
            ? true
            : l.actorName.toLowerCase().includes(q) ||
              l.resourceType.toLowerCase().includes(q) ||
              l.action.toLowerCase().includes(q) ||
              l.summary.toLowerCase().includes(q)
        );
    }

    // activity tab: combine audit logs + login history
    const logins = this.loginRepo ? await this.loginRepo.find({ order: { createdAt: 'DESC' }, take: 100 }) : [];
    const combined = [
      ...logs.map((l) => ({
        id: l.id,
        source: 'SYSTEM',
        actorName: l.actorName,
        action: l.action,
        resourceType: l.resourceType,
        resourceId: l.resourceId,
        summary: l.summary,
        ipAddress: l.ipAddress || 'Internal',
        createdAt: l.createdAt,
      })),
      ...logins.map((lh) => ({
        id: `lh-${lh.id}`,
        source: 'AUTH',
        actorName: lh.email,
        action: lh.success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
        resourceType: 'AuthSession',
        resourceId: lh.userId || null,
        summary: lh.success ? `Authenticated session for ${lh.email}` : `Failed login: ${lh.failureReason || 'Invalid credentials'}`,
        ipAddress: lh.ipAddress || 'Unknown',
        createdAt: lh.createdAt,
      })),
    ]
      .filter((item) => withinRange(item.createdAt))
      .filter((item) => (filters?.action && filters.action !== 'ALL' ? item.action === filters.action : true))
      .filter((item) =>
        !q
          ? true
          : item.actorName.toLowerCase().includes(q) ||
            item.action.toLowerCase().includes(q) ||
            item.resourceType.toLowerCase().includes(q) ||
            item.summary.toLowerCase().includes(q)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return combined;
  }

  // =========================================================================
  // 8. FORMAL AUDIT REPORTS (DRAFT -> SUBMIT -> INDEPENDENT REVIEW -> EXPORT)
  // =========================================================================
  async listAuditReports(actor: AuthenticatedUser) {
    const reports = await this.auditReportRepo.find({ order: { createdAt: 'DESC' } });
    if (
      actor.roles.some((r) =>
        [
          CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
          CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
          CoreActorRole.SYSTEM_ADMINISTRATOR,
        ].includes(r)
      )
    ) {
      return reports;
    }
    const scope = await this.getAuthorizedAuditScope(actor);
    return reports.filter(
      (r) =>
        r.preparedById === actor.userId ||
        (r.coveredOrgUnitIdsJson || []).some((uid) => scope.allowedUnitIds.has(uid))
    );
  }

  async saveAuditReport(dto: SaveAuditReportDto, actor: AuthenticatedUser) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const covered = Array.from(new Set((dto.coveredOrgUnitIds || []).filter(Boolean)));
    if (!covered.length) throw new BadRequestException('Select at least one organizational unit covered by the audit report.');
    for (const uid of covered) {
      this.assertUnitAuthorized(scope, uid, 'create audit report');
    }

    const findingIds = Array.from(new Set((dto.findingIds || []).filter(Boolean)));
    const findings = findingIds.length ? await this.findingRepo.find() : [];
    const selectedFindings = findings.filter((f) => findingIds.includes(f.id));
    const severitySummary = {
      critical: selectedFindings.filter((f) => f.severity === AuditSeverity.CRITICAL).length,
      high: selectedFindings.filter((f) => f.severity === AuditSeverity.HIGH).length,
      medium: selectedFindings.filter((f) => f.severity === AuditSeverity.MEDIUM).length,
      low: selectedFindings.filter((f) => f.severity === AuditSeverity.LOW).length,
    };

    return this.dataSource.transaction(async (em) => {
      let report: AuditReportEntity;
      if (dto.id) {
        const existing = await em.findOne(AuditReportEntity, { where: { id: dto.id } });
        if (!existing) throw new NotFoundException('Audit report not found');
        if (![AuditReportStatus.DRAFT, AuditReportStatus.RETURNED_FOR_CORRECTION].includes(existing.status)) {
          throw new BadRequestException(
            `Audit reports in status ${existing.status} are locked and cannot be edited until returned for correction.`
          );
        }
        Object.assign(existing, {
          title: dto.title.trim(),
          auditType: dto.auditType.toUpperCase(),
          assignmentId: dto.assignmentId || null,
          auditPeriod: dto.auditPeriod.trim(),
          auditObjectives: dto.auditObjectives.trim(),
          auditScope: dto.auditScope.trim(),
          coveredOrgUnitIdsJson: covered,
          methodology: dto.methodology.trim(),
          evaluationCriteria: dto.evaluationCriteria.trim(),
          inspectedRecordsSummary: dto.inspectedRecordsSummary.trim(),
          executiveSummary: dto.executiveSummary.trim(),
          keyObservations: dto.keyObservations.trim(),
          findingIdsJson: findingIds.length ? findingIds : null,
          severitySummaryJson: severitySummary,
          riskImpactAnalysis: dto.riskImpactAnalysis.trim(),
          recommendations: dto.recommendations.trim(),
          managementResponsesSummary: dto.managementResponsesSummary?.trim() || null,
          correctiveActionSummary: dto.correctiveActionSummary?.trim() || null,
          conclusion: dto.conclusion.trim(),
          supportingEvidenceIdsJson: dto.supportingEvidenceIds?.length ? dto.supportingEvidenceIds : null,
          versionNumber: Number(existing.versionNumber || 1) + 1,
        });
        report = await em.save(existing);
      } else {
        const code = `ARPT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
        report = await em.save(
          em.create(AuditReportEntity, {
            id: uuid(),
            code,
            title: dto.title.trim(),
            auditType: dto.auditType.toUpperCase(),
            assignmentId: dto.assignmentId || null,
            auditPeriod: dto.auditPeriod.trim(),
            auditObjectives: dto.auditObjectives.trim(),
            auditScope: dto.auditScope.trim(),
            coveredOrgUnitIdsJson: covered,
            methodology: dto.methodology.trim(),
            evaluationCriteria: dto.evaluationCriteria.trim(),
            inspectedRecordsSummary: dto.inspectedRecordsSummary.trim(),
            executiveSummary: dto.executiveSummary.trim(),
            keyObservations: dto.keyObservations.trim(),
            findingIdsJson: findingIds.length ? findingIds : null,
            severitySummaryJson: severitySummary,
            riskImpactAnalysis: dto.riskImpactAnalysis.trim(),
            recommendations: dto.recommendations.trim(),
            managementResponsesSummary: dto.managementResponsesSummary?.trim() || null,
            correctiveActionSummary: dto.correctiveActionSummary?.trim() || null,
            conclusion: dto.conclusion.trim(),
            supportingEvidenceIdsJson: dto.supportingEvidenceIds?.length ? dto.supportingEvidenceIds : null,
            status: AuditReportStatus.DRAFT,
            versionNumber: 1,
            preparedById: actor.userId,
          })
        );
      }

      await em.save(
        em.create(AuditReportVersionEntity, {
          id: uuid(),
          auditReportId: report.id,
          versionNumber: report.versionNumber,
          status: report.status,
          snapshotJson: report as unknown as Record<string, unknown>,
          changedById: actor.userId,
          comment: dto.id ? 'Draft updated' : 'Initial draft created',
        })
      );
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: dto.id ? 'AUDIT_REPORT_UPDATED' : 'AUDIT_REPORT_CREATED',
        resourceType: 'AuditReport',
        resourceId: report.id,
        summary: `${dto.id ? 'Updated' : 'Created'} audit report ${report.code} (v${report.versionNumber}).`,
      });
      return report;
    });
  }

  async submitAuditReport(id: string, actor: AuthenticatedUser) {
    const report = await this.auditReportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Audit report not found');
    if (![AuditReportStatus.DRAFT, AuditReportStatus.RETURNED_FOR_CORRECTION].includes(report.status)) {
      throw new BadRequestException(`Cannot submit audit report from status ${report.status}.`);
    }
    report.status = AuditReportStatus.SUBMITTED_FOR_REVIEW;
    report.submittedAt = new Date();
    const saved = await this.auditReportRepo.save(report);

    await this.auditReportVerRepo.save(
      this.auditReportVerRepo.create({
        id: uuid(),
        auditReportId: saved.id,
        versionNumber: saved.versionNumber,
        status: saved.status,
        snapshotJson: saved as unknown as Record<string, unknown>,
        changedById: actor.userId,
        comment: 'Submitted for authorized institutional review',
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_REPORT_SUBMITTED',
      resourceType: 'AuditReport',
      resourceId: saved.id,
      summary: `Submitted audit report ${saved.code} for authorized institutional review.`,
    });
    await this.notifyRole(
      CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
      'Internal Audit Report Submitted for Review',
      `${saved.code}: ${saved.title} (${saved.auditPeriod}) awaits executive review.`,
      'ACTION_REQUIRED',
      '/executive'
    );
    return saved;
  }

  async reviewAuditReport(id: string, dto: ReviewAuditReportDto, actor: AuthenticatedUser) {
    const report = await this.auditReportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Audit report not found');
    if (report.preparedById === actor.userId) {
      throw new ForbiddenException('Segregation of duties: you cannot review or approve an audit report that you authored.');
    }
    if (report.status !== AuditReportStatus.SUBMITTED_FOR_REVIEW && dto.decision !== AuditReportStatus.PUBLISHED) {
      throw new BadRequestException('Only submitted audit reports can be reviewed or returned.');
    }
    const comment = (dto.comment || '').trim();
    if (dto.decision === AuditReportStatus.RETURNED_FOR_CORRECTION && comment.length < 5) {
      throw new BadRequestException('Review comment (at least 5 characters) is required when returning an audit report.');
    }
    if (
      (dto.decision === AuditReportStatus.APPROVED || dto.decision === AuditReportStatus.PUBLISHED) &&
      !(actor.permissions || []).includes('audit_reports:approve')
    ) {
      throw new ForbiddenException('Approving or publishing an audit report requires audit_reports:approve permission.');
    }

    report.status = dto.decision;
    report.reviewedById = actor.userId;
    report.reviewedAt = new Date();
    report.reviewComment = comment || null;
    if (dto.decision === AuditReportStatus.APPROVED || dto.decision === AuditReportStatus.PUBLISHED) {
      report.approvedById = actor.userId;
      report.approvedAt = new Date();
    }
    const saved = await this.auditReportRepo.save(report);

    await this.auditReportVerRepo.save(
      this.auditReportVerRepo.create({
        id: uuid(),
        auditReportId: saved.id,
        versionNumber: saved.versionNumber,
        status: saved.status,
        snapshotJson: saved as unknown as Record<string, unknown>,
        changedById: actor.userId,
        comment: comment || `Decision: ${dto.decision}`,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `AUDIT_REPORT_${dto.decision}`,
      resourceType: 'AuditReport',
      resourceId: saved.id,
      summary: `Audit report ${saved.code} set to ${dto.decision} by ${actor.fullName}.`,
      modificationReason: comment || null,
    });
    await this.notifyRole(
      CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
      `Audit Report ${dto.decision === AuditReportStatus.RETURNED_FOR_CORRECTION ? 'Returned' : 'Approved'}`,
      `${saved.code} (${saved.title}) was ${dto.decision.toLowerCase().replace(/_/g, ' ')} by ${actor.fullName}.`,
      dto.decision === AuditReportStatus.RETURNED_FOR_CORRECTION ? 'ACTION_REQUIRED' : 'SUCCESS',
      '/auditor/reports/audit'
    );
    return saved;
  }

  async getAuditReportVersions(id: string) {
    return this.auditReportVerRepo.find({
      where: { auditReportId: id },
      order: { versionNumber: 'DESC', createdAt: 'DESC' },
    });
  }

  async exportAuditReport(id: string, format: 'pdf' | 'xlsx' | 'csv', res: Response, actor: AuthenticatedUser) {
    const report = await this.auditReportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Audit report not found');

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_REPORT_EXPORTED',
      resourceType: 'AuditReport',
      resourceId: report.id,
      summary: `Exported audit report ${report.code} as ${format.toUpperCase()}.`,
    });

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${report.code}.pdf"`);
      const doc = new PDFDocument({ margin: 48 });
      doc.pipe(res);
      doc.fontSize(12).fillColor('#1166A5').text('HARAMAYA UNIVERSITY — INTERNAL AUDIT & EVALUATION');
      doc.moveDown(0.3);
      doc.fontSize(16).fillColor('#12324D').text(report.title);
      doc.fontSize(10).fillColor('#64748B').text(
        `Code: ${report.code} | Type: ${report.auditType} | Period: ${report.auditPeriod} | Status: ${report.status} | v${report.versionNumber}`
      );
      doc.moveDown();
      const sections: Array<[string, string]> = [
        ['1. Audit Objectives', report.auditObjectives],
        ['2. Audit Scope', report.auditScope],
        ['3. Methodology & Evaluation Criteria', `${report.methodology}\nCriteria: ${report.evaluationCriteria}`],
        ['4. Records & Documents Inspected', report.inspectedRecordsSummary],
        ['5. Executive Summary', report.executiveSummary],
        ['6. Key Observations', report.keyObservations],
        ['7. Risk & Impact Analysis', report.riskImpactAnalysis],
        ['8. Recommendations', report.recommendations],
        ['9. Management Responses & Corrective Actions', `${report.managementResponsesSummary || '—'}\n${report.correctiveActionSummary || ''}`],
        ['10. Conclusion', report.conclusion],
      ];
      for (const [heading, body] of sections) {
        doc.fontSize(11).fillColor('#12324D').text(heading, { underline: true });
        doc.fontSize(10).fillColor('#334155').text(body || '—');
        doc.moveDown(0.5);
      }
      doc.end();
      return;
    }

    const row = [
      {
        Code: report.code,
        Title: report.title,
        Type: report.auditType,
        Period: report.auditPeriod,
        Status: report.status,
        Version: report.versionNumber,
        Objectives: report.auditObjectives,
        Scope: report.auditScope,
        ExecutiveSummary: report.executiveSummary,
        Recommendations: report.recommendations,
        Conclusion: report.conclusion,
      },
    ];

    if (format === 'csv') {
      const ws = XLSX.utils.json_to_sheet(row);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${report.code}.csv"`);
      res.send(XLSX.utils.sheet_to_csv(ws));
      return;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(row);
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Report');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${report.code}.xlsx"`);
    res.send(buffer);
  }

  // =========================================================================
  // 9. AUDITOR DASHBOARD METRICS, CHARTS, FILTERS & PANELS
  // =========================================================================
  async getAuditorDashboardMetrics(
    actor: AuthenticatedUser,
    filters?: {
      academicYearId?: string;
      strategicPeriodId?: string;
      reportingPeriod?: string;
      orgUnitId?: string;
      assignmentId?: string;
      severity?: string;
      status?: string;
    }
  ) {
    const scope = await this.getAuthorizedAuditScope(actor);
    const today = new Date().toISOString().slice(0, 10);
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

    const [
      allUnits,
      allPeriods,
      allReports,
      allInspections,
      allFindings,
      allActions,
      allDocs,
      allEvaluations,
      allSchedules,
      notifications,
    ] = await Promise.all([
      this.orgUnitRepo.find(),
      this.rpRepo.find(),
      this.reportRepo.find(),
      this.inspectionRepo.find({ order: { inspectedAt: 'DESC' } }),
      this.findingRepo.find({ order: { createdAt: 'DESC' } }),
      this.caRepo.find({ order: { createdAt: 'DESC' } }),
      this.docRepo.find({ order: { uploadedAt: 'DESC' } }),
      this.evalRepo.find({ order: { createdAt: 'DESC' } }),
      this.scheduleRepo.find({ order: { plannedStartDate: 'DESC' } }),
      this.notifRepo.find({
        where: { targetRole: CoreActorRole.INTERNAL_AUDITOR_EVALUATOR },
        order: { createdAt: 'DESC' },
        take: 25,
      }),
    ]);

    const unitScopeCheck = (orgUnitId: string) => {
      if (!scope.unrestricted && !scope.allowedUnitIds.has(orgUnitId)) return false;
      if (filters?.orgUnitId && filters.orgUnitId !== 'all' && orgUnitId !== filters.orgUnitId) return false;
      return true;
    };

    const periods = allPeriods.filter((p) => {
      if (filters?.academicYearId && filters.academicYearId !== 'all' && p.academicYearId !== filters.academicYearId) {
        return false;
      }
      if (filters?.strategicPeriodId && filters.strategicPeriodId !== 'all' && p.strategicPeriodId !== filters.strategicPeriodId) {
        return false;
      }
      if (filters?.reportingPeriod && filters.reportingPeriod !== 'all' && p.name !== filters.reportingPeriod) {
        return false;
      }
      return true;
    });
    const periodNames = new Set(periods.map((p) => p.name));

    const reports = allReports.filter((r) => {
      if (!unitScopeCheck(r.orgUnitId)) return false;
      if (filters?.reportingPeriod && filters.reportingPeriod !== 'all' && r.reportingPeriodLabel !== filters.reportingPeriod) {
        return false;
      }
      if ((filters?.academicYearId && filters.academicYearId !== 'all') || (filters?.strategicPeriodId && filters.strategicPeriodId !== 'all')) {
        if (r.reportingPeriodLabel && periodNames.size && !periodNames.has(r.reportingPeriodLabel)) return false;
      }
      return true;
    });

    const reportIds = new Set(reports.map((r) => r.id));
    const inspections = allInspections.filter((i) => unitScopeCheck(i.orgUnitId) && reportIds.has(i.reportId));
    const inspectedReportIds = new Set(inspections.map((i) => i.reportId));

    const findings = allFindings.filter((f) => {
      if (!unitScopeCheck(f.orgUnitId)) return false;
      if (filters?.assignmentId && filters.assignmentId !== 'all' && f.assignmentId !== filters.assignmentId) return false;
      if (filters?.severity && filters.severity !== 'all' && f.severity !== filters.severity.toUpperCase()) return false;
      if (filters?.status && filters.status !== 'all' && f.status !== filters.status.toUpperCase()) return false;
      return true;
    });

    const findingIds = new Set(findings.map((f) => f.id));
    const actions = allActions.filter((a) => {
      if (!unitScopeCheck(a.orgUnitId)) return false;
      if (filters?.assignmentId && filters.assignmentId !== 'all' && !findingIds.has(a.findingId)) return false;
      return true;
    });

    const docs = allDocs.filter((d) => {
      if (!unitScopeCheck(d.orgUnitId)) return false;
      if (d.isConfidential && !scope.allowConfidential) return false;
      return true;
    });

    const assignments = scope.assignments.filter((a) => {
      if (filters?.orgUnitId && filters.orgUnitId !== 'all' && a.orgUnitId !== filters.orgUnitId) return false;
      if (filters?.assignmentId && filters.assignmentId !== 'all' && a.id !== filters.assignmentId) return false;
      return true;
    });

    const evaluations = allEvaluations.filter((e) => {
      if (!unitScopeCheck(e.orgUnitId)) return false;
      if (filters?.assignmentId && filters.assignmentId !== 'all' && e.assignmentId !== filters.assignmentId) return false;
      return true;
    });

    // Reporting compliance rate from applicable reporting obligations
    const reportingUnits = allUnits.filter(
      (u) =>
        u.isActive &&
        [OrgUnitType.COLLEGE, OrgUnitType.DIRECTORATE, OrgUnitType.DEPARTMENT].includes(u.type) &&
        unitScopeCheck(u.id)
    );
    const activeObligationPeriods = periods.filter(
      (p) => p.periodType !== ReportingPeriodType.STRATEGIC && p.status !== PeriodStatus.UPCOMING
    );
    let totalObligations = 0;
    let compliantObligations = 0;
    const complianceByUnit = reportingUnits.map((unit) => {
      let unitObligations = 0;
      let unitMet = 0;
      for (const period of activeObligationPeriods) {
        unitObligations += 1;
        totalObligations += 1;
        const unitReport = allReports.find(
          (r) =>
            r.orgUnitId === unit.id &&
            r.reportingPeriodLabel === period.name &&
            r.status !== ReportStatus.DRAFT
        );
        const onTime =
          unitReport &&
          (!unitReport.submittedAt ||
            new Date(unitReport.submittedAt).toISOString().slice(0, 10) <= period.submissionDeadline);
        if (onTime) {
          unitMet += 1;
          compliantObligations += 1;
        }
      }
      const rate = unitObligations ? Number(((unitMet / unitObligations) * 100).toFixed(1)) : 100;
      return {
        orgUnitId: unit.id,
        orgUnitName: unit.name,
        code: unit.code,
        obligations: unitObligations,
        met: unitMet,
        complianceRate: rate,
      };
    });

    const reportingComplianceRate = totalObligations
      ? Number(((compliantObligations / totalObligations) * 100).toFixed(1))
      : 0;

    const totalReportsReviewed = inspections.length;
    const pendingAuditReviews = reports.filter(
      (r) =>
        [ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW, ReportStatus.RESUBMITTED].includes(r.status) &&
        !inspectedReportIds.has(r.id)
    ).length;
    const verifiedReports = inspections.filter((i) => i.inspectionOutcome === 'VERIFIED_COMPLETE').length;
    const reportsRequiringFurtherReview = inspections.filter(
      (i) => i.inspectionOutcome !== 'VERIFIED_COMPLETE' || i.flaggedForInvestigation
    ).length;

    const criticalFindings = findings.filter((f) => f.severity === AuditSeverity.CRITICAL).length;
    const majorFindings = findings.filter((f) => f.severity === AuditSeverity.HIGH).length;
    const minorFindings = findings.filter(
      (f) => f.severity === AuditSeverity.MEDIUM || f.severity === AuditSeverity.LOW
    ).length;

    const isOverdueAction = (a: CorrectiveActionEntity) =>
      a.status === CorrectiveActionStatus.OVERDUE ||
      (a.dueDate < today &&
        a.status !== CorrectiveActionStatus.VERIFIED &&
        a.status !== CorrectiveActionStatus.CLOSED);

    const overdueCorrectiveActions = actions.filter(isOverdueAction).length;
    const pendingCorrectiveActions = actions.filter(
      (a) =>
        !isOverdueAction(a) &&
        a.status !== CorrectiveActionStatus.VERIFIED &&
        a.status !== CorrectiveActionStatus.CLOSED
    ).length;

    const evidencePendingVerification = docs.filter((d) =>
      [
        VerificationStatus.PENDING,
        VerificationStatus.UNDER_REVIEW,
        VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
      ].includes(d.verificationStatus)
    ).length;
    const verifiedEvidence = docs.filter((d) => d.verificationStatus === VerificationStatus.VERIFIED).length;
    const completedAuditAssignments = assignments.filter(
      (a) => a.status === AuditAssignmentStatus.COMPLETED
    ).length;

    return {
      kpis: {
        totalReportsReviewed,
        pendingAuditReviews,
        verifiedReports,
        reportsRequiringFurtherReview,
        totalAuditFindings: findings.length,
        criticalFindings,
        majorFindings,
        minorFindings,
        pendingCorrectiveActions,
        overdueCorrectiveActions,
        evidencePendingVerification,
        verifiedEvidence,
        reportingComplianceRate,
        compliantObligations,
        totalObligations,
        completedAuditAssignments,
        totalAuditAssignments: assignments.length,
      },
      complianceByUnit,
      schedulesCount: allSchedules.length,
      evaluationsCount: evaluations.length,
      notificationsCount: notifications.filter((n) => !n.isRead).length,
      approachingDeadlines: actions.filter(
        (a) =>
          a.dueDate >= today &&
          a.dueDate <= in14Days &&
          a.status !== CorrectiveActionStatus.VERIFIED &&
          a.status !== CorrectiveActionStatus.CLOSED
      ),
    };
  }
}

@ApiTags('Internal Audit & Evaluation')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get('schedules')
  @RequirePermissions({ resource: 'audit_planning', action: 'view' })
  listSchedules(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listSchedules(user);
  }

  @Post('schedules')
  @RequirePermissions({ resource: 'audit_planning', action: 'create' })
  createSchedule(@Body() dto: CreateAuditScheduleDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createSchedule(dto, user);
  }

  @Patch('schedules/:id')
  @RequirePermissions({ resource: 'audit_planning', action: 'update' })
  updateSchedule(
    @Param('id') id: string,
    @Body() dto: UpdateAuditScheduleDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateSchedule(id, dto, user);
  }

  @Get('assignments')
  @RequirePermissions({ resource: 'audit_planning', action: 'view' })
  listAssignments(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listAssignments(user);
  }

  @Post('assignments')
  @RequirePermissions({ resource: 'audit_planning', action: 'create' })
  createAssignment(@Body() dto: CreateAuditAssignmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createAssignment(dto, user);
  }

  @Patch('assignments/:id')
  @RequirePermissions({ resource: 'audit_planning', action: 'update' })
  updateAssignment(
    @Param('id') id: string,
    @Body() dto: UpdateAuditAssignmentDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateAssignment(id, dto, user);
  }

  @Post('assignments/:id/scope')
  @RequirePermissions({ resource: 'audit_planning', action: 'update' })
  saveScope(
    @Param('id') id: string,
    @Body() dto: SaveAuditScopeDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.saveScope(id, dto, user);
  }

  @Post('assignments/:id/scope/approve')
  @RequirePermissions({ resource: 'audit_planning', action: 'approve' })
  approveScope(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.approveScope(id, user);
  }

  @Get('evaluations')
  @Roles(
    CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
    CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
    CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE
  )
  listEvaluations(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: string
  ) {
    return this.service.listEvaluations(user, type);
  }

  @Post('evaluations')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  createEvaluation(@Body() dto: CreatePerformanceEvaluationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createEvaluation(dto, user);
  }

  @Get('report-inspections')
  @Roles(
    CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
    CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
    CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE
  )
  listInspections(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listInspections(user);
  }

  @Post('reports/:id/inspect')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  inspectReport(
    @Param('id') id: string,
    @Body() dto: InspectReportDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.inspectReport(id, dto, user);
  }

  @Patch('evidence/:id/verify')
  @RequirePermissions({ resource: 'evidence', action: 'review' })
  verifyEvidenceExtended(
    @Param('id') id: string,
    @Body() dto: VerifyEvidenceExtendedDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyEvidenceExtended(id, dto, user);
  }

  @Get('evidence/:id/history')
  @RequirePermissions({ resource: 'evidence', action: 'view' })
  getEvidenceHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getEvidenceVerificationHistory(id, user);
  }

  @Get('findings')
  @RequirePermissions({ resource: 'audit_findings', action: 'view' })
  listFindings(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listFindings(user);
  }

  @Post('findings')
  @RequirePermissions({ resource: 'audit_findings', action: 'create' })
  createFinding(@Body() dto: CreateFindingExtendedDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createFindingExtended(dto, user);
  }

  @Patch('findings/:id')
  @RequirePermissions({ resource: 'audit_findings', action: 'update' })
  updateFinding(
    @Param('id') id: string,
    @Body() dto: UpdateFindingExtendedDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateFinding(id, dto, user);
  }

  @Post('findings/:id/management-response')
  @RequirePermissions({ resource: 'audit_findings', action: 'update' })
  recordManagementResponse(
    @Param('id') id: string,
    @Body() dto: ManagementResponseDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordManagementResponse(id, dto, user);
  }

  @Get('corrective-actions')
  @RequirePermissions({ resource: 'corrective_actions', action: 'view' })
  listCorrectiveActions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listCorrectiveActions(user);
  }

  @Post('corrective-actions')
  @RequirePermissions({ resource: 'corrective_actions', action: 'create' })
  createCorrectiveAction(
    @Body() dto: CreateCorrectiveActionExtendedDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createCorrectiveActionExtended(dto, user);
  }

  @Post('corrective-actions/:id/implement')
  @RequirePermissions({ resource: 'corrective_actions', action: 'update' })
  submitCorrectiveImplementation(
    @Param('id') id: string,
    @Body() dto: SubmitCorrectiveImplementationDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.submitCorrectiveActionImplementation(id, dto, user);
  }

  @Post('corrective-actions/:id/verify')
  @RequirePermissions({ resource: 'corrective_actions', action: 'approve' })
  verifyCorrectiveAction(
    @Param('id') id: string,
    @Body() dto: VerifyCorrectiveActionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyCorrectiveAction(id, dto, user);
  }

  @Get('trail/:tab')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR, CoreActorRole.SYSTEM_ADMINISTRATOR)
  getAuditTrail(
    @Param('tab') tab: 'activity' | 'modifications' | 'approvals',
    @Query('search') search?: string,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string
  ) {
    return this.service.getAuditTrail(tab, { search, action, from, to });
  }

  @Get('audit-reports')
  @RequirePermissions({ resource: 'audit_reports', action: 'view' })
  listAuditReports(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listAuditReports(user);
  }

  @Post('audit-reports')
  @RequirePermissions({ resource: 'audit_reports', action: 'create' })
  saveAuditReport(@Body() dto: SaveAuditReportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.saveAuditReport(dto, user);
  }

  @Post('audit-reports/:id/submit')
  @RequirePermissions({ resource: 'audit_reports', action: 'submit' })
  submitAuditReport(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.submitAuditReport(id, user);
  }

  @Post('audit-reports/:id/review')
  @RequirePermissions({ resource: 'audit_reports', action: 'review' })
  reviewAuditReport(
    @Param('id') id: string,
    @Body() dto: ReviewAuditReportDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.reviewAuditReport(id, dto, user);
  }

  @Get('audit-reports/:id/versions')
  @RequirePermissions({ resource: 'audit_reports', action: 'view' })
  getAuditReportVersions(@Param('id') id: string) {
    return this.service.getAuditReportVersions(id);
  }

  @Get('audit-reports/:id/export/:format')
  @RequirePermissions({ resource: 'audit_reports', action: 'export' })
  exportAuditReport(
    @Param('id') id: string,
    @Param('format') format: 'pdf' | 'xlsx' | 'csv',
    @Res() res: Response,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.exportAuditReport(id, format, res, user);
  }

  @Get('dashboard')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  getDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('academicYearId') academicYearId?: string,
    @Query('strategicPeriodId') strategicPeriodId?: string,
    @Query('reportingPeriod') reportingPeriod?: string,
    @Query('orgUnitId') orgUnitId?: string,
    @Query('assignmentId') assignmentId?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string
  ) {
    return this.service.getAuditorDashboardMetrics(user, {
      academicYearId,
      strategicPeriodId,
      reportingPeriod,
      orgUnitId,
      assignmentId,
      severity,
      status,
    });
  }
}
