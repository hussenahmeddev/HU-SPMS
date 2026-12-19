import { Controller, Get, Injectable } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import {
  AccountStatus,
  CoreActorRole,
  FindingStatus,
  ReportStatus,
  StrategicPlanStatus,
  VerificationStatus,
} from '../../common/enums/domain.enums';
import {
  LoginHistoryEntity,
  RoleEntity,
  UserEntity,
  UserRoleEntity,
} from '../../database/entities/identity.entities';
import { OrgUnitEntity, ReportingPeriodEntity } from '../../database/entities/organization.entities';
import {
  ActionPlanActivityEntity,
  ActionPlanEntity,
  StrategicObjectiveEntity,
  StrategicPillarEntity,
  StrategicPlanEntity,
} from '../../database/entities/planning.entities';
import {
  KpiEntity,
  KpiMeasurementEntity,
  PerformanceReportEntity,
} from '../../database/entities/kpi-reporting.entities';
import {
  AnnouncementEntity,
  AuditFindingEntity,
  AuditLogEntity,
  CorrectiveActionEntity,
  DecisionRecordEntity,
  DocumentEntity,
  DonorEntity,
  DonorProjectEntity,
  IntegrationSourceEntity,
  IntegrationSyncLogEntity,
  NotificationEntity,
  ProjectExpenditureEntity,
  SuggestionEntity,
  SurveyEntity,
  SurveyQuestionEntity,
  SurveyResponseEntity,
} from '../../database/entities/donor-audit-engagement.entities';

