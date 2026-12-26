import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { DataSource, In, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CoreActorRole,
  KpiDirection,
  KpiMeasurementType,
  ProjectStatus,
  VerificationStatus,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import { calculateKpiAchievement } from '../../common/utilities/kpi-calculator';
import {
  AuditLogEntity,
  DocumentEntity,
  DonorEntity,
  DonorProjectEntity,
  NotificationEntity,
  ProjectActivityEntity,
  ProjectBudgetAllocationEntity,
  ProjectBudgetRevisionEntity,
  ProjectDeliverableEntity,
  ProjectExpenditureEntity,
  ProjectIndicatorEntity,
  ProjectMilestoneEntity,
  ProjectPhysicalAccomplishmentEntity,
  ProjectWorkPackageEntity,
} from '../../database/entities/donor-audit-engagement.entities';
import { PerformanceReportEntity } from '../../database/entities/kpi-reporting.entities';
import { OrgUnitEntity } from '../../database/entities/organization.entities';
import { StrategicObjectiveEntity } from '../../database/entities/planning.entities';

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

export class CreateDonorDto {
  @IsString() code: string;
  @IsString() name: string;
  @IsOptional() @IsString() category?: string;
  @IsString() country: string;
  @IsString() contactPerson: string;
  @IsString() contactEmail: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() website?: string;
  @IsString() focusArea: string;
  @IsOptional() @IsString() agreementReference?: string;
  @IsOptional() @IsString() agreementStartDate?: string;
  @IsOptional() @IsString() agreementEndDate?: string;
  @IsOptional() @IsString() reportingRequirements?: string;
  @IsOptional() @IsString() communicationNotes?: string;
  @IsOptional() @IsString() currency?: string;
  @IsNumber() @Min(0) totalCommittedEtb: number;
}

export class UpdateDonorDto {
  @IsOptional() @IsString() code?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() contactPerson?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() website?: string;
  @IsOptional() @IsString() focusArea?: string;
  @IsOptional() @IsString() agreementReference?: string;
  @IsOptional() @IsString() agreementStartDate?: string;
  @IsOptional() @IsString() agreementEndDate?: string;
  @IsOptional() @IsString() reportingRequirements?: string;
  @IsOptional() @IsString() communicationNotes?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsNumber() @Min(0) totalCommittedEtb?: number;
}

export class CreateProjectDto {
  @IsString() code: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() expectedOutcomes?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() agreementReference?: string;
  @IsString() donorId: string;
  @IsString() orgUnitId: string;
  @IsOptional() @IsString() strategicObjectiveId?: string;
  @IsOptional() @IsString() coordinatorId?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsNumber() exchangeRateToEtb?: number;
  @IsNumber() @Min(0) approvedBudgetEtb: number;
  @IsOptional() @IsNumber() @Min(0) approvedBudgetNative?: number;
  @IsNumber() @Min(0) allocatedBudgetEtb: number;
  @IsOptional() @IsString() fundingPeriod?: string;
  @IsInt() @Min(1) totalMilestones: number;
  @IsString() startDate: string;
  @IsString() endDate: string;
  @IsOptional() @IsBoolean() submitForApproval?: boolean;
}

export class UpdateProjectDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() expectedOutcomes?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() agreementReference?: string;
  @IsOptional() @IsString() orgUnitId?: string;
  @IsOptional() @IsString() strategicObjectiveId?: string;
  @IsOptional() @IsString() fundingPeriod?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsInt() @Min(1) totalMilestones?: number;
  @IsOptional() @IsNumber() @Min(0) physicalTargetPercent?: number;
}

export class ProjectApprovalDto {
  @IsString() decision: 'APPROVED' | 'RETURNED' | 'CANCELLED';
  @IsOptional() @IsString() comment?: string;
}

export class ProjectOperationalStatusDto {
  @IsEnum(ProjectStatus) status: ProjectStatus;
  @IsOptional() @IsString() reason?: string;
}

export class FundingReceiptDto {
  @IsNumber() amountNative: number;
  @IsString() currency: string;
  @IsOptional() @IsNumber() exchangeRateToEtb?: number;
  @IsOptional() @IsString() notes?: string;
}

export class CreateWorkPackageDto {
  @IsString() code: string;
  @IsString() title: string;
  @IsString() objectives: string;
  @IsOptional() @IsString() outputLink?: string;
  @IsString() responsiblePerson: string;
  @IsOptional() @IsString() orgUnitId?: string;
  @IsString() startDate: string;
  @IsString() endDate: string;
}

export class UpdateWorkPackageDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() outputLink?: string;
  @IsOptional() @IsString() responsiblePerson?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsNumber() progressPercent?: number;
}

export class CreateProjectActivityDto {
  @IsOptional() @IsString() workPackageId?: string;
  @IsString() orgUnitId: string;
  @IsString() responsiblePerson: string;
  @IsOptional() @IsString() responsibleUserId?: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsString() startDate: string;
  @IsString() dueDate: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsNumber() progressPercent?: number;
  @IsOptional() @IsString() challenges?: string;
  @IsOptional() @IsString() correctiveActions?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsString() completionNotes?: string;
}

export class UpdateProjectActivityDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsNumber() progressPercent?: number;
  @IsOptional() @IsString() challenges?: string;
  @IsOptional() @IsString() correctiveActions?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsString() completionNotes?: string;
  @IsOptional() @IsBoolean() verified?: boolean;
}

export class CreateMilestoneDto {
  @IsOptional() @IsString() workPackageId?: string;
  @IsOptional() @IsString() activityId?: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsString() dueDate: string;
  @IsString() responsiblePerson: string;
}

export class UpdateMilestoneDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() achievedAt?: string;
  @IsOptional() @IsString() achievementNotes?: string;
  @IsOptional() @IsString() evidenceId?: string;
}

export class CreateDeliverableDto {
  @IsOptional() @IsString() workPackageId?: string;
  @IsOptional() @IsString() milestoneId?: string;
  @IsString() title: string;
  @IsString() description: string;
  @IsString() dueDate: string;
  @IsOptional() @IsString() documentId?: string;
}

export class VerifyDeliverableDto {
  @IsString() decision: 'VERIFIED' | 'RETURNED';
  @IsOptional() @IsString() comment?: string;
}

export class CreateBudgetAllocationDto {
  @IsOptional() @IsString() workPackageId?: string;
  @IsOptional() @IsString() activityId?: string;
  @IsString() category: string;
  @IsNumber() allocatedAmount: number;
  @IsOptional() @IsNumber() committedAmount?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsNumber() exchangeRateToEtb?: number;
  @IsOptional() @IsString() notes?: string;
}

export class CreateBudgetRevisionDto {
  @IsString() revisionType: 'BUDGET_AMENDMENT' | 'REALLOCATION';
  @IsOptional() @IsString() fromCategory?: string;
  @IsOptional() @IsString() toCategory?: string;
  @IsNumber() amount: number;
  @IsOptional() @IsString() currency?: string;
  @IsString() reason: string;
}

export class RecordExpenditureDto {
  @IsOptional() @IsString() allocationId?: string;
  @IsOptional() @IsString() activityId?: string;
  @IsString() periodLabel: string;
  @IsString() category: string;
  @IsString() transactionDate: string;
  @IsString() referenceNumber: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsNumber() originalAmount?: number;
  @IsOptional() @IsNumber() exchangeRate?: number;
  @IsNumber() amountEtb: number;
  @IsString() description: string;
  @IsOptional() @IsString() documentId?: string;
}

export class VerifyTransactionDto {
  @IsString() decision: 'VERIFIED' | 'REJECTED';
  @IsOptional() @IsString() comment?: string;
}

export class AdjustExpenditureDto {
  @IsNumber() amountDeltaEtb: number;
  @IsString() referenceNumber: string;
  @IsString() transactionDate: string;
  @IsString() reason: string;
  @IsOptional() @IsString() documentId?: string;
}

export class CreateProjectIndicatorDto {
  @IsOptional() @IsString() objectiveId?: string;
  @IsOptional() @IsString() workPackageId?: string;
  @IsString() code: string;
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsString() unit: string;
  @IsString() measurementMethod: string;
  @IsString() direction: string;
  @IsNumber() baselineValue: number;
  @IsNumber() targetValue: number;
  @IsOptional() @IsString() frequency?: string;
}

export class RecordPhysicalDto {
  @IsOptional() @IsString() indicatorId?: string;
  @IsOptional() @IsString() workPackageId?: string;
  @IsOptional() @IsString() achievementDate?: string;
  @IsOptional() @IsNumber() quantityAchieved?: number;
  @IsOptional() @IsString() measurementUnit?: string;
  @IsNumber() physicalActualPercent: number;
  @IsInt() milestonesCompleted: number;
  @IsString() deliverablesSummary: string;
  @IsOptional() @IsString() explanation?: string;
  @IsOptional() @IsString() documentId?: string;
}

