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
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { diskStorage } from 'multer';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DataSource, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  AuditSeverity,
  CoreActorRole,
  CorrectiveActionStatus,
  FindingStatus,
  ProjectStatus,
  VerificationStatus,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import { filterAnnouncementsForUser } from '../../common/utilities/announcement-access';
import { LoginHistoryEntity } from '../../database/entities/identity.entities';
import {
  ActionPlanActivityEntity,
  StrategicObjectiveEntity,
} from '../../database/entities/planning.entities';
import { KpiEntity, PerformanceReportEntity } from '../../database/entities/kpi-reporting.entities';
import {
  AnnouncementEntity,
  AuditFindingEntity,
  AuditLogEntity,
  CorrectiveActionEntity,
  DecisionRecordEntity,
  DocumentEntity,
  DonorEntity,
  DonorProjectEntity,
  EvidenceVerificationEntity,
  IntegrationSourceEntity,
  IntegrationSyncLogEntity,
  NotificationEntity,
  ProjectExpenditureEntity,
  ProjectPhysicalAccomplishmentEntity,
  SuggestionEntity,
  SurveyEntity,
  SurveyQuestionEntity,
  SurveyResponseEntity,
  SystemSettingEntity,
} from '../../database/entities/donor-audit-engagement.entities';

export class CreateDonorDto {
  @IsString() code: string;
  @IsString() name: string;
  @IsString() country: string;
  @IsString() contactPerson: string;
  @IsString() contactEmail: string;
  @IsString() focusArea: string;
  @IsNumber() totalCommittedEtb: number;
}

export class CreateProjectDto {
  @IsString() code: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsString() donorId: string;
  @IsString() orgUnitId: string;
  @IsNumber() approvedBudgetEtb: number;
  @IsNumber() allocatedBudgetEtb: number;
  @IsInt() totalMilestones: number;
  @IsString() startDate: string;
  @IsString() endDate: string;
}

export class RecordExpenditureDto {
  @IsString() periodLabel: string;
  @IsString() category: string;
  @IsNumber() amountEtb: number;
  @IsString() description: string;
}

export class RecordPhysicalDto {
  @IsNumber() physicalActualPercent: number;
  @IsInt() milestonesCompleted: number;
  @IsString() deliverablesSummary: string;
}

export class CreateAuditFindingDto {
  @IsString() title: string;
  @IsString() orgUnitId: string;
  @IsOptional() @IsString() reportId?: string;
  @IsEnum(AuditSeverity) severity: AuditSeverity;
  @IsString() description: string;
  @IsString() recommendation: string;
}

export class CreateCorrectiveActionDto {
  @IsString() findingId: string;
  @IsString() orgUnitId: string;
  @IsString() title: string;
  @IsString() assignedToName: string;
  @IsString() dueDate: string;
}

export class CreateDecisionDto {
  @IsString() title: string;
  @IsString() category: string;
  @IsString() summary: string;
  @IsString() recommendation: string;
  @IsString() assignedUnitId: string;
  @IsOptional() @IsBoolean() isAiAssisted?: boolean;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() meetingReference?: string;
  @IsOptional() @IsString() assignedAction?: string;
  @IsOptional() @IsString() dueDate?: string;
}

export class RecordDecisionDto {
  @IsString() status: string;
  @IsString() decisionNote: string;
  @IsOptional() @IsString() meetingReference?: string;
  @IsOptional() @IsString() assignedAction?: string;
  @IsOptional() @IsString() dueDate?: string;
}

export class CreateAnnouncementDto {
  @IsString() title: string;
  @IsOptional() @IsString() audience?: string;
  @IsString() category: string;
  @IsString() content: string;
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() scheduledAt?: string;
}

export class UpdateAnnouncementDto {
  @IsString() title: string;
  @IsOptional() @IsString() audience?: string;
  @IsString() category: string;
  @IsString() content: string;
  @IsOptional() @IsBoolean() isPinned?: boolean;
}

export class AnnouncementActionDto {
  @IsOptional() @IsString() scheduledAt?: string;
}

export class SurveyQuestionDto {
  @IsString() prompt: string;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) options?: string[];
  @IsOptional() @IsBoolean() isRequired?: boolean;
  @IsOptional() @IsInt() scaleMin?: number;
  @IsOptional() @IsInt() scaleMax?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) scaleLabels?: string[];
}

export class CreateSurveyDto {
  @IsString() title: string;
  @IsString() description: string;
  @IsString() reportingPeriod: string;
  @IsString() deadline: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() purpose?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsInt() estimatedMinutes?: number;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsBoolean() isAnonymous?: boolean;
  @IsOptional() @IsBoolean() allowMultipleSubmissions?: boolean;
  @IsOptional() @IsBoolean() allowResponseEdit?: boolean;
  @IsOptional() @IsBoolean() allowSaveProgress?: boolean;
  @IsOptional() @IsBoolean() showResultsSummary?: boolean;
  @IsOptional() @IsString() targetAudience?: string;
  @IsOptional() @IsString() targetOrgUnitId?: string;
  @IsOptional() @IsString() privacyNotice?: string;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionDto)
  questions: SurveyQuestionDto[];
}

export class UpdateSurveyStatusDto {
  @IsString() status: string;
}

export class UpdateSuggestionStatusDto {
  @IsString() status: string;
  @IsOptional() @IsString() officialResponse?: string;
}

