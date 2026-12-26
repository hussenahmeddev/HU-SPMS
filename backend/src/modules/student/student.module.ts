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
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Response } from 'express';
import { diskStorage } from 'multer';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
const PDFDocument = require('pdfkit') as typeof import('pdfkit');
import { DataSource, In, Repository } from 'typeorm';
import { v4 as uuid } from 'uuid';
import {
  AuthenticatedUser,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  CoreActorRole,
  EngagementActivityStatus,
  EngagementActivityType,
  EngagementRegistrationStatus,
  ReportStatus,
  StrategicPlanStatus,
  SuggestionStatus,
  SurveyQuestionType,
} from '../../common/enums/domain.enums';
import { filterAnnouncementsForUser } from '../../common/utilities/announcement-access';
import { AuditTrailService } from '../../common/utilities/audit-trail.service';
import { UserEntity } from '../../database/entities/identity.entities';
import { AcademicYearEntity, OrgUnitEntity } from '../../database/entities/organization.entities';
import {
  StrategicObjectiveEntity,
  StrategicPillarEntity,
  StrategicPlanEntity,
  StrategicPriorityEntity,
} from '../../database/entities/planning.entities';
import { KpiEntity, PerformanceReportEntity } from '../../database/entities/kpi-reporting.entities';
import {
  AnnouncementEntity,
  DonorEntity,
  DonorProjectEntity,
  NotificationEntity,
  SuggestionEntity,
  SurveyEntity,
  SurveyQuestionEntity,
  SurveyResponseEntity,
  SystemSettingEntity,
} from '../../database/entities/donor-audit-engagement.entities';
import {
  AnnouncementReadEntity,
  EngagementActivityEntity,
  EngagementRegistrationEntity,
  StudentProfileEntity,
  SurveyParticipationEntity,
} from '../../database/entities/student-engagement.entities';

const SUGGESTION_CATEGORIES = [
  'Academic Development',
  'Student Services',
  'Infrastructure',
  'Technology and Digital Services',
  'Research and Innovation',
  'Campus Environment',
  'Community Engagement',
  'Institutional Development',
  'Other',
  // Legacy categories supported for backwards compatibility
  'Academic Quality',
  'Campus Infrastructure',
  'Digital Services',
  'Research & Labs',
  'Student Welfare',
];

const SUGGESTION_WORKFLOW_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ['RECEIVED', 'UNDER_REVIEW', 'FORWARDED_TO_RESPONSIBLE_OFFICE', 'RESPONSE_PENDING', 'RESPONDED', 'DECLINED', 'CLOSED'],
  RECEIVED: ['UNDER_REVIEW', 'FORWARDED_TO_RESPONSIBLE_OFFICE', 'RESPONSE_PENDING', 'RESPONDED', 'DECLINED', 'CLOSED'],
  UNDER_REVIEW: ['FORWARDED_TO_RESPONSIBLE_OFFICE', 'RESPONSE_PENDING', 'RESPONDED', 'ACCEPTED_FOR_CONSIDERATION', 'DECLINED', 'CLOSED'],
  FORWARDED_TO_RESPONSIBLE_OFFICE: ['UNDER_REVIEW', 'RESPONSE_PENDING', 'RESPONDED', 'ACCEPTED_FOR_CONSIDERATION', 'DECLINED', 'CLOSED'],
  RESPONSE_PENDING: ['RESPONDED', 'ACCEPTED_FOR_CONSIDERATION', 'DECLINED', 'CLOSED'],
  RESPONDED: ['ACCEPTED_FOR_CONSIDERATION', 'IN_PROGRESS', 'IMPLEMENTED', 'DECLINED', 'CLOSED'],
  ACCEPTED_FOR_CONSIDERATION: ['IN_PROGRESS', 'IMPLEMENTED', 'CLOSED'],
  IN_PROGRESS: ['IMPLEMENTED', 'CLOSED'],
  IMPLEMENTED: ['CLOSED'],
  DECLINED: ['CLOSED'],
  CLOSED: [],
};

const ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
];

export class SubmitStudentSurveyDto {
  answers: Record<string, unknown>;
  @IsOptional() @IsBoolean() isDraft?: boolean;
}

export class CreateStudentSuggestionDto {
  @IsString() @MinLength(4) @MaxLength(220) title: string;
  @IsString() @MaxLength(80) category: string;
  @IsString() @MinLength(10) description: string;
  @IsOptional() @IsString() @MaxLength(140) relevantArea?: string;
  @IsOptional() @IsString() assignedUnitId?: string;
  @IsOptional() @IsBoolean() isAnonymous?: boolean;
}

export class SuggestionWorkflowDto {
  @IsString() status: string;
  @IsOptional() @IsString() assignedUnitId?: string;
  @IsOptional() @IsString() officialResponse?: string;
  @IsOptional() @IsString() decisionOutcome?: string;
  @IsOptional() @IsString() responseExplanation?: string;
  @IsOptional() @IsString() note?: string;
}

export class CreateEngagementActivityDto {
  @IsOptional() @IsString() code?: string;
  @IsString() activityType: string;
  @IsString() @MinLength(4) @MaxLength(220) title: string;
  @IsString() @MinLength(10) description: string;
  @IsOptional() @IsString() purpose?: string;
  @IsString() eventDate: string;
  @IsString() startTime: string;
  @IsOptional() @IsString() endTime?: string;
  @IsOptional() @IsString() venue?: string;
  @IsOptional() @IsString() onlineLink?: string;
  @IsOptional() @IsString() participationMode?: string;
  @IsOptional() @IsString() organizerUnitId?: string;
  @IsOptional() @IsString() organizerName?: string;
  @IsOptional() @IsString() requirements?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsBoolean() registrationRequired?: boolean;
  @IsOptional() @IsBoolean() registrationEnabled?: boolean;
  @IsOptional() @IsInt() @Min(1) maxCapacity?: number;
  @IsOptional() @IsString() registrationDeadline?: string;
  @IsOptional() @IsString() targetAudience?: string;
  @IsOptional() @IsString() targetOrgUnitId?: string;
  @IsOptional() @IsString() status?: string;
}

export class UpdateEngagementActivityDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() purpose?: string;
  @IsOptional() @IsString() eventDate?: string;
  @IsOptional() @IsString() startTime?: string;
  @IsOptional() @IsString() endTime?: string;
  @IsOptional() @IsString() venue?: string;
  @IsOptional() @IsString() onlineLink?: string;
  @IsOptional() @IsString() participationMode?: string;
  @IsOptional() @IsString() requirements?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsBoolean() registrationRequired?: boolean;
  @IsOptional() @IsBoolean() registrationEnabled?: boolean;
  @IsOptional() @IsInt() @Min(1) maxCapacity?: number;
  @IsOptional() @IsString() registrationDeadline?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() outcomeSummary?: string;
  @IsOptional() @IsString() changeNote?: string;
}

export class UpdateStudentProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) fullName?: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsString() @MaxLength(700000) profileImage?: string;
  @IsOptional() @IsString() @MaxLength(600) bio?: string;
  @IsOptional() @IsString() @MaxLength(120) emergencyContact?: string;
}