@Injectable()
export class DashboardsService {
  constructor(
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RoleEntity) private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(UserRoleEntity) private readonly userRoleRepo: Repository<UserRoleEntity>,
    @InjectRepository(LoginHistoryEntity) private readonly loginRepo: Repository<LoginHistoryEntity>,
    @InjectRepository(OrgUnitEntity) private readonly orgRepo: Repository<OrgUnitEntity>,
    @InjectRepository(ReportingPeriodEntity) private readonly rpRepo: Repository<ReportingPeriodEntity>,
    @InjectRepository(StrategicPlanEntity) private readonly planRepo: Repository<StrategicPlanEntity>,
    @InjectRepository(StrategicPillarEntity) private readonly pillarRepo: Repository<StrategicPillarEntity>,
    @InjectRepository(StrategicObjectiveEntity) private readonly objRepo: Repository<StrategicObjectiveEntity>,
    @InjectRepository(ActionPlanEntity) private readonly apRepo: Repository<ActionPlanEntity>,
    @InjectRepository(ActionPlanActivityEntity) private readonly actRepo: Repository<ActionPlanActivityEntity>,
    @InjectRepository(KpiEntity) private readonly kpiRepo: Repository<KpiEntity>,
    @InjectRepository(KpiMeasurementEntity) private readonly measRepo: Repository<KpiMeasurementEntity>,
    @InjectRepository(PerformanceReportEntity) private readonly reportRepo: Repository<PerformanceReportEntity>,
    @InjectRepository(DonorEntity) private readonly donorRepo: Repository<DonorEntity>,
    @InjectRepository(DonorProjectEntity) private readonly projRepo: Repository<DonorProjectEntity>,
    @InjectRepository(ProjectExpenditureEntity) private readonly expRepo: Repository<ProjectExpenditureEntity>,
    @InjectRepository(DocumentEntity) private readonly docRepo: Repository<DocumentEntity>,
    @InjectRepository(AuditFindingEntity) private readonly findingRepo: Repository<AuditFindingEntity>,
    @InjectRepository(CorrectiveActionEntity) private readonly caRepo: Repository<CorrectiveActionEntity>,
    @InjectRepository(AuditLogEntity) private readonly logRepo: Repository<AuditLogEntity>,
    @InjectRepository(IntegrationSourceEntity) private readonly intRepo: Repository<IntegrationSourceEntity>,
    @InjectRepository(IntegrationSyncLogEntity) private readonly intLogRepo: Repository<IntegrationSyncLogEntity>,
    @InjectRepository(DecisionRecordEntity) private readonly decRepo: Repository<DecisionRecordEntity>,
    @InjectRepository(SurveyEntity) private readonly surveyRepo: Repository<SurveyEntity>,
    @InjectRepository(SurveyQuestionEntity) private readonly surveyQRepo: Repository<SurveyQuestionEntity>,
    @InjectRepository(SurveyResponseEntity) private readonly surveyRespRepo: Repository<SurveyResponseEntity>,
    @InjectRepository(SuggestionEntity) private readonly sugRepo: Repository<SuggestionEntity>,
    @InjectRepository(AnnouncementEntity) private readonly annRepo: Repository<AnnouncementEntity>,
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>
  ) {}

  async getAdminDashboard() {
    const [
      users,
      roles,
      userRoles,
      units,
      activeStrategicPlans,
      activeCycles,
      recentLogs,
      failedLoginsCount,
      failedSyncsCount,
    ] = await Promise.all([
      this.userRepo.find({ order: { createdAt: 'ASC' } }),
      this.roleRepo.find(),
      this.userRoleRepo.find({ relations: ['role'] }),
      this.orgRepo.find(),
      this.planRepo.count({ where: [{ status: StrategicPlanStatus.APPROVED }, { status: StrategicPlanStatus.PUBLISHED }] }),
      this.rpRepo.count(),
      this.logRepo.find({ order: { createdAt: 'DESC' }, take: 50 }),
      this.loginRepo.count({ where: { success: false } }),
      this.intRepo.count({ where: { status: 'ERROR' } }),
    ]);

    const activeUsers = users.filter((u) => u.status === AccountStatus.ACTIVE).length;
    const pendingApprovals = users.filter((u) => u.status === AccountStatus.PENDING).length;
    const suspendedUsers = users.filter((u) => u.status === AccountStatus.SUSPENDED).length;
    const inactiveUsers = users.filter(
      (u) => u.status === AccountStatus.INACTIVE || u.status === AccountStatus.SUSPENDED
    ).length;

    const roleDistribution = roles.map((r) => ({
      role: r.name,
      count: userRoles.filter((ur) => ur.roleId === r.id).length,
    }));

    const orgTypes = Array.from(new Set(units.map((u) => u.type)));
    const orgDistribution = orgTypes.map((type) => ({
      type,
      count: units.filter((u) => u.type === type).length,
    }));

    const monthBucket = new Map<string, number>();
    for (const u of users) {
      const d = new Date(u.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthBucket.set(key, (monthBucket.get(key) || 0) + 1);
    }
    const monthlyRegistrations = Array.from(monthBucket.entries()).map(([month, count]) => ({
      month,
      count,
    }));

    const activityBucket = new Map<string, number>();
    for (const log of recentLogs) {
      const d = new Date(log.createdAt);
      const key = d.toISOString().slice(0, 10);
      activityBucket.set(key, (activityBucket.get(key) || 0) + 1);
    }
    const activityTrends = Array.from(activityBucket.entries())
      .map(([date, count]) => ({ date, count }))
      .reverse();

    return {
      totalUsers: users.length,
      activeUsers,
      inactiveUsers,
      pendingApprovals,
      suspendedUsers,
      orgUnits: units.length,
      activeStrategicPlans,
      activeCycles,
      assignedRoles: userRoles.length,
      securityAlerts: failedLoginsCount + failedSyncsCount,
      systemHealth: failedSyncsCount > 0 ? 'Attention Required' : 'Healthy',
      roleDistribution,
      orgDistribution,
      monthlyRegistrations,
      activityTrends,
      recentLogs: recentLogs.slice(0, 15),
    };
  }

  async getExecutiveDashboard() {
    const [kpis, objectives, reports, projects, decisions] = await Promise.all([
      this.kpiRepo.find(),
      this.objRepo.find(),
      this.reportRepo.find({ where: { status: ReportStatus.APPROVED } }),
      this.projRepo.find(),
      this.decRepo.find({ order: { createdAt: 'DESC' } }),
    ]);

    const avgKpi = kpis.length
      ? Number((kpis.reduce((a, k) => a + Number(k.achievementPercent), 0) / kpis.length).toFixed(2))
      : 0;
    const totalApprovedBudget = projects.reduce((a, p) => a + Number(p.approvedBudgetEtb), 0);
    const totalExpenditure = projects.reduce((a, p) => a + Number(p.expenditureEtb), 0);

    return {
      institutionalPerformancePercent: avgKpi,
      totalObjectives: objectives.length,
      approvedReportsCount: reports.length,
      donorProjectsCount: projects.length,
      totalApprovedBudget,
      totalExpenditure,
      pendingDecisionsCount: decisions.filter((d) => d.status === 'PENDING_REVIEW').length,
      decisions,
    };
  }

  async getSpdoDashboard() {
    const [plans, pillars, objectives, kpis, reports, cycles] = await Promise.all([
      this.planRepo.count(),
      this.pillarRepo.count(),
      this.objRepo.count(),
      this.kpiRepo.find(),
      this.reportRepo.find(),
      this.rpRepo.find(),
    ]);
    const avgKpi = kpis.length
      ? Number((kpis.reduce((a, k) => a + Number(k.achievementPercent), 0) / kpis.length).toFixed(2))
      : 0;
    return {
      totalPlans: plans,
      totalPillars: pillars,
      totalObjectives: objectives,
      totalKpis: kpis.length,
      averageKpiAchievement: avgKpi,
      submittedReports: reports.filter((r) => r.status === ReportStatus.SUBMITTED).length,
      returnedReports: reports.filter((r) => r.status === ReportStatus.RETURNED).length,
      approvedReports: reports.filter((r) => r.status === ReportStatus.APPROVED).length,
      reportingCycles: cycles,
    };
  }

  async getDeanDashboard(user: AuthenticatedUser) {
    const unitIds = [user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean) as string[];
    const [departments, reports, kpis] = await Promise.all([
      unitIds.length ? this.orgRepo.find({ where: { id: In(unitIds) } }) : Promise.resolve([]),
      unitIds.length ? this.reportRepo.find({ where: { orgUnitId: In(unitIds) } }) : Promise.resolve([]),
      unitIds.length ? this.kpiRepo.find({ where: { orgUnitId: In(unitIds) } }) : Promise.resolve([]),
    ]);
    return {
      departmentsCount: departments.length,
      assignedKpisCount: kpis.length,
      pendingReviews: reports.filter((r) => r.status === ReportStatus.SUBMITTED).length,
      returnedReports: reports.filter((r) => r.status === ReportStatus.RETURNED).length,
      approvedReports: reports.filter((r) => r.status === ReportStatus.APPROVED).length,
    };
  }

  async getDepartmentDashboard(user: AuthenticatedUser) {
    const orgId = user.orgUnitId || '';
    const [kpis, activities, reports] = await Promise.all([
      orgId ? this.kpiRepo.find({ where: { orgUnitId: orgId } }) : Promise.resolve([]),
      orgId ? this.actRepo.find({ where: { orgUnitId: orgId } }) : Promise.resolve([]),
      orgId ? this.reportRepo.find({ where: { orgUnitId: orgId } }) : Promise.resolve([]),
    ]);
    return {
      assignedKpis: kpis.length,
      totalActivities: activities.length,
      completedActivities: activities.filter((a) => a.status === 'COMPLETED').length,
      overdueActivities: activities.filter((a) => a.status === 'OVERDUE').length,
      draftReports: reports.filter((r) => r.status === ReportStatus.DRAFT).length,
      returnedReports: reports.filter((r) => r.status === ReportStatus.RETURNED).length,
    };
  }

  async getDonorDashboard() {
    const [donors, projects] = await Promise.all([this.donorRepo.count(), this.projRepo.find()]);
    const approvedBudget = projects.reduce((a, p) => a + Number(p.approvedBudgetEtb), 0);
    const expenditure = projects.reduce((a, p) => a + Number(p.expenditureEtb), 0);
    const avgPhysical = projects.length
      ? Number((projects.reduce((a, p) => a + Number(p.physicalActualPercent), 0) / projects.length).toFixed(1))
      : 0;
    return {
      totalDonors: donors,
      totalProjects: projects.length,
      approvedBudget,
      expenditure,
      averagePhysicalAccomplishment: avgPhysical,
      projects,
    };
  }

  async getAuditorDashboard() {
    const [findings, correctiveActions, pendingDocs, verifiedDocs, submittedReports] = await Promise.all([
      this.findingRepo.find(),
      this.caRepo.find(),
      this.docRepo.count({ where: { verificationStatus: VerificationStatus.PENDING } }),
      this.docRepo.count({ where: { verificationStatus: VerificationStatus.VERIFIED } }),
      this.reportRepo.count({ where: { status: ReportStatus.SUBMITTED } }),
    ]);
    return {
      reportsPendingInspection: submittedReports,
      totalFindings: findings.length,
      openFindings: findings.filter((f) => f.status !== FindingStatus.RESOLVED).length,
      pendingEvidenceVerification: pendingDocs,
      verifiedEvidenceCount: verifiedDocs,
      correctiveActionsCount: correctiveActions.length,
    };
  }

  async getStudentDashboard(user: AuthenticatedUser) {
    const [publishedPlans, activeSurveys, mySuggestions, announcements] = await Promise.all([
      this.planRepo.find({ where: { status: StrategicPlanStatus.PUBLISHED } }),
      this.surveyRepo.find({ where: { status: 'ACTIVE' } }),
      this.sugRepo.find({ where: { studentId: user.userId } }),
      this.annRepo.find({ order: { publishedAt: 'DESC' }, take: 5 }),
    ]);
    return {
      publishedPlans,
      activeSurveysCount: activeSurveys.length,
      mySuggestionsCount: mySuggestions.length,
      announcements,
    };
  }

  async getBootstrapSnapshot(user: AuthenticatedUser) {
    const isStudent = user.roles.includes(CoreActorRole.STUDENT);
    const [
      orgUnits,
      reportingCycles,
      strategicPlans,
      pillars,
      objectives,
      actionPlans,
      activities,
      kpis,
      kpiMeasurements,
      reports,
      documents,
      donors,
      donorProjects,
      donorExpenditures,
      auditFindings,
      correctiveActions,
      decisions,
      integrations,
      integrationLogs,
      surveys,
      surveyQuestions,
      mySurveyResponses,
      suggestions,
      announcements,
      notifications,
      users,
    ] = await Promise.all([
      this.orgRepo.find({ order: { type: 'ASC', name: 'ASC' } }),
      this.rpRepo.find({ order: { startDate: 'DESC' } }),
      isStudent
        ? this.planRepo.find({ where: { status: StrategicPlanStatus.PUBLISHED }, order: { startYear: 'DESC' } })
        : this.planRepo.find({ order: { createdAt: 'DESC' } }),
      this.pillarRepo.find(),
      this.objRepo.find(),
      isStudent ? Promise.resolve([]) : this.apRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.actRepo.find(),
      this.kpiRepo.find({ order: { code: 'ASC' } }),
      isStudent ? Promise.resolve([]) : this.measRepo.find({ order: { recordedAt: 'DESC' }, take: 200 }),
      isStudent ? Promise.resolve([]) : this.reportRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.docRepo.find({ order: { uploadedAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.donorRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.projRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.expRepo.find({ order: { recordedAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.findingRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.caRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.decRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.intRepo.find(),
      isStudent ? Promise.resolve([]) : this.intLogRepo.find({ order: { createdAt: 'DESC' }, take: 100 }),
      this.surveyRepo.find({ order: { createdAt: 'DESC' } }),
      this.surveyQRepo.find(),
      this.surveyRespRepo.find({ where: { studentId: user.userId } }),
      this.sugRepo.find({ order: { submittedAt: 'DESC' } }),
      this.annRepo.find({ order: { publishedAt: 'DESC' } }),
      this.notifRepo.find({ where: user.roles.map((r) => ({ targetRole: r })), order: { createdAt: 'DESC' } }),
      this.userRepo.find(),
    ]);

    return {
      orgUnits,
      reportingCycles,
      strategicPlans,
      pillars,
      objectives,
      actionPlans,
      activities,
      kpis,
      kpiMeasurements,
      reports,
      evidence: documents,
      donors,
      donorProjects,
      donorExpenditures,
      auditFindings,
      correctiveActions,
      decisions,
      integrations,
      integrationLogs,
      surveys,
      surveyQuestions,
      mySurveyResponseIds: mySurveyResponses.map((r) => r.surveyId),
      suggestions,
      announcements,
      notifications,
      userNamesById: Object.fromEntries(users.map((u) => [u.id, u.fullName])),
    };
  }
}

@ApiTags('Role-Specific Dashboards')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardsController {
  constructor(private readonly service: DashboardsService) {}

  @Get('bootstrap')
  bootstrap(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getBootstrapSnapshot(user);
  }

  @Get('admin')
  @Roles(CoreActorRole.SYSTEM_ADMINISTRATOR)
  admin() {
    return this.service.getAdminDashboard();
  }

  @Get('executive')
  @Roles(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT)
  executive() {
    return this.service.getExecutiveDashboard();
  }

  @Get('strategic-planning')
  @Roles(CoreActorRole.STRATEGIC_PLANNING_DEVELOPMENT_OFFICE)
  spdo() {
    return this.service.getSpdoDashboard();
  }

  @Get('dean')
  @Roles(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD)
  dean(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getDeanDashboard(user);
  }

  @Get('department')
  @Roles(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON)
  department(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getDepartmentDashboard(user);
  }

  @Get('donor')
  @Roles(CoreActorRole.DONOR_PROJECT_COORDINATOR)
  donor() {
    return this.service.getDonorDashboard();
  }

  @Get('auditor')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  auditor() {
    return this.service.getAuditorDashboard();
  }

  @Get('student')
  @Roles(CoreActorRole.STUDENT)
  student(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getStudentDashboard(user);
  }
}
