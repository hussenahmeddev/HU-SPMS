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
import { IsArray, IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Response } from 'express';
const PDFDocument = require('pdfkit') as typeof import('pdfkit');
import { DataSource, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import * as XLSX from 'xlsx';
import {
  AuthenticatedUser,
  CurrentUser,
  OrgScoped,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import {
  CoreActorRole,
  KpiDirection,
  KpiMeasurementType,
  ReportStatus,
  ReportingPeriodType,
} from '../../common/enums/domain.enums';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import { calculateKpiAchievement } from '../../common/utilities/kpi-calculator';
import {
  KpiEntity,
  KpiMeasurementEntity,
  PerformanceReportEntity,
  ReportReviewEntity,
  ReportVersionEntity,
} from '../../database/entities/kpi-reporting.entities';
import { OrgUnitEntity, ReportingPeriodEntity } from '../../database/entities/organization.entities';
import { DocumentEntity, DonorProjectEntity, NotificationEntity } from '../../database/entities/donor-audit-engagement.entities';
import { StrategicObjectiveEntity } from '../../database/entities/planning.entities';

export class CreateKpiDto {
  @IsString() code: string;
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsString() objectiveId: string;
  @IsString() orgUnitId: string;
  @IsString() measurementUnit: string;
  @IsEnum(KpiMeasurementType) measurementType: KpiMeasurementType;
  @IsOptional() @IsEnum(KpiDirection) direction?: KpiDirection;
  @IsNumber() baselineValue: number;
  @IsNumber() annualTarget: number;
  @IsOptional() @IsNumber() q1Target?: number;
  @IsOptional() @IsNumber() q2Target?: number;
  @IsOptional() @IsNumber() q3Target?: number;
  @IsOptional() @IsNumber() q4Target?: number;
}

export class RecordMeasurementDto {
  @IsString() periodLabel: string;
  @IsNumber() recordedValue: number;
  @IsNumber() targetValue: number;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() evidenceId?: string;
  @IsOptional() @IsString() reportingPeriodId?: string;
  /** References the returned measurement being corrected for the same KPI + period. */
  @IsOptional() @IsString() correctionOfId?: string;
}

export class ValidateMeasurementDto {
  @IsString() decision: string;
  @IsOptional() @IsString() comment?: string;
  @IsOptional() @IsString() measurementId?: string;
}

export class ConsolidateReportDto {
  @IsArray() @IsString({ each: true }) sourceReportIds: string[];
  @IsString() title: string;
  @IsEnum(ReportingPeriodType) reportType: ReportingPeriodType;
  @IsString() reportingPeriodLabel: string;
  @IsString() objectiveId: string;
  @IsString() kpiId: string;
  @IsOptional() @IsString() activitiesCompleted?: string;
  @IsOptional() @IsString() challenges?: string;
  @IsOptional() @IsString() gapReasons?: string;
  @IsOptional() @IsString() correctiveMeasures?: string;
  @IsOptional() @IsString() narrativeSummary?: string;
}

export class SaveReportDto {
  @IsOptional() @IsString() id?: string;
  @IsString() title: string;
  @IsEnum(ReportingPeriodType) reportType: ReportingPeriodType;
  @IsString() reportingPeriodLabel: string;
  @IsOptional() @IsString() objectiveId?: string;
  @IsOptional() @IsString() kpiId?: string;
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsString() donorReportCategory?: string;
  @IsOptional() financialSummaryJson?: Record<string, unknown>;
  @IsOptional() physicalSummaryJson?: Record<string, unknown>;
  @IsOptional() @IsString() riskAssessment?: string;
  @IsOptional() @IsString() lessonsLearned?: string;
  @IsOptional() @IsString() recommendations?: string;
  @IsOptional() @IsString() expectedRemainingOutputs?: string;
  @IsOptional() @IsString() milestoneProgress?: string;
  @IsOptional() @IsString() deliverableStatus?: string;
  @IsOptional() @IsString() donorTemplateRef?: string;
  @IsNumber() @Min(0) plannedTarget: number;
  @IsNumber() @Min(0) actualAchievement: number;
  @IsString() activitiesCompleted: string;
  @IsString() challenges: string;
  @IsString() gapReasons: string;
  @IsString() correctiveMeasures: string;
  @IsString() narrativeSummary: string;
  @IsOptional() @IsString() reportingOfficer?: string;
  @IsOptional() @IsString() reportingDate?: string;
  @IsOptional() @IsNumber() @Min(0) baselineValue?: number;
  @IsOptional() @IsNumber() previousAchievement?: number;
  @IsOptional() @IsString() performanceStatus?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) implementationProgress?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) evidenceRefs?: string[];
  @IsOptional() @IsString() remarks?: string;
}

export class ReviewReportDto {
  @IsEnum(ReportStatus) decision: ReportStatus;
  @IsOptional() @IsString() comment?: string;
}