@Injectable()
export class StudentService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(StudentProfileEntity) private readonly stuProfRepo: Repository<StudentProfileEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgRepo: Repository<OrgUnitEntity>,
    @InjectRepository(AcademicYearEntity) private readonly ayRepo: Repository<AcademicYearEntity>,
    @InjectRepository(StrategicPlanEntity) private readonly planRepo: Repository<StrategicPlanEntity>,
    @InjectRepository(StrategicPillarEntity) private readonly pillarRepo: Repository<StrategicPillarEntity>,
    @InjectRepository(StrategicObjectiveEntity) private readonly objRepo: Repository<StrategicObjectiveEntity>,
    @InjectRepository(StrategicPriorityEntity) private readonly priorityRepo: Repository<StrategicPriorityEntity>,
    @InjectRepository(KpiEntity) private readonly kpiRepo: Repository<KpiEntity>,
    @InjectRepository(PerformanceReportEntity) private readonly reportRepo: Repository<PerformanceReportEntity>,
    @InjectRepository(DonorProjectEntity) private readonly projectRepo: Repository<DonorProjectEntity>,
    @InjectRepository(DonorEntity) private readonly donorRepo: Repository<DonorEntity>,
    @InjectRepository(SurveyEntity) private readonly surveyRepo: Repository<SurveyEntity>,
    @InjectRepository(SurveyQuestionEntity) private readonly surveyQRepo: Repository<SurveyQuestionEntity>,
    @InjectRepository(SurveyResponseEntity) private readonly surveyRespRepo: Repository<SurveyResponseEntity>,
    @InjectRepository(SurveyParticipationEntity) private readonly surveyPartRepo: Repository<SurveyParticipationEntity>,
    @InjectRepository(SuggestionEntity) private readonly sugRepo: Repository<SuggestionEntity>,
    @InjectRepository(EngagementActivityEntity) private readonly engRepo: Repository<EngagementActivityEntity>,
    @InjectRepository(EngagementRegistrationEntity) private readonly engRegRepo: Repository<EngagementRegistrationEntity>,
    @InjectRepository(AnnouncementEntity) private readonly annRepo: Repository<AnnouncementEntity>,
    @InjectRepository(AnnouncementReadEntity) private readonly annReadRepo: Repository<AnnouncementReadEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    @InjectRepository(SystemSettingEntity) private readonly settingRepo: Repository<SystemSettingEntity>,
    private readonly auditTrail: AuditTrailService,
  ) {}

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async getStudentUnitHierarchy(orgUnitId: string | null): Promise<{
    unit: OrgUnitEntity | null;
    parentCollege: OrgUnitEntity | null;
    allowedOrgIds: Set<string>;
  }> {
    if (!orgUnitId) return { unit: null, parentCollege: null, allowedOrgIds: new Set() };
    const unit = await this.orgRepo.findOne({ where: { id: orgUnitId } });
    if (!unit) return { unit: null, parentCollege: null, allowedOrgIds: new Set([orgUnitId]) };
    const parentCollege = unit.parentId
      ? await this.orgRepo.findOne({ where: { id: unit.parentId } })
      : null;
    const allowedOrgIds = new Set<string>([unit.id]);
    if (parentCollege) allowedOrgIds.add(parentCollege.id);
    return { unit, parentCollege, allowedOrgIds };
  }

  private isEligibleAudience(
    targetAudience: string | null | undefined,
    targetOrgUnitId: string | null | undefined,
    allowedOrgIds: Set<string>,
    degreeLevel?: string | null,
  ): boolean {
    const aud = String(targetAudience || 'ALL_STUDENTS').toUpperCase();
    if (aud === 'ALL' || aud === 'ALL_STUDENTS' || aud === 'STUDENTS') return true;
    if (aud === 'ORG_UNIT') {
      return Boolean(targetOrgUnitId && allowedOrgIds.has(targetOrgUnitId));
    }
    if (aud === 'UNDERGRADUATE' || aud === 'POSTGRADUATE') {
      if (!degreeLevel) return true;
      return degreeLevel.toUpperCase().includes(aud);
    }
    return true;
  }

  private async isAllowAnonymousSuggestionsEnabled(): Promise<boolean> {
    const row = await this.settingRepo.findOne({
      where: { settingKey: 'allowAnonymousSuggestions' },
    });
    if (!row) return true;
    return String(row.settingValue).toLowerCase() !== 'false';
  }

  // ---------------- PROFILE ----------------
  async getStudentProfile(user: AuthenticatedUser) {
    const [account, profile, currentAy, units] = await Promise.all([
      this.userRepo.findOne({ where: { id: user.userId } }),
      this.stuProfRepo.findOne({ where: { userId: user.userId } }),
      this.ayRepo.findOne({ where: { isCurrent: true } }),
      this.orgRepo.find(),
    ]);
    if (!account) throw new NotFoundException('Student account not found.');
    const unitMap = new Map(units.map((u) => [u.id, u]));
    const department = profile?.departmentId
      ? unitMap.get(profile.departmentId) || null
      : account.orgUnitId
        ? unitMap.get(account.orgUnitId) || null
        : null;
    const college = profile?.collegeId
      ? unitMap.get(profile.collegeId) || null
      : department?.parentId
        ? unitMap.get(department.parentId) || null
        : null;

    return {
      id: account.id,
      fullName: account.fullName,
      email: account.email,
      studentId: account.employeeOrStudentId || '',
      phone: account.phone || '',
      title: account.title || 'Student',
      profileImage: account.profileImage || '',
      status: account.status.toLowerCase(),
      lastLoginAt: account.lastLoginAt,
      createdAt: account.createdAt,
      orgUnitId: account.orgUnitId,
      orgUnitName: department?.name || college?.name || 'Haramaya University',
      collegeName: college?.name || null,
      departmentName: department?.name || null,
      academicYear: currentAy?.label || '2026/27 (2019 E.C.)',
      academicProfile: profile
        ? {
            program: profile.program,
            degreeLevel: profile.degreeLevel,
            studyMode: profile.studyMode,
            yearOfStudy: profile.yearOfStudy,
            semester: profile.semester,
            admissionYear: profile.admissionYear,
            academicStanding: profile.academicStanding,
            advisorName: profile.advisorName,
            campus: profile.campus,
            bio: profile.bio || '',
            emergencyContact: profile.emergencyContact || '',
          }
        : {
            program: null,
            degreeLevel: null,
            studyMode: null,
            yearOfStudy: null,
            semester: null,
            admissionYear: null,
            academicStanding: null,
            advisorName: null,
            campus: 'Main Campus',
            bio: '',
            emergencyContact: '',
          },
    };
  }

  async updateStudentProfile(user: AuthenticatedUser, rawBody: Record<string, unknown>) {
    const protectedFields = [
      'role',
      'roles',
      'permissions',
      'status',
      'email',
      'employeeOrStudentId',
      'studentId',
      'orgUnitId',
      'program',
      'degreeLevel',
      'yearOfStudy',
      'semester',
      'admissionYear',
      'academicStanding',
      'advisorName',
    ];
    const attemptedProtected = protectedFields.filter((f) => rawBody[f] !== undefined);
    if (attemptedProtected.length > 0) {
      throw new ForbiddenException(
        `Students cannot modify institutional or academic fields: ${attemptedProtected.join(', ')}.`,
      );
    }

    const account = await this.userRepo.findOne({ where: { id: user.userId } });
    if (!account) throw new NotFoundException('Student account not found.');

    if (rawBody.fullName !== undefined) {
      const fullName = String(rawBody.fullName).trim();
      if (fullName.length < 2) throw new BadRequestException('Full name must be at least 2 characters.');
      account.fullName = fullName;
    }
    if (rawBody.phone !== undefined) {
      account.phone = String(rawBody.phone || '').trim() || null;
    }
    if (rawBody.profileImage !== undefined) {
      const image = String(rawBody.profileImage || '').trim();
      if (image) {
        const isHttpUrl = /^https?:\/\/[^\s]+$/i.test(image) && image.length <= 2048;
        const isLocalPath = /^\/[^\s]+$/.test(image) && image.length <= 512;
        const isImageDataUrl =
          /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(image) &&
          image.length <= 700000;
        if (!isHttpUrl && !isLocalPath && !isImageDataUrl) {
          throw new BadRequestException(
            'Profile picture must be an http(s) URL, a /local-path, or an uploaded PNG/JPEG/WEBP/GIF image.',
          );
        }
      }
      account.profileImage = image || null;
    }
    await this.userRepo.save(account);

    if (rawBody.bio !== undefined || rawBody.emergencyContact !== undefined) {
      let profile = await this.stuProfRepo.findOne({ where: { userId: user.userId } });
      if (!profile) {
        profile = this.stuProfRepo.create({
          id: uuid(),
          userId: user.userId,
          departmentId: account.orgUnitId,
        });
      }
      if (rawBody.bio !== undefined) {
        profile.bio = String(rawBody.bio || '').trim().slice(0, 600) || null;
      }
      if (rawBody.emergencyContact !== undefined) {
        profile.emergencyContact = String(rawBody.emergencyContact || '').trim().slice(0, 120) || null;
      }
      await this.stuProfRepo.save(profile);
    }

    await this.auditTrail.log({
      userId: user.userId,
      actorName: account.fullName,
      action: 'STUDENT_PROFILE_UPDATED',
      resourceType: 'StudentProfile',
      resourceId: user.userId,
      summary: `${account.fullName} updated authorized contact/profile details.`,
    });

    return this.getStudentProfile(user);
  }

  // ---------------- PUBLISHED STRATEGIC PLANS ----------------
  async getPublicStrategicData() {
    const allPlans = await this.planRepo.find({ order: { startYear: 'DESC' } });
    // Only expose PUBLISHED plans and previously-published ARCHIVED plans
    const visiblePlans = allPlans.filter(
      (p) =>
        p.status === StrategicPlanStatus.PUBLISHED ||
        (p.status === StrategicPlanStatus.ARCHIVED && (Boolean(p.publishedAt) || Boolean(p.approvedById))),
    );
    const visiblePlanIds = new Set(visiblePlans.map((p) => p.id));
    const [allPillars, allObjectives, allPriorities, allKpis, allReports, allUnits, allProjects, allDonors] =
      await Promise.all([
        this.pillarRepo.find(),
        this.objRepo.find(),
        this.priorityRepo.find(),
        this.kpiRepo.find({ where: { isActive: true, isPublicVisible: true } }),
        this.reportRepo.find({ where: { status: ReportStatus.APPROVED, isArchived: false } }),
        this.orgRepo.find(),
        this.projectRepo.find({ where: { isPublicVisible: true } }),
        this.donorRepo.find(),
      ]);

    const unitMap = new Map(allUnits.map((u) => [u.id, u.name]));
    const donorMap = new Map(allDonors.map((d) => [d.id, d.name]));

    const pillars = allPillars.filter((pil) => visiblePlanIds.has(pil.strategicPlanId));
    const objectives = allObjectives.filter(
      (obj) => visiblePlanIds.has(obj.strategicPlanId) && obj.isPublicVisible !== false,
    );
    const visibleObjectiveIds = new Set(objectives.map((o) => o.id));
    const priorities = allPriorities.filter(
      (pr) => visiblePlanIds.has(pr.strategicPlanId) && pr.isPublicVisible !== false,
    );
    const publicKpis = allKpis.filter((k) => visibleObjectiveIds.has(k.objectiveId));

    const kpisByObj = new Map<string, KpiEntity[]>();
    for (const k of publicKpis) {
      kpisByObj.set(k.objectiveId, [...(kpisByObj.get(k.objectiveId) || []), k]);
    }

    const sanitizedObjectives = objectives.map((o) => {
      const objKpis = kpisByObj.get(o.id) || [];
      const derivedAchievement =
        o.achievementPercent !== null && o.achievementPercent !== undefined
          ? Number(o.achievementPercent)
          : objKpis.length
            ? Number(
                (
                  objKpis.reduce((s, k) => s + Number(k.achievementPercent || 0), 0) / objKpis.length
                ).toFixed(1),
              )
            : 0;
      return {
        id: o.id,
        planId: o.strategicPlanId,
        pillarId: o.pillarId,
        code: o.code,
        title: o.title,
        description: o.description,
        expectedOutcome: o.expectedOutcome,
        assignedUnitName: unitMap.get(o.assignedUnitId) || 'Haramaya University',
        targetPercent: Number(o.targetPercent || 85),
        achievementPercent: derivedAchievement,
        status: o.progressStatus || (derivedAchievement >= 85 ? 'on_track' : 'in_progress'),
        publicHighlight: o.publicHighlight || null,
        deadline: o.deadline || null,
      };
    });

    const sanitizedPillars = pillars.map((pil) => {
      const pilObjs = sanitizedObjectives.filter((o) => o.pillarId === pil.id);
      const avg = pilObjs.length
        ? Number((pilObjs.reduce((s, o) => s + o.achievementPercent, 0) / pilObjs.length).toFixed(1))
        : 0;
      return {
        id: pil.id,
        planId: pil.strategicPlanId,
        code: pil.code,
        title: pil.title,
        description: pil.description,
        weightPercent: Number(pil.weightPercent || 25),
        achievementPercent: avg,
        leadUnitName: unitMap.get(pil.leadUnitId || '') || 'Haramaya University',
        objectiveCount: pilObjs.length,
      };
    });

    const sanitizedPlans = visiblePlans.map((p) => {
      const planObjs = sanitizedObjectives.filter((o) => o.planId === p.id);
      const progressPercent = planObjs.length
        ? Number((planObjs.reduce((s, o) => s + o.achievementPercent, 0) / planObjs.length).toFixed(1))
        : p.status === StrategicPlanStatus.ARCHIVED
          ? 91
          : 84;
      const planPriorities = priorities
        .filter((pr) => pr.strategicPlanId === p.id)
        .map((pr) => pr.title);
      return {
        id: p.id,
        code: p.code,
        title: p.title,
        periodLabel: p.periodLabel,
        startYear: p.startYear,
        endYear: p.endYear,
        status: p.status.toLowerCase(),
        version: p.versionLabel,
        ownerUnit: unitMap.get(p.ownerUnitId || '') || 'Strategic Planning & Development Office',
        summary: p.summary,
        vision: p.vision || null,
        mission: p.mission || null,
        goals: p.goals || [],
        priorities: planPriorities.length ? planPriorities : p.goals || [],
        publicHighlights: p.publicHighlights || null,
        publicDocumentUrl: p.publicDocumentUrl || null,
        publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString().slice(0, 10) : null,
        progressPercent,
      };
    });

    const developmentPriorities = priorities.map((pr) => ({
      id: pr.id,
      planId: pr.strategicPlanId,
      title: pr.title,
      description: pr.description || '',
      contributionSummary: pr.contributionSummary || pr.description || '',
    }));

    // Public Performance Highlights: ONLY verified/public KPIs + public-safe summaries of approved reports
    // linked to visible objectives + public-approved donor projects (NO financial figures or internal gaps)
    const publicReports = allReports
      .filter((r) => r.objectiveId && visibleObjectiveIds.has(r.objectiveId))
      .slice(0, 12)
      .map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        reportType: r.reportType.toLowerCase(),
        reportingPeriod: r.reportingPeriodLabel,
        orgUnitName: unitMap.get(r.orgUnitId) || 'Haramaya University',
        achievementPercent: Number(r.achievementPercent || 0),
        highlightsSummary: r.activitiesCompleted || r.narrativeSummary,
        publishedDate: r.reviewedAt ? new Date(r.reviewedAt).toISOString().slice(0, 10) : null,
      }));

    const publicIndicators = publicKpis.map((k) => ({
      id: k.id,
      code: k.code,
      title: k.name,
      description: k.description || '',
      objectiveId: k.objectiveId,
      orgUnitName: unitMap.get(k.orgUnitId) || 'Haramaya University',
      unitLabel: k.measurementUnit,
      annualTarget: Number(k.annualTarget),
      currentActual: Number(k.currentActual),
      achievementPercent: Number(k.achievementPercent),
      updatedAt: k.updatedAt ? new Date(k.updatedAt).toISOString().slice(0, 10) : null,
    }));

    const publicProjects = allProjects.map((proj) => ({
      id: proj.id,
      code: proj.code,
      title: proj.title,
      description: proj.description || '',
      donorName: donorMap.get(proj.donorId) || 'Institutional Partner',
      orgUnitName: unitMap.get(proj.orgUnitId) || 'Haramaya University',
      status: proj.status.toLowerCase(),
      physicalActualPercent: Number(proj.physicalActualPercent || 0),
      startDate: proj.startDate,
      endDate: proj.endDate,
    }));

    return {
      plans: sanitizedPlans,
      pillars: sanitizedPillars,
      objectives: sanitizedObjectives,
      developmentPriorities,
      publicHighlights: {
        indicators: publicIndicators,
        achievements: publicReports,
        publicInitiatives: publicProjects,
      },
    };
  }

  async downloadPublicPlanDocument(planId: string, res: Response) {
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan) throw new NotFoundException('Strategic plan not found.');
    const isAllowed =
      plan.status === StrategicPlanStatus.PUBLISHED ||
      (plan.status === StrategicPlanStatus.ARCHIVED && (Boolean(plan.publishedAt) || Boolean(plan.approvedById)));
    if (!isAllowed) {
      throw new ForbiddenException('Only approved and published strategic plans are accessible to students.');
    }

    const data = await this.getPublicStrategicData();
    const pillars = data.pillars.filter((p) => p.planId === plan.id);
    const objectives = data.objectives.filter((o) => o.planId === plan.id);

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${plan.code}-public-plan.pdf"`);
    doc.pipe(res);

    doc.fontSize(16).text('HARAMAYA UNIVERSITY', { align: 'center' });
    doc.fontSize(13).text(plan.title, { align: 'center' });
    doc.fontSize(10).text(`Period: ${plan.periodLabel} | Status: ${plan.status} | Version: ${plan.versionLabel}`, { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(12).text('Executive Overview', { underline: true });
    doc.fontSize(10).text(plan.summary);
    doc.moveDown(0.5);

    if (plan.vision) {
      doc.fontSize(11).text('Vision', { underline: true });
      doc.fontSize(10).text(plan.vision);
      doc.moveDown(0.5);
    }
    if (plan.mission) {
      doc.fontSize(11).text('Mission', { underline: true });
      doc.fontSize(10).text(plan.mission);
      doc.moveDown(0.5);
    }
    if (plan.goals && plan.goals.length > 0) {
      doc.fontSize(11).text('Institutional Goals & Priorities', { underline: true });
      plan.goals.forEach((g, idx) => doc.fontSize(10).text(`${idx + 1}. ${g}`));
      doc.moveDown(0.5);
    }
    if (pillars.length > 0) {
      doc.fontSize(11).text('Strategic Pillars', { underline: true });
      pillars.forEach((pil) => {
        doc.fontSize(10).text(`${pil.code}: ${pil.title} (${pil.achievementPercent}% Progress)`);
        doc.fontSize(9).text(`   ${pil.description}`);
      });
      doc.moveDown(0.5);
    }
    if (objectives.length > 0) {
      doc.fontSize(11).text('Public Strategic Objectives', { underline: true });
      objectives.forEach((obj) => {
        doc.fontSize(10).text(`${obj.code}: ${obj.title} — ${obj.achievementPercent}% / Target ${obj.targetPercent}%`);
        doc.fontSize(9).text(`   Responsible Unit: ${obj.assignedUnitName}`);
      });
    }
    doc.end();
  }

  // ---------------- SURVEYS & PRIVACY-PRESERVING SUBMISSIONS ----------------
  async listStudentSurveys(user: AuthenticatedUser) {
    const account = await this.userRepo.findOne({ where: { id: user.userId } });
    const stuProfile = await this.stuProfRepo.findOne({ where: { userId: user.userId } });
    const { allowedOrgIds } = await this.getStudentUnitHierarchy(account?.orgUnitId || null);

    const [surveys, questions, participations, ownResponses] = await Promise.all([
      this.surveyRepo.find({ order: { createdAt: 'DESC' } }),
      this.surveyQRepo.find({ order: { sortOrder: 'ASC' } }),
      this.surveyPartRepo.find({ where: { studentId: user.userId } }),
      this.surveyRespRepo.find({ where: { studentId: user.userId } }),
    ]);

    const partBySurvey = new Map(participations.map((p) => [p.surveyId, p]));
    const respBySurvey = new Map(ownResponses.map((r) => [r.surveyId, r]));

    return surveys
      .filter((s) => {
        const status = (s.status || '').toUpperCase();
        if (status === 'DRAFT') return false;
        return this.isEligibleAudience(
          s.targetAudience,
          s.targetOrgUnitId,
          allowedOrgIds,
          stuProfile?.degreeLevel,
        );
      })
      .map((s) => {
        const part = partBySurvey.get(s.id);
        // Only attach individual response for NON-ANONYMOUS surveys
        const ownResp = s.isAnonymous ? undefined : respBySurvey.get(s.id);
        const sQuestions = questions
          .filter((q) => q.surveyId === s.id)
          .map((q) => ({
            id: q.id,
            prompt: q.prompt,
            type: q.questionType.toLowerCase(),
            options: q.optionsJson || [],
            isRequired: q.isRequired !== false,
            sortOrder: q.sortOrder || 0,
            scaleMin: q.scaleMin ?? 1,
            scaleMax: q.scaleMax ?? 5,
            scaleLabels: q.scaleLabelsJson || [],
          }));
        const today = this.todayIso();
        const isBeforeStart = Boolean(s.startDate && s.startDate > today);
        const isAfterDeadline = Boolean(s.deadline && s.deadline < today);
        const effectiveStatus =
          s.status.toUpperCase() === 'CLOSED' || isAfterDeadline
            ? 'closed'
            : s.status.toUpperCase() === 'SCHEDULED' || isBeforeStart
              ? 'scheduled'
              : 'active';

        return {
          id: s.id,
          title: s.title,
          description: s.description,
          purpose: s.purpose || s.description,
          instructions: s.instructions || 'Please answer all required questions carefully.',
          category: s.category || 'Institutional Feedback',
          estimatedMinutes: s.estimatedMinutes ?? Math.max(2, sQuestions.length * 2),
          reportingPeriod: s.reportingPeriodLabel,
          status: effectiveStatus,
          startDate: s.startDate || null,
          deadline: s.deadline,
          isAnonymous: s.isAnonymous !== false,
          allowMultipleSubmissions: Boolean(s.allowMultipleSubmissions),
          allowResponseEdit: Boolean(s.allowResponseEdit) && !s.isAnonymous,
          allowSaveProgress: Boolean(s.allowSaveProgress) && !s.isAnonymous,
          showResultsSummary: Boolean(s.showResultsSummary),
          targetAudience: s.targetAudience || 'ALL_STUDENTS',
          privacyNotice:
            s.privacyNotice ||
            (s.isAnonymous !== false
              ? 'This survey is strictly anonymous. Your student identity is never stored with your answers and cannot be viewed by university staff.'
              : 'Your student identity is recorded with this response so you can review or edit your feedback where permitted.'),
          questions: sQuestions,
          userParticipated: Boolean(part && part.status === 'SUBMITTED'),
          participationStatus: part?.status?.toLowerCase() || (ownResp ? ownResp.status.toLowerCase() : 'not_started'),
          participatedAt: part?.participatedAt ? new Date(part.participatedAt).toISOString() : null,
          submissionCount: part?.submissionCount || 0,
          myResponse: ownResp
            ? {
                id: ownResp.id,
                answers: ownResp.answersJson,
                status: ownResp.status.toLowerCase(),
                isLocked: Boolean(ownResp.isLocked),
                submittedAt: ownResp.submittedAt,
                updatedAt: ownResp.updatedAt,
              }
            : null,
        };
      });
  }

  private validateSurveyAnswers(
    questions: SurveyQuestionEntity[],
    answers: Record<string, unknown>,
    isDraft: boolean,
  ): Record<string, unknown> {
    const cleaned: Record<string, unknown> = {};
    for (const q of questions) {
      const val = answers[q.id];
      const qType = (q.questionType || 'TEXT').toUpperCase();
      const isEmpty =
        val === undefined ||
        val === null ||
        (typeof val === 'string' && val.trim() === '') ||
        (Array.isArray(val) && val.length === 0);

      if (isEmpty) {
        if (!isDraft && q.isRequired !== false) {
          throw new BadRequestException(`Question "${q.prompt}" is required.`);
        }
        continue;
      }

      if (qType === SurveyQuestionType.RATING || qType === SurveyQuestionType.LIKERT) {
        const min = q.scaleMin ?? 1;
        const max = q.scaleMax ?? 5;
        const num = Number(val);
        if (!Number.isFinite(num) || num < min || num > max) {
          throw new BadRequestException(`Answer for "${q.prompt}" must be between ${min} and ${max}.`);
        }
        cleaned[q.id] = Math.round(num);
      } else if (
        qType === SurveyQuestionType.SINGLE_CHOICE ||
        qType === SurveyQuestionType.MULTIPLE_CHOICE
      ) {
        const str = String(val).trim();
        if (q.optionsJson && q.optionsJson.length > 0 && !q.optionsJson.includes(str)) {
          throw new BadRequestException(`Invalid option selected for "${q.prompt}".`);
        }
        cleaned[q.id] = str;
      } else if (qType === SurveyQuestionType.MULTIPLE_SELECT) {
        if (!Array.isArray(val)) {
          throw new BadRequestException(`Selections for "${q.prompt}" must be an array.`);
        }
        const items = val.map((v) => String(v).trim()).filter(Boolean);
        if (items.length === 0 && !isDraft && q.isRequired !== false) {
          throw new BadRequestException(`Select at least one option for "${q.prompt}".`);
        }
        if (q.optionsJson && q.optionsJson.length > 0) {
          for (const item of items) {
            if (!q.optionsJson.includes(item)) {
              throw new BadRequestException(`Invalid option "${item}" for "${q.prompt}".`);
            }
          }
        }
        cleaned[q.id] = Array.from(new Set(items));
      } else {
        const str = String(val).trim();
        const maxLen = qType === SurveyQuestionType.SHORT_ANSWER ? 500 : 4000;
        if (str.length > maxLen) {
          throw new BadRequestException(`Response for "${q.prompt}" exceeds ${maxLen} characters.`);
        }
        cleaned[q.id] = str;
      }
    }
    return cleaned;
  }

  async submitStudentSurvey(
    surveyId: string,
    dto: SubmitStudentSurveyDto,
    user: AuthenticatedUser,
  ) {
    const survey = await this.surveyRepo.findOne({ where: { id: surveyId } });
    if (!survey) throw new NotFoundException('Survey not found.');

    const account = await this.userRepo.findOne({ where: { id: user.userId } });
    const stuProfile = await this.stuProfRepo.findOne({ where: { userId: user.userId } });
    const { allowedOrgIds } = await this.getStudentUnitHierarchy(account?.orgUnitId || null);
    if (
      !this.isEligibleAudience(
        survey.targetAudience,
        survey.targetOrgUnitId,
        allowedOrgIds,
        stuProfile?.degreeLevel,
      )
    ) {
      throw new ForbiddenException('You are not eligible to participate in this survey.');
    }

    const status = (survey.status || '').toUpperCase();
    if (status !== 'ACTIVE') {
      throw new BadRequestException('This survey is not currently open for submissions.');
    }
    const today = this.todayIso();
    if (survey.startDate && survey.startDate > today) {
      throw new BadRequestException(`This survey opens on ${survey.startDate}.`);
    }
    if (survey.deadline && survey.deadline < today) {
      throw new BadRequestException('The submission deadline for this survey has passed.');
    }

    const isDraft = Boolean(dto.isDraft);
    if (isDraft && survey.isAnonymous) {
      throw new BadRequestException(
        'Server-side draft saving is disabled for anonymous surveys to protect your anonymity.',
      );
    }
    if (isDraft && !survey.allowSaveProgress) {
      throw new BadRequestException('Saving partial progress is not enabled for this survey.');
    }

    const questions = await this.surveyQRepo.find({ where: { surveyId } });
    const cleanedAnswers = this.validateSurveyAnswers(questions, dto.answers || {}, isDraft);

    const result = await this.dataSource.transaction(async (em) => {
      const partRepo = em.getRepository(SurveyParticipationEntity);
      const respRepo = em.getRepository(SurveyResponseEntity);

      const existingPart = await partRepo.findOne({
        where: { surveyId, studentId: user.userId },
      });

      if (survey.isAnonymous) {
        if (existingPart && existingPart.status === 'SUBMITTED' && !survey.allowMultipleSubmissions) {
          throw new BadRequestException('You have already submitted a response for this survey.');
        }

        // CRITICAL PRIVACY CONTROL: studentId MUST be NULL for anonymous surveys
        await respRepo.save(
          respRepo.create({
            id: uuid(),
            surveyId,
            studentId: null,
            answersJson: cleanedAnswers,
            status: 'SUBMITTED',
            isLocked: true,
          }),
        );

        if (existingPart) {
          existingPart.status = 'SUBMITTED';
          existingPart.submissionCount = (existingPart.submissionCount || 0) + 1;
          await partRepo.save(existingPart);
        } else {
          await partRepo.save(
            partRepo.create({
              id: uuid(),
              surveyId,
              studentId: user.userId,
              status: 'SUBMITTED',
              isAnonymousSubmission: true,
              submissionCount: 1,
            }),
          );
        }

        return {
          submitted: true,
          anonymous: true,
          status: 'submitted',
          message: 'Your anonymous survey response has been recorded without storing your identity.',
        };
      }

      // Identified survey path
      const existingResp = await respRepo.findOne({
        where: { surveyId, studentId: user.userId },
        order: { submittedAt: 'DESC' },
      });

      if (existingResp) {
        if (existingResp.status === 'SUBMITTED') {
          if (isDraft) {
            throw new BadRequestException('Submitted responses cannot be reverted to draft.');
          }
          if (!survey.allowResponseEdit && !survey.allowMultipleSubmissions) {
            throw new BadRequestException('You have already submitted a response for this survey.');
          }
          if (survey.allowResponseEdit && !existingResp.isLocked) {
            existingResp.answersJson = cleanedAnswers;
            await respRepo.save(existingResp);
            return {
              submitted: true,
              anonymous: false,
              status: 'submitted',
              responseId: existingResp.id,
              message: 'Your survey response has been updated.',
            };
          }
          if (!survey.allowMultipleSubmissions) {
            throw new BadRequestException('Your response is locked and cannot be edited.');
          }
        } else {
          // Existing DRAFT response
          existingResp.answersJson = cleanedAnswers;
          existingResp.status = isDraft ? 'DRAFT' : 'SUBMITTED';
          existingResp.isLocked = !isDraft && !survey.allowResponseEdit;
          await respRepo.save(existingResp);

          if (!isDraft) {
            if (existingPart) {
              existingPart.status = 'SUBMITTED';
              existingPart.submissionCount = (existingPart.submissionCount || 0) + 1;
              await partRepo.save(existingPart);
            } else {
              await partRepo.save(
                partRepo.create({
                  id: uuid(),
                  surveyId,
                  studentId: user.userId,
                  status: 'SUBMITTED',
                  isAnonymousSubmission: false,
                  submissionCount: 1,
                }),
              );
            }
          }
          return {
            submitted: !isDraft,
            anonymous: false,
            status: isDraft ? 'draft' : 'submitted',
            responseId: existingResp.id,
            message: isDraft ? 'Survey draft saved.' : 'Survey response submitted.',
          };
        }
      }

      const savedResp = await respRepo.save(
        respRepo.create({
          id: uuid(),
          surveyId,
          studentId: user.userId,
          answersJson: cleanedAnswers,
          status: isDraft ? 'DRAFT' : 'SUBMITTED',
          isLocked: !isDraft && !survey.allowResponseEdit,
        }),
      );

      if (existingPart) {
        if (!isDraft) {
          existingPart.status = 'SUBMITTED';
          existingPart.submissionCount = (existingPart.submissionCount || 0) + 1;
        }
        await partRepo.save(existingPart);
      } else {
        await partRepo.save(
          partRepo.create({
            id: uuid(),
            surveyId,
            studentId: user.userId,
            status: isDraft ? 'IN_PROGRESS' : 'SUBMITTED',
            isAnonymousSubmission: false,
            submissionCount: isDraft ? 0 : 1,
          }),
        );
      }

      return {
        submitted: !isDraft,
        anonymous: false,
        status: isDraft ? 'draft' : 'submitted',
        responseId: savedResp.id,
        message: isDraft ? 'Survey draft saved.' : 'Your survey response has been submitted.',
      };
    });

    if (!isDraft) {
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole: CoreActorRole.STUDENT,
          recipientUserId: user.userId,
          category: 'SURVEY',
          title: `Survey Submitted: ${survey.title}`.slice(0, 180),
          message: survey.isAnonymous
            ? `Thank you for completing "${survey.title}". Your response was recorded anonymously.`
            : `Thank you for completing "${survey.title}". Your submission is recorded.`,
          type: 'SUCCESS',
          linkPath: '/student/surveys/history',
          isRead: false,
        }),
      );
      await this.auditTrail.log({
        userId: user.userId,
        actorName: user.fullName,
        action: 'SURVEY_PARTICIPATED',
        resourceType: 'Survey',
        resourceId: survey.id,
        summary: `Student recorded ${survey.isAnonymous ? 'anonymous' : 'identified'} participation in survey "${survey.title}".`,
      });
    }

    return result;
  }

  async getStudentSurveySummary(surveyId: string, user: AuthenticatedUser) {
    const survey = await this.surveyRepo.findOne({ where: { id: surveyId } });
    if (!survey) throw new NotFoundException('Survey not found.');
    const isStaff = !user.roles.includes(CoreActorRole.STUDENT) || user.roles.length > 1;
    if (!isStaff && !survey.showResultsSummary) {
      throw new ForbiddenException('Aggregate summary is not enabled for public student viewing on this survey.');
    }
    const [questions, responses] = await Promise.all([
      this.surveyQRepo.find({ where: { surveyId }, order: { sortOrder: 'ASC' } }),
      this.surveyRespRepo.find({ where: { surveyId, status: 'SUBMITTED' } }),
    ]);

    const questionSummaries = questions.map((q) => {
      const qType = (q.questionType || 'TEXT').toUpperCase();
      const vals = responses
        .map((r) => (r.answersJson || {})[q.id])
        .filter((v) => v !== undefined && v !== null && v !== '');

      if (qType === SurveyQuestionType.RATING || qType === SurveyQuestionType.LIKERT) {
        const min = q.scaleMin ?? 1;
        const max = q.scaleMax ?? 5;
        const dist: Record<string, number> = {};
        for (let i = min; i <= max; i++) dist[String(i)] = 0;
        let total = 0;
        let count = 0;
        for (const v of vals) {
          const n = Number(v);
          if (Number.isFinite(n) && n >= min && n <= max) {
            dist[String(Math.round(n))] = (dist[String(Math.round(n))] || 0) + 1;
            total += n;
            count += 1;
          }
        }
        return {
          id: q.id,
          prompt: q.prompt,
          type: qType.toLowerCase(),
          responseCount: count,
          averageRating: count ? Number((total / count).toFixed(2)) : 0,
          distribution: dist,
        };
      }

      if (
        qType === SurveyQuestionType.SINGLE_CHOICE ||
        qType === SurveyQuestionType.MULTIPLE_CHOICE ||
        qType === SurveyQuestionType.MULTIPLE_SELECT
      ) {
        const counts: Record<string, number> = {};
        for (const opt of q.optionsJson || []) counts[opt] = 0;
        for (const v of vals) {
          const list = Array.isArray(v) ? v : [v];
          for (const item of list) {
            const k = String(item);
            counts[k] = (counts[k] || 0) + 1;
          }
        }
        return {
          id: q.id,
          prompt: q.prompt,
          type: qType.toLowerCase(),
          responseCount: vals.length,
          optionCounts: counts,
        };
      }

      // Prevent accidental re-identification on small cohorts for anonymous text questions
      const suppressText = survey.isAnonymous && responses.length < 3;
      return {
        id: q.id,
        prompt: q.prompt,
        type: qType.toLowerCase(),
        responseCount: vals.length,
        textResponses: suppressText || !isStaff ? [] : vals.map((v) => String(v)).slice(0, 20),
      };
    });

    return {
      surveyId: survey.id,
      title: survey.title,
      status: survey.status.toLowerCase(),
      isAnonymous: survey.isAnonymous,
      totalResponses: responses.length,
      questions: questionSummaries,
      generatedAt: new Date().toISOString(),
    };
  }

  // ---------------- SUGGESTIONS WORKFLOW ----------------
  async getSuggestionsMeta() {
    const [allowAnon, units] = await Promise.all([
      this.isAllowAnonymousSuggestionsEnabled(),
      this.orgRepo.find({ where: { isActive: true }, order: { name: 'ASC' } }),
    ]);
    return {
      allowAnonymousSuggestions: allowAnon,
      categories: SUGGESTION_CATEGORIES.slice(0, 9),
      areas: units.map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type.toLowerCase() })),
    };
  }

  private formatSuggestion(s: SuggestionEntity, unitMap: Map<string, string>, userMap: Map<string, string>, maskIdentity = false) {
    return {
      id: s.id,
      referenceNumber: s.referenceNumber || `SUG-${s.id.slice(0, 8).toUpperCase()}`,
      title: s.title,
      category: s.category,
      description: s.description,
      relevantArea: s.relevantArea || null,
      assignedUnitId: s.assignedUnitId || null,
      assignedUnitName: s.assignedUnitId ? unitMap.get(s.assignedUnitId) || 'Responsible Office' : null,
      isAnonymous: Boolean(s.isAnonymous),
      privacyPreference: s.privacyPreference || (s.isAnonymous ? 'ANONYMOUS' : 'IDENTIFIED'),
      submittedBy: s.isAnonymous || maskIdentity ? 'Anonymous Student' : userMap.get(s.studentId || '') || 'Student',
      submittedAt: s.submittedAt ? new Date(s.submittedAt).toISOString().slice(0, 10) : '',
      status: (s.status || 'SUBMITTED').toLowerCase(),
      officialResponse: s.officialResponse || null,
      decisionOutcome: s.decisionOutcome || null,
      responseExplanation: s.responseExplanation || null,
      respondingOffice: s.respondingOffice || (s.assignedUnitId ? unitMap.get(s.assignedUnitId) : null) || null,
      respondedBy: s.respondedById ? userMap.get(s.respondedById) || 'Authorized Office' : null,
      respondedAt: s.respondedAt ? new Date(s.respondedAt).toISOString().slice(0, 10) : null,
      closedAt: s.closedAt ? new Date(s.closedAt).toISOString().slice(0, 10) : null,
      hasAttachment: Boolean(s.attachmentName),
      attachmentName: s.attachmentName || null,
      history: s.historyJson || [],
    };
  }

  async listMySuggestions(user: AuthenticatedUser) {
    const [rows, units, users] = await Promise.all([
      this.sugRepo.find({ where: { studentId: user.userId }, order: { submittedAt: 'DESC' } }),
      this.orgRepo.find(),
      this.userRepo.find(),
    ]);
    const unitMap = new Map(units.map((u) => [u.id, u.name]));
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));
    return rows.map((s) => this.formatSuggestion(s, unitMap, userMap, false));
  }

  async createStudentSuggestion(
    dto: CreateStudentSuggestionDto,
    user: AuthenticatedUser,
    file?: Express.Multer.File,
  ) {
    const title = (dto.title || '').trim();
    const category = (dto.category || '').trim();
    const description = (dto.description || '').trim();
    if (title.length < 4) throw new BadRequestException('Suggestion title must be at least 4 characters.');
    if (!SUGGESTION_CATEGORIES.includes(category)) {
      throw new BadRequestException('Please select a valid suggestion category.');
    }
    if (description.length < 10) {
      throw new BadRequestException('Detailed description must be at least 10 characters.');
    }

    const isAnonymous = Boolean(dto.isAnonymous);
    if (isAnonymous) {
      const allowed = await this.isAllowAnonymousSuggestionsEnabled();
      if (!allowed) {
        throw new ForbiddenException('Anonymous suggestion submission is disabled by institutional policy.');
      }
    }

    let assignedUnitName: string | null = null;
    if (dto.assignedUnitId) {
      const unit = await this.orgRepo.findOne({ where: { id: dto.assignedUnitId } });
      if (!unit) throw new BadRequestException('Selected university area / unit was not found.');
      assignedUnitName = unit.name;
    }

    if (file) {
      if (!ATTACHMENT_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException('Unsupported attachment type. Allowed: PDF, DOCX, JPG, PNG.');
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new BadRequestException('Attachment must not exceed 5 MB.');
      }
    }

    const refNumber = `SUG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();
    const initialHistory = [
      {
        status: SuggestionStatus.SUBMITTED,
        timestamp: nowIso,
        actor: isAnonymous ? 'Anonymous Student' : user.fullName,
        note: 'Suggestion submitted via HU-SPMS Student Portal.',
      },
    ];

    const saved = await this.sugRepo.save(
      this.sugRepo.create({
        id: uuid(),
        referenceNumber: refNumber,
        title,
        category,
        description,
        relevantArea: dto.relevantArea?.trim() || assignedUnitName || null,
        assignedUnitId: dto.assignedUnitId || null,
        studentId: isAnonymous ? null : user.userId,
        isAnonymous,
        privacyPreference: isAnonymous ? 'ANONYMOUS' : 'IDENTIFIED',
        attachmentName: file?.originalname || null,
        attachmentPath: file?.path || null,
        attachmentMime: file?.mimetype || null,
        attachmentSize: file?.size || null,
        status: SuggestionStatus.SUBMITTED,
        historyJson: initialHistory,
      }),
    );

    await this.auditTrail.log({
      userId: isAnonymous ? null : user.userId,
      actorName: isAnonymous ? 'Anonymous Student' : user.fullName,
      action: 'SUGGESTION_SUBMITTED',
      resourceType: 'Suggestion',
      resourceId: saved.id,
      summary: `Submitted suggestion ${refNumber} (${category}).`,
    });

    if (!isAnonymous) {
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole: CoreActorRole.STUDENT,
          recipientUserId: user.userId,
          category: 'SUGGESTION',
          title: `Suggestion Received (${refNumber})`,
          message: `Your suggestion "${title}" has been submitted for initial review.`,
          type: 'INFO',
          linkPath: '/student/suggestions/status',
          isRead: false,
        }),
      );
    }

    // Notify SPDO of new suggestion
    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole: CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE,
        category: 'SUGGESTION',
        title: `New Student Suggestion (${refNumber})`,
        message: `${category}: "${title}" submitted for review.`,
        type: 'INFO',
        linkPath: '/planning/engagement/suggestions',
        isRead: false,
      }),
    );

    const units = await this.orgRepo.find();
    const unitMap = new Map(units.map((u) => [u.id, u.name]));
    return this.formatSuggestion(saved, unitMap, new Map([[user.userId, user.fullName]]), isAnonymous);
  }

  async downloadSuggestionAttachment(id: string, user: AuthenticatedUser, res: Response) {
    const sug = await this.sugRepo.findOne({ where: { id } });
    if (!sug || !sug.attachmentName) throw new NotFoundException('Suggestion attachment not found.');

    const isStudentOnly = user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1;
    if (isStudentOnly) {
      if (!sug.studentId || sug.studentId !== user.userId) {
        throw new ForbiddenException('You can only download attachments on your own suggestions.');
      }
    } else if (
      user.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD) ||
      user.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
    ) {
      const allowed = new Set([user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean));
      if (!sug.assignedUnitId || !allowed.has(sug.assignedUnitId)) {
        throw new ForbiddenException('You can only access attachments for suggestions assigned to your unit.');
      }
    }

    const safeName = sug.attachmentName.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (sug.attachmentPath && fs.existsSync(sug.attachmentPath)) {
      res.setHeader('Content-Type', sug.attachmentMime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.send(fs.readFileSync(sug.attachmentPath));
      return;
    }
    throw new NotFoundException('Attachment file is no longer available on storage.');
  }

  async listManagedSuggestions(user: AuthenticatedUser) {
    if (user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1) {
      throw new ForbiddenException('Students cannot access institutional suggestion management.');
    }
    const [rows, units, users] = await Promise.all([
      this.sugRepo.find({ order: { submittedAt: 'DESC' } }),
      this.orgRepo.find(),
      this.userRepo.find(),
    ]);
    const unitMap = new Map(units.map((u) => [u.id, u.name]));
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));

    const isGlobal =
      user.roles.includes(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE) ||
      user.roles.includes(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT);
    const allowedUnits = new Set([user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean));

    const visible = isGlobal
      ? rows
      : rows.filter((s) => Boolean(s.assignedUnitId && allowedUnits.has(s.assignedUnitId)));

    return visible.map((s) => this.formatSuggestion(s, unitMap, userMap, s.isAnonymous));
  }

  async advanceSuggestionWorkflow(id: string, dto: SuggestionWorkflowDto, actor: AuthenticatedUser) {
    if (actor.roles.includes(CoreActorRole.STUDENT) && actor.roles.length === 1) {
      throw new ForbiddenException('Students are not permitted to manage institutional suggestion workflows.');
    }
    const sug = await this.sugRepo.findOne({ where: { id } });
    if (!sug) throw new NotFoundException('Suggestion not found.');

    const isGlobal =
      actor.roles.includes(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE) ||
      actor.roles.includes(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT);
    if (!isGlobal) {
      const allowedUnits = new Set([actor.orgUnitId, ...(actor.subordinateOrgUnitIds || [])].filter(Boolean));
      if (!sug.assignedUnitId || !allowedUnits.has(sug.assignedUnitId)) {
        throw new ForbiddenException('You can only review suggestions assigned to your organizational unit.');
      }
    }

    const nextStatus = (dto.status || '').trim().toUpperCase();
    const currentStatus = (sug.status || 'SUBMITTED').toUpperCase();
    if (!Object.values(SuggestionStatus).includes(nextStatus as SuggestionStatus)) {
      throw new BadRequestException('Invalid suggestion status.');
    }
    if (currentStatus !== nextStatus) {
      const allowedNext = SUGGESTION_WORKFLOW_TRANSITIONS[currentStatus] || [];
      if (!allowedNext.includes(nextStatus)) {
        throw new BadRequestException(`Cannot transition suggestion from ${currentStatus} to ${nextStatus}.`);
      }
    }

    if (nextStatus === SuggestionStatus.FORWARDED_TO_RESPONSIBLE_OFFICE && !dto.assignedUnitId && !sug.assignedUnitId) {
      throw new BadRequestException('Select a responsible university office to forward this suggestion.');
    }

    if (dto.assignedUnitId) {
      const unit = await this.orgRepo.findOne({ where: { id: dto.assignedUnitId } });
      if (!unit) throw new BadRequestException('Assigned organizational unit not found.');
      sug.assignedUnitId = unit.id;
      sug.respondingOffice = unit.name;
    }

    const responseText = dto.officialResponse !== undefined ? dto.officialResponse.trim() : sug.officialResponse || '';
    if (
      [
        SuggestionStatus.RESPONDED,
        SuggestionStatus.ACCEPTED_FOR_CONSIDERATION,
        SuggestionStatus.IN_PROGRESS,
        SuggestionStatus.IMPLEMENTED,
        SuggestionStatus.DECLINED,
      ].includes(nextStatus as SuggestionStatus) &&
      responseText.length < 10
    ) {
      throw new BadRequestException('An official response (at least 10 characters) is required for this decision.');
    }

    sug.status = nextStatus;
    if (dto.officialResponse !== undefined && dto.officialResponse.trim()) {
      sug.officialResponse = dto.officialResponse.trim();
      sug.respondedById = actor.userId;
      sug.respondedAt = new Date();
    }
    if (dto.decisionOutcome !== undefined) sug.decisionOutcome = dto.decisionOutcome.trim() || null;
    if (dto.responseExplanation !== undefined) sug.responseExplanation = dto.responseExplanation.trim() || null;
    if (!sug.respondingOffice) {
      const actorUnit = actor.orgUnitId
        ? await this.orgRepo.findOne({ where: { id: actor.orgUnitId } })
        : null;
      sug.respondingOffice = actorUnit?.name || 'Strategic Planning & Development Office';
    }
    if (nextStatus === SuggestionStatus.CLOSED) sug.closedAt = new Date();

    const history = Array.isArray(sug.historyJson) ? [...sug.historyJson] : [];
    history.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      actor: actor.fullName,
      office: sug.respondingOffice,
      note: dto.note?.trim() || dto.officialResponse?.trim() || `Status updated to ${nextStatus.replace(/_/g, ' ')}.`,
    });
    sug.historyJson = history;

    const saved = await this.sugRepo.save(sug);

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'SUGGESTION_WORKFLOW_UPDATED',
      resourceType: 'Suggestion',
      resourceId: saved.id,
      summary: `Suggestion ${saved.referenceNumber || saved.id} moved to ${nextStatus}.`,
    });

    if (saved.studentId) {
      const hasResponse = Boolean(dto.officialResponse?.trim());
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole: CoreActorRole.STUDENT,
          recipientUserId: saved.studentId,
          category: 'SUGGESTION',
          title: hasResponse
            ? `Response to Suggestion ${saved.referenceNumber || ''}`.trim()
            : `Suggestion Status Updated: ${nextStatus.replace(/_/g, ' ')}`.slice(0, 180),
          message: hasResponse
            ? `${saved.respondingOffice || 'University Office'} responded to "${saved.title}".`
            : `Your suggestion "${saved.title}" is now ${nextStatus.toLowerCase().replace(/_/g, ' ')}.`,
          type: hasResponse ? 'SUCCESS' : 'INFO',
          linkPath: hasResponse ? '/student/suggestions/responded' : '/student/suggestions/status',
          isRead: false,
        }),
      );
    }

    const units = await this.orgRepo.find();
    const users = await this.userRepo.find();
    return this.formatSuggestion(
      saved,
      new Map(units.map((u) => [u.id, u.name])),
      new Map(users.map((u) => [u.id, u.fullName])),
      saved.isAnonymous,
    );
  }

  // ---------------- CONSULTATIONS, COMMUNITY ACTIVITIES & EVENTS ----------------
  async listStudentEngagementActivities(user: AuthenticatedUser, activityType?: string) {
    const account = await this.userRepo.findOne({ where: { id: user.userId } });
    const stuProfile = await this.stuProfRepo.findOne({ where: { userId: user.userId } });
    const { allowedOrgIds } = await this.getStudentUnitHierarchy(account?.orgUnitId || null);

    const [activities, registrations, allRegs] = await Promise.all([
      this.engRepo.find({ order: { eventDate: 'ASC' } }),
      this.engRegRepo.find({ where: { studentId: user.userId } }),
      this.engRegRepo.find({ where: { status: EngagementRegistrationStatus.REGISTERED } }),
    ]);

    const regByActivity = new Map(registrations.map((r) => [r.activityId, r]));
    const countByActivity = new Map<string, number>();
    for (const r of allRegs) {
      countByActivity.set(r.activityId, (countByActivity.get(r.activityId) || 0) + 1);
    }

    const typeFilter = activityType ? activityType.toUpperCase() : null;
    return activities
      .filter((a) => {
        if (a.status.toUpperCase() === EngagementActivityStatus.DRAFT) return false;
        if (typeFilter && a.activityType.toUpperCase() !== typeFilter) return false;
        return this.isEligibleAudience(
          a.targetAudience,
          a.targetOrgUnitId,
          allowedOrgIds,
          stuProfile?.degreeLevel,
        );
      })
      .map((a) => {
        const reg = regByActivity.get(a.id);
        const registeredCount = countByActivity.get(a.id) || 0;
        const maxCap = a.maxCapacity ?? null;
        return {
          id: a.id,
          code: a.code,
          activityType: a.activityType.toLowerCase(),
          title: a.title,
          description: a.description,
          purpose: a.purpose || a.description,
          eventDate: a.eventDate,
          startTime: a.startTime,
          endTime: a.endTime || null,
          venue: a.venue || null,
          onlineLink: a.onlineLink || null,
          participationMode: (a.participationMode || 'IN_PERSON').toLowerCase(),
          organizerUnitId: a.organizerUnitId || null,
          organizerName: a.organizerName,
          requirements: a.requirements || null,
          instructions: a.instructions || null,
          registrationRequired: Boolean(a.registrationRequired),
          registrationEnabled: Boolean(a.registrationEnabled),
          maxCapacity: maxCap,
          registeredCount,
          seatsRemaining: maxCap !== null ? Math.max(0, maxCap - registeredCount) : null,
          registrationDeadline: a.registrationDeadline || null,
          status: a.status.toLowerCase(),
          outcomeSummary: a.outcomeSummary || null,
          changeNote: a.changeNote || null,
          userRegistered: reg?.status === EngagementRegistrationStatus.REGISTERED,
          registrationStatus: reg ? reg.status.toLowerCase() : 'not_registered',
          reminderEnabled: reg ? Boolean(reg.reminderEnabled) : false,
          registeredAt: reg?.registeredAt ? new Date(reg.registeredAt).toISOString() : null,
        };
      });
  }

  async registerForActivity(activityId: string, notes: string | undefined, user: AuthenticatedUser) {
    const activity = await this.engRepo.findOne({ where: { id: activityId } });
    if (!activity) throw new NotFoundException('Consultation or event not found.');
    if (activity.status === EngagementActivityStatus.DRAFT) {
      throw new ForbiddenException('This activity has not been published.');
    }
    if ([EngagementActivityStatus.CANCELLED, EngagementActivityStatus.COMPLETED].includes(activity.status as EngagementActivityStatus)) {
      throw new BadRequestException(`Registration is unavailable because this activity is ${activity.status.toLowerCase()}.`);
    }
    if (!activity.registrationEnabled) {
      throw new BadRequestException('Online registration is not enabled for this activity.');
    }
    const today = this.todayIso();
    if (activity.registrationDeadline && activity.registrationDeadline < today) {
      throw new BadRequestException('The registration deadline has passed.');
    }

    const account = await this.userRepo.findOne({ where: { id: user.userId } });
    const stuProfile = await this.stuProfRepo.findOne({ where: { userId: user.userId } });
    const { allowedOrgIds } = await this.getStudentUnitHierarchy(account?.orgUnitId || null);
    if (
      !this.isEligibleAudience(
        activity.targetAudience,
        activity.targetOrgUnitId,
        allowedOrgIds,
        stuProfile?.degreeLevel,
      )
    ) {
      throw new ForbiddenException('You are not eligible to register for this activity.');
    }

    const reg = await this.dataSource.transaction(async (em) => {
      const regRepo = em.getRepository(EngagementRegistrationEntity);
      const existing = await regRepo.findOne({
        where: { activityId, studentId: user.userId },
      });
      if (existing && existing.status === EngagementRegistrationStatus.REGISTERED) {
        throw new BadRequestException('You are already registered for this activity.');
      }

      if (activity.maxCapacity) {
        const currentCount = await regRepo.count({
          where: { activityId, status: EngagementRegistrationStatus.REGISTERED },
        });
        if (currentCount >= activity.maxCapacity) {
          throw new BadRequestException('This activity has reached its maximum participant capacity.');
        }
      }

      if (existing) {
        existing.status = EngagementRegistrationStatus.REGISTERED;
        existing.cancelledAt = null;
        existing.notes = notes?.trim() || existing.notes;
        existing.reminderEnabled = true;
        return regRepo.save(existing);
      }

      return regRepo.save(
        regRepo.create({
          id: uuid(),
          activityId,
          studentId: user.userId,
          status: EngagementRegistrationStatus.REGISTERED,
          notes: notes?.trim() || null,
          reminderEnabled: true,
        }),
      );
    });

    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole: CoreActorRole.STUDENT,
        recipientUserId: user.userId,
        category: 'CONSULTATION',
        title: `Registration Confirmed: ${activity.title}`.slice(0, 180),
        message: `You are registered for "${activity.title}" on ${activity.eventDate} at ${activity.startTime}.`,
        type: 'SUCCESS',
        linkPath:
          activity.activityType === EngagementActivityType.EVENT
            ? '/student/community/events'
            : '/student/community/consultations',
        isRead: false,
      }),
    );

    await this.auditTrail.log({
      userId: user.userId,
      actorName: user.fullName,
      action: 'ENGAGEMENT_REGISTERED',
      resourceType: 'EngagementActivity',
      resourceId: activity.id,
      summary: `Student registered for ${activity.activityType} "${activity.title}".`,
    });

    return {
      registered: true,
      registrationId: reg.id,
      status: 'registered',
      reminderEnabled: reg.reminderEnabled,
    };
  }

  async cancelActivityRegistration(activityId: string, user: AuthenticatedUser) {
    const activity = await this.engRepo.findOne({ where: { id: activityId } });
    if (!activity) throw new NotFoundException('Activity not found.');
    if (activity.status === EngagementActivityStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel registration for a completed activity.');
    }

    const reg = await this.engRegRepo.findOne({
      where: { activityId, studentId: user.userId },
    });
    if (!reg || reg.status !== EngagementRegistrationStatus.REGISTERED) {
      throw new BadRequestException('No active registration found for this activity.');
    }

    reg.status = EngagementRegistrationStatus.CANCELLED;
    reg.cancelledAt = new Date();
    await this.engRegRepo.save(reg);

    await this.notifRepo.save(
      this.notifRepo.create({
        id: uuid(),
        targetRole: CoreActorRole.STUDENT,
        recipientUserId: user.userId,
        category: 'CONSULTATION',
        title: `Registration Cancelled: ${activity.title}`.slice(0, 180),
        message: `Your registration for "${activity.title}" has been cancelled.`,
        type: 'INFO',
        linkPath: '/student/community/consultations',
        isRead: false,
      }),
    );

    await this.auditTrail.log({
      userId: user.userId,
      actorName: user.fullName,
      action: 'ENGAGEMENT_REGISTRATION_CANCELLED',
      resourceType: 'EngagementActivity',
      resourceId: activity.id,
      summary: `Student cancelled registration for "${activity.title}".`,
    });

    return { cancelled: true, status: 'cancelled' };
  }

  async toggleActivityReminder(activityId: string, enabled: boolean, user: AuthenticatedUser) {
    const reg = await this.engRegRepo.findOne({
      where: { activityId, studentId: user.userId, status: EngagementRegistrationStatus.REGISTERED },
    });
    if (!reg) throw new NotFoundException('Active registration not found for this activity.');
    reg.reminderEnabled = Boolean(enabled);
    await this.engRegRepo.save(reg);
    return { reminderEnabled: reg.reminderEnabled };
  }

  // Staff creation & management of Consultations, Community Activities, and Events
  async listManagedEngagementActivities(user: AuthenticatedUser) {
    if (user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1) {
      throw new ForbiddenException('Students cannot access staff engagement management.');
    }
    const [activities, allRegs] = await Promise.all([
      this.engRepo.find({ order: { eventDate: 'DESC' } }),
      this.engRegRepo.find({ where: { status: EngagementRegistrationStatus.REGISTERED } }),
    ]);
    const counts = new Map<string, number>();
    for (const r of allRegs) counts.set(r.activityId, (counts.get(r.activityId) || 0) + 1);
    return activities.map((a) => ({
      ...a,
      activityType: a.activityType.toLowerCase(),
      status: a.status.toLowerCase(),
      participationMode: a.participationMode.toLowerCase(),
      registeredCount: counts.get(a.id) || 0,
    }));
  }

  async createEngagementActivity(dto: CreateEngagementActivityDto, actor: AuthenticatedUser) {
    const type = (dto.activityType || 'CONSULTATION').toUpperCase();
    if (!Object.values(EngagementActivityType).includes(type as EngagementActivityType)) {
      throw new BadRequestException('Activity type must be CONSULTATION, COMMUNITY_ACTIVITY, or EVENT.');
    }
    const status = (dto.status || EngagementActivityStatus.PUBLISHED).toUpperCase();
    if (!Object.values(EngagementActivityStatus).includes(status as EngagementActivityStatus)) {
      throw new BadRequestException('Invalid activity status.');
    }
    const unit = dto.organizerUnitId
      ? await this.orgRepo.findOne({ where: { id: dto.organizerUnitId } })
      : actor.orgUnitId
        ? await this.orgRepo.findOne({ where: { id: actor.orgUnitId } })
        : null;

    const code =
      dto.code?.trim().toUpperCase() ||
      `${type.slice(0, 3)}-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

    const saved = await this.engRepo.save(
      this.engRepo.create({
        id: uuid(),
        code,
        activityType: type,
        title: dto.title.trim(),
        description: dto.description.trim(),
        purpose: dto.purpose?.trim() || null,
        eventDate: dto.eventDate,
        startTime: dto.startTime,
        endTime: dto.endTime?.trim() || null,
        venue: dto.venue?.trim() || null,
        onlineLink: dto.onlineLink?.trim() || null,
        participationMode: (dto.participationMode || 'IN_PERSON').toUpperCase(),
        organizerUnitId: unit?.id || actor.orgUnitId || null,
        organizerName: dto.organizerName?.trim() || unit?.name || 'Strategic Planning & Development Office',
        requirements: dto.requirements?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        registrationRequired: dto.registrationRequired ?? true,
        registrationEnabled: dto.registrationEnabled ?? true,
        maxCapacity: dto.maxCapacity ?? null,
        registrationDeadline: dto.registrationDeadline || null,
        targetAudience: (dto.targetAudience || 'ALL_STUDENTS').toUpperCase(),
        targetOrgUnitId: dto.targetOrgUnitId || null,
        status,
        createdById: actor.userId,
        publishedById: status !== EngagementActivityStatus.DRAFT ? actor.userId : null,
        publishedAt: status !== EngagementActivityStatus.DRAFT ? new Date() : null,
      }),
    );

    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ENGAGEMENT_ACTIVITY_CREATED',
      resourceType: 'EngagementActivity',
      resourceId: saved.id,
      summary: `Created ${type} "${saved.title}" (${status}).`,
    });

    if (status !== EngagementActivityStatus.DRAFT) {
      await this.notifRepo.save(
        this.notifRepo.create({
          id: uuid(),
          targetRole: CoreActorRole.STUDENT,
          category: type,
          title: `New ${type === 'CONSULTATION' ? 'Consultation' : type === 'EVENT' ? 'Event' : 'Activity'}: ${saved.title}`.slice(0, 180),
          message: `${saved.organizerName} scheduled "${saved.title}" for ${saved.eventDate} at ${saved.startTime}.`,
          type: 'INFO',
          linkPath:
            type === 'EVENT'
              ? '/student/community/events'
              : type === 'COMMUNITY_ACTIVITY'
                ? '/student/community/activities'
                : '/student/community/consultations',
          isRead: false,
        }),
      );
    }

    return saved;
  }

  async updateEngagementActivity(id: string, dto: UpdateEngagementActivityDto, actor: AuthenticatedUser) {
    const item = await this.engRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Engagement activity not found.');

    const previousStatus = item.status;
    if (dto.title !== undefined) item.title = dto.title.trim();
    if (dto.description !== undefined) item.description = dto.description.trim();
    if (dto.purpose !== undefined) item.purpose = dto.purpose.trim() || null;
    if (dto.eventDate !== undefined) item.eventDate = dto.eventDate;
    if (dto.startTime !== undefined) item.startTime = dto.startTime;
    if (dto.endTime !== undefined) item.endTime = dto.endTime.trim() || null;
    if (dto.venue !== undefined) item.venue = dto.venue.trim() || null;
    if (dto.onlineLink !== undefined) item.onlineLink = dto.onlineLink.trim() || null;
    if (dto.participationMode !== undefined) item.participationMode = dto.participationMode.toUpperCase();
    if (dto.requirements !== undefined) item.requirements = dto.requirements.trim() || null;
    if (dto.instructions !== undefined) item.instructions = dto.instructions.trim() || null;
    if (dto.registrationRequired !== undefined) item.registrationRequired = dto.registrationRequired;
    if (dto.registrationEnabled !== undefined) item.registrationEnabled = dto.registrationEnabled;
    if (dto.maxCapacity !== undefined) item.maxCapacity = dto.maxCapacity;
    if (dto.registrationDeadline !== undefined) item.registrationDeadline = dto.registrationDeadline || null;
    if (dto.outcomeSummary !== undefined) item.outcomeSummary = dto.outcomeSummary.trim() || null;
    if (dto.changeNote !== undefined) item.changeNote = dto.changeNote.trim() || null;
    if (dto.status !== undefined) {
      const nextStatus = dto.status.toUpperCase();
      if (!Object.values(EngagementActivityStatus).includes(nextStatus as EngagementActivityStatus)) {
        throw new BadRequestException('Invalid engagement status.');
      }
      item.status = nextStatus;
      if (previousStatus === EngagementActivityStatus.DRAFT && nextStatus !== EngagementActivityStatus.DRAFT) {
        item.publishedById = actor.userId;
        item.publishedAt = new Date();
      }
    }

    const saved = await this.engRepo.save(item);
    await this.auditTrail.log({
      userId: actor.userId,
      actorName: actor.fullName,
      action: 'ENGAGEMENT_ACTIVITY_UPDATED',
      resourceType: 'EngagementActivity',
      resourceId: saved.id,
      summary: `Updated ${saved.activityType} "${saved.title}" (${saved.status}).`,
    });

    // Notify registered students if cancelled or rescheduled
    if (
      saved.status === EngagementActivityStatus.CANCELLED ||
      saved.status === EngagementActivityStatus.RESCHEDULED ||
      dto.changeNote
    ) {
      const regs = await this.engRegRepo.find({
        where: { activityId: saved.id, status: EngagementRegistrationStatus.REGISTERED },
      });
      await Promise.all(
        regs.map((r) =>
          this.notifRepo.save(
            this.notifRepo.create({
              id: uuid(),
              targetRole: CoreActorRole.STUDENT,
              recipientUserId: r.studentId,
              category: saved.activityType,
              title: `${saved.status === 'CANCELLED' ? 'Cancelled' : 'Updated'}: ${saved.title}`.slice(0, 180),
              message:
                saved.changeNote ||
                `Please note that "${saved.title}" status is now ${saved.status.toLowerCase()}.`,
              type: saved.status === 'CANCELLED' ? 'WARNING' : 'INFO',
              linkPath: '/student/community/consultations',
              isRead: false,
            }),
          ),
        ),
      );
    }

    return saved;
  }

  // ---------------- ANNOUNCEMENTS & READ TRACKING ----------------
  async listStudentAnnouncements(user: AuthenticatedUser) {
    const [all, reads, users] = await Promise.all([
      this.annRepo.find({ order: { publishedAt: 'DESC' } }),
      this.annReadRepo.find({ where: { userId: user.userId } }),
      this.userRepo.find(),
    ]);
    const visible = filterAnnouncementsForUser(all, user);
    const readSet = new Set(reads.map((r) => r.announcementId));
    const userMap = new Map(users.map((u) => [u.id, u.fullName]));

    return visible
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.publishedAt || b.createdAt || 0).getTime() -
          new Date(a.publishedAt || a.createdAt || 0).getTime();
      })
      .map((a) => ({
        id: a.id,
        title: a.title,
        audience: a.audience.toLowerCase(),
        category: a.category,
        content: a.content,
        attachmentUrl: a.attachmentUrl || null,
        externalLink: a.externalLink || null,
        publishedBy: userMap.get(a.publishedById) || 'Haramaya University Administration',
        publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : '',
        isPinned: Boolean(a.isPinned),
        status: a.status,
        isRead: readSet.has(a.id),
      }));
  }

  async markAnnouncementRead(announcementId: string, user: AuthenticatedUser) {
    const ann = await this.annRepo.findOne({ where: { id: announcementId } });
    if (!ann || !filterAnnouncementsForUser([ann], user).length) {
      throw new NotFoundException('Announcement not found.');
    }
    const existing = await this.annReadRepo.findOne({
      where: { announcementId, userId: user.userId },
    });
    if (!existing) {
      await this.annReadRepo.save(
        this.annReadRepo.create({
          id: uuid(),
          announcementId,
          userId: user.userId,
        }),
      );
    }
    return { read: true };
  }

  // ---------------- DASHBOARD OVERVIEW ----------------
  async getStudentDashboard(user: AuthenticatedUser) {
    const [profile, strategic, surveys, suggestions, engagement, announcements, notifs] =
      await Promise.all([
        this.getStudentProfile(user),
        this.getPublicStrategicData(),
        this.listStudentSurveys(user),
        this.listMySuggestions(user),
        this.listStudentEngagementActivities(user),
        this.listStudentAnnouncements(user),
        this.notifRepo.find({
          where: { targetRole: CoreActorRole.STUDENT },
          order: { createdAt: 'DESC' },
        }),
      ]);

    const visibleNotifs = notifs.filter(
      (n) => !n.recipientUserId || n.recipientUserId === user.userId,
    );

    const publishedPlans = strategic.plans.filter((p) => p.status === 'published');
    const activeSurveys = surveys.filter((s) => s.status === 'active');
    const participatedSurveys = surveys.filter((s) => s.userParticipated);
    const awaitingSurveyFeedback = activeSurveys.filter((s) => !s.userParticipated);
    const pendingSuggestions = suggestions.filter(
      (s) => !['responded', 'accepted_for_consideration', 'implemented', 'declined', 'closed'].includes(s.status),
    );
    const consultations = engagement.filter(
      (e) => e.activityType === 'consultation' && !['completed', 'cancelled'].includes(e.status),
    );
    const unreadAnnouncements = announcements.filter((a) => !a.isRead);

    return {
      kpis: {
        publishedStrategicPlans: publishedPlans.length,
        activeSurveys: activeSurveys.length,
        mySurveyParticipation: participatedSurveys.length,
        mySuggestions: suggestions.length,
        pendingFeedback: awaitingSurveyFeedback.length + pendingSuggestions.length,
        upcomingConsultations: consultations.length,
        newAnnouncements: unreadAnnouncements.length,
      },
      profile,
      currentPlan: publishedPlans[0] || strategic.plans[0] || null,
      pillars: strategic.pillars,
      priorities: strategic.developmentPriorities,
      publicObjectives: strategic.objectives.slice(0, 6),
      publicHighlights: strategic.publicHighlights,
      activeSurveys: activeSurveys.slice(0, 6),
      latestAnnouncements: announcements.slice(0, 5),
      communityEngagement: engagement.slice(0, 6),
      recentSuggestions: suggestions.slice(0, 5),
      upcomingConsultations: consultations.slice(0, 5),
      recentNotifications: visibleNotifs.slice(0, 6),
    };
  }
}