@Injectable()
export class OperationsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(DonorEntity) private readonly donorRepo: Repository<DonorEntity>,
    @InjectRepository(DonorProjectEntity) private readonly projectRepo: Repository<DonorProjectEntity>,
    @InjectRepository(ProjectExpenditureEntity) private readonly expRepo: Repository<ProjectExpenditureEntity>,
    @InjectRepository(ProjectPhysicalAccomplishmentEntity) private readonly physRepo: Repository<ProjectPhysicalAccomplishmentEntity>,
    @InjectRepository(DocumentEntity) private readonly docRepo: Repository<DocumentEntity>,
    @InjectRepository(AuditFindingEntity) private readonly findingRepo: Repository<AuditFindingEntity>,
    @InjectRepository(CorrectiveActionEntity) private readonly caRepo: Repository<CorrectiveActionEntity>,
    @InjectRepository(AuditLogEntity) private readonly logRepo: Repository<AuditLogEntity>,
    @InjectRepository(IntegrationSourceEntity) private readonly intRepo: Repository<IntegrationSourceEntity>,
    @InjectRepository(IntegrationSyncLogEntity) private readonly intLogRepo: Repository<IntegrationSyncLogEntity>,
    @InjectRepository(DecisionRecordEntity) private readonly decRepo: Repository<DecisionRecordEntity>,
    @InjectRepository(SurveyEntity) private readonly surveyRepo: Repository<SurveyEntity>,
    @InjectRepository(SurveyResponseEntity) private readonly surveyRespRepo: Repository<SurveyResponseEntity>,
    @InjectRepository(SuggestionEntity) private readonly sugRepo: Repository<SuggestionEntity>,
    @InjectRepository(AnnouncementEntity) private readonly annRepo: Repository<AnnouncementEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    @InjectRepository(LoginHistoryEntity) private readonly loginHistoryRepo: Repository<LoginHistoryEntity>,
    @InjectRepository(SystemSettingEntity) private readonly settingRepo: Repository<SystemSettingEntity>,
    private readonly auditTrail: AuditTrailService,
    @Optional()
    @InjectRepository(PerformanceReportEntity)
    private readonly reportRepo?: Repository<PerformanceReportEntity>,
    @Optional()
    @InjectRepository(KpiEntity)
    private readonly kpiRepo?: Repository<KpiEntity>,
    @Optional()
    @InjectRepository(StrategicObjectiveEntity)
    private readonly objRepo?: Repository<StrategicObjectiveEntity>,
    @Optional()
    @InjectRepository(ActionPlanActivityEntity)
    private readonly actRepo?: Repository<ActionPlanActivityEntity>,
    @Optional()
    @InjectRepository(EvidenceVerificationEntity)
    private readonly evVerifRepo?: Repository<EvidenceVerificationEntity>
  ) {}

  // Donors & Projects
  listDonors() {
    return this.donorRepo.find();
  }

  createDonor(dto: CreateDonorDto) {
    return this.donorRepo.save(this.donorRepo.create({ id: uuid(), ...dto }));
  }

  listProjects() {
    return this.projectRepo.find({ order: { createdAt: 'DESC' } });
  }

  createProject(dto: CreateProjectDto, actor: AuthenticatedUser) {
    return this.projectRepo.save(
      this.projectRepo.create({
        id: uuid(),
        ...dto,
        coordinatorId: actor.userId,
        status: ProjectStatus.ACTIVE,
      })
    );
  }

  async recordExpenditure(projectId: string, dto: RecordExpenditureDto, actor: AuthenticatedUser) {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    return this.dataSource.transaction(async (em) => {
      const entry = await em.save(
        em.create(ProjectExpenditureEntity, {
          id: uuid(),
          projectId,
          ...dto,
          recordedById: actor.userId,
        })
      );
      project.expenditureEtb = Number(project.expenditureEtb) + dto.amountEtb;
      await em.save(project);
      return { expenditure: entry, project };
    });
  }

  async recordPhysicalAccomplishment(projectId: string, dto: RecordPhysicalDto, actor: AuthenticatedUser) {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    return this.dataSource.transaction(async (em) => {
      const entry = await em.save(
        em.create(ProjectPhysicalAccomplishmentEntity, {
          id: uuid(),
          projectId,
          ...dto,
          recordedById: actor.userId,
        })
      );
      // Physical progress is tracked independently of financial expenditure
      project.physicalActualPercent = dto.physicalActualPercent;
      project.milestonesCompleted = dto.milestonesCompleted;
      await em.save(project);
      return { accomplishment: entry, project };
    });
  }

  // Documents / Evidence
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

  /**
   * Evidence storage paths are internal filesystem details and must never be
   * exposed through API responses.
   */
  private sanitizeDocument<T extends Record<string, any>>(doc: T): Omit<T, 'storagePath'> {
    const { storagePath: _storagePath, ...safe } = doc;
    return safe;
  }

  private static readonly EVIDENCE_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'png'];
  private static readonly EVIDENCE_MIME_TYPES = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'image/jpg',
  ];
  private static readonly MAX_EVIDENCE_KB = 10 * 1024;

  private validateEvidenceFile(fileName: string, fileType?: string, sizeKb?: number) {
    const ext = fileName.toLowerCase().split('.').pop() || '';
    if (!OperationsService.EVIDENCE_EXTENSIONS.includes(ext)) {
      throw new BadRequestException(
        'Unsupported evidence file type. Allowed formats: PDF, DOCX, XLSX, JPG, JPEG and PNG.'
      );
    }
    if (fileType) {
      const normalizedType = String(fileType).toLowerCase();
      if (!OperationsService.EVIDENCE_MIME_TYPES.includes(normalizedType)) {
        throw new BadRequestException(
          'Unsupported evidence MIME type. Allowed formats: PDF, DOCX, XLSX, JPG and PNG.'
        );
      }
    }
    if (sizeKb !== undefined && sizeKb !== null) {
      if (!Number.isFinite(Number(sizeKb)) || Number(sizeKb) < 0) {
        throw new BadRequestException('Evidence file size must be a non-negative number.');
      }
      if (Number(sizeKb) === 0) {
        throw new BadRequestException('Evidence file size must be greater than zero.');
      }
      if (Number(sizeKb) > OperationsService.MAX_EVIDENCE_KB) {
        throw new BadRequestException('Evidence files must not exceed 10 MB.');
      }
    }
  }

  /**
   * Validates that any linked record (report, KPI, objective, activity or
   * project) exists and belongs to the same organizational unit as the
   * evidence being registered.
   */
  private async validateEvidenceLinks(
    orgUnitId: string,
    links: {
      reportId?: string | null;
      kpiId?: string | null;
      objectiveId?: string | null;
      activityId?: string | null;
      projectId?: string | null;
      donorId?: string | null;
    },
    actor?: AuthenticatedUser
  ) {
    const isDonorCoord = Boolean(actor?.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR));
    if (links.projectId && this.projectRepo) {
      const proj = await this.projectRepo.findOne({ where: { id: links.projectId.trim() } });
      if (!proj) throw new BadRequestException('Linked project was not found.');
      if (isDonorCoord && proj.coordinatorId !== actor?.userId) {
        throw new ForbiddenException('You can only attach documents to projects assigned to you.');
      }
      if (!isDonorCoord && proj.orgUnitId !== orgUnitId) {
        throw new BadRequestException('Linked project must belong to the same organizational unit as the evidence.');
      }
    }
    if (links.donorId && this.donorRepo) {
      const donor = await this.donorRepo.findOne({ where: { id: links.donorId.trim() } });
      if (!donor) throw new BadRequestException('Linked donor was not found.');
    }

    const check = async (
      repo: Repository<any> | undefined,
      id: string | null | undefined,
      label: string
    ) => {
      const value = (id || '').trim();
      if (!value || !repo) return;
      const record = await repo.findOne({ where: { id: value } });
      if (!record) throw new BadRequestException(`Linked ${label} was not found.`);
      if (!isDonorCoord && record.orgUnitId && record.orgUnitId !== orgUnitId) {
        throw new BadRequestException(`Linked ${label} must belong to the same organizational unit as the evidence.`);
      }
      if (!isDonorCoord && record.assignedUnitId && record.assignedUnitId !== orgUnitId) {
        throw new BadRequestException(`Linked ${label} must belong to the same organizational unit as the evidence.`);
      }
    };
    await check(this.reportRepo, links.reportId, 'performance report');
    await check(this.kpiRepo, links.kpiId, 'KPI');
    await check(this.objRepo, links.objectiveId, 'strategic objective');
    await check(this.actRepo, links.activityId, 'activity');
  }

  private async getCoordinatorDocumentScope(actor: AuthenticatedUser): Promise<{
    projectIds: Set<string>;
    donorIds: Set<string>;
  }> {
    const projects = await this.projectRepo.find({ where: { coordinatorId: actor.userId } });
    const projectIds = new Set(projects.map((p) => p.id));
    const donorIds = new Set(projects.map((p) => p.donorId));
    const ownDonors = await this.donorRepo.find({ where: { createdById: actor.userId } });
    for (const d of ownDonors) donorIds.add(d.id);
    return { projectIds, donorIds };
  }

  async listDocuments(actor?: AuthenticatedUser) {
    const docs = await this.docRepo.find({ order: { uploadedAt: 'DESC' } });
    if (actor?.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      const { projectIds, donorIds } = await this.getCoordinatorDocumentScope(actor);
      return docs
        .filter(
          (doc) =>
            (doc.projectId && projectIds.has(doc.projectId)) ||
            (doc.donorId && donorIds.has(doc.donorId)) ||
            doc.uploadedById === actor.userId
        )
        .map((doc) => this.sanitizeDocument(doc));
    }
    if (actor?.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      return [];
    }
    const allowed = this.allowedUnitIds(actor);
    const visible = allowed
      ? docs.filter((doc) => allowed.has(doc.orgUnitId) && !doc.isConfidential)
      : docs;
    return visible.map((doc) => this.sanitizeDocument(doc));
  }

  async saveUploadedDocument(
    file: Express.Multer.File,
    body: {
      title: string;
      reportId?: string;
      projectId?: string;
      donorId?: string;
      category?: string;
      isConfidential?: boolean | string;
      objectiveId?: string;
      kpiId?: string;
      activityId?: string;
      periodLabel?: string;
      description?: string;
      notes?: string;
      milestone?: string;
    },
    actor: AuthenticatedUser
  ) {
    if (!file) throw new BadRequestException('File attachment is required.');
    if (!body.title?.trim()) throw new BadRequestException('Evidence title is required.');
    const orgUnitId = (actor.orgUnitId || '').trim();
    if (!orgUnitId) {
      throw new ForbiddenException('Your account is not assigned to an organizational unit.');
    }
    this.validateEvidenceFile(
      file.originalname || '',
      file.mimetype,
      file.size ? Math.ceil(file.size / 1024) : undefined
    );
    await this.validateEvidenceLinks(orgUnitId, body, actor);

    const doc = this.docRepo.create({
      id: uuid(),
      title: body.title.trim(),
      originalFilename: file.originalname,
      storagePath: file.path,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      orgUnitId,
      reportId: body.reportId || null,
      projectId: body.projectId || null,
      donorId: body.donorId || null,
      category: body.category?.trim() || null,
      isConfidential: body.isConfidential === true || body.isConfidential === 'true',
      objectiveId: body.objectiveId || null,
      kpiId: body.kpiId || null,
      activityId: body.activityId || null,
      milestone: body.milestone?.trim() || null,
      periodLabel: body.periodLabel || null,
      description: body.description?.trim() || null,
      notes: body.notes?.trim() || null,
      version: 1,
      versionHistory: null,
      uploadedById: actor.userId,
      verificationStatus: VerificationStatus.PENDING,
    });
    const saved = await this.docRepo.save(doc);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'EVIDENCE_UPLOADED',
      resourceType: 'Document',
      resourceId: saved.id,
      summary: `Uploaded evidence ${saved.title} (${saved.originalFilename}).`,
    });
    return this.sanitizeDocument(saved);
  }

  async saveDocumentMetadata(
    body: {
      title: string;
      fileName: string;
      fileType?: string;
      sizeLabel?: string;
      sizeKb?: number;
      orgUnitId?: string;
      reportId?: string;
      projectId?: string;
      donorId?: string;
      category?: string;
      isConfidential?: boolean;
      objectiveId?: string;
      kpiId?: string;
      activityId?: string;
      milestone?: string;
      periodLabel?: string;
      description?: string;
      notes?: string;
    },
    actor: AuthenticatedUser
  ) {
    const title = (body.title || '').trim();
    const fileName = (body.fileName || '').trim();
    if (!title) throw new BadRequestException('Evidence title is required.');
    if (!fileName) throw new BadRequestException('Evidence file name is required.');
    if (title.length > 200) throw new BadRequestException('Evidence title must not exceed 200 characters.');
    const targetUnitId = (body.orgUnitId || actor.orgUnitId || '').trim();
    if (!targetUnitId) throw new BadRequestException('Organizational unit is required for evidence upload.');
    const actorUnit = actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
      ? actor.orgUnitId
      : undefined;
    if (actorUnit && targetUnitId !== actorUnit) {
      throw new ForbiddenException('You can only upload evidence for your own department.');
    }
    this.assertUnitInScope(actor, targetUnitId, 'upload evidence');
    this.validateEvidenceFile(fileName, body.fileType, body.sizeKb);
    await this.validateEvidenceLinks(targetUnitId, body, actor);

    // Version management: re-uploading the same evidence title for the same unit/report creates a new version.
    const existingDocs = await this.docRepo.find({ where: { orgUnitId: targetUnitId, title } });
    const previous = existingDocs
      .filter((d) => (d.reportId || null) === (body.reportId || null) && (d.projectId || null) === (body.projectId || null))
      .sort((a, b) => Number(b.version || 1) - Number(a.version || 1))[0];
    const versionHistory = previous
      ? [
          ...((previous.versionHistory as Array<Record<string, unknown>>) || []),
          {
            version: previous.version || 1,
            fileName: previous.originalFilename,
            uploadedAt: previous.uploadedAt instanceof Date ? previous.uploadedAt.toISOString() : String(previous.uploadedAt || ''),
            uploadedBy: previous.uploadedById,
            notes: previous.notes || '',
          },
        ]
      : null;
    const version = previous ? Number(previous.version || 1) + 1 : 1;

    const doc = await this.docRepo.save(
      this.docRepo.create({
        id: uuid(),
        title,
        originalFilename: fileName,
        storagePath: `metadata/${uuid()}-${fileName}`,
        mimeType: body.fileType || 'application/pdf',
        sizeBytes: body.sizeKb ? Math.round(body.sizeKb * 1024) : 0,
        orgUnitId: targetUnitId,
        reportId: body.reportId || null,
        projectId: body.projectId || null,
        donorId: body.donorId || null,
        category: body.category?.trim() || null,
        isConfidential: Boolean(body.isConfidential),
        objectiveId: body.objectiveId || null,
        kpiId: body.kpiId || null,
        activityId: body.activityId || null,
        milestone: body.milestone?.trim() || null,
        periodLabel: body.periodLabel || null,
        description: body.description?.trim() || null,
        version,
        versionHistory,
        uploadedById: actor.userId,
        verificationStatus: VerificationStatus.PENDING,
        notes: body.notes?.trim() || null,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'EVIDENCE_UPLOADED',
      resourceType: 'Document',
      resourceId: doc.id,
      summary: `Registered evidence ${doc.title} (v${version}, ${fileName}).`,
    });
    return this.sanitizeDocument(doc);
  }

  async verifyDocument(id: string, status: VerificationStatus, notes: string | undefined, actor: AuthenticatedUser) {
    const doc = await this.docRepo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    this.assertUnitInScope(actor, doc.orgUnitId, 'review evidence');
    if (actor.userId === doc.uploadedById) {
      throw new ForbiddenException('You cannot verify or reject evidence that you uploaded yourself.');
    }
    const normalized = String(status || '').toUpperCase();
    const allowedDecisions = [
      VerificationStatus.UNDER_REVIEW,
      VerificationStatus.VERIFIED,
      VerificationStatus.REJECTED,
      VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
      VerificationStatus.MISSING,
    ];
    if (!allowedDecisions.includes(normalized as VerificationStatus)) {
      throw new BadRequestException(
        'Evidence review decision must be UNDER_REVIEW, VERIFIED, REJECTED, ADDITIONAL_EVIDENCE_REQUIRED, or MISSING.'
      );
    }
    const comment = (notes || '').trim();
    if (
      [
        VerificationStatus.REJECTED,
        VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED,
        VerificationStatus.MISSING,
      ].includes(normalized as VerificationStatus) &&
      comment.length < 5
    ) {
      throw new BadRequestException('A verification comment (at least 5 characters) is required.');
    }
    doc.verificationStatus = normalized as VerificationStatus;
    doc.verifiedById = actor.userId;
    doc.verifiedAt = new Date();
    doc.reviewComment = comment || null;
    if (comment) doc.notes = comment;
    const saved = await this.docRepo.save(doc);

    if (this.evVerifRepo) {
      await this.evVerifRepo.save(
        this.evVerifRepo.create({
          id: uuid(),
          documentId: saved.id,
          linkedRecordType: saved.reportId ? 'REPORT' : saved.projectId ? 'PROJECT' : null,
          linkedRecordId: saved.reportId || saved.projectId || null,
          decision: normalized as VerificationStatus,
          auditorId: actor.userId,
          comments: comment || null,
          verifiedAt: new Date(),
        })
      );
    }

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `EVIDENCE_${normalized}`,
      resourceType: 'Document',
      resourceId: saved.id,
      summary: `${normalized} evidence ${saved.title}${comment ? ` — ${comment}` : ''}.`,
    });
    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole: CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
        title:
          normalized === VerificationStatus.VERIFIED
            ? 'Evidence Verified'
            : normalized === VerificationStatus.ADDITIONAL_EVIDENCE_REQUIRED
              ? 'Additional Evidence Required'
              : `Evidence ${normalized.replace(/_/g, ' ')}`,
        message: `${saved.title} was marked ${normalized.toLowerCase().replace(/_/g, ' ')}${comment ? `: ${comment}` : '.'}`,
        type: normalized === VerificationStatus.VERIFIED ? 'SUCCESS' : 'ACTION_REQUIRED',
        linkPath: '/department/evidence',
        isRead: false,
      })
    );
    return this.sanitizeDocument(saved);
  }

  async downloadDocument(id: string, actor: AuthenticatedUser, res: Response) {
    const doc = await this.docRepo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    if (actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      throw new ForbiddenException('Students cannot download internal or donor documents.');
    }
    if (actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      const { projectIds, donorIds } = await this.getCoordinatorDocumentScope(actor);
      const inScope =
        (doc.projectId && projectIds.has(doc.projectId)) ||
        (doc.donorId && donorIds.has(doc.donorId)) ||
        doc.uploadedById === actor.userId;
      if (!inScope) {
        throw new ForbiddenException('You are not authorized to download documents for unrelated projects or donors.');
      }
    } else {
      this.assertUnitInScope(actor, doc.orgUnitId, 'download evidence');
      if (doc.isConfidential && this.allowedUnitIds(actor)) {
        throw new ForbiddenException('This document is marked confidential.');
      }
    }
    const safeName = (doc.originalFilename || `${doc.title}.bin`).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (doc.storagePath && !doc.storagePath.startsWith('metadata/') && fs.existsSync(doc.storagePath)) {
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.send(fs.readFileSync(doc.storagePath));
      return;
    }
    const summary = [
      'HARAMAYA UNIVERSITY — HU-SPMS EVIDENCE RECORD',
      `Title: ${doc.title}`,
      `File: ${doc.originalFilename}`,
      `Version: v${doc.version || 1}`,
      `Organizational Unit: ${doc.orgUnitId}`,
      `Period: ${doc.periodLabel || 'Not specified'}`,
      `Description: ${doc.description || doc.notes || 'No description recorded.'}`,
      `Verification Status: ${doc.verificationStatus}`,
      `Review Comment: ${doc.reviewComment || 'None'}`,
      '',
      'This metadata-backed evidence record has no binary file stored on the server.',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.txt"`);
    res.send(summary);
  }

  // Audit & Corrective Actions
  private assertNotStudentOnly(actor: AuthenticatedUser | undefined, resourceLabel: string) {
    if (actor && actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      throw new ForbiddenException(`Students are not authorized to access ${resourceLabel}.`);
    }
  }

  listFindings(actor?: AuthenticatedUser) {
    this.assertNotStudentOnly(actor, 'internal audit findings');
    return this.findingRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createFinding(dto: CreateAuditFindingDto, actor: AuthenticatedUser) {
    const finding = this.findingRepo.create({
      id: uuid(),
      code: `AUD-2026-${Math.floor(100 + Math.random() * 899)}`,
      ...dto,
      status: FindingStatus.OPEN,
      auditorId: actor.userId,
    });
    await this.findingRepo.save(finding);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'AUDIT_FINDING_CREATED',
      resourceType: 'AuditFinding',
      resourceId: finding.id,
      summary: `Created ${dto.severity} audit finding ${finding.code}.`,
    });
    return finding;
  }

  listCorrectiveActions(actor?: AuthenticatedUser) {
    this.assertNotStudentOnly(actor, 'audit corrective actions');
    return this.caRepo.find({ order: { createdAt: 'DESC' } });
  }

  createCorrectiveAction(dto: CreateCorrectiveActionDto) {
    return this.caRepo.save(this.caRepo.create({ id: uuid(), ...dto }));
  }

  async updateCorrectiveAction(
    id: string,
    status: CorrectiveActionStatus,
    remarks?: string,
    actor?: AuthenticatedUser
  ) {
    const item = await this.caRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Corrective action not found');
    if (actor?.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      if (
        status === CorrectiveActionStatus.COMPLETED ||
        status === CorrectiveActionStatus.SUBMITTED_FOR_VERIFICATION
      ) {
        throw new ForbiddenException(
          'Independence violation: Internal Auditors cannot complete corrective action implementation on behalf of the responsible organizational unit.'
        );
      }
      if (
        (status === CorrectiveActionStatus.VERIFIED || status === CorrectiveActionStatus.CLOSED) &&
        (!item.evidenceIdsJson || item.evidenceIdsJson.length === 0)
      ) {
        throw new BadRequestException(
          'Corrective action cannot be verified or closed without attached completion evidence.'
        );
      }
    }
    item.status = status;
    if (remarks) item.auditorRemarks = remarks;
    return this.caRepo.save(item);
  }

  private classifyAuditSeverity(action: string, resourceType: string): 'INFO' | 'WARNING' | 'CRITICAL' {
    if (/(FAILED|LOCK|SUSPEND|SECURITY|ERROR|REJECT)/i.test(action)) return 'CRITICAL';
    if (/(RESET|REVOKE|PERMISSION|ROLE_ASSIGN|SETTINGS|RETURN|ARCHIVE|DELETE)/i.test(action) || resourceType === 'RolePermission') {
      return 'WARNING';
    }
    return 'INFO';
  }

  async listAuditLogs(filters?: {
    search?: string;
    action?: string;
    userId?: string;
    severity?: string;
    from?: string;
    to?: string;
  }) {
    const rows = await this.logRepo.find({ order: { createdAt: 'DESC' }, take: 300 });
    return rows
      .map((r) => ({
        ...r,
        severity: this.classifyAuditSeverity(r.action, r.resourceType),
      }))
      .filter((r) => {
        if (filters?.action && filters.action !== 'ALL' && r.action !== filters.action) return false;
        if (filters?.userId && filters.userId !== 'ALL' && r.userId !== filters.userId) return false;
        if (filters?.severity && filters.severity !== 'ALL' && r.severity !== filters.severity) return false;
        if (filters?.from && new Date(r.createdAt) < new Date(filters.from)) return false;
        if (filters?.to) {
          const end = new Date(filters.to);
          end.setHours(23, 59, 59, 999);
          if (new Date(r.createdAt) > end) return false;
        }
        if (filters?.search) {
          const q = filters.search.toLowerCase();
          return (
            r.actorName.toLowerCase().includes(q) ||
            r.action.toLowerCase().includes(q) ||
            r.resourceType.toLowerCase().includes(q) ||
            r.summary.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }

  async listLoginHistory(filters?: { search?: string; success?: string; from?: string; to?: string }) {
    const rows = await this.loginHistoryRepo.find({ order: { createdAt: 'DESC' }, take: 300 });
    return rows.filter((r) => {
      if (filters?.success === 'true' && !r.success) return false;
      if (filters?.success === 'false' && r.success) return false;
      if (filters?.from && new Date(r.createdAt) < new Date(filters.from)) return false;
      if (filters?.to) {
        const end = new Date(filters.to);
        end.setHours(23, 59, 59, 999);
        if (new Date(r.createdAt) > end) return false;
      }
      if (filters?.search) {
        const q = filters.search.toLowerCase();
        return (
          r.email.toLowerCase().includes(q) ||
          (r.ipAddress || '').toLowerCase().includes(q) ||
          (r.failureReason || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }

  async listSecurityEvents() {
    const [logs, logins] = await Promise.all([
      this.logRepo.find({ order: { createdAt: 'DESC' }, take: 200 }),
      this.loginHistoryRepo.find({ where: { success: false }, order: { createdAt: 'DESC' }, take: 100 }),
    ]);

    const securityLogs = logs
      .filter((l) => /(PASSWORD|ROLE|PERMISSION|STATUS|SETTINGS|SECURITY|SUSPEND|FAILED)/i.test(l.action))
      .map((l) => ({
        id: l.id,
        source: 'AUDIT',
        eventType: l.action,
        severity: this.classifyAuditSeverity(l.action, l.resourceType),
        actorName: l.actorName,
        ipAddress: l.ipAddress || 'Internal',
        summary: l.summary,
        createdAt: l.createdAt,
      }));

    const failedLogins = logins.map((f) => ({
      id: f.id,
      source: 'AUTH',
      eventType: 'LOGIN_FAILED',
      severity: 'CRITICAL' as const,
      actorName: f.email,
      ipAddress: f.ipAddress || 'Unknown',
      summary: f.failureReason || `Failed authentication attempt for ${f.email}.`,
      createdAt: f.createdAt,
    }));

    return [...securityLogs, ...failedLogins].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getSystemMonitoring() {
    const apiStarted = Date.now();
    let dbHealthy = false;
    let dbLatencyMs = 0;
    let dbVersion = 'Unavailable';
    let dbName = 'hu_spms';
    let dbError: string | null = null;

    const dbStart = Date.now();
    try {
      const rows = (await this.dataSource.query(
        'SELECT VERSION() AS version, DATABASE() AS dbName'
      )) as Array<{ version?: string; dbName?: string }>;
      dbLatencyMs = Date.now() - dbStart;
      dbHealthy = true;
      dbVersion = rows?.[0]?.version || 'TiDB Cloud MySQL';
      dbName = rows?.[0]?.dbName || 'hu_spms';
    } catch (err) {
      dbLatencyMs = Date.now() - dbStart;
      dbError = err instanceof Error ? err.message : 'Database connection check failed';
    }

    const uploadDir = path.resolve(
      process.env.FILE_STORAGE_PATH ||
        (process.env.VERCEL ? path.join(os.tmpdir(), 'hu-spms-uploads') : './uploads')
    );
    let uploadFilesCount = 0;
    let uploadBytesUsed = 0;
    let uploadExists = false;
    try {
      if (fs.existsSync(uploadDir)) {
        uploadExists = true;
        const entries = fs.readdirSync(uploadDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isFile()) {
            uploadFilesCount += 1;
            uploadBytesUsed += fs.statSync(path.join(uploadDir, entry.name)).size;
          }
        }
      }
    } catch {
      uploadExists = false;
    }

    const [docCount, docAgg, failedLogins, failedSyncs, recentAuthFailures, recentSyncErrors] =
      await Promise.all([
        this.docRepo.count(),
        this.docRepo.createQueryBuilder('d').select('COALESCE(SUM(d.size_bytes), 0)', 'totalBytes').getRawOne(),
        this.loginHistoryRepo.find({ where: { success: false }, order: { createdAt: 'DESC' }, take: 25 }),
        this.intLogRepo.find({ where: { status: 'FAILED' }, order: { createdAt: 'DESC' }, take: 25 }),
        this.loginHistoryRepo.count({ where: { success: false } }),
        this.intLogRepo.count({ where: { status: 'FAILED' } }),
      ]);

    const mem = process.memoryUsage();
    const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
    const freeMemMb = Math.round(os.freemem() / (1024 * 1024));

    return {
      checkedAt: new Date().toISOString(),
      api: {
        status: 'UP',
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        responseLatencyMs: Date.now() - apiStarted,
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        rssMemoryMb: Math.round(mem.rss / (1024 * 1024)),
        hostTotalMemMb: totalMemMb,
        hostFreeMemMb: freeMemMb,
      },
      database: {
        status: dbHealthy ? 'CONNECTED' : 'ERROR',
        engine: 'TiDB Cloud MySQL',
        sslMode: 'REQUIRED (TLS)',
        databaseName: dbName,
        version: dbVersion,
        latencyMs: dbLatencyMs,
        error: dbError,
      },
      storage: {
        provider: process.env.FILE_STORAGE_PROVIDER || 'local',
        directoryReady: uploadExists,
        physicalFileCount: uploadFilesCount,
        physicalBytesUsed: uploadBytesUsed,
        registeredDocumentsCount: docCount,
        registeredDocumentBytes: Number((docAgg as { totalBytes?: string })?.totalBytes || 0),
      },
      errors: {
        failedLoginCount: recentAuthFailures,
        failedSyncCount: recentSyncErrors,
        recentFailures: [
          ...failedLogins.map((f) => ({
            id: f.id,
            source: 'Authentication',
            message: f.failureReason || `Failed sign-in for ${f.email}`,
            timestamp: f.createdAt,
          })),
          ...failedSyncs.map((s) => ({
            id: s.id,
            source: 'Integration Sync',
            message: s.errorMessage || `Sync ${s.direction} failed`,
            timestamp: s.createdAt,
          })),
        ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
      },
    };
  }

  // Integrations
  listIntegrations(actor?: AuthenticatedUser) {
    this.assertNotStudentOnly(actor, 'system integrations');
    return this.intRepo.find();
  }

  listIntegrationLogs(actor?: AuthenticatedUser) {
    this.assertNotStudentOnly(actor, 'integration logs');
    return this.intLogRepo.find({ order: { createdAt: 'DESC' } });
  }

  async updateIntegrationEndpoint(id: string, endpointUrl: string, notes: string) {
    const src = await this.intRepo.findOne({ where: { id } });
    if (!src) throw new NotFoundException('Integration source not found');
    src.endpointUrl = endpointUrl;
    src.notes = notes;
    src.status = endpointUrl ? 'PAUSED' : 'NOT_CONFIGURED';
    return this.intRepo.save(src);
  }

  async triggerIntegrationSync(id: string, actor: AuthenticatedUser) {
    const src = await this.intRepo.findOne({ where: { id } });
    if (!src) throw new NotFoundException('Integration source not found');
    const errMsg = !src.endpointUrl
      ? 'Cannot synchronize: adapter endpoint URL is not configured.'
      : `Remote adapter proxy for ${src.endpointUrl} did not return a configured integration handshake.`;
    src.status = src.endpointUrl ? 'SYNC_ERROR' : 'NOT_CONFIGURED';
    await this.intRepo.save(src);
    await this.intLogRepo.save(
      this.intLogRepo.create({
        id: uuid(),
        sourceId: src.id,
        direction: 'import',
        status: 'FAILED',
        recordsProcessed: 0,
        errorMessage: errMsg,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'INTEGRATION_SYNC_ATTEMPTED',
      resourceType: 'IntegrationSource',
      resourceId: src.id,
      summary: errMsg,
    });
    throw new BadRequestException(errMsg);
  }

  // Decision Support
  listDecisions(actor?: AuthenticatedUser) {
    this.assertNotStudentOnly(actor, 'executive decision records');
    return this.decRepo.find({ order: { createdAt: 'DESC' } });
  }

  private normalizeOptionalDueDate(value?: string): string | null {
    const dueDate = value?.trim() || null;
    if (!dueDate) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
    if (!match) throw new BadRequestException('Due date must use ISO format YYYY-MM-DD.');
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException('Due date must be a valid calendar date (YYYY-MM-DD).');
    }
    return dueDate;
  }

  async recordDecision(id: string, dto: RecordDecisionDto, actor: AuthenticatedUser) {
    const dec = await this.decRepo.findOne({ where: { id } });
    if (!dec) throw new NotFoundException('Decision brief not found');
    const status = (dto.status || '').trim().toUpperCase();
    if (!['DECIDED', 'IN_EXECUTION', 'CLOSED'].includes(status)) {
      throw new BadRequestException('Decision status must be DECIDED, IN_EXECUTION or CLOSED.');
    }
    const note = (dto.decisionNote || '').trim();
    if (!note) throw new BadRequestException('Decision rationale / comment is required.');
    const dueDate = this.normalizeOptionalDueDate(dto.dueDate);
    dec.status = status;
    dec.decisionNote = note;
    dec.decidedById = actor.userId;
    dec.decidedAt = new Date();
    if (dto.meetingReference !== undefined) dec.meetingReference = dto.meetingReference.trim() || null;
    if (dto.assignedAction !== undefined) dec.assignedAction = dto.assignedAction.trim() || null;
    if (dto.dueDate !== undefined) dec.dueDate = dueDate;
    const saved = await this.decRepo.save(dec);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DECISION_RECORDED',
      resourceType: 'DecisionRecord',
      resourceId: dec.id,
      summary: `Decision ${dec.id} set to ${status} by ${actor.fullName}.`,
    });
    return saved;
  }

  async createDecision(body: CreateDecisionDto, actor: AuthenticatedUser) {
    const title = body.title.trim();
    const summary = body.summary.trim();
    const recommendation = body.recommendation.trim();
    if (!title) throw new BadRequestException('Decision title is required.');
    if (!summary) throw new BadRequestException('Decision summary / verified evidence is required.');
    if (!recommendation) throw new BadRequestException('Recommended action is required.');
    if (!body.assignedUnitId) throw new BadRequestException('Responsible organizational unit is required.');
    const dueDate = this.normalizeOptionalDueDate(body.dueDate);

    const saved = await this.decRepo.save(
      this.decRepo.create({
        id: uuid(),
        title,
        category: body.category || 'RISK_MITIGATION',
        summary,
        recommendation,
        isAiAssisted: Boolean(body.isAiAssisted),
        assignedUnitId: body.assignedUnitId,
        status: (body.status || 'PENDING_REVIEW').toUpperCase(),
        meetingReference: body.meetingReference?.trim() || null,
        assignedAction: body.assignedAction?.trim() || null,
        dueDate,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DECISION_CREATED',
      resourceType: 'DecisionRecord',
      resourceId: saved.id,
      summary: `Executive decision brief "${title}" created and assigned to ${body.assignedUnitId}.`,
    });
    return saved;
  }

  async commentDecision(id: string, comment: string, actor: AuthenticatedUser) {
    const dec = await this.decRepo.findOne({ where: { id } });
    if (!dec) throw new NotFoundException('Decision brief not found');
    const trimmed = comment.trim();
    if (!trimmed) throw new BadRequestException('Comment cannot be empty.');
    const timestamp = new Date().toISOString();
    const prefix = dec.decisionNote ? `${dec.decisionNote}\n\n` : '';
    dec.decisionNote = `${prefix}[${timestamp}] ${actor.fullName}: ${trimmed}`;
    const saved = await this.decRepo.save(dec);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DECISION_COMMENT_ADDED',
      resourceType: 'DecisionRecord',
      resourceId: dec.id,
      summary: `Comment added to decision ${dec.id}.`,
    });
    return saved;
  }

  // Student Engagement & Notifications
  async listSurveys(actor?: AuthenticatedUser) {
    const all = await this.surveyRepo.find({ order: { createdAt: 'DESC' } });
    if (actor && actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      return all.filter((s) => (s.status || '').toUpperCase() !== 'DRAFT');
    }
    return all;
  }

  async createSurvey(dto: CreateSurveyDto, actor: AuthenticatedUser) {
    const title = (dto.title || '').trim();
    const description = (dto.description || '').trim();
    const reportingPeriod = (dto.reportingPeriod || '').trim();
    const deadline = (dto.deadline || '').trim();
    if (title.length < 5) throw new BadRequestException('Survey title must be at least 5 characters.');
    if (description.length < 10) throw new BadRequestException('Survey description must be at least 10 characters.');
    if (!reportingPeriod) throw new BadRequestException('Reporting period is required.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || Number.isNaN(new Date(deadline).getTime())) {
      throw new BadRequestException('Deadline must be a valid date (YYYY-MM-DD).');
    }
    const status = (dto.status || 'ACTIVE').toUpperCase();
    if (!['ACTIVE', 'CLOSED', 'SCHEDULED', 'DRAFT'].includes(status)) {
      throw new BadRequestException('Survey status must be ACTIVE, SCHEDULED, DRAFT, or CLOSED.');
    }
    const validTypes = [
      'RATING',
      'TEXT',
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'MULTIPLE_SELECT',
      'SHORT_ANSWER',
      'LONG_ANSWER',
      'LIKERT',
    ];
    const questions = (dto.questions || [])
      .map((question, idx) => {
        const rawType = (question.type || 'rating').trim().toUpperCase();
        const mappedType = rawType === 'TEXT' ? 'TEXT' : validTypes.includes(rawType) ? rawType : 'RATING';
        return {
          prompt: (question.prompt || '').trim(),
          type: mappedType,
          options: Array.isArray(question.options) ? question.options.map((o) => o.trim()).filter(Boolean) : null,
          isRequired: question.isRequired !== false,
          sortOrder: idx + 1,
          scaleMin: question.scaleMin ?? (mappedType === 'RATING' || mappedType === 'LIKERT' ? 1 : null),
          scaleMax: question.scaleMax ?? (mappedType === 'RATING' || mappedType === 'LIKERT' ? 5 : null),
          scaleLabels: Array.isArray(question.scaleLabels) ? question.scaleLabels : null,
        };
      })
      .filter((question) => question.prompt.length > 0);
    if (questions.length === 0) throw new BadRequestException('At least one survey question is required.');
    if (questions.some((question) => question.prompt.length < 5)) {
      throw new BadRequestException('Each survey question must be at least 5 characters.');
    }
    const duplicate = await this.surveyRepo.findOne({
      where: { title, reportingPeriodLabel: reportingPeriod },
    });
    if (duplicate) {
      throw new BadRequestException('A survey with this title already exists for the selected reporting period.');
    }
    const isAnonymous = dto.isAnonymous !== undefined ? Boolean(dto.isAnonymous) : true;
    const survey = await this.surveyRepo.save(
      this.surveyRepo.create({
        id: uuid(),
        title,
        description,
        purpose: dto.purpose?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        category: dto.category?.trim() || 'Institutional Feedback',
        estimatedMinutes: dto.estimatedMinutes ?? null,
        reportingPeriodLabel: reportingPeriod,
        status,
        startDate: dto.startDate || null,
        deadline,
        isAnonymous,
        allowMultipleSubmissions: Boolean(dto.allowMultipleSubmissions),
        allowResponseEdit: isAnonymous ? false : Boolean(dto.allowResponseEdit),
        allowSaveProgress: isAnonymous ? false : dto.allowSaveProgress !== false,
        showResultsSummary: Boolean(dto.showResultsSummary),
        targetAudience: (dto.targetAudience || 'ALL_STUDENTS').toUpperCase(),
        targetOrgUnitId: dto.targetOrgUnitId || null,
        privacyNotice: dto.privacyNotice?.trim() || null,
        createdById: actor.userId,
      })
    );
    const questionRepo = this.dataSource.getRepository(SurveyQuestionEntity);
    const savedQuestions: SurveyQuestionEntity[] = [];
    for (const question of questions) {
      savedQuestions.push(
        await questionRepo.save(
          questionRepo.create({
            id: uuid(),
            surveyId: survey.id,
            prompt: question.prompt,
            questionType: question.type,
            optionsJson: question.options,
            isRequired: question.isRequired,
            sortOrder: question.sortOrder,
            scaleMin: question.scaleMin,
            scaleMax: question.scaleMax,
            scaleLabelsJson: question.scaleLabels,
          })
        )
      );
    }
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'SURVEY_CREATED',
      resourceType: 'Survey',
      resourceId: survey.id,
      summary: `Survey "${title}" created with ${savedQuestions.length} question(s) for ${reportingPeriod}.`,
    });
    if (status === 'ACTIVE' && typeof this.notifRepo?.create === 'function' && typeof this.notifRepo?.save === 'function') {
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole: CoreActorRole.STUDENT,
          category: 'SURVEY',
          title: `New Survey Open: ${title}`.slice(0, 180),
          message: `Participate before ${deadline}${isAnonymous ? ' (Anonymous)' : ''}.`,
          type: 'INFO',
          linkPath: '/student/surveys/active',
          isRead: false,
        })
      );
    }
    return { ...survey, questions: savedQuestions };
  }

  async updateSurveyStatus(id: string, statusInput: string, actor: AuthenticatedUser) {
    const survey = await this.surveyRepo.findOne({ where: { id } });
    if (!survey) throw new NotFoundException('Survey not found');
    const status = (statusInput || '').toUpperCase();
    if (!['ACTIVE', 'CLOSED'].includes(status)) {
      throw new BadRequestException('Survey status must be ACTIVE or CLOSED.');
    }
    if (survey.status === status) {
      throw new BadRequestException(`Survey is already ${status.toLowerCase()}.`);
    }
    survey.status = status;
    const saved = await this.surveyRepo.save(survey);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: status === 'CLOSED' ? 'SURVEY_CLOSED' : 'SURVEY_REOPENED',
      resourceType: 'Survey',
      resourceId: survey.id,
      summary: `Survey "${survey.title}" ${status === 'CLOSED' ? 'closed' : 'reopened'}.`,
    });
    return saved;
  }

  async getSurveyResults(id: string, actor?: AuthenticatedUser) {
    const survey = await this.surveyRepo.findOne({ where: { id } });
    if (!survey) throw new NotFoundException('Survey not found');
    const isStudentOnly = Boolean(actor && actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1);
    if (isStudentOnly && !survey.showResultsSummary) {
      throw new ForbiddenException('Aggregate survey results are restricted to authorized planning staff.');
    }
    const questionRepo = this.dataSource.getRepository(SurveyQuestionEntity);
    const [questions, responses] = await Promise.all([
      questionRepo.find({ where: { surveyId: id } }),
      this.surveyRespRepo.find({ where: { surveyId: id } }),
    ]);
    const aggregated = questions.map((question) => {
      const qType = (question.questionType || '').toUpperCase();
      const values = responses
        .map((response) => {
          const answers = (response.answersJson || {}) as Record<string, unknown>;
          return answers[question.id] ?? answers[question.prompt];
        })
        .filter((value) => value !== undefined && value !== null && value !== '');
      if (['TEXT', 'SHORT_ANSWER', 'LONG_ANSWER'].includes(qType)) {
        const suppress = isStudentOnly || (survey.isAnonymous && responses.length < 3);
        return {
          id: question.id,
          prompt: question.prompt,
          type: 'text' as const,
          responseCount: values.length,
          textResponses: suppress
            ? []
            : values
                .map((value) => String(value).trim())
                .filter((value) => value.length > 0)
                .slice(0, 20),
        };
      }
      if (['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'MULTIPLE_SELECT'].includes(qType)) {
        const optionCounts: Record<string, number> = {};
        for (const opt of question.optionsJson || []) optionCounts[opt] = 0;
        values.forEach((value) => {
          const items = Array.isArray(value) ? value : [value];
          items.forEach((item) => {
            const key = String(item);
            optionCounts[key] = (optionCounts[key] || 0) + 1;
          });
        });
        return {
          id: question.id,
          prompt: question.prompt,
          type: qType.toLowerCase(),
          responseCount: values.length,
          optionCounts,
        };
      }
      const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
      let total = 0;
      let count = 0;
      values.forEach((value) => {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric < 1 || numeric > 5) return;
        const bucket = String(Math.round(numeric));
        distribution[bucket] = (distribution[bucket] || 0) + 1;
        total += numeric;
        count += 1;
      });
      return {
        id: question.id,
        prompt: question.prompt,
        type: 'rating' as const,
        responseCount: count,
        averageRating: count ? Number((total / count).toFixed(2)) : 0,
        distribution,
      };
    });
    return {
      surveyId: survey.id,
      title: survey.title,
      status: survey.status,
      deadline: survey.deadline,
      totalResponses: responses.length,
      questions: aggregated,
      generatedAt: new Date().toISOString(),
    };
  }

  async submitSurveyResponse(surveyId: string, answers: Record<string, unknown>, actor: AuthenticatedUser) {
    const survey = await this.surveyRepo.findOne({ where: { id: surveyId } });
    if (survey && (survey.status || '').toUpperCase() !== 'ACTIVE') {
      throw new BadRequestException('This survey is closed and no longer accepts responses.');
    }
    const existing = await this.surveyRespRepo.findOne({
      where: { surveyId, studentId: actor.userId },
    });
    if (existing) throw new BadRequestException('You have already submitted a response for this survey.');
    const isAnon = survey ? survey.isAnonymous !== false : false;
    return this.surveyRespRepo.save(
      this.surveyRespRepo.create({
        id: uuid(),
        surveyId,
        studentId: isAnon ? null : actor.userId,
        answersJson: answers,
        status: 'SUBMITTED',
        isLocked: isAnon,
      })
    );
  }

  async listSuggestions(actor?: AuthenticatedUser) {
    const rows = await this.sugRepo.find({ order: { submittedAt: 'DESC' } });
    if (actor && actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      return rows.filter((r) => r.studentId === actor.userId);
    }
    return rows.map((r) => (r.isAnonymous ? { ...r, studentId: null } : r));
  }

  createSuggestion(body: { title: string; category: string; description: string }, actor: AuthenticatedUser) {
    return this.sugRepo.save(
      this.sugRepo.create({
        id: uuid(),
        title: body.title,
        category: body.category,
        description: body.description,
        studentId: actor.userId,
        status: 'SUBMITTED',
      })
    );
  }

  async respondToSuggestion(id: string, officialResponse: string, actor: AuthenticatedUser) {
    const sug = await this.sugRepo.findOne({ where: { id } });
    if (!sug) throw new NotFoundException('Suggestion not found');
    const trimmed = (officialResponse || '').trim();
    if (trimmed.length < 10) {
      throw new BadRequestException('Official response must be at least 10 characters.');
    }
    sug.status = 'RESPONDED';
    sug.officialResponse = trimmed;
    sug.respondedById = actor.userId;
    const saved = await this.sugRepo.save(sug);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'SUGGESTION_RESPONDED',
      resourceType: 'Suggestion',
      resourceId: sug.id,
      summary: `Official response recorded for student suggestion "${sug.title}".`,
    });
    return saved;
  }

  async updateSuggestionStatus(
    id: string,
    body: UpdateSuggestionStatusDto,
    actor: AuthenticatedUser
  ) {
    const sug = await this.sugRepo.findOne({ where: { id } });
    if (!sug) throw new NotFoundException('Suggestion not found');
    const status = (body.status || '').toUpperCase();
    if (!['SUBMITTED', 'UNDER_REVIEW', 'RESPONDED', 'IMPLEMENTED'].includes(status)) {
      throw new BadRequestException('Invalid suggestion status.');
    }
    if (body.officialResponse !== undefined && body.officialResponse.trim().length < 10) {
      throw new BadRequestException('Official response must be at least 10 characters.');
    }
    if (status === 'RESPONDED' && !(body.officialResponse || sug.officialResponse || '').trim()) {
      throw new BadRequestException('An official response is required before marking a suggestion as responded.');
    }
    if (status === 'IMPLEMENTED' && !(sug.officialResponse || body.officialResponse || '').trim()) {
      throw new BadRequestException('Record an official response before marking a suggestion as implemented.');
    }
    sug.status = status;
    if (body.officialResponse && body.officialResponse.trim()) {
      sug.officialResponse = body.officialResponse.trim();
      sug.respondedById = actor.userId;
    }
    if ((status === 'RESPONDED' || status === 'IMPLEMENTED') && !sug.respondedById) {
      sug.respondedById = actor.userId;
    }
    const saved = await this.sugRepo.save(sug);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'SUGGESTION_STATUS_UPDATED',
      resourceType: 'Suggestion',
      resourceId: sug.id,
      summary: `Suggestion "${sug.title}" status changed to ${status}.`,
    });
    return saved;
  }

  listAnnouncements(actor: AuthenticatedUser) {
    return this.annRepo.find({ order: { createdAt: 'DESC' } }).then((announcements) =>
      filterAnnouncementsForUser(announcements, actor),
    );
  }

  private async announcementAudienceRoles(audience: string): Promise<CoreActorRole[]> {
    const normalized = (audience || 'ALL').toUpperCase();
    if (normalized === 'STUDENTS') return [CoreActorRole.STUDENT];
    if (normalized === 'EXECUTIVES') {
      return [
        CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
        CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD,
        CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
      ];
    }
    if (normalized === 'STAFF') {
      return [
        CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
        CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD,
        CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
        CoreActorRole.DONOR_PROJECT_COORDINATOR,
        CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
      ];
    }
    return Object.values(CoreActorRole);
  }

  private async notifyAnnouncementAudience(
    announcement: AnnouncementEntity,
    action: 'PUBLISHED' | 'SCHEDULED',
  ) {
    const roles = await this.announcementAudienceRoles(announcement.audience);
    const title =
      announcement.title.length > 180 ? `${announcement.title.slice(0, 177)}...` : announcement.title;
    const message =
      action === 'SCHEDULED'
        ? `“${announcement.title}” is scheduled for ${new Date(announcement.scheduledAt || Date.now()).toLocaleString()}.`
        : `“${announcement.title}” has been published.`;
    const linkPath =
      announcement.audience === 'STUDENTS' ? '/student/announcements' : '/executive/announcements';

    await Promise.all(
      roles.map((role) =>
        this.notifRepo.save(
          this.notifRepo.create({
            id: uuid(),
            targetRole: role,
            title,
            message,
            type: 'INFO',
            linkPath,
            isRead: false,
          }),
        ),
      ),
    );
  }

  async createAnnouncement(
    body: CreateAnnouncementDto,
    actor: AuthenticatedUser,
  ) {
    const status = ((body.status || 'PUBLISHED') as string).toUpperCase();
    if (!['DRAFT', 'PUBLISHED', 'SCHEDULED'].includes(status)) {
      throw new BadRequestException('Invalid announcement status.');
    }
    if (!body.title.trim()) throw new BadRequestException('Announcement title is required.');
    if (!body.category.trim()) throw new BadRequestException('Announcement category is required.');
    if (!body.content.trim()) throw new BadRequestException('Announcement content is required.');

    const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
    if (status === 'SCHEDULED' && (!scheduledAt || Number.isNaN(scheduledAt.getTime()))) {
      throw new BadRequestException('A valid scheduled date is required.');
    }
    if (status === 'SCHEDULED' && scheduledAt!.getTime() <= Date.now()) {
      throw new BadRequestException('Scheduled date must be in the future.');
    }

    const saved = await this.annRepo.save(
      this.annRepo.create({
        id: uuid(),
        title: body.title.trim(),
        audience: (body.audience || 'ALL').toUpperCase(),
        category: body.category.trim(),
        content: body.content.trim(),
        publishedById: actor.userId,
        isPinned: Boolean(body.isPinned),
        status,
        createdAt: new Date(),
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
        scheduledAt: status === 'SCHEDULED' ? scheduledAt : null,
      }),
    );

    const action =
      status === 'DRAFT'
        ? 'ANNOUNCEMENT_CREATED'
        : status === 'SCHEDULED'
          ? 'ANNOUNCEMENT_SCHEDULED'
          : 'ANNOUNCEMENT_PUBLISHED';
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action,
      resourceType: 'Announcement',
      resourceId: saved.id,
      summary: `${status === 'DRAFT' ? 'Created' : status === 'SCHEDULED' ? 'Scheduled' : 'Published'} announcement ${saved.title}.`,
    });
    if (status !== 'DRAFT') {
      await this.notifyAnnouncementAudience(saved, status === 'SCHEDULED' ? 'SCHEDULED' : 'PUBLISHED');
    }
    return saved;
  }

  async updateAnnouncement(
    id: string,
    body: UpdateAnnouncementDto,
    actor: AuthenticatedUser,
  ) {
    const announcement = await this.annRepo.findOne({ where: { id } });
    if (!announcement) throw new NotFoundException('Announcement not found');
    if (announcement.status === 'ARCHIVED') {
      throw new BadRequestException('Archived announcements cannot be edited.');
    }
    if (!body.title.trim()) throw new BadRequestException('Announcement title is required.');
    if (!body.category.trim()) throw new BadRequestException('Announcement category is required.');
    if (!body.content.trim()) throw new BadRequestException('Announcement content is required.');

    announcement.title = body.title.trim();
    announcement.audience = (body.audience || announcement.audience || 'ALL').toUpperCase();
    announcement.category = body.category.trim();
    announcement.content = body.content.trim();
    if (body.isPinned !== undefined) announcement.isPinned = Boolean(body.isPinned);

    const saved = await this.annRepo.save(announcement);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ANNOUNCEMENT_UPDATED',
      resourceType: 'Announcement',
      resourceId: saved.id,
      summary: `Updated announcement ${saved.title}.`,
    });
    return saved;
  }

  async publishAnnouncement(id: string, actor: AuthenticatedUser) {
    const announcement = await this.annRepo.findOne({ where: { id } });
    if (!announcement) throw new NotFoundException('Announcement not found');
    if (announcement.status === 'ARCHIVED') {
      throw new BadRequestException('Archived announcements cannot be published.');
    }
    if (announcement.status === 'PUBLISHED' && !announcement.scheduledAt) return announcement;

    announcement.status = 'PUBLISHED';
    announcement.publishedAt = new Date();
    announcement.scheduledAt = null;
    const saved = await this.annRepo.save(announcement);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ANNOUNCEMENT_PUBLISHED',
      resourceType: 'Announcement',
      resourceId: saved.id,
      summary: `Published announcement ${saved.title}.`,
    });
    await this.notifyAnnouncementAudience(saved, 'PUBLISHED');
    return saved;
  }

  async scheduleAnnouncement(
    id: string,
    body: AnnouncementActionDto,
    actor: AuthenticatedUser,
  ) {
    if (!body.scheduledAt) throw new BadRequestException('Scheduled date is required.');
    const scheduledAt = new Date(body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('Scheduled date must be in the future.');
    }
    const announcement = await this.annRepo.findOne({ where: { id } });
    if (!announcement) throw new NotFoundException('Announcement not found');
    if (announcement.status === 'ARCHIVED') {
      throw new BadRequestException('Archived announcements cannot be scheduled.');
    }

    announcement.status = 'SCHEDULED';
    announcement.scheduledAt = scheduledAt;
    announcement.publishedAt = null;
    const saved = await this.annRepo.save(announcement);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ANNOUNCEMENT_SCHEDULED',
      resourceType: 'Announcement',
      resourceId: saved.id,
      summary: `Scheduled announcement ${saved.title} for ${scheduledAt.toISOString()}.`,
    });
    await this.notifyAnnouncementAudience(saved, 'SCHEDULED');
    return saved;
  }

  async archiveAnnouncement(id: string, actor: AuthenticatedUser) {
    const announcement = await this.annRepo.findOne({ where: { id } });
    if (!announcement) throw new NotFoundException('Announcement not found');
    if (announcement.status === 'ARCHIVED') return announcement;

    announcement.status = 'ARCHIVED';
    const saved = await this.annRepo.save(announcement);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ANNOUNCEMENT_ARCHIVED',
      resourceType: 'Announcement',
      resourceId: saved.id,
      summary: `Archived announcement ${saved.title}.`,
    });
    return saved;
  }

  async listNotifications(actor: AuthenticatedUser) {
    const rows = await this.notifRepo.find({
      where: actor.roles.map((r) => ({ targetRole: r })),
      order: { createdAt: 'DESC' },
    });
    return rows.filter((n) => !n.recipientUserId || n.recipientUserId === actor.userId);
  }

  async markNotificationRead(id: string, actor?: AuthenticatedUser) {
    if (actor) {
      const notif = await this.notifRepo.findOne({ where: { id } });
      if (!notif) throw new NotFoundException('Notification not found');
      const roleMatch = actor.roles.includes(notif.targetRole);
      const userMatch = !notif.recipientUserId || notif.recipientUserId === actor.userId;
      if (!roleMatch || !userMatch) {
        throw new ForbiddenException('You cannot modify another user’s notification.');
      }
    }
    await this.notifRepo.update({ id }, { isRead: true });
    return { updated: true };
  }

  async markAllNotificationsRead(actor: AuthenticatedUser) {
    const rows = await this.listNotifications(actor);
    const unreadIds = rows.filter((n) => !n.isRead).map((n) => n.id);
    for (const id of unreadIds) {
      await this.notifRepo.update({ id }, { isRead: true });
    }
    return { updated: true };
  }

  async getNotificationPreferences(actor: AuthenticatedUser) {
    const row = await this.settingRepo.findOne({ where: { settingKey: `notif_prefs_${actor.userId}` } });
    if (!row) {
      return {
        deadlineAlerts: true,
        reportSubmissions: true,
        securityAlerts: true,
        systemEvents: true,
        emailDigest: false,
      };
    }
    try {
      return JSON.parse(row.settingValue) as Record<string, boolean>;
    } catch {
      return { deadlineAlerts: true, reportSubmissions: true, securityAlerts: true, systemEvents: true, emailDigest: false };
    }
  }

  async updateNotificationPreferences(prefs: Record<string, boolean>, actor: AuthenticatedUser) {
    const key = `notif_prefs_${actor.userId}`;
    let row = await this.settingRepo.findOne({ where: { settingKey: key } });
    if (!row) {
      row = this.settingRepo.create({ id: uuid(), settingKey: key, settingValue: JSON.stringify(prefs) });
    } else {
      row.settingValue = JSON.stringify(prefs);
    }
    await this.settingRepo.save(row);
    return prefs;
  }
}