@Injectable()
export class KpiReportingService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(KpiEntity) private readonly kpiRepo: Repository<KpiEntity>,
    @InjectRepository(KpiMeasurementEntity) private readonly measRepo: Repository<KpiMeasurementEntity>,
    @InjectRepository(PerformanceReportEntity) private readonly reportRepo: Repository<PerformanceReportEntity>,
    @InjectRepository(ReportVersionEntity) private readonly versionRepo: Repository<ReportVersionEntity>,
    @InjectRepository(ReportReviewEntity) private readonly reviewRepo: Repository<ReportReviewEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgUnitRepo: Repository<OrgUnitEntity>,
    private readonly auditTrail: AuditTrailService,
    @Optional()
    @InjectRepository(NotificationEntity)
    private readonly notifRepo?: Repository<NotificationEntity>,
    @Optional()
    @InjectRepository(DocumentEntity)
    private readonly docRepo?: Repository<DocumentEntity>,
    @Optional()
    @InjectRepository(ReportingPeriodEntity)
    private readonly rpRepo?: Repository<ReportingPeriodEntity>,
    @Optional()
    @InjectRepository(StrategicObjectiveEntity)
    private readonly objRepo?: Repository<StrategicObjectiveEntity>,
    @Optional()
    @InjectRepository(DonorProjectEntity)
    private readonly projectRepo?: Repository<DonorProjectEntity>
  ) {}

  private normalizePeriodLabel(value: string): string {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /**
   * Resolves and validates a reporting period label against configured
   * reporting periods (when the repository is available).
   */
  private async resolveReportingPeriod(periodLabel: string): Promise<ReportingPeriodEntity | null> {
    const label = String(periodLabel || '').trim();
    if (!label) throw new BadRequestException('Reporting period is required.');
    if (!this.rpRepo) return null;
    const periods = await this.rpRepo.find();
    const match = periods.find(
      (p) => p.id === label || this.normalizePeriodLabel(p.name) === this.normalizePeriodLabel(label)
    );
    if (periods.length && !match) {
      throw new BadRequestException(
        `Reporting period "${label}" is not a configured reporting period. Select a valid reporting period.`
      );
    }
    return match || null;
  }

  private assertIsoDate(value: string, label: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
      throw new BadRequestException(`${label} must be a valid date (YYYY-MM-DD).`);
    }
  }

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

  private async notifyRole(
    targetRole: CoreActorRole,
    title: string,
    message: string,
    type: string,
    linkPath: string
  ) {
    if (!this.notifRepo) return;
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

  async listKpis(user: AuthenticatedUser) {
    const kpis = await this.kpiRepo.find({ order: { code: 'ASC' } });
    if (user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1) {
      return kpis.filter((kpi) => kpi.isActive && kpi.isPublicVisible !== false);
    }
    const allowed = this.allowedUnitIds(user);
    return allowed ? kpis.filter((kpi) => allowed.has(kpi.orgUnitId)) : kpis;
  }

  async createKpi(dto: CreateKpiDto, actor: AuthenticatedUser) {
    const kpi = this.kpiRepo.create({
      id: uuid(),
      ...dto,
      direction: dto.direction || KpiDirection.HIGHER_IS_BETTER,
      q1Target: dto.q1Target ?? Math.round(dto.annualTarget * 0.25),
      q2Target: dto.q2Target ?? Math.round(dto.annualTarget * 0.5),
      q3Target: dto.q3Target ?? Math.round(dto.annualTarget * 0.75),
      q4Target: dto.q4Target ?? dto.annualTarget,
      currentActual: dto.baselineValue,
      achievementPercent: 0,
    });
    await this.kpiRepo.save(kpi);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'KPI_CREATED',
      resourceType: 'KPI',
      resourceId: kpi.id,
      summary: `Registered KPI ${kpi.code}: ${kpi.name}.`,
    });
    return kpi;
  }

  async recordMeasurement(kpiId: string, dto: RecordMeasurementDto, actor: AuthenticatedUser) {
    const kpi = await this.kpiRepo.findOne({ where: { id: kpiId } });
    if (!kpi) throw new NotFoundException('KPI not found');
    this.assertUnitInScope(actor, kpi.orgUnitId, 'record KPI measurements');

    const period = await this.resolveReportingPeriod(dto.periodLabel);
    const periodLabel = (period?.name || dto.periodLabel || '').trim();
    if (dto.reportingPeriodId && period && dto.reportingPeriodId !== period.id) {
      throw new BadRequestException('Reporting period identifier does not match the selected period label.');
    }
    if (!Number.isFinite(Number(dto.recordedValue)) || Number(dto.recordedValue) < 0) {
      throw new BadRequestException('Recorded value must be a non-negative number.');
    }
    if (!Number.isFinite(Number(dto.targetValue)) || Number(dto.targetValue) < 0) {
      throw new BadRequestException('Target value must be a non-negative number.');
    }

    const evidenceId = (dto.evidenceId || '').trim() || null;
    if (evidenceId && this.docRepo) {
      const doc = await this.docRepo.findOne({ where: { id: evidenceId } });
      if (!doc) throw new BadRequestException('Supporting evidence document was not found.');
      if (doc.orgUnitId !== kpi.orgUnitId) {
        throw new BadRequestException('Supporting evidence must belong to the same department as the KPI.');
      }
      if (String(doc.verificationStatus || '').toUpperCase() === 'REJECTED') {
        throw new BadRequestException('Rejected evidence cannot be attached to a KPI measurement.');
      }
    }

    // Guard against duplicate KPI + reporting period measurements. A duplicate is
    // only allowed as a correction citing a measurement returned for revision.
    const history = await this.measRepo.find({ where: { kpiId: kpi.id }, order: { recordedAt: 'DESC' } });
    const samePeriod = history.filter(
      (m) => this.normalizePeriodLabel(m.periodLabel) === this.normalizePeriodLabel(periodLabel)
    );
    let correctionOf: KpiMeasurementEntity | null = null;
    if (samePeriod.length) {
      const correctionId = (dto.correctionOfId || '').trim();
      if (!correctionId) {
        throw new ConflictException(
          `A measurement for ${kpi.code} in "${periodLabel}" already exists. Correct the measurement if it was returned for revision instead of recording a duplicate.`
        );
      }
      const target = samePeriod.find((m) => m.id === correctionId);
      if (!target) {
        throw new BadRequestException(
          'A correction must reference an existing measurement for the same KPI and reporting period.'
        );
      }
      if (String(target.verificationStatus || '').toUpperCase() !== 'RETURNED') {
        throw new ConflictException(
          'Only a measurement returned for correction can be revised for the same reporting period.'
        );
      }
      const alreadyRevised = history.some((m) => m.supersedesId === target.id);
      if (alreadyRevised) {
        throw new ConflictException('A correction for this returned measurement has already been recorded.');
      }
      correctionOf = target;
    }

    const calc = calculateKpiAchievement({
      measurementType: kpi.measurementType,
      direction: kpi.direction,
      baselineValue: Number(kpi.baselineValue),
      targetValue: dto.targetValue,
      actualValue: dto.recordedValue,
    });

    return this.dataSource.transaction(async (em) => {
      const entry = em.create(KpiMeasurementEntity, {
        id: uuid(),
        kpiId: kpi.id,
        reportingPeriodId: period?.id || dto.reportingPeriodId || null,
        periodLabel,
        recordedValue: dto.recordedValue,
        targetValue: dto.targetValue,
        achievementPercent: calc.achievementPercent,
        recordedById: actor.userId,
        notes: (dto.notes || '').trim() || null,
        verificationStatus: 'PENDING',
        evidenceId,
        supersedesId: correctionOf?.id || null,
      });
      await em.save(entry);

      kpi.currentActual = dto.recordedValue;
      kpi.achievementPercent = calc.achievementPercent;
      await em.save(kpi);

      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: correctionOf ? 'KPI_MEASUREMENT_REVISED' : 'KPI_MEASURED',
        resourceType: 'KPI',
        resourceId: kpi.id,
        summary: `${correctionOf ? 'Recorded revised' : 'Recorded'} ${dto.recordedValue} (${calc.achievementPercent}%) for ${kpi.code} [${periodLabel}]${correctionOf ? ` superseding ${correctionOf.id}` : ''}.`,
      });
      return { measurement: entry, kpi, variance: calc.variance, status: calc.status };
    });
  }

  async getKpiHistory(kpiId: string, actor?: AuthenticatedUser) {
    const kpi = await this.kpiRepo.findOne({ where: { id: kpiId } });
    if (!kpi) throw new NotFoundException('KPI not found');
    this.assertUnitInScope(actor, kpi.orgUnitId, 'view KPI history');
    return this.measRepo.find({ where: { kpiId }, order: { recordedAt: 'DESC' } });
  }

  /**
   * College Dean / Directorate Head validation of a department KPI submission.
   * Validated measurements become the KPI's authoritative actual; returned
   * measurements are flagged for correction and roll the KPI back to the last
   * validated measurement (or baseline).
   */
  async validateMeasurement(kpiId: string, dto: ValidateMeasurementDto, actor: AuthenticatedUser) {
    const kpi = await this.kpiRepo.findOne({ where: { id: kpiId } });
    if (!kpi) throw new NotFoundException('KPI not found');
    this.assertUnitInScope(actor, kpi.orgUnitId, 'validate KPI submissions');

    const decision = (dto.decision || '').toLowerCase();
    if (!['validated', 'returned'].includes(decision)) {
      throw new BadRequestException('Decision must be validated or returned.');
    }
    const comment = (dto.comment || '').trim();
    if (decision === 'returned' && comment.length < 5) {
      throw new BadRequestException('A correction comment (at least 5 characters) is required when returning a KPI actual.');
    }

    let measurement: KpiMeasurementEntity | null = null;
    if (dto.measurementId) {
      measurement = await this.measRepo.findOne({ where: { id: dto.measurementId, kpiId } });
    } else {
      const history = await this.measRepo.find({ where: { kpiId }, order: { recordedAt: 'DESC' }, take: 1 });
      measurement = history[0] || null;
    }
    if (!measurement) throw new NotFoundException('KPI measurement not found');
    if (String(measurement.verificationStatus || '').toUpperCase() === 'VALIDATED') {
      throw new BadRequestException('This KPI measurement has already been validated.');
    }

    measurement.verificationStatus = decision === 'validated' ? 'VALIDATED' : 'RETURNED';
    measurement.verifiedById = actor.userId;
    measurement.verifiedAt = new Date();
    measurement.reviewComment = comment || null;
    await this.measRepo.save(measurement);

    if (decision === 'validated') {
      kpi.currentActual = measurement.recordedValue;
      kpi.achievementPercent = measurement.achievementPercent;
    } else {
      const validated = await this.measRepo.find({
        where: { kpiId, verificationStatus: 'VALIDATED' },
        order: { recordedAt: 'DESC' },
        take: 1,
      });
      if (validated[0]) {
        kpi.currentActual = validated[0].recordedValue;
        kpi.achievementPercent = validated[0].achievementPercent;
      } else {
        kpi.currentActual = kpi.baselineValue;
        kpi.achievementPercent = 0;
      }
    }
    await this.kpiRepo.save(kpi);

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: decision === 'validated' ? 'KPI_ACTUAL_VALIDATED' : 'KPI_ACTUAL_RETURNED',
      resourceType: 'KPI',
      resourceId: kpi.id,
      summary: `${decision === 'validated' ? 'Validated' : 'Returned'} ${kpi.code} actual (${measurement.recordedValue}) for ${measurement.periodLabel}${comment ? ` — ${comment}` : ''}.`,
    });
    await this.notifyRole(
      CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON,
      decision === 'validated' ? 'KPI Actual Validated' : 'KPI Actual Returned for Correction',
      `${kpi.code} (${kpi.name}) ${measurement.periodLabel} actual was ${decision === 'validated' ? 'validated' : `returned: ${comment}`}.`,
      decision === 'validated' ? 'SUCCESS' : 'ACTION_REQUIRED',
      '/department/kpis/actuals'
    );
    return { measurement, kpi };
  }

  private async assertReportAccess(report: PerformanceReportEntity, actor: AuthenticatedUser | undefined, action: string) {
    if (!actor) return;
    if (actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      if (!report.projectId || !this.projectRepo) {
        throw new ForbiddenException(`You are not authorised to ${action} non-project reports.`);
      }
      const proj = await this.projectRepo.findOne({ where: { id: report.projectId } });
      if (!proj || proj.coordinatorId !== actor.userId) {
        throw new ForbiddenException(`You are not authorised to ${action} reports for unrelated projects.`);
      }
      return;
    }
    this.assertUnitInScope(actor, report.orgUnitId, action);
  }

  async getReportHistory(id: string, actor: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    await this.assertReportAccess(report, actor, 'view report history');
    const [versions, reviews] = await Promise.all([
      this.versionRepo.find({ where: { reportId: id }, order: { createdAt: 'DESC' } }),
      this.reviewRepo.find({ where: { reportId: id }, order: { reviewedAt: 'DESC' } }),
    ]);
    return { reportId: id, versions, reviews };
  }

  async consolidateReports(dto: ConsolidateReportDto, actor: AuthenticatedUser) {
    const sourceIds = Array.from(new Set((dto.sourceReportIds || []).filter(Boolean)));
    if (!sourceIds.length) {
      throw new BadRequestException('Select at least one department report to consolidate.');
    }
    const sources: PerformanceReportEntity[] = [];
    for (const sourceId of sourceIds) {
      const source = await this.reportRepo.findOne({ where: { id: sourceId } });
      if (!source) throw new NotFoundException(`Source report ${sourceId} not found`);
      this.assertUnitInScope(actor, source.orgUnitId, 'consolidate reports');
      if (![ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW, ReportStatus.APPROVED, ReportStatus.RESUBMITTED].includes(source.status)) {
        throw new BadRequestException(
          `Report ${source.code} is ${source.status}; only submitted, under-review or approved reports can be consolidated.`
        );
      }
      sources.push(source);
    }
    if (!dto.title?.trim()) throw new BadRequestException('Consolidated report title is required.');

    const plannedTarget = sources.reduce((sum, r) => sum + Number(r.plannedTarget || 0), 0);
    const actualAchievement = sources.reduce((sum, r) => sum + Number(r.actualAchievement || 0), 0);
    const achievementPercent = plannedTarget
      ? Number(((actualAchievement / plannedTarget) * 100).toFixed(2))
      : Number((sources.reduce((sum, r) => sum + Number(r.achievementPercent || 0), 0) / sources.length).toFixed(2));
    const sourceList = sources.map((r) => `${r.code} — ${r.title}`).join('; ');

    const report = this.reportRepo.create({
      id: uuid(),
      code: `RPT-CON-${Date.now().toString().slice(-7)}`,
      title: dto.title.trim(),
      reportType: dto.reportType,
      reportingPeriodLabel: dto.reportingPeriodLabel,
      orgUnitId: actor.orgUnitId || 'unknown',
      objectiveId: dto.objectiveId,
      kpiId: dto.kpiId,
      plannedTarget,
      actualAchievement,
      achievementPercent,
      activitiesCompleted: dto.activitiesCompleted?.trim() || `Consolidated from: ${sourceList}`,
      challenges: dto.challenges?.trim() || 'See consolidated source department reports for unit-level challenges.',
      gapReasons: dto.gapReasons?.trim() || `Aggregate achievement across ${sources.length} department reports is ${achievementPercent}%.`,
      correctiveMeasures: dto.correctiveMeasures?.trim() || 'College management will follow up on underperforming department actions.',
      narrativeSummary:
        dto.narrativeSummary?.trim() ||
        `Consolidated report covering ${sources.length} department submissions: ${sourceList}.`,
      status: ReportStatus.SUBMITTED,
      preparedById: actor.userId,
      submittedAt: new Date(),
      versionNumber: 1,
      consolidatedFrom: sourceIds,
    });
    const saved = await this.reportRepo.save(report);

    await this.versionRepo.save(
      this.versionRepo.create({
        id: uuid(),
        reportId: saved.id,
        versionNumber: saved.versionNumber,
        status: saved.status,
        snapshotJson: saved as unknown as Record<string, unknown>,
        changedById: actor.userId,
      })
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORT_CONSOLIDATED',
      resourceType: 'PerformanceReport',
      resourceId: saved.id,
      summary: `Consolidated ${sources.length} department report(s) into ${saved.code}.`,
    });
    await this.notifyRole(
      CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
      'Consolidated Report Submitted',
      `${actor.fullName} submitted consolidated report ${saved.code} (${saved.reportingPeriodLabel}) for review.`,
      'INFO',
      '/planning/reports/pending'
    );
    return saved;
  }

  async getPerformanceAnalytics(scope: 'institutional' | 'organizational' | 'quarterly' | 'midterm' | 'annual' | 'variance') {
    const kpis = await this.kpiRepo.find();
    const units = await this.orgUnitRepo.find();
    const reports = await this.reportRepo.find();

    const avgKpi = kpis.length
      ? Number((kpis.reduce((a, k) => a + Number(k.achievementPercent), 0) / kpis.length).toFixed(2))
      : 0;

    return {
      scope,
      averageKpiAchievement: avgKpi,
      totalKpis: kpis.length,
      totalUnits: units.length,
      approvedReports: reports.filter((r) => r.status === ReportStatus.APPROVED).length,
      underperformingKpis: kpis.filter((k) => Number(k.achievementPercent) < 80),
      unitBreakdown: units.map((u) => {
        const unitKpis = kpis.filter((k) => k.orgUnitId === u.id);
        const score = unitKpis.length
          ? Number((unitKpis.reduce((a, k) => a + Number(k.achievementPercent), 0) / unitKpis.length).toFixed(1))
          : 85;
        return { id: u.id, code: u.code, name: u.name, type: u.type, score };
      }),
    };
  }

  async listReports(user: AuthenticatedUser, reportType?: ReportingPeriodType) {
    const qb = this.reportRepo.createQueryBuilder('r').orderBy('r.createdAt', 'DESC');
    if (reportType) qb.andWhere('r.reportType = :rt', { rt: reportType });

    if (user.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR) && this.projectRepo) {
      const assigned = await this.projectRepo.find({ where: { coordinatorId: user.userId } });
      const ids = assigned.map((p) => p.id);
      if (!ids.length) return [];
      qb.andWhere('r.projectId IN (:...ids)', { ids });
      return qb.getMany();
    }
    if (user.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON) && user.orgUnitId) {
      qb.andWhere('r.orgUnitId = :uid', { uid: user.orgUnitId });
    } else if (user.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      const allowed = [user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean);
      if (allowed.length) qb.andWhere('r.orgUnitId IN (:...allowed)', { allowed });
    }
    return qb.getMany();
  }

  private isDeptFocal(actor: AuthenticatedUser): boolean {
    return actor.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON);
  }

  private derivePerformanceStatus(achievementPercent: number): string {
    if (achievementPercent >= 100) return 'exceeded';
    if (achievementPercent >= 85) return 'on_track';
    if (achievementPercent >= 70) return 'at_risk';
    return 'off_track';
  }

  async saveOrUpdateReport(dto: SaveReportDto, actor: AuthenticatedUser) {
    // Auditors cannot modify or create performance reports
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException('Internal Auditors cannot create or alter unit performance reports.');
    }

    const isDeptHead = this.isDeptFocal(actor);
    const isDonorCoord = actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR);
    const projectId = (dto.projectId || '').trim() || null;
    let projectRecord: DonorProjectEntity | null = null;
    if (projectId) {
      if (!this.projectRepo) throw new BadRequestException('Project repository is unavailable.');
      projectRecord = await this.projectRepo.findOne({ where: { id: projectId } });
      if (!projectRecord) throw new BadRequestException('Selected donor project was not found.');
      if (isDonorCoord && projectRecord.coordinatorId !== actor.userId) {
        throw new ForbiddenException('You can only create or update reports for projects assigned to you.');
      }
    } else if (isDonorCoord) {
      throw new BadRequestException('Donor project selection is required for project reports.');
    }

    const orgUnitId = (projectRecord?.orgUnitId || actor.orgUnitId || '').trim();
    if (!orgUnitId) {
      throw new ForbiddenException('Your account is not assigned to an organizational unit.');
    }

    const title = (dto.title || '').trim();
    if (title.length < 5) {
      throw new BadRequestException('Report title must be at least 5 characters.');
    }
    const period = await this.resolveReportingPeriod(dto.reportingPeriodLabel);
    const reportingPeriodLabel = (period?.name || dto.reportingPeriodLabel || '').trim();
    if (!Number.isFinite(Number(dto.plannedTarget)) || Number(dto.plannedTarget) <= 0) {
      throw new BadRequestException('Planned target must be greater than zero.');
    }
    if (!Number.isFinite(Number(dto.actualAchievement)) || Number(dto.actualAchievement) < 0) {
      throw new BadRequestException('Actual achievement must be zero or greater.');
    }
    const narrativeFields: Array<[string, string]> = [
      ['Activities completed', dto.activitiesCompleted],
      ['Challenges', dto.challenges],
      ['Gap reasons', dto.gapReasons],
      ['Corrective measures', dto.correctiveMeasures],
      ['Narrative summary', dto.narrativeSummary],
    ];
    for (const [label, value] of narrativeFields) {
      if (!String(value || '').trim()) {
        throw new BadRequestException(`${label} is required.`);
      }
    }
    if (dto.reportingDate) {
      this.assertIsoDate(dto.reportingDate, 'Reporting date');
    }
    if (dto.baselineValue !== undefined && dto.baselineValue !== null && Number(dto.baselineValue) < 0) {
      throw new BadRequestException('Baseline value must be zero or greater.');
    }
    if (
      dto.previousAchievement !== undefined &&
      dto.previousAchievement !== null &&
      (Number(dto.previousAchievement) < 0 || Number(dto.previousAchievement) > 200)
    ) {
      throw new BadRequestException('Previous-period achievement must be between 0 and 200 percent.');
    }

    const achievementPercent = Number(
      ((Number(dto.actualAchievement) / Number(dto.plannedTarget)) * 100).toFixed(2)
    );
    const allowedPerformanceStatuses = ['exceeded', 'on_track', 'at_risk', 'off_track', 'critical'];
    const requestedStatus = (dto.performanceStatus || '').trim().toLowerCase();
    if (requestedStatus && !allowedPerformanceStatuses.includes(requestedStatus)) {
      throw new BadRequestException(
        'Performance status must be one of exceeded, on_track, at_risk, off_track or critical.'
      );
    }
    const performanceStatus = requestedStatus || this.derivePerformanceStatus(achievementPercent);

    // Department focal persons can only report against their own department's
    // assigned objectives, KPIs and reporting periods.
    const resolvedObjectiveId = (dto.objectiveId || projectRecord?.strategicObjectiveId || '').trim() || null;
    const resolvedKpiId = (dto.kpiId || '').trim() || null;

    if (isDeptHead) {
      if (!resolvedObjectiveId || !resolvedKpiId) {
        throw new BadRequestException('Strategic objective and KPI are required.');
      }
      if (this.objRepo) {
        const objective = await this.objRepo.findOne({ where: { id: resolvedObjectiveId } });
        if (!objective) throw new BadRequestException('Selected strategic objective was not found.');
        if (objective.assignedUnitId !== orgUnitId) {
          throw new ForbiddenException(
            'You can only report against strategic objectives assigned to your own department.'
          );
        }
      }
      const kpi = await this.kpiRepo.findOne({ where: { id: resolvedKpiId } });
      if (!kpi) throw new BadRequestException('Selected KPI was not found.');
      if (kpi.orgUnitId !== orgUnitId) {
        throw new ForbiddenException('You can only report against KPIs assigned to your own department.');
      }
      if (kpi.objectiveId && kpi.objectiveId !== resolvedObjectiveId) {
        throw new BadRequestException('The selected KPI is not aligned to the selected strategic objective.');
      }
    } else if (!projectId && (!resolvedObjectiveId || !resolvedKpiId)) {
      throw new BadRequestException('Strategic objective and KPI are required for non-project reports.');
    }

    const evidenceIds = Array.from(
      new Set((dto.evidenceIds || []).map((value) => String(value || '').trim()).filter(Boolean))
    );
    const evidenceRefs = Array.from(
      new Set((dto.evidenceRefs || []).map((value) => String(value || '').trim()).filter(Boolean))
    );
    if (evidenceIds.length && this.docRepo) {
      for (const evidenceId of evidenceIds) {
        const doc = await this.docRepo.findOne({ where: { id: evidenceId } });
        if (!doc) throw new BadRequestException(`Evidence document ${evidenceId} was not found.`);
        if (!projectId && doc.orgUnitId !== orgUnitId) {
          const allowed = this.allowedUnitIds(actor);
          if (!allowed || !allowed.has(doc.orgUnitId)) {
            throw new ForbiddenException('Supporting evidence must belong to your own organizational unit.');
          }
        }
        if (String(doc.verificationStatus || '').toUpperCase() === 'REJECTED') {
          throw new BadRequestException('Rejected evidence cannot be attached to a report.');
        }
      }
    }

    const savedReport = await this.dataSource.transaction(async (em) => {
      let report: PerformanceReportEntity;
      let action = 'REPORT_CREATED';
      if (dto.id) {
        const existing = await em.findOne(PerformanceReportEntity, { where: { id: dto.id } });
        if (!existing) throw new NotFoundException('Report not found');

        const allowed = this.allowedUnitIds(actor);
        if (isDonorCoord) {
          if (!existing.projectId || existing.projectId !== projectId) {
            throw new ForbiddenException('You are not authorised to edit a report for another project.');
          }
        } else if (isDeptHead) {
          if (existing.orgUnitId !== orgUnitId) {
            throw new ForbiddenException('You are not authorised to edit a report from another department.');
          }
        } else if (allowed && !allowed.has(existing.orgUnitId)) {
          throw new ForbiddenException('You are not authorised to edit this report.');
        }
        if (existing.status === ReportStatus.APPROVED) {
          throw new BadRequestException('Approved performance reports are immutable.');
        }
        if (![ReportStatus.DRAFT, ReportStatus.RETURNED].includes(existing.status)) {
          throw new BadRequestException(
            `Submitted reports are read-only. A report in status ${existing.status} cannot be edited until it is returned for correction.`
          );
        }

        Object.assign(existing, {
          title,
          reportType: dto.reportType,
          reportingPeriodId: period?.id || existing.reportingPeriodId || null,
          reportingPeriodLabel,
          objectiveId: resolvedObjectiveId,
          kpiId: resolvedKpiId,
          projectId: projectId || existing.projectId || null,
          donorReportCategory: dto.donorReportCategory?.toUpperCase() || existing.donorReportCategory || null,
          financialSummaryJson: dto.financialSummaryJson ?? existing.financialSummaryJson ?? null,
          physicalSummaryJson: dto.physicalSummaryJson ?? existing.physicalSummaryJson ?? null,
          riskAssessment: dto.riskAssessment?.trim() ?? existing.riskAssessment ?? null,
          lessonsLearned: dto.lessonsLearned?.trim() ?? existing.lessonsLearned ?? null,
          recommendations: dto.recommendations?.trim() ?? existing.recommendations ?? null,
          expectedRemainingOutputs: dto.expectedRemainingOutputs?.trim() ?? existing.expectedRemainingOutputs ?? null,
          milestoneProgress: dto.milestoneProgress?.trim() ?? existing.milestoneProgress ?? null,
          deliverableStatus: dto.deliverableStatus?.trim() ?? existing.deliverableStatus ?? null,
          donorTemplateRef: dto.donorTemplateRef?.trim() ?? existing.donorTemplateRef ?? null,
          plannedTarget: dto.plannedTarget,
          actualAchievement: dto.actualAchievement,
          achievementPercent,
          activitiesCompleted: String(dto.activitiesCompleted).trim(),
          challenges: String(dto.challenges).trim(),
          gapReasons: String(dto.gapReasons).trim(),
          correctiveMeasures: String(dto.correctiveMeasures).trim(),
          narrativeSummary: String(dto.narrativeSummary).trim(),
          reportingOfficer: (dto.reportingOfficer || '').trim() || existing.reportingOfficer || actor.fullName,
          reportingDate: dto.reportingDate || existing.reportingDate || new Date().toISOString().slice(0, 10),
          baselineValue: dto.baselineValue ?? existing.baselineValue ?? null,
          previousAchievement: dto.previousAchievement ?? existing.previousAchievement ?? null,
          performanceStatus,
          implementationProgress: dto.implementationProgress ?? existing.implementationProgress ?? null,
          evidenceRefs: evidenceRefs.length ? evidenceRefs : existing.evidenceRefs || null,
          remarks: (dto.remarks || '').trim() || existing.remarks || null,
          versionNumber: Number(existing.versionNumber || 1) + 1,
        });
        report = await em.save(existing);
        action = 'REPORT_UPDATED';
      } else {
        if (period && String(period.status || '').toUpperCase() === 'CLOSED') {
          throw new BadRequestException(
            `Reporting period "${reportingPeriodLabel}" is closed. New reports cannot be opened for a closed period.`
          );
        }
        const unitReports = projectId
          ? await this.reportRepo.find({ where: { projectId } })
          : await this.reportRepo.find({ where: { orgUnitId } });
        const duplicate = unitReports.find(
          (r) =>
            r.id !== dto.id &&
            (projectId
              ? r.projectId === projectId &&
                String(r.donorReportCategory || r.reportType || '').toUpperCase() ===
                  String(dto.donorReportCategory || dto.reportType || '').toUpperCase()
              : r.orgUnitId === orgUnitId &&
                String(r.reportType || '').toUpperCase() === String(dto.reportType || '').toUpperCase() &&
                r.kpiId === resolvedKpiId &&
                r.objectiveId === resolvedObjectiveId) &&
            this.normalizePeriodLabel(r.reportingPeriodLabel) === this.normalizePeriodLabel(reportingPeriodLabel)
        );
        if (duplicate) {
          throw new ConflictException(
            `A ${String(dto.donorReportCategory || dto.reportType).toLowerCase()} report in "${reportingPeriodLabel}" already exists (${duplicate.code}, ${duplicate.status}). Update the existing report instead of creating a duplicate.`
          );
        }

        report = em.create(PerformanceReportEntity, {
          id: uuid(),
          code: projectId
            ? `DPR-${String(dto.donorReportCategory || dto.reportType).slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
            : `RPT-${String(dto.reportType).slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
          title,
          reportType: dto.reportType,
          reportingPeriodId: period?.id || null,
          reportingPeriodLabel,
          orgUnitId,
          objectiveId: resolvedObjectiveId,
          kpiId: resolvedKpiId,
          projectId,
          donorReportCategory: dto.donorReportCategory?.toUpperCase() || (projectId ? String(dto.reportType).toUpperCase() : null),
          financialSummaryJson: dto.financialSummaryJson || null,
          physicalSummaryJson: dto.physicalSummaryJson || null,
          riskAssessment: dto.riskAssessment?.trim() || null,
          lessonsLearned: dto.lessonsLearned?.trim() || null,
          recommendations: dto.recommendations?.trim() || null,
          expectedRemainingOutputs: dto.expectedRemainingOutputs?.trim() || null,
          milestoneProgress: dto.milestoneProgress?.trim() || null,
          deliverableStatus: dto.deliverableStatus?.trim() || null,
          donorTemplateRef: dto.donorTemplateRef?.trim() || null,
          plannedTarget: dto.plannedTarget,
          actualAchievement: dto.actualAchievement,
          achievementPercent,
          activitiesCompleted: String(dto.activitiesCompleted).trim(),
          challenges: String(dto.challenges).trim(),
          gapReasons: String(dto.gapReasons).trim(),
          correctiveMeasures: String(dto.correctiveMeasures).trim(),
          narrativeSummary: String(dto.narrativeSummary).trim(),
          status: ReportStatus.DRAFT,
          preparedById: actor.userId,
          versionNumber: 1,
          reportingOfficer: (dto.reportingOfficer || '').trim() || actor.fullName,
          reportingDate: dto.reportingDate || new Date().toISOString().slice(0, 10),
          baselineValue: dto.baselineValue ?? null,
          previousAchievement: dto.previousAchievement ?? null,
          performanceStatus,
          implementationProgress: dto.implementationProgress ?? null,
          evidenceRefs: evidenceRefs.length ? evidenceRefs : null,
          remarks: (dto.remarks || '').trim() || null,
          consolidatedFrom: null,
        });
        report = await em.save(report);
      }

      await this.versionRepo.save(
        this.versionRepo.create({
          id: uuid(),
          reportId: report.id,
          versionNumber: report.versionNumber,
          status: report.status,
          snapshotJson: report as unknown as Record<string, unknown>,
          changedById: actor.userId,
        })
      );
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action,
        resourceType: 'PerformanceReport',
        resourceId: report.id,
        summary: `${action === 'REPORT_CREATED' ? 'Created draft report' : 'Updated draft report'} ${report.code} (v${report.versionNumber}) for ${reportingPeriodLabel}: ${report.title}.`,
      });
      return report;
    });

    // Link selected supporting evidence documents to the saved report.
    if (evidenceIds.length && this.docRepo) {
      for (const evidenceId of evidenceIds) {
        const doc = await this.docRepo.findOne({ where: { id: evidenceId } });
        if (doc && doc.reportId !== savedReport.id) {
          doc.reportId = savedReport.id;
          await this.docRepo.save(doc);
        }
      }
    }
    return savedReport;
  }

  async submitReport(id: string, actor: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    await this.assertReportAccess(report, actor, 'submit reports');
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException('Internal Auditors cannot submit unit performance reports.');
    }
    const isDeptHead = this.isDeptFocal(actor);
    if (isDeptHead && report.orgUnitId !== actor.orgUnitId) {
      throw new ForbiddenException('You can only submit reports for your own department.');
    }
    if (![ReportStatus.DRAFT, ReportStatus.RETURNED].includes(report.status)) {
      throw new BadRequestException(`Cannot submit report from status ${report.status}`);
    }
    if (!Number(report.plannedTarget) || Number(report.plannedTarget) <= 0) {
      throw new BadRequestException('Planned target must be greater than zero before submission.');
    }
    for (const [label, value] of [
      ['Activities completed', report.activitiesCompleted],
      ['Challenges', report.challenges],
      ['Gap reasons', report.gapReasons],
      ['Corrective measures', report.correctiveMeasures],
      ['Narrative summary', report.narrativeSummary],
    ] as Array<[string, string]>) {
      if (!String(value || '').trim()) {
        throw new BadRequestException(`${label} is required before submitting the report.`);
      }
    }

    if (!report.projectId) {
      if (!report.kpiId) {
        throw new BadRequestException('A KPI is required for unit performance reports.');
      }
      const kpi = await this.kpiRepo.findOne({ where: { id: report.kpiId } });
      if (!kpi) throw new BadRequestException('The KPI linked to this report was not found.');
      if (isDeptHead) {
        if (kpi.orgUnitId !== report.orgUnitId) {
          throw new BadRequestException('The KPI linked to this report is not assigned to your department.');
        }
        if (this.objRepo && report.objectiveId) {
          const objective = await this.objRepo.findOne({ where: { id: report.objectiveId } });
          if (!objective || objective.assignedUnitId !== report.orgUnitId) {
            throw new BadRequestException(
              'The strategic objective linked to this report is not assigned to your department.'
            );
          }
        }
      }
    }
    if ((isDeptHead || report.projectId) && this.docRepo) {
      const linkedDocs = (await this.docRepo.find({ where: { reportId: report.id } })).filter(
        (doc) => String(doc.verificationStatus || '').toUpperCase() !== 'REJECTED'
      );
      const refs = Array.isArray(report.evidenceRefs)
        ? report.evidenceRefs.filter(Boolean)
        : [];
      if (linkedDocs.length === 0 && refs.length === 0 && isDeptHead) {
        throw new BadRequestException(
          'Attach at least one supporting evidence document (or evidence reference) before submitting the report.'
        );
      }
    }

    const isResubmission = report.status === ReportStatus.RETURNED;
    report.status = isResubmission ? ReportStatus.RESUBMITTED : ReportStatus.SUBMITTED;
    report.submittedAt = new Date();
    report.reviewedById = null;
    report.reviewedAt = null;
    report.reviewerComment = null;
    const saved = await this.reportRepo.save(report);
    await this.versionRepo.save(
      this.versionRepo.create({
        id: uuid(),
        reportId: saved.id,
        versionNumber: saved.versionNumber,
        status: saved.status,
        snapshotJson: saved as unknown as Record<string, unknown>,
        changedById: actor.userId,
      })
    );
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: isResubmission ? 'REPORT_RESUBMITTED' : 'REPORT_SUBMITTED',
      resourceType: 'PerformanceReport',
      resourceId: saved.id,
      summary: `${isResubmission ? 'Resubmitted corrected report' : 'Submitted report'} ${saved.code} (${saved.title}) for ${saved.reportingPeriodLabel}.`,
    });
    await this.notifyRole(
      CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD,
      isResubmission ? 'Corrected Report Resubmitted' : 'New Department Report Submitted',
      `${actor.fullName} ${isResubmission ? 'resubmitted' : 'submitted'} ${saved.code} (${saved.reportingPeriodLabel}) for review.`,
      'ACTION_REQUIRED',
      '/dean/reports/pending'
    );
    await this.notifyRole(
      CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
      isResubmission ? 'Corrected Department Report Resubmitted' : 'Department Report Submitted',
      `${actor.fullName} ${isResubmission ? 'resubmitted' : 'submitted'} ${saved.code} (${saved.reportingPeriodLabel}).`,
      'INFO',
      '/planning/reports/pending'
    );
    return saved;
  }

  async reviewReport(id: string, dto: ReviewReportDto, actor: AuthenticatedUser) {
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException(
        'Internal Auditors cannot alter original performance report status. Record independent observations via report inspection.'
      );
    }
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');

    if (this.isDeptFocal(actor) || actor.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR)) {
      throw new ForbiddenException(
        'Coordinators and Department Heads cannot review or approve their own submitted reports.'
      );
    }
    if (dto.decision === ReportStatus.APPROVED && actor.userId === report.preparedById) {
      throw new ForbiddenException('You cannot approve a report that you prepared.');
    }

    const allowedDecisions = [
      ReportStatus.UNDER_REVIEW,
      ReportStatus.RETURNED,
      ReportStatus.APPROVED,
      ReportStatus.REJECTED,
    ];
    if (!allowedDecisions.includes(dto.decision)) {
      throw new BadRequestException('Invalid review decision');
    }

    // Defence-in-depth authorization: the controller guard checks reports:review,
    // but approval/rejection decisions must additionally require reports:approve.
    const permissions = actor.permissions || [];
    const canApprove = permissions.includes('reports:approve');
    const canReview = canApprove || permissions.includes('reports:review');
    if (dto.decision === ReportStatus.APPROVED || dto.decision === ReportStatus.REJECTED) {
      if (!canApprove) {
        throw new ForbiddenException(
          `Setting a report to ${dto.decision} requires the reports:approve permission.`
        );
      }
    } else if (!canReview) {
      throw new ForbiddenException('Reviewing a report requires the reports:review or reports:approve permission.');
    }

    const comment = (dto.comment || '').trim();
    if ((dto.decision === ReportStatus.RETURNED || dto.decision === ReportStatus.REJECTED) && comment.length < 5) {
      throw new BadRequestException(
        'A review comment (at least 5 characters) is required when returning or rejecting a report.'
      );
    }

    const reviewableStatuses: ReportStatus[] = [
      ReportStatus.SUBMITTED,
      ReportStatus.UNDER_REVIEW,
      ReportStatus.RESUBMITTED,
    ];
    if (!reviewableStatuses.includes(report.status)) {
      throw new BadRequestException(`Report cannot be reviewed from status ${report.status}`);
    }

    // Organizational scope: college/directorate heads may only review reports
    // submitted by their own unit or subordinate units.
    this.assertUnitInScope(actor, report.orgUnitId, 'review reports');

    const reviewed = await this.dataSource.transaction(async (em) => {
      report.status = dto.decision;
      report.reviewedById = actor.userId;
      report.reviewedAt = new Date();
      report.reviewerComment = comment || null;
      await em.save(report);

      await em.save(
        em.create(ReportReviewEntity, {
          id: uuid(),
          reportId: report.id,
          reviewerId: actor.userId,
          decision: dto.decision,
          comment: comment || null,
        })
      );

      // Preserve an immutable snapshot of every review outcome so approved and
      // returned records remain fully traceable.
      await this.versionRepo.save(
        this.versionRepo.create({
          id: uuid(),
          reportId: report.id,
          versionNumber: report.versionNumber,
          status: report.status,
          snapshotJson: report as unknown as Record<string, unknown>,
          changedById: actor.userId,
        })
      );

      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: `REPORT_${dto.decision}`,
        resourceType: 'PerformanceReport',
        resourceId: report.id,
        summary: `Reviewer set ${report.code} to ${dto.decision}${comment ? ` - ${comment}` : ''}.`,
      });
      return report;
    });

    const targetRecipient = report.projectId
      ? CoreActorRole.DONOR_PROJECT_COORDINATOR
      : dto.decision === ReportStatus.APPROVED
        ? CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE
        : CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON;
    if (dto.decision === ReportStatus.UNDER_REVIEW) {
      await this.notifyRole(
        targetRecipient,
        'Report Under Review',
        `${reviewed.code} (${reviewed.reportingPeriodLabel}) is now under review by ${actor.fullName}.`,
        'INFO',
        report.projectId ? '/donor/reports/quarterly' : '/department/reports/submitted'
      );
    } else {
      const approved = dto.decision === ReportStatus.APPROVED;
      const rejected = dto.decision === ReportStatus.REJECTED;
      await this.notifyRole(
        targetRecipient,
        approved ? 'Report Approved' : rejected ? 'Report Rejected' : 'Report Returned for Correction',
        `${reviewed.code} (${reviewed.reportingPeriodLabel}) was ${approved ? 'approved' : rejected ? `rejected: ${comment}` : `returned: ${comment}`}.`,
        approved ? 'SUCCESS' : 'ACTION_REQUIRED',
        report.projectId
          ? '/donor/reports/quarterly'
          : approved
            ? '/planning/reports/approved'
            : '/department/reports/returned'
      );
    }
    return reviewed;
  }

  async exportReportFile(id: string, format: 'pdf' | 'xlsx' | 'csv', res: Response, actor?: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    await this.assertReportAccess(report, actor, 'export reports');
    if (actor) {
      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'REPORT_EXPORTED',
        resourceType: 'PerformanceReport',
        resourceId: report.id,
        summary: `Exported report ${report.code} (${report.reportingPeriodLabel}) as ${format.toUpperCase()}.`,
      });
    }

    const orgUnit = await this.orgUnitRepo.findOne({ where: { id: report.orgUnitId } });

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${report.code}.pdf"`);
      const doc = new PDFDocument({ margin: 48 });
      doc.pipe(res);
      doc.fontSize(12).fillColor('#1166A5').text('HARAMAYA UNIVERSITY — HU-SPMS');
      doc.moveDown(0.3);
      doc.fontSize(16).fillColor('#12324D').text(report.title);
      doc.fontSize(10).fillColor('#64748B').text(
        `Report Code: ${report.code} | Unit: ${orgUnit?.name || report.orgUnitId} | Period: ${report.reportingPeriodLabel} | Status: ${report.status}`
      );
      doc.moveDown();
      doc.fontSize(11).fillColor('#12324D').text(
        `Planned Target: ${report.plannedTarget}   |   Actual Achievement: ${report.actualAchievement}   |   Achievement Rate: ${report.achievementPercent}%`
      );
      doc.moveDown();
      doc.fontSize(11).text('Activities Completed:', { underline: true });
      doc.fontSize(10).text(report.activitiesCompleted);
      doc.moveDown(0.5);
      doc.fontSize(11).text('Challenges & Performance Gaps:', { underline: true });
      doc.fontSize(10).text(`${report.challenges}\n${report.gapReasons}`);
      doc.moveDown(0.5);
      doc.fontSize(11).text('Corrective Measures:', { underline: true });
      doc.fontSize(10).text(report.correctiveMeasures);
      doc.moveDown(0.5);
      doc.fontSize(11).text('Narrative Summary:', { underline: true });
      doc.fontSize(10).text(report.narrativeSummary);
      doc.end();
      return;
    }

    const row = [
      {
        Code: report.code,
        Title: report.title,
        Type: report.reportType,
        Period: report.reportingPeriodLabel,
        Unit: orgUnit?.name || report.orgUnitId,
        PlannedTarget: Number(report.plannedTarget),
        ActualAchievement: Number(report.actualAchievement),
        AchievementPercent: `${report.achievementPercent}%`,
        Status: report.status,
      },
    ];

    if (format === 'csv') {
      const ws = XLSX.utils.json_to_sheet(row);
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${report.code}.csv"`);
      res.send(csv);
      return;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(row);
    XLSX.utils.book_append_sheet(wb, ws, 'HU-SPMS Report');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${report.code}.xlsx"`);
    res.send(buffer);
  }
}