@ApiTags('Student Workspace & Engagement')
@ApiBearerAuth()
@Controller()
export class StudentController {
  constructor(private readonly service: StudentService) {}

  @Get('student/dashboard')
  @Roles(CoreActorRole.STUDENT)
  getDashboard(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getStudentDashboard(user);
  }

  @Get('student/profile')
  @Roles(CoreActorRole.STUDENT)
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getStudentProfile(user);
  }

  @Patch('student/profile')
  @Roles(CoreActorRole.STUDENT)
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() body: Record<string, unknown>) {
    return this.service.updateStudentProfile(user, body);
  }

  @Get('student/strategic-plans')
  @Roles(CoreActorRole.STUDENT)
  getPublicPlans() {
    return this.service.getPublicStrategicData();
  }

  @Get('student/strategic-plans/:id/document')
  @Roles(CoreActorRole.STUDENT)
  downloadPublicPlan(@Param('id') id: string, @Res() res: Response) {
    return this.service.downloadPublicPlanDocument(id, res);
  }

  @Get('student/surveys')
  @Roles(CoreActorRole.STUDENT)
  listSurveys(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listStudentSurveys(user);
  }

  @Post('student/surveys/:id/responses')
  @Roles(CoreActorRole.STUDENT)
  @RequirePermissions({ resource: 'surveys', action: 'submit' })
  submitSurvey(
    @Param('id') id: string,
    @Body() body: SubmitStudentSurveyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.submitStudentSurvey(id, body, user);
  }

  @Get('student/surveys/:id/summary')
  getSurveySummary(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.getStudentSurveySummary(id, user);
  }

  @Get('student/suggestions/meta')
  getSuggestionsMeta() {
    return this.service.getSuggestionsMeta();
  }

  @Get('student/suggestions')
  @Roles(CoreActorRole.STUDENT)
  listMySuggestions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listMySuggestions(user);
  }

  @Post('student/suggestions')
  @Roles(CoreActorRole.STUDENT)
  @RequirePermissions({ resource: 'suggestions', action: 'create' })
  @UseInterceptors(
    FileInterceptor('attachment', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const configuredPath = process.env.FILE_STORAGE_PATH;
          const dest = process.env.VERCEL
            ? path.join(os.tmpdir(), 'hu-spms-suggestions')
            : path.resolve(configuredPath || './uploads', 'suggestions');
          if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
          cb(null, dest);
        },
        filename: (_req, file, cb) => {
          const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
          cb(null, `${uuid()}${safeExt}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        cb(null, ATTACHMENT_MIME_TYPES.includes(file.mimetype));
      },
    }),
  )
  createSuggestion(
    @Body() dto: CreateStudentSuggestionDto,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.service.createStudentSuggestion(dto, user, file);
  }

  @Get('student/suggestions/:id/attachment')
  downloadSuggestionAttachment(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    return this.service.downloadSuggestionAttachment(id, user, res);
  }

  @Get('engagement/suggestions/manage')
  @RequirePermissions({ resource: 'suggestions', action: 'review' })
  listManagedSuggestions(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listManagedSuggestions(user);
  }

  @Patch('engagement/suggestions/:id/workflow')
  @RequirePermissions({ resource: 'suggestions', action: 'review' })
  advanceSuggestionWorkflow(
    @Param('id') id: string,
    @Body() dto: SuggestionWorkflowDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.advanceSuggestionWorkflow(id, dto, user);
  }

  @Get('student/engagement')
  @Roles(CoreActorRole.STUDENT)
  listStudentEngagement(
    @CurrentUser() user: AuthenticatedUser,
    @Query('type') type?: string,
  ) {
    return this.service.listStudentEngagementActivities(user, type);
  }

  @Post('student/engagement/:id/register')
  @Roles(CoreActorRole.STUDENT)
  @RequirePermissions({ resource: 'consultations', action: 'register' })
  registerActivity(
    @Param('id') id: string,
    @Body() body: { notes?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.registerForActivity(id, body?.notes, user);
  }

  @Post('student/engagement/:id/cancel')
  @Roles(CoreActorRole.STUDENT)
  cancelActivity(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.cancelActivityRegistration(id, user);
  }

  @Patch('student/engagement/:id/reminder')
  @Roles(CoreActorRole.STUDENT)
  toggleReminder(
    @Param('id') id: string,
    @Body() body: { enabled: boolean },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.toggleActivityReminder(id, body?.enabled, user);
  }

  @Get('engagement/activities/manage')
  @RequirePermissions({ resource: 'consultations', action: 'view' })
  listManagedEngagement(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listManagedEngagementActivities(user);
  }

  @Post('engagement/activities')
  @RequirePermissions({ resource: 'consultations', action: 'create' })
  createEngagementActivity(
    @Body() dto: CreateEngagementActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.createEngagementActivity(dto, user);
  }

  @Patch('engagement/activities/:id')
  @RequirePermissions({ resource: 'consultations', action: 'update' })
  updateEngagementActivity(
    @Param('id') id: string,
    @Body() dto: UpdateEngagementActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.updateEngagementActivity(id, dto, user);
  }

  @Get('student/announcements')
  @Roles(CoreActorRole.STUDENT)
  listStudentAnnouncements(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listStudentAnnouncements(user);
  }

  @Post('student/announcements/:id/read')
  @Roles(CoreActorRole.STUDENT)
  markAnnouncementRead(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.markAnnouncementRead(id, user);
  }
}