@Injectable()
export class DonorService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(DonorEntity) private readonly donorRepo: Repository<DonorEntity>,
    @InjectRepository(DonorProjectEntity) private readonly projectRepo: Repository<DonorProjectEntity>,
    @InjectRepository(ProjectWorkPackageEntity) private readonly wpRepo: Repository<ProjectWorkPackageEntity>,
    @InjectRepository(ProjectActivityEntity) private readonly actRepo: Repository<ProjectActivityEntity>,
    @InjectRepository(ProjectMilestoneEntity) private readonly milestoneRepo: Repository<ProjectMilestoneEntity>,
    @InjectRepository(ProjectDeliverableEntity) private readonly deliverableRepo: Repository<ProjectDeliverableEntity>,
    @InjectRepository(ProjectBudgetAllocationEntity) private readonly allocRepo: Repository<ProjectBudgetAllocationEntity>,
    @InjectRepository(ProjectBudgetRevisionEntity) private readonly revRepo: Repository<ProjectBudgetRevisionEntity>,
    @InjectRepository(ProjectExpenditureEntity) private readonly expRepo: Repository<ProjectExpenditureEntity>,
    @InjectRepository(ProjectIndicatorEntity) private readonly indRepo: Repository<ProjectIndicatorEntity>,
    @InjectRepository(ProjectPhysicalAccomplishmentEntity) private readonly physRepo: Repository<ProjectPhysicalAccomplishmentEntity>,
    @InjectRepository(DocumentEntity) private readonly docRepo: Repository<DocumentEntity>,
    @InjectRepository(PerformanceReportEntity) private readonly reportRepo: Repository<PerformanceReportEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgUnitRepo: Repository<OrgUnitEntity>,
    @InjectRepository(StrategicObjectiveEntity) private readonly objRepo: Repository<StrategicObjectiveEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    @InjectRepository(AuditLogEntity) private readonly logRepo: Repository<AuditLogEntity>,
    private readonly auditTrail: AuditTrailService
  ) {}

  private isGlobalOversight(actor: AuthenticatedUser): boolean {
    return actor.roles.some((r) =>
      [
        CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
        CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        CoreActorRole.INTERNAL_AUDITOR_EVALUATOR,
        CoreActorRole.SYSTEM_ADMINISTRATOR,
      ].includes(r)
    );
  }

  private isApprover(actor: AuthenticatedUser): boolean {
    return (
      actor.roles.some((r) =>
        [
          CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT,
          CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        ].includes(r)
      ) && actor.permissions.includes('donor_projects:approve')
    );
  }

  private assertNotStudent(actor: AuthenticatedUser) {
    if (actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      throw new ForbiddenException('Students cannot access confidential donor or project management records.');
    }
  }

  async getScopedProjects(actor: AuthenticatedUser): Promise<DonorProjectEntity[]> {
    this.assertNotStudent(actor);
    const all = await this.projectRepo.find({ order: { createdAt: 'DESC' } });
    if (this.isGlobalOversight(actor)) return all;
    if (actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      return all.filter((p) => p.coordinatorId === actor.userId);
    }
    if (actor.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      const unitIds = new Set(
        [actor.orgUnitId, ...(actor.subordinateOrgUnitIds || [])].filter(Boolean) as string[]
      );
      return all.filter((p) => unitIds.has(p.orgUnitId));
    }
    if (actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)) {
      return actor.orgUnitId ? all.filter((p) => p.orgUnitId === actor.orgUnitId) : [];
    }
    return [];
  }

  async getScopedDonors(actor: AuthenticatedUser): Promise<DonorEntity[]> {
    this.assertNotStudent(actor);
    const all = await this.donorRepo.find({ order: { createdAt: 'DESC' } });
    if (this.isGlobalOversight(actor)) return all;
    const projects = await this.getScopedProjects(actor);
    const projectDonorIds = new Set(projects.map((p) => p.donorId));
    if (actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      return all.filter((d) => projectDonorIds.has(d.id) || d.createdById === actor.userId);
    }
    return all.filter((d) => projectDonorIds.has(d.id));
  }

  async assertProjectAccess(projectId: string, actor: AuthenticatedUser): Promise<DonorProjectEntity> {
    this.assertNotStudent(actor);
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Donor project not found');
    if (this.isGlobalOversight(actor)) return project;
    if (actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      if (project.coordinatorId !== actor.userId) {
        throw new ForbiddenException('You are only authorized to access projects assigned to you.');
      }
      return project;
    }
    if (actor.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      const unitIds = new Set(
        [actor.orgUnitId, ...(actor.subordinateOrgUnitIds || [])].filter(Boolean) as string[]
      );
      if (!unitIds.has(project.orgUnitId)) {
        throw new ForbiddenException('This project belongs to an unrelated organizational unit.');
      }
      return project;
    }
    if (actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)) {
      if (project.orgUnitId !== actor.orgUnitId) {
        throw new ForbiddenException('This project belongs to an unrelated organizational unit.');
      }
      return project;
    }
    throw new ForbiddenException('Unauthorized access to donor project.');
  }

  async assertDonorAccess(donorId: string, actor: AuthenticatedUser): Promise<DonorEntity> {
    const donor = await this.donorRepo.findOne({ where: { id: donorId } });
    if (!donor) throw new NotFoundException('Donor not found');
    const scoped = await this.getScopedDonors(actor);
    if (!scoped.some((d) => d.id === donorId)) {
      throw new ForbiddenException('You are not authorized to access this donor profile.');
    }
    return donor;
  }

  private async notifyRoles(
    roles: CoreActorRole[],
    title: string,
    message: string,
    type: string,
    linkPath: string
  ) {
    for (const targetRole of roles) {
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole,
          title,
          message,
          type,
          linkPath,
          isRead: false,
        })
      );
    }
  }

  // ---------------- DONORS ----------------
  listDonors(actor: AuthenticatedUser) {
    return this.getScopedDonors(actor);
  }

  async createDonor(dto: CreateDonorDto, actor: AuthenticatedUser) {
    const code = (dto.code || '').trim().toUpperCase();
    const name = (dto.name || '').trim();
    if (!code || !name) throw new BadRequestException('Donor code and name are required.');
    const existing = await this.donorRepo.find();
    if (
      existing.some(
        (d) =>
          d.code.trim().toUpperCase() === code ||
          d.name.trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      throw new ConflictException('A donor organization with this code or name already exists.');
    }
    if (dto.agreementStartDate) assertIsoDate(dto.agreementStartDate, 'Agreement start date');
    if (dto.agreementEndDate) assertIsoDate(dto.agreementEndDate, 'Agreement end date');
    if (dto.agreementStartDate && dto.agreementEndDate && dto.agreementStartDate > dto.agreementEndDate) {
      throw new BadRequestException('Agreement end date must be on or after the start date.');
    }

    const saved = await this.donorRepo.save(
      this.donorRepo.create({
        id: uuid(),
        code,
        name,
        category: (dto.category || 'Multilateral').trim(),
        country: dto.country.trim(),
        contactPerson: dto.contactPerson.trim(),
        contactEmail: dto.contactEmail.trim(),
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        website: dto.website?.trim() || null,
        focusArea: dto.focusArea.trim(),
        agreementReference: dto.agreementReference?.trim() || null,
        agreementStartDate: dto.agreementStartDate || null,
        agreementEndDate: dto.agreementEndDate || null,
        reportingRequirements: dto.reportingRequirements?.trim() || null,
        communicationNotes: dto.communicationNotes?.trim() || null,
        currency: (dto.currency || 'ETB').trim().toUpperCase(),
        totalCommittedEtb: Number(dto.totalCommittedEtb || 0),
        status: 'ACTIVE',
        createdById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_CREATED',
      resourceType: 'Donor',
      resourceId: saved.id,
      summary: `Registered donor ${saved.code}: ${saved.name}.`,
    });
    return saved;
  }

  async updateDonor(id: string, dto: UpdateDonorDto, actor: AuthenticatedUser) {
    const donor = await this.assertDonorAccess(id, actor);
    const all = await this.donorRepo.find();
    if (dto.code !== undefined) {
      const code = dto.code.trim().toUpperCase();
      if (!code) throw new BadRequestException('Donor code cannot be empty.');
      if (all.some((d) => d.id !== id && d.code.trim().toUpperCase() === code)) {
        throw new ConflictException(`Donor code ${code} is already registered.`);
      }
      donor.code = code;
    }
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) throw new BadRequestException('Donor name cannot be empty.');
      if (all.some((d) => d.id !== id && d.name.trim().toLowerCase() === name.toLowerCase())) {
        throw new ConflictException(`Donor organization "${name}" already exists.`);
      }
      donor.name = name;
    }
    if (dto.agreementStartDate) assertIsoDate(dto.agreementStartDate, 'Agreement start date');
    if (dto.agreementEndDate) assertIsoDate(dto.agreementEndDate, 'Agreement end date');
    const start = dto.agreementStartDate ?? donor.agreementStartDate;
    const end = dto.agreementEndDate ?? donor.agreementEndDate;
    if (start && end && start > end) {
      throw new BadRequestException('Agreement end date must be on or after the start date.');
    }

    Object.assign(donor, {
      ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
      ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
      ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson.trim() } : {}),
      ...(dto.contactEmail !== undefined ? { contactEmail: dto.contactEmail.trim() } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
      ...(dto.address !== undefined ? { address: dto.address.trim() || null } : {}),
      ...(dto.website !== undefined ? { website: dto.website.trim() || null } : {}),
      ...(dto.focusArea !== undefined ? { focusArea: dto.focusArea.trim() } : {}),
      ...(dto.agreementReference !== undefined ? { agreementReference: dto.agreementReference.trim() || null } : {}),
      ...(dto.agreementStartDate !== undefined ? { agreementStartDate: dto.agreementStartDate || null } : {}),
      ...(dto.agreementEndDate !== undefined ? { agreementEndDate: dto.agreementEndDate || null } : {}),
      ...(dto.reportingRequirements !== undefined ? { reportingRequirements: dto.reportingRequirements.trim() || null } : {}),
      ...(dto.communicationNotes !== undefined ? { communicationNotes: dto.communicationNotes.trim() || null } : {}),
      ...(dto.currency !== undefined ? { currency: dto.currency.trim().toUpperCase() } : {}),
      ...(dto.totalCommittedEtb !== undefined ? { totalCommittedEtb: Number(dto.totalCommittedEtb) } : {}),
    });
    const saved = await this.donorRepo.save(donor);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_UPDATED',
      resourceType: 'Donor',
      resourceId: saved.id,
      summary: `Updated donor profile ${saved.code}: ${saved.name}.`,
    });
    return saved;
  }

  async setDonorStatus(id: string, statusInput: string, actor: AuthenticatedUser) {
    const donor = await this.assertDonorAccess(id, actor);
    const status = String(statusInput || '').toUpperCase();
    if (!['ACTIVE', 'INACTIVE'].includes(status)) {
      throw new BadRequestException('Donor status must be ACTIVE or INACTIVE.');
    }
    if (status === 'INACTIVE') {
      const activeProjects = await this.projectRepo.count({
        where: { donorId: id, status: In([ProjectStatus.ACTIVE, ProjectStatus.DELAYED, ProjectStatus.PENDING_APPROVAL]) },
      });
      if (activeProjects > 0) {
        throw new BadRequestException('Cannot deactivate a donor that still has active or pending projects.');
      }
    }
    donor.status = status;
    const saved = await this.donorRepo.save(donor);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: status === 'ACTIVE' ? 'DONOR_ACTIVATED' : 'DONOR_DEACTIVATED',
      resourceType: 'Donor',
      resourceId: saved.id,
      summary: `Set donor ${saved.code} status to ${status}.`,
    });
    return saved;
  }

  // ---------------- PROJECTS ----------------
  listProjects(actor: AuthenticatedUser) {
    return this.getScopedProjects(actor);
  }

  async createProject(dto: CreateProjectDto, actor: AuthenticatedUser) {
    const code = (dto.code || '').trim().toUpperCase();
    const title = (dto.title || '').trim();
    if (!code || !title) throw new BadRequestException('Project code and title are required.');
    const existing = await this.projectRepo.findOne({ where: { code } });
    if (existing) throw new ConflictException(`Project code ${code} already exists.`);

    const donor = await this.donorRepo.findOne({ where: { id: dto.donorId } });
    if (!donor) throw new BadRequestException('Selected donor organization was not found.');
    if (String(donor.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      throw new BadRequestException('Cannot register a project under an inactive donor.');
    }

    const orgUnit = await this.orgUnitRepo.findOne({ where: { id: dto.orgUnitId } });
    if (!orgUnit) throw new BadRequestException('Responsible organizational unit was not found.');

    if (dto.strategicObjectiveId) {
      const obj = await this.objRepo.findOne({ where: { id: dto.strategicObjectiveId } });
      if (!obj) throw new BadRequestException('Linked strategic objective was not found.');
    }

    const startDate = assertIsoDate(dto.startDate, 'Start date');
    const endDate = assertIsoDate(dto.endDate, 'Expected completion date');
    if (startDate > endDate) {
      throw new BadRequestException('Expected completion date must be on or after the start date.');
    }

    const currency = (dto.currency || donor.currency || 'ETB').trim().toUpperCase();
    const exchangeRate = Number(dto.exchangeRateToEtb || 1);
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      throw new BadRequestException('Exchange rate must be greater than zero.');
    }

    const approvedNative = Number(dto.approvedBudgetNative ?? dto.approvedBudgetEtb);
    const approvedEtb =
      currency === 'ETB' ? approvedNative : Number(dto.approvedBudgetEtb || approvedNative * exchangeRate);
    if (approvedNative < 0 || approvedEtb < 0) {
      throw new BadRequestException('Approved budget must be non-negative.');
    }
    if (Number(dto.allocatedBudgetEtb) > approvedEtb) {
      throw new BadRequestException('Initial allocated budget cannot exceed the approved project budget.');
    }

    // Coordinators cannot self-approve projects; new coordinator projects start as DRAFT or PENDING_APPROVAL.
    const initialStatus = dto.submitForApproval ? ProjectStatus.PENDING_APPROVAL : ProjectStatus.DRAFT;

    const coordinatorId =
      this.isApprover(actor) && dto.coordinatorId ? dto.coordinatorId : actor.userId;

    const saved = await this.projectRepo.save(
      this.projectRepo.create({
        id: uuid(),
        code,
        title,
        description: dto.description?.trim() || null,
        objectives: dto.objectives?.trim() || null,
        expectedOutcomes: dto.expectedOutcomes?.trim() || null,
        location: dto.location?.trim() || null,
        agreementReference: dto.agreementReference?.trim() || null,
        donorId: dto.donorId,
        orgUnitId: dto.orgUnitId,
        strategicObjectiveId: dto.strategicObjectiveId || null,
        coordinatorId,
        createdById: actor.userId,
        status: initialStatus,
        currency,
        exchangeRateToEtb: exchangeRate,
        approvedBudgetNative: approvedNative,
        fundingReceivedNative: 0,
        approvedBudgetEtb: approvedEtb,
        fundingReceivedEtb: 0,
        allocatedBudgetEtb: Number(dto.allocatedBudgetEtb || 0),
        committedAmountEtb: 0,
        expenditureEtb: 0,
        fundingPeriod: dto.fundingPeriod?.trim() || null,
        totalMilestones: dto.totalMilestones,
        milestonesCompleted: 0,
        physicalTargetPercent: 100,
        physicalActualPercent: 0,
        startDate,
        endDate,
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_CREATED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Registered donor project ${saved.code} (${saved.title}) in status ${saved.status}.`,
    });

    if (initialStatus === ProjectStatus.PENDING_APPROVAL) {
      await this.notifyRoles(
        [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
        'Donor Project Pending Approval',
        `${actor.fullName} submitted donor project ${saved.code}: ${saved.title} for institutional approval.`,
        'ACTION_REQUIRED',
        '/planning/donor/projects'
      );
    }
    return saved;
  }

  async updateProject(id: string, dto: UpdateProjectDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(id, actor);
    if ([ProjectStatus.CLOSED, ProjectStatus.CANCELLED].includes(project.status)) {
      throw new BadRequestException('Closed or cancelled projects cannot be modified.');
    }
    if (dto.startDate) assertIsoDate(dto.startDate, 'Start date');
    if (dto.endDate) assertIsoDate(dto.endDate, 'Expected completion date');
    const start = dto.startDate ?? project.startDate;
    const end = dto.endDate ?? project.endDate;
    if (start > end) {
      throw new BadRequestException('Expected completion date must be on or after the start date.');
    }

    Object.assign(project, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
      ...(dto.objectives !== undefined ? { objectives: dto.objectives.trim() || null } : {}),
      ...(dto.expectedOutcomes !== undefined ? { expectedOutcomes: dto.expectedOutcomes.trim() || null } : {}),
      ...(dto.location !== undefined ? { location: dto.location.trim() || null } : {}),
      ...(dto.agreementReference !== undefined ? { agreementReference: dto.agreementReference.trim() || null } : {}),
      ...(dto.orgUnitId !== undefined ? { orgUnitId: dto.orgUnitId } : {}),
      ...(dto.strategicObjectiveId !== undefined ? { strategicObjectiveId: dto.strategicObjectiveId || null } : {}),
      ...(dto.fundingPeriod !== undefined ? { fundingPeriod: dto.fundingPeriod.trim() || null } : {}),
      ...(dto.startDate !== undefined ? { startDate: dto.startDate } : {}),
      ...(dto.endDate !== undefined ? { endDate: dto.endDate } : {}),
      ...(dto.totalMilestones !== undefined ? { totalMilestones: dto.totalMilestones } : {}),
      ...(dto.physicalTargetPercent !== undefined ? { physicalTargetPercent: dto.physicalTargetPercent } : {}),
    });
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_UPDATED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Updated project details for ${saved.code}.`,
    });
    return saved;
  }

  async submitProjectForApproval(id: string, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(id, actor);
    if (project.status !== ProjectStatus.DRAFT) {
      throw new BadRequestException('Only draft projects can be submitted for institutional approval.');
    }
    project.status = ProjectStatus.PENDING_APPROVAL;
    project.approvalComment = null;
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_SUBMITTED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Submitted donor project ${saved.code} for institutional approval.`,
    });
    await this.notifyRoles(
      [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
      'Donor Project Awaiting Approval',
      `${actor.fullName} submitted ${saved.code} (${saved.title}) for approval.`,
      'ACTION_REQUIRED',
      '/planning/donor/projects'
    );
    return saved;
  }

  async approveProject(id: string, dto: ProjectApprovalDto, actor: AuthenticatedUser) {
    if (!this.isApprover(actor)) {
      throw new ForbiddenException(
        'Only authorized institutional authorities (SPDO or University President) may approve or reject donor projects.'
      );
    }
    const project = await this.projectRepo.findOne({ where: { id } });
    if (!project) throw new NotFoundException('Donor project not found');
    if (project.status !== ProjectStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only projects in PENDING_APPROVAL status can be reviewed.');
    }
    const comment = (dto.comment || '').trim();
    if ((dto.decision === 'RETURNED' || dto.decision === 'CANCELLED') && comment.length < 5) {
      throw new BadRequestException('A review comment of at least 5 characters is required.');
    }

    if (dto.decision === 'APPROVED') {
      project.status = ProjectStatus.APPROVED;
      project.approvedById = actor.userId;
      project.approvedAt = new Date();
      project.approvalComment = comment || 'Approved for implementation.';
    } else if (dto.decision === 'RETURNED') {
      project.status = ProjectStatus.DRAFT;
      project.approvalComment = comment;
    } else if (dto.decision === 'CANCELLED') {
      project.status = ProjectStatus.CANCELLED;
      project.approvalComment = comment;
    } else {
      throw new BadRequestException('Invalid project approval decision.');
    }

    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `DONOR_PROJECT_${dto.decision}`,
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Project ${saved.code} set to ${saved.status} by ${actor.fullName}.`,
    });
    await this.notifyRoles(
      [CoreActorRole.DONOR_PROJECT_COORDINATOR],
      dto.decision === 'APPROVED' ? 'Project Approved' : 'Project Returned / Updated',
      `${saved.code} (${saved.title}) was ${dto.decision.toLowerCase()}${comment ? `: ${comment}` : ''}.`,
      dto.decision === 'APPROVED' ? 'SUCCESS' : 'ACTION_REQUIRED',
      '/donor/projects'
    );
    return saved;
  }

  async activateProject(id: string, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(id, actor);
    if (project.status !== ProjectStatus.APPROVED) {
      throw new BadRequestException('Only approved projects can be activated for implementation.');
    }
    project.status = ProjectStatus.ACTIVE;
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_ACTIVATED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Activated approved project ${saved.code}.`,
    });
    return saved;
  }

  async updateProjectOperationalStatus(id: string, dto: ProjectOperationalStatusDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(id, actor);
    const allowedByCoordinator = [
      ProjectStatus.ACTIVE,
      ProjectStatus.DELAYED,
      ProjectStatus.SUSPENDED,
      ProjectStatus.COMPLETED,
    ];
    if (!this.isApprover(actor) && !allowedByCoordinator.includes(dto.status)) {
      throw new ForbiddenException(
        'Project approval, cancellation, and formal closure require authorized institutional approval.'
      );
    }
    if ([ProjectStatus.DRAFT, ProjectStatus.PENDING_APPROVAL, ProjectStatus.CLOSED, ProjectStatus.CANCELLED].includes(project.status)) {
      throw new BadRequestException(`Cannot transition operational status from ${project.status}.`);
    }
    project.status = dto.status;
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_STATUS_UPDATED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Updated ${saved.code} status to ${dto.status}${dto.reason ? ` — ${dto.reason}` : ''}.`,
    });
    return saved;
  }

  async requestProjectClosure(id: string, notes: string, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(id, actor);
    if (![ProjectStatus.COMPLETED, ProjectStatus.ACTIVE, ProjectStatus.DELAYED].includes(project.status)) {
      throw new BadRequestException('Closure can only be requested for active or completed projects.');
    }
    const trimmed = (notes || '').trim();
    if (trimmed.length < 10) {
      throw new BadRequestException('Closure justification and summary (at least 10 characters) are required.');
    }
    project.closureRequestedAt = new Date();
    project.closureNotes = trimmed;
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'DONOR_PROJECT_CLOSURE_REQUESTED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Requested institutional closure for ${saved.code}.`,
    });
    await this.notifyRoles(
      [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
      'Project Closure Approval Requested',
      `${actor.fullName} requested formal closure for ${saved.code} (${saved.title}).`,
      'ACTION_REQUIRED',
      '/planning/donor/projects'
    );
    return saved;
  }

  async approveProjectClosure(id: string, dto: { decision: 'CLOSED' | 'RETURNED'; comment?: string }, actor: AuthenticatedUser) {
    if (!this.isApprover(actor)) {
      throw new ForbiddenException('Only authorized institutional authorities (SPDO or University President) may close a project.');
    }
    const project = await this.projectRepo.findOne({ where: { id } });
    if (!project) throw new NotFoundException('Donor project not found');
    if (!project.closureRequestedAt) {
      throw new BadRequestException('Closure has not been requested for this project yet.');
    }
    const comment = (dto.comment || '').trim();
    if (dto.decision === 'RETURNED' && comment.length < 5) {
      throw new BadRequestException('A comment of at least 5 characters is required when returning a closure request.');
    }
    if (dto.decision === 'CLOSED') {
      project.status = ProjectStatus.CLOSED;
      project.closedById = actor.userId;
      project.closedAt = new Date();
      if (comment) project.closureNotes = `${project.closureNotes || ''}\nApproval Note: ${comment}`.trim();
    } else {
      project.closureRequestedAt = null;
      project.approvalComment = comment;
    }
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: dto.decision === 'CLOSED' ? 'DONOR_PROJECT_CLOSED' : 'DONOR_PROJECT_CLOSURE_RETURNED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `${dto.decision === 'CLOSED' ? 'Closed' : 'Returned closure request for'} project ${saved.code}.`,
    });
    await this.notifyRoles(
      [CoreActorRole.DONOR_PROJECT_COORDINATOR],
      dto.decision === 'CLOSED' ? 'Project Formally Closed' : 'Project Closure Returned',
      `${saved.code} closure was ${dto.decision === 'CLOSED' ? 'approved and closed' : `returned: ${comment}`}.`,
      dto.decision === 'CLOSED' ? 'SUCCESS' : 'ACTION_REQUIRED',
      '/donor/projects'
    );
    return saved;
  }

  async getProjectHistory(id: string, actor: AuthenticatedUser) {
    await this.assertProjectAccess(id, actor);
    return this.logRepo.find({ where: { resourceId: id }, order: { createdAt: 'DESC' } });
  }

  // ---------------- WORK PACKAGES, ACTIVITIES, MILESTONES, DELIVERABLES ----------------
  async listWorkPackages(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to project work packages.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.wpRepo.find({ where: { projectId: In(ids) }, order: { createdAt: 'DESC' } }) : [];
  }

  async createWorkPackage(projectId: string, dto: CreateWorkPackageDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const start = assertIsoDate(dto.startDate, 'Work package start date');
    const end = assertIsoDate(dto.endDate, 'Work package end date');
    if (start > end) throw new BadRequestException('End date must be on or after start date.');
    const saved = await this.wpRepo.save(
      this.wpRepo.create({
        id: uuid(),
        projectId,
        code: dto.code.trim().toUpperCase(),
        title: dto.title.trim(),
        objectives: dto.objectives.trim(),
        outputLink: dto.outputLink?.trim() || null,
        responsiblePerson: dto.responsiblePerson.trim(),
        orgUnitId: dto.orgUnitId || project.orgUnitId,
        startDate: start,
        endDate: end,
        progressPercent: 0,
        status: 'ACTIVE',
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_WORK_PACKAGE_CREATED',
      resourceType: 'ProjectWorkPackage',
      resourceId: saved.id,
      summary: `Created work package ${saved.code} for project ${project.code}.`,
    });
    return saved;
  }

  async updateWorkPackage(id: string, dto: UpdateWorkPackageDto, actor: AuthenticatedUser) {
    const wp = await this.wpRepo.findOne({ where: { id } });
    if (!wp) throw new NotFoundException('Work package not found');
    await this.assertProjectAccess(wp.projectId, actor);
    Object.assign(wp, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.objectives !== undefined ? { objectives: dto.objectives.trim() } : {}),
      ...(dto.outputLink !== undefined ? { outputLink: dto.outputLink.trim() || null } : {}),
      ...(dto.responsiblePerson !== undefined ? { responsiblePerson: dto.responsiblePerson.trim() } : {}),
      ...(dto.status !== undefined ? { status: dto.status.toUpperCase() } : {}),
      ...(dto.progressPercent !== undefined ? { progressPercent: Math.max(0, Math.min(100, dto.progressPercent)) } : {}),
    });
    return this.wpRepo.save(wp);
  }

  async listProjectActivities(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to project activities.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.actRepo.find({ where: { projectId: In(ids) }, order: { dueDate: 'ASC' } }) : [];
  }

  async createProjectActivity(projectId: string, dto: CreateProjectActivityDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const start = assertIsoDate(dto.startDate, 'Activity start date');
    const due = assertIsoDate(dto.dueDate, 'Activity due date');
    if (start > due) throw new BadRequestException('Due date must be on or after start date.');

    const status = String(dto.status || 'IN_PROGRESS').toUpperCase();
    const evidenceIds = Array.from(new Set((dto.evidenceIds || []).filter(Boolean)));
    if (status === 'COMPLETED') {
      if ((dto.completionNotes || '').trim().length < 5) {
        throw new BadRequestException('Completion notes (at least 5 characters) are required to mark an activity completed.');
      }
      if (evidenceIds.length === 0) {
        throw new BadRequestException('Supporting evidence must be attached before marking an activity completed.');
      }
    }

    const saved = await this.actRepo.save(
      this.actRepo.create({
        id: uuid(),
        projectId,
        workPackageId: dto.workPackageId || null,
        orgUnitId: dto.orgUnitId || project.orgUnitId,
        responsiblePerson: dto.responsiblePerson.trim(),
        responsibleUserId: dto.responsibleUserId || null,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        startDate: start,
        dueDate: due,
        status,
        progressPercent: status === 'COMPLETED' ? 100 : Math.max(0, Math.min(100, Number(dto.progressPercent || 0))),
        challenges: dto.challenges?.trim() || null,
        correctiveActions: dto.correctiveActions?.trim() || null,
        evidenceIdsJson: evidenceIds.length ? evidenceIds : null,
        completionNotes: dto.completionNotes?.trim() || null,
        completedAt: status === 'COMPLETED' ? new Date() : null,
      })
    );
    await this.recalculateWorkPackageProgress(saved.workPackageId);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_ACTIVITY_CREATED',
      resourceType: 'ProjectActivity',
      resourceId: saved.id,
      summary: `Created activity "${saved.title}" in project ${project.code}.`,
    });
    return saved;
  }

  async updateProjectActivity(id: string, dto: UpdateProjectActivityDto, actor: AuthenticatedUser) {
    const act = await this.actRepo.findOne({ where: { id } });
    if (!act) throw new NotFoundException('Project activity not found');
    await this.assertProjectAccess(act.projectId, actor);

    const nextStatus = dto.status ? dto.status.toUpperCase() : act.status;
    const nextEvidence = dto.evidenceIds !== undefined ? Array.from(new Set(dto.evidenceIds.filter(Boolean))) : act.evidenceIdsJson || [];
    const nextNotes = dto.completionNotes !== undefined ? dto.completionNotes.trim() : act.completionNotes || '';

    if (nextStatus === 'COMPLETED') {
      if (nextNotes.length < 5) {
        throw new BadRequestException('Completion notes (at least 5 characters) are required before claiming completion.');
      }
      if (nextEvidence.length === 0) {
        throw new BadRequestException('At least one supporting evidence document is required before claiming completion.');
      }
    }

    act.status = nextStatus;
    act.evidenceIdsJson = nextEvidence.length ? nextEvidence : null;
    act.completionNotes = nextNotes || null;
    if (dto.challenges !== undefined) act.challenges = dto.challenges.trim() || null;
    if (dto.correctiveActions !== undefined) act.correctiveActions = dto.correctiveActions.trim() || null;
    if (dto.progressPercent !== undefined) {
      act.progressPercent = Math.max(0, Math.min(100, Number(dto.progressPercent)));
    } else if (nextStatus === 'COMPLETED') {
      act.progressPercent = 100;
    }
    if (nextStatus === 'COMPLETED' && !act.completedAt) act.completedAt = new Date();
    if (dto.verified && this.isApprover(actor)) {
      act.verifiedById = actor.userId;
      act.verifiedAt = new Date();
    }

    const saved = await this.actRepo.save(act);
    await this.recalculateWorkPackageProgress(saved.workPackageId);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_ACTIVITY_UPDATED',
      resourceType: 'ProjectActivity',
      resourceId: saved.id,
      summary: `Updated project activity "${saved.title}" to ${saved.status} (${saved.progressPercent}%).`,
    });
    return saved;
  }

  private async recalculateWorkPackageProgress(workPackageId: string | null) {
    if (!workPackageId) return;
    const wp = await this.wpRepo.findOne({ where: { id: workPackageId } });
    if (!wp) return;
    const activities = await this.actRepo.find({ where: { workPackageId } });
    if (!activities.length) return;
    const avg = Number(
      (activities.reduce((sum, a) => sum + Number(a.progressPercent || 0), 0) / activities.length).toFixed(2)
    );
    wp.progressPercent = avg;
    if (activities.every((a) => a.status === 'COMPLETED')) wp.status = 'COMPLETED';
    await this.wpRepo.save(wp);
  }

  async listMilestones(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to project milestones.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.milestoneRepo.find({ where: { projectId: In(ids) }, order: { dueDate: 'ASC' } }) : [];
  }

  async createMilestone(projectId: string, dto: CreateMilestoneDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const dueDate = assertIsoDate(dto.dueDate, 'Milestone due date');
    const saved = await this.milestoneRepo.save(
      this.milestoneRepo.create({
        id: uuid(),
        projectId,
        workPackageId: dto.workPackageId || null,
        activityId: dto.activityId || null,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        dueDate,
        responsiblePerson: dto.responsiblePerson.trim(),
        status: 'PENDING',
      })
    );
    await this.syncProjectMilestones(project.id);
    return saved;
  }

  async updateMilestone(id: string, dto: UpdateMilestoneDto, actor: AuthenticatedUser) {
    const milestone = await this.milestoneRepo.findOne({ where: { id } });
    if (!milestone) throw new NotFoundException('Milestone not found');
    await this.assertProjectAccess(milestone.projectId, actor);

    const nextStatus = dto.status ? dto.status.toUpperCase() : milestone.status;
    if (nextStatus === 'ACHIEVED') {
      const notes = (dto.achievementNotes ?? milestone.achievementNotes ?? '').trim();
      const evId = dto.evidenceId ?? milestone.evidenceId;
      if (notes.length < 5 && !evId) {
        throw new BadRequestException('Achievement notes or supporting evidence are required to mark a milestone achieved.');
      }
      milestone.achievedAt = dto.achievedAt ? assertIsoDate(dto.achievedAt, 'Achievement date') : new Date().toISOString().slice(0, 10);
      milestone.achievementNotes = notes || null;
      if (evId) milestone.evidenceId = evId;
    }
    milestone.status = nextStatus;
    const saved = await this.milestoneRepo.save(milestone);
    await this.syncProjectMilestones(milestone.projectId);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_MILESTONE_UPDATED',
      resourceType: 'ProjectMilestone',
      resourceId: saved.id,
      summary: `Milestone "${saved.title}" updated to ${saved.status}.`,
    });
    return saved;
  }

  private async syncProjectMilestones(projectId: string) {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) return;
    const milestones = await this.milestoneRepo.find({ where: { projectId } });
    if (!milestones.length) return;
    project.totalMilestones = milestones.length;
    project.milestonesCompleted = milestones.filter((m) => m.status === 'ACHIEVED').length;
    await this.projectRepo.save(project);
  }

  async listDeliverables(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to project deliverables.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.deliverableRepo.find({ where: { projectId: In(ids) }, order: { dueDate: 'ASC' } }) : [];
  }

  async createDeliverable(projectId: string, dto: CreateDeliverableDto, actor: AuthenticatedUser) {
    await this.assertProjectAccess(projectId, actor);
    const dueDate = assertIsoDate(dto.dueDate, 'Deliverable due date');
    const saved = await this.deliverableRepo.save(
      this.deliverableRepo.create({
        id: uuid(),
        projectId,
        workPackageId: dto.workPackageId || null,
        milestoneId: dto.milestoneId || null,
        title: dto.title.trim(),
        description: dto.description.trim(),
        dueDate,
        documentId: dto.documentId || null,
        submissionStatus: dto.documentId ? 'SUBMITTED' : 'PENDING',
        submittedAt: dto.documentId ? new Date() : null,
        reviewHistoryJson: [],
      })
    );
    return saved;
  }

  async submitDeliverable(id: string, documentId: string, actor: AuthenticatedUser) {
    const deliv = await this.deliverableRepo.findOne({ where: { id } });
    if (!deliv) throw new NotFoundException('Deliverable not found');
    await this.assertProjectAccess(deliv.projectId, actor);
    if (!documentId?.trim()) throw new BadRequestException('A deliverable document must be attached before submission.');
    const doc = await this.docRepo.findOne({ where: { id: documentId } });
    if (!doc) throw new BadRequestException('Attached deliverable document was not found.');

    deliv.documentId = documentId;
    deliv.submissionStatus = 'SUBMITTED';
    deliv.submittedAt = new Date();
    const saved = await this.deliverableRepo.save(deliv);
    await this.notifyRoles(
      [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, CoreActorRole.INTERNAL_AUDITOR_EVALUATOR],
      'Project Deliverable Submitted',
      `${actor.fullName} submitted deliverable "${saved.title}" for verification.`,
      'INFO',
      '/planning/donor/physical'
    );
    return saved;
  }

  async verifyDeliverable(id: string, dto: VerifyDeliverableDto, actor: AuthenticatedUser) {
    if (!this.isGlobalOversight(actor) && !actor.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      throw new ForbiddenException('Deliverable verification must be performed by an authorized reviewer.');
    }
    const deliv = await this.deliverableRepo.findOne({ where: { id } });
    if (!deliv) throw new NotFoundException('Deliverable not found');
    const comment = (dto.comment || '').trim();
    if (dto.decision === 'RETURNED' && comment.length < 5) {
      throw new BadRequestException('A reviewer comment of at least 5 characters is required when returning a deliverable.');
    }
    deliv.submissionStatus = dto.decision;
    deliv.reviewerComment = comment || null;
    deliv.verifiedById = actor.userId;
    deliv.verifiedAt = new Date();
    deliv.reviewHistoryJson = [
      ...(deliv.reviewHistoryJson || []),
      {
        decision: dto.decision,
        comment: comment || null,
        reviewerName: actor.fullName,
        reviewedAt: new Date().toISOString(),
      },
    ];
    const saved = await this.deliverableRepo.save(deliv);
    await this.notifyRoles(
      [CoreActorRole.DONOR_PROJECT_COORDINATOR],
      dto.decision === 'VERIFIED' ? 'Deliverable Verified' : 'Deliverable Returned',
      `Deliverable "${saved.title}" was ${dto.decision.toLowerCase()}${comment ? `: ${comment}` : ''}.`,
      dto.decision === 'VERIFIED' ? 'SUCCESS' : 'ACTION_REQUIRED',
      '/donor/activities/deliverables'
    );
    return saved;
  }

  // ---------------- BUDGET MANAGEMENT & FINANCIAL INTEGRITY ----------------
  async recordFundingReceipt(projectId: string, dto: FundingReceiptDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const amountNative = Number(dto.amountNative);
    if (!Number.isFinite(amountNative) || amountNative <= 0) {
      throw new BadRequestException('Funding receipt amount must be greater than zero.');
    }
    const currency = (dto.currency || project.currency || 'ETB').trim().toUpperCase();
    const rate = Number(dto.exchangeRateToEtb ?? project.exchangeRateToEtb ?? 1);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new BadRequestException('Valid exchange rate is required.');
    }
    const amountEtb = currency === 'ETB' ? amountNative : Number((amountNative * rate).toFixed(2));
    const nextReceivedEtb = Number(project.fundingReceivedEtb) + amountEtb;
    if (nextReceivedEtb > Number(project.approvedBudgetEtb) * 1.0001) {
      throw new BadRequestException('Total funding received cannot exceed the approved project budget without an approved budget amendment.');
    }
    project.fundingReceivedNative = Number(project.fundingReceivedNative) + amountNative;
    project.fundingReceivedEtb = nextReceivedEtb;
    const saved = await this.projectRepo.save(project);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_FUNDING_RECEIVED',
      resourceType: 'DonorProject',
      resourceId: saved.id,
      summary: `Recorded funding receipt of ${amountNative.toLocaleString()} ${currency} for ${saved.code}.${dto.notes ? ` (${dto.notes})` : ''}`,
    });
    return saved;
  }

  async listAllocations(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to budget allocations.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.allocRepo.find({ where: { projectId: In(ids) }, order: { createdAt: 'DESC' } }) : [];
  }

  async createAllocation(projectId: string, dto: CreateBudgetAllocationDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    if ([ProjectStatus.CLOSED, ProjectStatus.CANCELLED].includes(project.status)) {
      throw new BadRequestException('Cannot allocate budget to a closed or cancelled project.');
    }
    const amount = Number(dto.allocatedAmount);
    const committed = Number(dto.committedAmount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Allocated amount must be greater than zero.');
    }
    if (committed < 0 || committed > amount) {
      throw new BadRequestException('Committed amount must be between 0 and the allocated amount.');
    }
    const existing = await this.allocRepo.find({ where: { projectId } });
    const existingSum = existing
      .filter((a) => a.status !== 'REJECTED')
      .reduce((sum, a) => sum + Number(a.allocatedAmount), 0);
    const limit = Number(project.approvedBudgetNative || project.approvedBudgetEtb);
    if (existingSum + amount > limit + 0.01) {
      throw new BadRequestException(
        `Allocation exceeds available approved project budget (${(limit - existingSum).toLocaleString()} ${project.currency} remaining unallocated).`
      );
    }

    const canAutoApprove = this.isApprover(actor);
    const saved = await this.allocRepo.save(
      this.allocRepo.create({
        id: uuid(),
        projectId,
        workPackageId: dto.workPackageId || null,
        activityId: dto.activityId || null,
        category: dto.category.trim(),
        allocatedAmount: amount,
        committedAmount: committed,
        currency: (dto.currency || project.currency || 'ETB').trim().toUpperCase(),
        exchangeRateToEtb: Number(dto.exchangeRateToEtb || project.exchangeRateToEtb || 1),
        notes: dto.notes?.trim() || null,
        status: canAutoApprove ? 'APPROVED' : 'PENDING_APPROVAL',
        requestedById: actor.userId,
        approvedById: canAutoApprove ? actor.userId : null,
        approvedAt: canAutoApprove ? new Date() : null,
      })
    );
    await this.syncProjectAllocations(projectId);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'BUDGET_ALLOCATION_CREATED',
      resourceType: 'ProjectBudgetAllocation',
      resourceId: saved.id,
      summary: `Requested budget allocation of ${amount.toLocaleString()} ${saved.currency} for ${saved.category} in ${project.code}.`,
    });
    return saved;
  }

  async approveAllocation(id: string, decision: 'APPROVED' | 'REJECTED', actor: AuthenticatedUser) {
    if (!this.isApprover(actor)) {
      throw new ForbiddenException('Only authorized institutional authorities may approve budget allocations.');
    }
    const alloc = await this.allocRepo.findOne({ where: { id } });
    if (!alloc) throw new NotFoundException('Budget allocation not found');
    alloc.status = decision;
    alloc.approvedById = actor.userId;
    alloc.approvedAt = new Date();
    const saved = await this.allocRepo.save(alloc);
    await this.syncProjectAllocations(alloc.projectId);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `BUDGET_ALLOCATION_${decision}`,
      resourceType: 'ProjectBudgetAllocation',
      resourceId: saved.id,
      summary: `${decision} allocation ${saved.category} (${saved.allocatedAmount} ${saved.currency}).`,
    });
    return saved;
  }

  private async syncProjectAllocations(projectId: string) {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) return;
    const allocs = await this.allocRepo.find({ where: { projectId, status: 'APPROVED' } });
    if (!allocs.length) return;
    project.allocatedBudgetEtb = allocs.reduce(
      (sum, a) => sum + Number(a.allocatedAmount) * Number(a.exchangeRateToEtb || 1),
      0
    );
    project.committedAmountEtb = allocs.reduce(
      (sum, a) => sum + Number(a.committedAmount) * Number(a.exchangeRateToEtb || 1),
      0
    );
    await this.projectRepo.save(project);
  }

  async listRevisions(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to budget revisions.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.revRepo.find({ where: { projectId: In(ids) }, order: { createdAt: 'DESC' } }) : [];
  }

  async requestBudgetRevision(projectId: string, dto: CreateBudgetRevisionDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const amount = Number(dto.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Revision amount must be greater than zero.');
    }
    if ((dto.reason || '').trim().length < 10) {
      throw new BadRequestException('Detailed justification (at least 10 characters) is required for budget revisions.');
    }
    if (dto.revisionType === 'REALLOCATION' && (!dto.fromCategory?.trim() || !dto.toCategory?.trim())) {
      throw new BadRequestException('Source and destination categories are required for budget reallocation.');
    }

    const saved = await this.revRepo.save(
      this.revRepo.create({
        id: uuid(),
        projectId,
        revisionType: dto.revisionType,
        fromCategory: dto.fromCategory?.trim() || null,
        toCategory: dto.toCategory?.trim() || null,
        amount,
        currency: (dto.currency || project.currency || 'ETB').trim().toUpperCase(),
        reason: dto.reason.trim(),
        status: 'PENDING_APPROVAL',
        requestedById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'BUDGET_REVISION_REQUESTED',
      resourceType: 'ProjectBudgetRevision',
      resourceId: saved.id,
      summary: `Requested ${dto.revisionType} of ${amount.toLocaleString()} ${saved.currency} for ${project.code}.`,
    });
    await this.notifyRoles(
      [CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE, CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT],
      'Budget Revision Pending Approval',
      `${actor.fullName} requested a ${dto.revisionType.toLowerCase()} on ${project.code}.`,
      'ACTION_REQUIRED',
      '/planning/donor/budget'
    );
    return saved;
  }

  async reviewBudgetRevision(
    id: string,
    dto: { decision: 'APPROVED' | 'RETURNED' | 'REJECTED'; comment?: string },
    actor: AuthenticatedUser
  ) {
    if (!this.isApprover(actor)) {
      throw new ForbiddenException('Only authorized institutional authorities may approve budget revisions.');
    }
    const rev = await this.revRepo.findOne({ where: { id } });
    if (!rev) throw new NotFoundException('Budget revision not found');
    if (rev.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException('This budget revision has already been reviewed.');
    }
    const comment = (dto.comment || '').trim();
    if (dto.decision !== 'APPROVED' && comment.length < 5) {
      throw new BadRequestException('A review comment of at least 5 characters is required.');
    }

    return this.dataSource.transaction(async (em) => {
      rev.status = dto.decision;
      rev.reviewedById = actor.userId;
      rev.reviewedAt = new Date();
      rev.reviewComment = comment || null;
      await em.save(rev);

      if (dto.decision === 'APPROVED') {
        const project = await em.findOne(DonorProjectEntity, { where: { id: rev.projectId } });
        if (project) {
          if (rev.revisionType === 'BUDGET_AMENDMENT') {
            const deltaEtb = Number(rev.amount) * Number(project.exchangeRateToEtb || 1);
            project.approvedBudgetNative = Number(project.approvedBudgetNative || 0) + Number(rev.amount);
            project.approvedBudgetEtb = Number(project.approvedBudgetEtb) + deltaEtb;
            await em.save(project);
          } else if (rev.revisionType === 'REALLOCATION' && rev.fromCategory && rev.toCategory) {
            const fromAlloc = await em.findOne(ProjectBudgetAllocationEntity, {
              where: { projectId: rev.projectId, category: rev.fromCategory, status: 'APPROVED' },
            });
            if (fromAlloc && Number(fromAlloc.allocatedAmount) >= Number(rev.amount)) {
              fromAlloc.allocatedAmount = Number(fromAlloc.allocatedAmount) - Number(rev.amount);
              await em.save(fromAlloc);
              const toAlloc = await em.findOne(ProjectBudgetAllocationEntity, {
                where: { projectId: rev.projectId, category: rev.toCategory, status: 'APPROVED' },
              });
              if (toAlloc) {
                toAlloc.allocatedAmount = Number(toAlloc.allocatedAmount) + Number(rev.amount);
                await em.save(toAlloc);
              } else {
                await em.save(
                  em.create(ProjectBudgetAllocationEntity, {
                    id: uuid(),
                    projectId: rev.projectId,
                    category: rev.toCategory,
                    allocatedAmount: Number(rev.amount),
                    committedAmount: 0,
                    currency: rev.currency,
                    exchangeRateToEtb: Number(project.exchangeRateToEtb || 1),
                    status: 'APPROVED',
                    requestedById: rev.requestedById,
                    approvedById: actor.userId,
                    approvedAt: new Date(),
                  })
                );
              }
            }
          }
        }
      }
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: `BUDGET_REVISION_${dto.decision}`,
        resourceType: 'ProjectBudgetRevision',
        resourceId: rev.id,
        summary: `Budget revision ${rev.id} ${dto.decision.toLowerCase()} by ${actor.fullName}.`,
      });
      await this.notifyRoles(
        [CoreActorRole.DONOR_PROJECT_COORDINATOR],
        `Budget Revision ${dto.decision}`,
        `Your budget revision request was ${dto.decision.toLowerCase()}${comment ? `: ${comment}` : ''}.`,
        dto.decision === 'APPROVED' ? 'SUCCESS' : 'ACTION_REQUIRED',
        '/donor/budget/approved'
      );
      return rev;
    });
  }

  async listExpenditures(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to expenditure records.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.expRepo.find({ where: { projectId: In(ids) }, order: { recordedAt: 'DESC' } }) : [];
  }

  async recordExpenditure(projectId: string, dto: RecordExpenditureDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    if ([ProjectStatus.DRAFT, ProjectStatus.PENDING_APPROVAL, ProjectStatus.CLOSED, ProjectStatus.CANCELLED].includes(project.status)) {
      throw new BadRequestException(`Cannot record expenditure while project is in ${project.status} status.`);
    }
    const txDate = assertIsoDate(dto.transactionDate, 'Transaction date');
    const ref = (dto.referenceNumber || '').trim().toUpperCase();
    if (!ref) throw new BadRequestException('Transaction / voucher reference number is required.');

    const dup = await this.expRepo.findOne({ where: { projectId, referenceNumber: ref } });
    if (dup) {
      throw new ConflictException(`Duplicate transaction blocked: reference "${ref}" already exists for this project.`);
    }

    const currency = (dto.currency || project.currency || 'ETB').trim().toUpperCase();
    const rate = Number(dto.exchangeRate || 1);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new BadRequestException('Exchange rate must be greater than zero.');
    }
    const origAmount = Number(dto.originalAmount ?? dto.amountEtb);
    const amountEtb = currency === 'ETB' ? origAmount : Number(dto.amountEtb || origAmount * rate);
    if (!Number.isFinite(origAmount) || origAmount <= 0 || !Number.isFinite(amountEtb) || amountEtb <= 0) {
      throw new BadRequestException('Expenditure amount must be greater than zero.');
    }
    if (currency !== project.currency && rate === 1) {
      throw new BadRequestException(
        `Provide an explicit exchange rate when recording a ${currency} transaction on a ${project.currency} project.`
      );
    }

    if (dto.documentId) {
      const doc = await this.docRepo.findOne({ where: { id: dto.documentId } });
      if (!doc) throw new BadRequestException('Attached supporting invoice/voucher document was not found.');
    }

    const saved = await this.expRepo.save(
      this.expRepo.create({
        id: uuid(),
        projectId,
        allocationId: dto.allocationId || null,
        activityId: dto.activityId || null,
        periodLabel: dto.periodLabel.trim(),
        category: dto.category.trim(),
        transactionDate: txDate,
        referenceNumber: ref,
        currency,
        originalAmount: origAmount,
        exchangeRate: rate,
        reportingCurrency: project.currency || 'ETB',
        amountEtb,
        description: dto.description.trim(),
        documentId: dto.documentId || null,
        verificationStatus: 'PENDING',
        isAdjustment: false,
        recordedById: actor.userId,
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'EXPENDITURE_RECORDED',
      resourceType: 'ProjectExpenditure',
      resourceId: saved.id,
      summary: `Recorded pending expenditure ${ref} (${origAmount.toLocaleString()} ${currency}) in ${project.code}.`,
    });
    await this.notifyRoles(
      [CoreActorRole.INTERNAL_AUDITOR_EVALUATOR, CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE],
      'Project Expenditure Pending Verification',
      `Transaction ${ref} for ${project.code} requires financial verification.`,
      'INFO',
      '/auditor/evidence'
    );
    return { expenditure: saved, project };
  }

  async verifyExpenditure(id: string, dto: VerifyTransactionDto, actor: AuthenticatedUser) {
    const canVerify =
      actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR) ||
      actor.roles.includes(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE) ||
      actor.roles.includes(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT);
    if (!canVerify) {
      throw new ForbiddenException('Only authorized auditors or institutional reviewers can verify expenditures.');
    }
    const exp = await this.expRepo.findOne({ where: { id } });
    if (!exp) throw new NotFoundException('Expenditure record not found');
    if (exp.recordedById === actor.userId) {
      throw new ForbiddenException('You cannot verify an expenditure transaction that you recorded yourself.');
    }
    const comment = (dto.comment || '').trim();
    if (dto.decision === 'REJECTED' && comment.length < 5) {
      throw new BadRequestException('A rejection reason (at least 5 characters) is required.');
    }

    return this.dataSource.transaction(async (em) => {
      exp.verificationStatus = dto.decision;
      exp.verifiedById = actor.userId;
      exp.verifiedAt = new Date();
      exp.verificationComment = comment || null;
      await em.save(exp);

      const project = await em.findOne(DonorProjectEntity, { where: { id: exp.projectId } });
      if (project) {
        const verifiedRows = await em.find(ProjectExpenditureEntity, {
          where: { projectId: project.id, verificationStatus: 'VERIFIED' },
        });
        project.expenditureEtb = verifiedRows.reduce((sum, r) => sum + Number(r.amountEtb || 0), 0);
        await em.save(project);
      }

      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: `EXPENDITURE_${dto.decision}`,
        resourceType: 'ProjectExpenditure',
        resourceId: exp.id,
        summary: `${dto.decision} expenditure ${exp.referenceNumber || exp.id}${comment ? ` — ${comment}` : ''}.`,
      });
      await this.notifyRoles(
        [CoreActorRole.DONOR_PROJECT_COORDINATOR],
        `Expenditure ${dto.decision}`,
        `Transaction ${exp.referenceNumber || exp.id} was ${dto.decision.toLowerCase()}${comment ? `: ${comment}` : ''}.`,
        dto.decision === 'VERIFIED' ? 'SUCCESS' : 'ACTION_REQUIRED',
        '/donor/budget/expenditure'
      );
      return { expenditure: exp, project };
    });
  }

  async createExpenditureAdjustment(id: string, dto: AdjustExpenditureDto, actor: AuthenticatedUser) {
    const original = await this.expRepo.findOne({ where: { id } });
    if (!original) throw new NotFoundException('Original expenditure record not found');
    const project = await this.assertProjectAccess(original.projectId, actor);
    const txDate = assertIsoDate(dto.transactionDate, 'Adjustment date');
    const ref = (dto.referenceNumber || '').trim().toUpperCase();
    if (!ref) throw new BadRequestException('Adjustment reference number is required.');
    const dup = await this.expRepo.findOne({ where: { projectId: project.id, referenceNumber: ref } });
    if (dup) throw new ConflictException(`Reference "${ref}" already exists for this project.`);
    if ((dto.reason || '').trim().length < 5) {
      throw new BadRequestException('Adjustment reason (at least 5 characters) is required.');
    }

    const saved = await this.expRepo.save(
      this.expRepo.create({
        id: uuid(),
        projectId: project.id,
        allocationId: original.allocationId,
        activityId: original.activityId,
        periodLabel: original.periodLabel,
        category: original.category,
        transactionDate: txDate,
        referenceNumber: ref,
        currency: original.currency,
        originalAmount: dto.amountDeltaEtb,
        exchangeRate: original.exchangeRate,
        reportingCurrency: original.reportingCurrency,
        amountEtb: dto.amountDeltaEtb,
        description: `Adjustment for ${original.referenceNumber || original.id}: ${dto.reason.trim()}`,
        documentId: dto.documentId || null,
        verificationStatus: 'PENDING',
        isAdjustment: true,
        adjustsExpenditureId: original.id,
        recordedById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'EXPENDITURE_ADJUSTMENT_CREATED',
      resourceType: 'ProjectExpenditure',
      resourceId: saved.id,
      summary: `Created adjustment ${ref} (${dto.amountDeltaEtb}) against ${original.referenceNumber || original.id}.`,
    });
    return saved;
  }

  // ---------------- PHYSICAL PERFORMANCE (INDICATORS & ACCOMPLISHMENTS) ----------------
  async listIndicators(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to project indicators.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.indRepo.find({ where: { projectId: In(ids) }, order: { code: 'ASC' } }) : [];
  }

  async createIndicator(projectId: string, dto: CreateProjectIndicatorDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    const code = dto.code.trim().toUpperCase();
    const dup = await this.indRepo.findOne({ where: { projectId, code } });
    if (dup) throw new ConflictException(`Indicator code ${code} already exists in this project.`);

    const saved = await this.indRepo.save(
      this.indRepo.create({
        id: uuid(),
        projectId,
        objectiveId: dto.objectiveId || project.strategicObjectiveId || null,
        workPackageId: dto.workPackageId || null,
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        unit: dto.unit.trim(),
        measurementMethod: (dto.measurementMethod || 'NUMBER').toUpperCase(),
        direction: (dto.direction || 'HIGHER_IS_BETTER').toUpperCase(),
        baselineValue: Number(dto.baselineValue || 0),
        targetValue: Number(dto.targetValue),
        currentValue: Number(dto.baselineValue || 0),
        achievementPercent: 0,
        frequency: (dto.frequency || 'QUARTERLY').toUpperCase(),
        approvalStatus: this.isApprover(actor) ? 'APPROVED' : 'DRAFT',
        approvedById: this.isApprover(actor) ? actor.userId : null,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_INDICATOR_CREATED',
      resourceType: 'ProjectIndicator',
      resourceId: saved.id,
      summary: `Created project indicator ${saved.code}: ${saved.name} (${saved.direction}).`,
    });
    return saved;
  }

  async approveIndicator(id: string, actor: AuthenticatedUser) {
    if (!this.isApprover(actor)) {
      throw new ForbiddenException('Only authorized institutional authorities may approve project target baselines.');
    }
    const ind = await this.indRepo.findOne({ where: { id } });
    if (!ind) throw new NotFoundException('Project indicator not found');
    ind.approvalStatus = 'APPROVED';
    ind.approvedById = actor.userId;
    return this.indRepo.save(ind);
  }

  async listPhysicalAccomplishments(actor: AuthenticatedUser, projectId?: string) {
    const projects = await this.getScopedProjects(actor);
    const allowedIds = new Set(projects.map((p) => p.id));
    if (projectId && !allowedIds.has(projectId)) {
      throw new ForbiddenException('Unauthorized access to physical accomplishments.');
    }
    const ids = projectId ? [projectId] : Array.from(allowedIds);
    return ids.length ? this.physRepo.find({ where: { projectId: In(ids) }, order: { recordedAt: 'DESC' } }) : [];
  }

  async recordPhysicalAccomplishment(projectId: string, dto: RecordPhysicalDto, actor: AuthenticatedUser) {
    const project = await this.assertProjectAccess(projectId, actor);
    if (dto.achievementDate) assertIsoDate(dto.achievementDate, 'Achievement date');

    let computedPct = Number(dto.physicalActualPercent);
    if (dto.indicatorId) {
      const indicator = await this.indRepo.findOne({ where: { id: dto.indicatorId, projectId } });
      if (!indicator) throw new BadRequestException('Selected project indicator was not found.');
      if (dto.quantityAchieved !== undefined) {
        const calc = calculateKpiAchievement({
          measurementType: indicator.measurementMethod as KpiMeasurementType,
          direction: indicator.direction as KpiDirection,
          baselineValue: Number(indicator.baselineValue),
          targetValue: Number(indicator.targetValue),
          actualValue: Number(dto.quantityAchieved),
        });
        computedPct = calc.achievementPercent;
        indicator.currentValue = Number(dto.quantityAchieved);
        indicator.achievementPercent = computedPct;
        await this.indRepo.save(indicator);
      }
    }

    const saved = await this.physRepo.save(
      this.physRepo.create({
        id: uuid(),
        projectId,
        indicatorId: dto.indicatorId || null,
        workPackageId: dto.workPackageId || null,
        achievementDate: dto.achievementDate || new Date().toISOString().slice(0, 10),
        quantityAchieved: dto.quantityAchieved ?? null,
        measurementUnit: dto.measurementUnit?.trim() || null,
        physicalActualPercent: Math.max(0, Math.min(200, computedPct)),
        milestonesCompleted: Math.max(0, Math.min(project.totalMilestones, dto.milestonesCompleted)),
        deliverablesSummary: dto.deliverablesSummary.trim(),
        explanation: dto.explanation?.trim() || null,
        documentId: dto.documentId || null,
        verificationStatus: 'PENDING',
        recordedById: actor.userId,
      })
    );

    // Physical progress is tracked independently of financial spend.
    project.physicalActualPercent = Math.min(100, Number(dto.physicalActualPercent));
    project.milestonesCompleted = Math.max(0, Math.min(project.totalMilestones, dto.milestonesCompleted));
    await this.projectRepo.save(project);

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'PROJECT_PHYSICAL_RECORDED',
      resourceType: 'ProjectPhysicalAccomplishment',
      resourceId: saved.id,
      summary: `Recorded physical accomplishment (${saved.physicalActualPercent}%) for ${project.code}.`,
    });
    return { accomplishment: saved, project };
  }

  async verifyPhysicalAccomplishment(id: string, dto: VerifyTransactionDto, actor: AuthenticatedUser) {
    if (!this.isGlobalOversight(actor) && !actor.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      throw new ForbiddenException('Only authorized reviewers may verify physical accomplishments.');
    }
    const acc = await this.physRepo.findOne({ where: { id } });
    if (!acc) throw new NotFoundException('Physical accomplishment record not found');
    const comment = (dto.comment || '').trim();
    if (dto.decision === 'REJECTED' && comment.length < 5) {
      throw new BadRequestException('A comment of at least 5 characters is required when rejecting an accomplishment.');
    }
    acc.verificationStatus = dto.decision === 'VERIFIED' ? VerificationStatus.VERIFIED : VerificationStatus.REJECTED;
    acc.verifiedById = actor.userId;
    acc.verifiedAt = new Date();
    acc.reviewComment = comment || null;
    const saved = await this.physRepo.save(acc);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: `PHYSICAL_ACCOMPLISHMENT_${dto.decision}`,
      resourceType: 'ProjectPhysicalAccomplishment',
      resourceId: saved.id,
      summary: `${dto.decision} physical accomplishment ${saved.id}.`,
    });
    return saved;
  }
}