@ApiTags('Audit, Decision, Integrations & Engagement')
@ApiBearerAuth()
@Controller()
export class OperationsController {
  constructor(private readonly service: OperationsService) {}

  @Get('documents')
  listDocuments(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listDocuments(user);
  }

  @Get('documents/:id/download')
  downloadDoc(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    return this.service.downloadDocument(id, user, res);
  }

  @Post('documents')
  @RequirePermissions({ resource: 'evidence', action: 'create' })
  saveDocumentMeta(
    @Body()
    body: {
      title: string;
      fileName: string;
      fileType?: string;
      sizeLabel?: string;
      sizeKb?: number;
      orgUnitId?: string;
      reportId?: string;
      projectId?: string;
      donorId?: string;
      category?: string;
      isConfidential?: boolean;
      objectiveId?: string;
      kpiId?: string;
      activityId?: string;
      milestone?: string;
      periodLabel?: string;
      description?: string;
      notes?: string;
    },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.saveDocumentMetadata(body, user);
  }

  @Post('documents/upload')
  @RequirePermissions({ resource: 'evidence', action: 'create' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const configuredPath = process.env.FILE_STORAGE_PATH;
          const dest = process.env.VERCEL
            ? configuredPath && configuredPath.startsWith('/tmp')
              ? configuredPath
              : path.join(os.tmpdir(), 'hu-spms-uploads')
            : path.resolve(configuredPath || './uploads');
          if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
          cb(null, dest);
        },
        filename: (_req, file, cb) => {
          const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
          cb(null, `${uuid()}${safeExt}`);
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed = [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'image/png',
          'image/jpeg',
        ];
        cb(null, allowed.includes(file.mimetype));
      },
    })
  )
  uploadDoc(
    @UploadedFile() file: Express.Multer.File,
    @Body()
    body: {
      title: string;
      reportId?: string;
      projectId?: string;
      donorId?: string;
      category?: string;
      isConfidential?: boolean | string;
      objectiveId?: string;
      kpiId?: string;
      activityId?: string;
      milestone?: string;
      periodLabel?: string;
      description?: string;
      notes?: string;
    },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.saveUploadedDocument(file, body, user);
  }

  @Patch('documents/:id/verify')
  @RequirePermissions({ resource: 'evidence', action: 'review' })
  verifyDoc(
    @Param('id') id: string,
    @Body() body: { status: VerificationStatus; notes?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyDocument(id, body.status, body.notes, user);
  }

  @Get('audit-findings')
  listFindings(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listFindings(user);
  }

  @Post('audit-findings')
  @RequirePermissions({ resource: 'audit_findings', action: 'create' })
  createFinding(@Body() dto: CreateAuditFindingDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createFinding(dto, user);
  }

  @Get('corrective-actions')
  listCorrectiveActions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listCorrectiveActions(user);
  }

  @Post('corrective-actions')
  @RequirePermissions({ resource: 'corrective_actions', action: 'create' })
  createCA(@Body() dto: CreateCorrectiveActionDto) {
    return this.service.createCorrectiveAction(dto);
  }

  @Patch('corrective-actions/:id')
  @RequirePermissions({ resource: 'corrective_actions', action: 'update' })
  updateCA(
    @Param('id') id: string,
    @Body() body: { status: CorrectiveActionStatus; remarks?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateCorrectiveAction(id, body.status, body.remarks, user);
  }

  @Get('audit-logs')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR, CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  listLogs(
    @Query('search') search?: string,
    @Query('action') action?: string,
    @Query('userId') userId?: string,
    @Query('severity') severity?: string,
    @Query('from') from?: string,
    @Query('to') to?: string
  ) {
    return this.service.listAuditLogs({ search, action, userId, severity, from, to });
  }

  @Get('login-history')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR, CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  listLoginHistory(
    @Query('search') search?: string,
    @Query('success') success?: string,
    @Query('from') from?: string,
    @Query('to') to?: string
  ) {
    return this.service.listLoginHistory({ search, success, from, to });
  }

  @Get('security-events')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR, CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  listSecurityEvents() {
    return this.service.listSecurityEvents();
  }

  @Get('monitoring/health')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  getMonitoringHealth() {
    return this.service.getSystemMonitoring();
  }

  @Get('integrations')
  listIntegrations(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listIntegrations(user);
  }

  @Get('integrations/logs')
  listIntegrationLogs(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listIntegrationLogs(user);
  }

  @Patch('integrations/:id')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  updateIntegration(@Param('id') id: string, @Body() body: { endpointUrl: string; notes: string }) {
    return this.service.updateIntegrationEndpoint(id, body.endpointUrl, body.notes);
  }

  @Post('integrations/:id/sync')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  syncIntegration(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.triggerIntegrationSync(id, user);
  }

  @Get('decision-support/overview')
  listDecisions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listDecisions(user);
  }

  @Post('decision-support/decisions')
  @RequirePermissions({ resource: 'decision_support', action: 'create' })
  createDecision(
    @Body() body: CreateDecisionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createDecision(body, user);
  }

  @Post('decision-support/decisions/:id')
  @RequirePermissions({ resource: 'decision_support', action: 'approve' })
  recordDecision(
    @Param('id') id: string,
    @Body() body: RecordDecisionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordDecision(id, body, user);
  }

  @Patch('decision-support/decisions/:id')
  @RequirePermissions({ resource: 'decision_support', action: 'update' })
  commentDecision(
    @Param('id') id: string,
    @Body() body: { comment: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.commentDecision(id, body.comment, user);
  }

  @Get('surveys')
  listSurveys(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listSurveys(user);
  }

  @Post('surveys')
  @RequirePermissions({ resource: 'surveys', action: 'create' })
  createSurvey(
    @Body() body: CreateSurveyDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createSurvey(body, user);
  }

  @Get('surveys/:id/results')
  @RequirePermissions({ resource: 'surveys', action: 'view' })
  getSurveyResults(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getSurveyResults(id, user);
  }

  @Patch('surveys/:id/status')
  @RequirePermissions({ resource: 'surveys', action: 'create' })
  updateSurveyStatus(
    @Param('id') id: string,
    @Body() body: UpdateSurveyStatusDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateSurveyStatus(id, body.status, user);
  }

  @Post('surveys/:id/responses')
  @RequirePermissions({ resource: 'surveys', action: 'submit' })
  submitSurvey(
    @Param('id') id: string,
    @Body() answers: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.submitSurveyResponse(id, answers, user);
  }

  @Get('suggestions')
  listSuggestions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listSuggestions(user);
  }

  @Post('suggestions')
  @RequirePermissions({ resource: 'suggestions', action: 'create' })
  createSuggestion(
    @Body() body: { title: string; category: string; description: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createSuggestion(body, user);
  }

  @Post('suggestions/:id/respond')
  @RequirePermissions({ resource: 'suggestions', action: 'review' })
  respondSuggestion(
    @Param('id') id: string,
    @Body() body: { officialResponse: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.respondToSuggestion(id, body.officialResponse, user);
  }

  @Patch('suggestions/:id/status')
  @RequirePermissions({ resource: 'suggestions', action: 'review' })
  updateSuggestionStatus(
    @Param('id') id: string,
    @Body() body: UpdateSuggestionStatusDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateSuggestionStatus(id, body, user);
  }

  @Get('announcements')
  listAnnouncements(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listAnnouncements(user);
  }

  @Post('announcements')
  @RequirePermissions({ resource: 'announcements', action: 'create' })
  createAnnouncement(
    @Body() body: CreateAnnouncementDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createAnnouncement(body, user);
  }

  @Patch('announcements/:id')
  @RequirePermissions({ resource: 'announcements', action: 'update' })
  updateAnnouncement(
    @Param('id') id: string,
    @Body() body: UpdateAnnouncementDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateAnnouncement(id, body, user);
  }

  @Post('announcements/:id/publish')
  @RequirePermissions({ resource: 'announcements', action: 'update' })
  publishAnnouncement(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.publishAnnouncement(id, user);
  }

  @Post('announcements/:id/schedule')
  @RequirePermissions({ resource: 'announcements', action: 'update' })
  scheduleAnnouncement(
    @Param('id') id: string,
    @Body() body: AnnouncementActionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.scheduleAnnouncement(id, body, user);
  }

  @Post('announcements/:id/archive')
  @RequirePermissions({ resource: 'announcements', action: 'update' })
  archiveAnnouncement(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.archiveAnnouncement(id, user);
  }

  @Get('notifications')
  listNotifications(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listNotifications(user);
  }

  @Patch('notifications/:id/read')
  markNotificationRead(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.markNotificationRead(id, user);
  }

  @Post('notifications/read-all')
  markAllNotificationsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.service.markAllNotificationsRead(user);
  }

  @Get('notifications/preferences')
  getNotificationPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getNotificationPreferences(user);
  }

  @Patch('notifications/preferences')
  updateNotificationPreferences(
    @Body() prefs: Record<string, boolean>,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateNotificationPreferences(prefs, user);
  }
}
