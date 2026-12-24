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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { IsArray, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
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
import { OrgUnitEntity } from '../../database/entities/organization.entities';
import { NotificationEntity } from '../../database/entities/donor-audit-engagement.entities';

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
  @IsString() objectiveId: string;
  @IsString() kpiId: string;
  @IsNumber() @Min(0) plannedTarget: number;
  @IsNumber() @Min(0) actualAchievement: number;
  @IsString() activitiesCompleted: string;
  @IsString() challenges: string;
  @IsString() gapReasons: string;
  @IsString() correctiveMeasures: string;
  @IsString() narrativeSummary: string;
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
    private readonly notifRepo?: Repository<NotificationEntity>
  ) {}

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
        periodLabel: dto.periodLabel,
        recordedValue: dto.recordedValue,
        targetValue: dto.targetValue,
        achievementPercent: calc.achievementPercent,
        recordedById: actor.userId,
        notes: dto.notes || null,
        verificationStatus: 'PENDING',
        evidenceId: dto.evidenceId || null,
      });
      await em.save(entry);

      kpi.currentActual = dto.recordedValue;
      kpi.achievementPercent = calc.achievementPercent;
      await em.save(kpi);

      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: 'KPI_MEASURED',
        resourceType: 'KPI',
        resourceId: kpi.id,
        summary: `Recorded ${dto.recordedValue} (${calc.achievementPercent}%) for ${kpi.code} [${dto.periodLabel}].`,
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

  async getReportHistory(id: string, actor: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    this.assertUnitInScope(actor, report.orgUnitId, 'view report history');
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

    if (user.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON) && user.orgUnitId) {
      qb.andWhere('r.orgUnitId = :uid', { uid: user.orgUnitId });
    } else if (user.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)) {
      const allowed = [user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean);
      if (allowed.length) qb.andWhere('r.orgUnitId IN (:...allowed)', { allowed });
    }
    return qb.getMany();
  }

  async saveOrUpdateReport(dto: SaveReportDto, actor: AuthenticatedUser) {
    // Auditors cannot modify or create performance reports
    if (actor.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)) {
      throw new ForbiddenException('Internal Auditors cannot create or alter unit performance reports.');
    }

    const achievementPercent = dto.plannedTarget
      ? Number(((dto.actualAchievement / dto.plannedTarget) * 100).toFixed(2))
      : 0;

    return this.dataSource.transaction(async (em) => {
      let report: PerformanceReportEntity;
      if (dto.id) {
        const existing = await em.findOne(PerformanceReportEntity, { where: { id: dto.id } });
        if (!existing) throw new NotFoundException('Report not found');
        if (existing.status === ReportStatus.APPROVED) {
          throw new BadRequestException('Approved performance reports are immutable.');
        }
        Object.assign(existing, {
          ...dto,
          achievementPercent,
          versionNumber: existing.versionNumber + 1,
        });
        report = await em.save(existing);
      } else {
        report = em.create(PerformanceReportEntity, {
          id: uuid(),
          code: `RPT-${dto.reportType.slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`,
          title: dto.title,
          reportType: dto.reportType,
          reportingPeriodLabel: dto.reportingPeriodLabel,
          orgUnitId: actor.orgUnitId || 'unknown',
          objectiveId: dto.objectiveId,
          kpiId: dto.kpiId,
          plannedTarget: dto.plannedTarget,
          actualAchievement: dto.actualAchievement,
          achievementPercent,
          activitiesCompleted: dto.activitiesCompleted,
          challenges: dto.challenges,
          gapReasons: dto.gapReasons,
          correctiveMeasures: dto.correctiveMeasures,
          narrativeSummary: dto.narrativeSummary,
          status: ReportStatus.DRAFT,
          preparedById: actor.userId,
          versionNumber: 1,
        });
        report = await em.save(report);
      }

      await em.save(
        em.create(ReportVersionEntity, {
          id: uuid(),
          reportId: report.id,
          versionNumber: report.versionNumber,
          status: report.status,
          snapshotJson: report as unknown as Record<string, unknown>,
          changedById: actor.userId,
        })
      );

      return report;
    });
  }

  async submitReport(id: string, actor: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    if (![ReportStatus.DRAFT, ReportStatus.RETURNED].includes(report.status)) {
      throw new BadRequestException(`Cannot submit report from status ${report.status}`);
    }
    report.status =
      report.status === ReportStatus.RETURNED ? ReportStatus.RESUBMITTED : ReportStatus.SUBMITTED;
    report.submittedAt = new Date();
    await this.reportRepo.save(report);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'REPORT_SUBMITTED',
      resourceType: 'PerformanceReport',
      resourceId: report.id,
      summary: `Submitted ${report.code} (${report.status}).`,
    });
    return report;
  }

  async reviewReport(id: string, dto: ReviewReportDto, actor: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');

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

      await this.auditTrail.log({
        userId: actor.userId,
        actorName: actor.fullName,
        action: `REPORT_${dto.decision}`,
        resourceType: 'PerformanceReport',
        resourceId: report.id,
        summary: `Reviewer set ${report.code} to ${dto.decision}.`,
      });
      return report;
    });

    const notifyRole =
      dto.decision === ReportStatus.APPROVED ? CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE : CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON;
    await this.notifyRole(
      notifyRole,
      dto.decision === ReportStatus.APPROVED ? 'Report Approved' : 'Report Returned for Correction',
      `${reviewed.code} (${reviewed.reportingPeriodLabel}) was ${dto.decision === ReportStatus.APPROVED ? 'approved' : `returned: ${comment}`}.`,
      dto.decision === ReportStatus.APPROVED ? 'SUCCESS' : 'ACTION_REQUIRED',
      dto.decision === ReportStatus.APPROVED ? '/planning/reports/approved' : '/department/reports/returned'
    );
    return reviewed;
  }

  async exportReportFile(id: string, format: 'pdf' | 'xlsx' | 'csv', res: Response, actor?: AuthenticatedUser) {
    const report = await this.reportRepo.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    this.assertUnitInScope(actor, report.orgUnitId, 'export reports');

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