@ApiTags('Donor Projects, Budgets, Activities & Indicators')
@ApiBearerAuth()
@Controller()
export class DonorController {
  constructor(private readonly service: DonorService) {}

  @Get('donors')
  listDonors(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listDonors(user);
  }

  @Post('donors')
  @RequirePermissions({ resource: 'donor_projects', action: 'create' })
  createDonor(@Body() dto: CreateDonorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createDonor(dto, user);
  }

  @Patch('donors/:id')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateDonor(@Param('id') id: string, @Body() dto: UpdateDonorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateDonor(id, dto, user);
  }

  @Patch('donors/:id/status')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  setDonorStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.setDonorStatus(id, body.status, user);
  }

  @Get('projects')
  listProjects(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listProjects(user);
  }

  @Post('projects')
  @RequirePermissions({ resource: 'donor_projects', action: 'create' })
  createProject(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createProject(dto, user);
  }

  @Patch('projects/:id')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateProject(@Param('id') id: string, @Body() dto: UpdateProjectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateProject(id, dto, user);
  }

  @Post('projects/:id/submit')
  @RequirePermissions({ resource: 'donor_projects', action: 'submit' })
  submitProject(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.submitProjectForApproval(id, user);
  }

  @Post('projects/:id/approve')
  @RequirePermissions({ resource: 'donor_projects', action: 'approve' })
  approveProject(@Param('id') id: string, @Body() dto: ProjectApprovalDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.approveProject(id, dto, user);
  }

  @Post('projects/:id/activate')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  activateProject(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.activateProject(id, user);
  }

  @Patch('projects/:id/status')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateProjectStatus(
    @Param('id') id: string,
    @Body() dto: ProjectOperationalStatusDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateProjectOperationalStatus(id, dto, user);
  }

  @Post('projects/:id/request-closure')
  @RequirePermissions({ resource: 'donor_projects', action: 'submit' })
  requestClosure(
    @Param('id') id: string,
    @Body() body: { notes: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.requestProjectClosure(id, body.notes, user);
  }

  @Post('projects/:id/close')
  @RequirePermissions({ resource: 'donor_projects', action: 'approve' })
  approveClosure(
    @Param('id') id: string,
    @Body() body: { decision: 'CLOSED' | 'RETURNED'; comment?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.approveProjectClosure(id, body, user);
  }

  @Get('projects/:id/history')
  getProjectHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getProjectHistory(id, user);
  }

  @Get('donor-work-packages')
  listWorkPackages(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listWorkPackages(user, projectId);
  }

  @Post('projects/:id/work-packages')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createWorkPackage(
    @Param('id') id: string,
    @Body() dto: CreateWorkPackageDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createWorkPackage(id, dto, user);
  }

  @Patch('donor-work-packages/:id')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateWorkPackage(
    @Param('id') id: string,
    @Body() dto: UpdateWorkPackageDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateWorkPackage(id, dto, user);
  }

  @Get('donor-activities')
  listProjectActivities(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listProjectActivities(user, projectId);
  }

  @Post('projects/:id/activities')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createProjectActivity(
    @Param('id') id: string,
    @Body() dto: CreateProjectActivityDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createProjectActivity(id, dto, user);
  }

  @Patch('donor-activities/:id')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateProjectActivity(
    @Param('id') id: string,
    @Body() dto: UpdateProjectActivityDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.updateProjectActivity(id, dto, user);
  }

  @Get('donor-milestones')
  listMilestones(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listMilestones(user, projectId);
  }

  @Post('projects/:id/milestones')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createMilestone(@Param('id') id: string, @Body() dto: CreateMilestoneDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createMilestone(id, dto, user);
  }

  @Patch('donor-milestones/:id')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updateMilestone(@Param('id') id: string, @Body() dto: UpdateMilestoneDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.updateMilestone(id, dto, user);
  }

  @Get('donor-deliverables')
  listDeliverables(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listDeliverables(user, projectId);
  }

  @Post('projects/:id/deliverables')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createDeliverable(
    @Param('id') id: string,
    @Body() dto: CreateDeliverableDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createDeliverable(id, dto, user);
  }

  @Post('donor-deliverables/:id/submit')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  submitDeliverable(
    @Param('id') id: string,
    @Body() body: { documentId: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.submitDeliverable(id, body.documentId, user);
  }

  @Post('donor-deliverables/:id/verify')
  @RequirePermissions({ resource: 'donor_projects', action: 'review' })
  verifyDeliverable(
    @Param('id') id: string,
    @Body() dto: VerifyDeliverableDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyDeliverable(id, dto, user);
  }

  @Post('projects/:id/funding-receipts')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  recordFundingReceipt(
    @Param('id') id: string,
    @Body() dto: FundingReceiptDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordFundingReceipt(id, dto, user);
  }

  @Get('donor-allocations')
  listAllocations(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listAllocations(user, projectId);
  }

  @Post('projects/:id/allocations')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createAllocation(
    @Param('id') id: string,
    @Body() dto: CreateBudgetAllocationDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createAllocation(id, dto, user);
  }

  @Post('donor-allocations/:id/approve')
  @RequirePermissions({ resource: 'donor_projects', action: 'approve' })
  approveAllocation(
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'REJECTED' },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.approveAllocation(id, body.decision, user);
  }

  @Get('donor-revisions')
  listRevisions(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listRevisions(user, projectId);
  }

  @Post('projects/:id/revisions')
  @RequirePermissions({ resource: 'donor_projects', action: 'submit' })
  requestBudgetRevision(
    @Param('id') id: string,
    @Body() dto: CreateBudgetRevisionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.requestBudgetRevision(id, dto, user);
  }

  @Post('donor-revisions/:id/review')
  @RequirePermissions({ resource: 'donor_projects', action: 'approve' })
  reviewBudgetRevision(
    @Param('id') id: string,
    @Body() body: { decision: 'APPROVED' | 'RETURNED' | 'REJECTED'; comment?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.reviewBudgetRevision(id, body, user);
  }

  @Get('donor-expenditures')
  listExpenditures(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listExpenditures(user, projectId);
  }

  @Post('projects/:id/expenditures')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  recordExpenditure(
    @Param('id') id: string,
    @Body() dto: RecordExpenditureDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordExpenditure(id, dto, user);
  }

  @Post('donor-expenditures/:id/verify')
  @RequirePermissions({ resource: 'donor_projects', action: 'review' })
  verifyExpenditure(
    @Param('id') id: string,
    @Body() dto: VerifyTransactionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyExpenditure(id, dto, user);
  }

  @Post('donor-expenditures/:id/adjust')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  adjustExpenditure(
    @Param('id') id: string,
    @Body() dto: AdjustExpenditureDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createExpenditureAdjustment(id, dto, user);
  }

  @Get('donor-indicators')
  listIndicators(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listIndicators(user, projectId);
  }

  @Post('projects/:id/indicators')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  createIndicator(
    @Param('id') id: string,
    @Body() dto: CreateProjectIndicatorDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.createIndicator(id, dto, user);
  }

  @Post('donor-indicators/:id/approve')
  @RequirePermissions({ resource: 'donor_projects', action: 'approve' })
  approveIndicator(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.approveIndicator(id, user);
  }

  @Get('donor-accomplishments')
  listAccomplishments(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.service.listPhysicalAccomplishments(user, projectId);
  }

  @Post('projects/:id/accomplishments')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  recordAccomplishment(
    @Param('id') id: string,
    @Body() dto: RecordPhysicalDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordPhysicalAccomplishment(id, dto, user);
  }

  @Patch('projects/:id/physical')
  @RequirePermissions({ resource: 'donor_projects', action: 'update' })
  updatePhysicalAlias(
    @Param('id') id: string,
    @Body()
    body: {
      physicalActualPercent: number;
      milestonesCompleted: number;
      deliverablesSummary?: string;
      indicatorId?: string;
      quantityAchieved?: number;
    },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordPhysicalAccomplishment(
      id,
      {
        physicalActualPercent: body.physicalActualPercent,
        milestonesCompleted: body.milestonesCompleted,
        deliverablesSummary: body.deliverablesSummary || 'Milestone update',
        indicatorId: body.indicatorId,
        quantityAchieved: body.quantityAchieved,
      },
      user
    );
  }

  @Post('donor-accomplishments/:id/verify')
  @RequirePermissions({ resource: 'donor_projects', action: 'review' })
  verifyAccomplishment(
    @Param('id') id: string,
    @Body() dto: VerifyTransactionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.verifyPhysicalAccomplishment(id, dto, user);
  }
}