@ApiTags('KPIs, Performance & Reporting')
@ApiBearerAuth()
@Controller()
export class KpiReportingController {
  constructor(private readonly service: KpiReportingService) {}

  @Get('kpis')
  listKpis(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listKpis(user);
  }

  @Post('kpis')
  @RequirePermissions({ resource: 'kpis', action: 'create' })
  createKpi(@Body() dto: CreateKpiDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createKpi(dto, user);
  }

  @Post('kpis/:id/measurements')
  @RequirePermissions({ resource: 'kpis', action: 'update' })
  recordMeasurement(
    @Param('id') id: string,
    @Body() dto: RecordMeasurementDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.recordMeasurement(id, dto, user);
  }

  @Get('kpis/:id/history')
  @RequirePermissions({ resource: 'kpis', action: 'view' })
  getKpiHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getKpiHistory(id, user);
  }

  @Post('kpis/:id/validate')
  @RequirePermissions({ resource: 'kpis', action: 'update' })
  validateMeasurement(
    @Param('id') id: string,
    @Body() dto: ValidateMeasurementDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.validateMeasurement(id, dto, user);
  }

  @Get('performance/:scope')
  @RequirePermissions({ resource: 'reports', action: 'view' })
  getPerformance(
    @Param('scope') scope: 'institutional' | 'organizational' | 'quarterly' | 'midterm' | 'annual' | 'variance'
  ) {
    return this.service.getPerformanceAnalytics(scope);
  }

  @Get('reports')
  @OrgScoped()
  listReports(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: ReportingPeriodType
  ) {
    return this.service.listReports(user, type);
  }

  @Post('reports')
  @RequirePermissions({ resource: 'reports', action: 'create' })
  saveReport(@Body() dto: SaveReportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.saveOrUpdateReport(dto, user);
  }

  @Post('reports/consolidate')
  @RequirePermissions({ resource: 'reports', action: 'create' })
  consolidateReports(@Body() dto: ConsolidateReportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.consolidateReports(dto, user);
  }

  @Get('reports/:id/history')
  @RequirePermissions({ resource: 'reports', action: 'view' })
  getReportHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getReportHistory(id, user);
  }

  @Post('reports/:id/submit')
  @RequirePermissions({ resource: 'reports', action: 'submit' })
  submitReport(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.submitReport(id, user);
  }

  @Post('reports/:id/review')
  @RequirePermissions({ resource: 'reports', action: 'review' })
  reviewReport(
    @Param('id') id: string,
    @Body() dto: ReviewReportDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.reviewReport(id, dto, user);
  }

  @Post('reports/:id/approve')
  @RequirePermissions({ resource: 'reports', action: 'approve' })
  approveReport(
    @Param('id') id: string,
    @Body() body: { comment?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.reviewReport(
      id,
      { decision: ReportStatus.APPROVED, comment: body.comment },
      user
    );
  }

  @Post('reports/:id/return')
  @RequirePermissions({ resource: 'reports', action: 'review' })
  returnReport(
    @Param('id') id: string,
    @Body() body: { comment?: string },
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.reviewReport(
      id,
      { decision: ReportStatus.RETURNED, comment: body.comment },
      user
    );
  }

  @Get('reports/:id/export/:format')
  @RequirePermissions({ resource: 'reports', action: 'export' })
  exportReport(
    @Param('id') id: string,
    @Param('format') format: 'pdf' | 'xlsx' | 'csv',
    @Res() res: Response,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.service.exportReportFile(id, format, res, user);
  }
}
