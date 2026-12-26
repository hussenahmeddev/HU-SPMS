import { Controller, Get, Injectable, Optional } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { filterAnnouncementsForUser } from '../../common/utilities/announcement-access';
import {
  AccountStatus,
  CoreActorRole,
  FindingStatus,
  OrgUnitType,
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
import {
  AcademicYearEntity,
  OrgUnitEntity,
  ReportingPeriodEntity,
  StrategicPeriodEntity,
} from '../../database/entities/organization.entities';
import {
  ActionPlanActivityEntity,
  ActionPlanEntity,
  StrategicObjectiveEntity,
  StrategicPillarEntity,
  StrategicPlanEntity,
  StrategicPlanVersionEntity,
} from '../../database/entities/planning.entities';
import {
  KpiEntity,
  KpiMeasurementEntity,
  PerformanceReportEntity,
  ReportReviewEntity,
} from '../../database/entities/kpi-reporting.entities';
import {
  AnnouncementEntity,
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
  DonorEntity,
  DonorProjectEntity,
  EvidenceVerificationEntity,
  IntegrationSourceEntity,
  IntegrationSyncLogEntity,
  NotificationEntity,
  PerformanceEvaluationEntity,
  ProjectActivityEntity,
  ProjectBudgetAllocationEntity,
  ProjectBudgetRevisionEntity,
  ProjectDeliverableEntity,
  ProjectExpenditureEntity,
  ProjectIndicatorEntity,
  ProjectMilestoneEntity,
  ProjectPhysicalAccomplishmentEntity,
  ProjectWorkPackageEntity,
  ReportInspectionEntity,
  SuggestionEntity,
  SurveyEntity,
  SurveyQuestionEntity,
  SurveyResponseEntity,
} from '../../database/entities/donor-audit-engagement.entities';
import { SurveyParticipationEntity } from '../../database/entities/student-engagement.entities';
import { AuditService } from '../audit/audit.module';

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
    @InjectRepository(NotificationEntity) private readonly notifRepo: Repository<NotificationEntity>,
    @Optional() @InjectRepository(ProjectWorkPackageEntity) private readonly wpRepo?: Repository<ProjectWorkPackageEntity>,
    @Optional() @InjectRepository(ProjectActivityEntity) private readonly pActRepo?: Repository<ProjectActivityEntity>,
    @Optional() @InjectRepository(ProjectMilestoneEntity) private readonly milestoneRepo?: Repository<ProjectMilestoneEntity>,
    @Optional() @InjectRepository(ProjectDeliverableEntity) private readonly deliverableRepo?: Repository<ProjectDeliverableEntity>,
    @Optional() @InjectRepository(ProjectBudgetAllocationEntity) private readonly allocRepo?: Repository<ProjectBudgetAllocationEntity>,
    @Optional() @InjectRepository(ProjectBudgetRevisionEntity) private readonly revRepo?: Repository<ProjectBudgetRevisionEntity>,
    @Optional() @InjectRepository(ProjectIndicatorEntity) private readonly indRepo?: Repository<ProjectIndicatorEntity>,
    @Optional() @InjectRepository(ProjectPhysicalAccomplishmentEntity) private readonly physRepo?: Repository<ProjectPhysicalAccomplishmentEntity>,
    @Optional() @InjectRepository(AcademicYearEntity) private readonly ayRepo?: Repository<AcademicYearEntity>,
    @Optional() @InjectRepository(StrategicPeriodEntity) private readonly spRepo?: Repository<StrategicPeriodEntity>,
    @Optional() @InjectRepository(AuditScheduleEntity) private readonly auditScheduleRepo?: Repository<AuditScheduleEntity>,
    @Optional() @InjectRepository(AuditAssignmentEntity) private readonly auditAssignmentRepo?: Repository<AuditAssignmentEntity>,
    @Optional() @InjectRepository(AuditScopeEntity) private readonly auditScopeRepo?: Repository<AuditScopeEntity>,
    @Optional() @InjectRepository(PerformanceEvaluationEntity) private readonly perfEvalRepo?: Repository<PerformanceEvaluationEntity>,
    @Optional() @InjectRepository(ReportInspectionEntity) private readonly reportInspRepo?: Repository<ReportInspectionEntity>,
    @Optional() @InjectRepository(EvidenceVerificationEntity) private readonly evVerifRepo?: Repository<EvidenceVerificationEntity>,
    @Optional() @InjectRepository(AuditReportEntity) private readonly auditReportRepo?: Repository<AuditReportEntity>,
    @Optional() @InjectRepository(AuditReportVersionEntity) private readonly auditReportVerRepo?: Repository<AuditReportVersionEntity>,
    @Optional() @InjectRepository(ReportReviewEntity) private readonly reportReviewRepo?: Repository<ReportReviewEntity>,
    @Optional() @InjectRepository(StrategicPlanVersionEntity) private readonly planVerRepo?: Repository<StrategicPlanVersionEntity>,
    @Optional() @InjectRepository(SurveyParticipationEntity) private readonly surveyPartRepo?: Repository<SurveyParticipationEntity>,
    @Optional() private readonly auditService?: AuditService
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

  async getExecutiveAnalytics() {
    const [
      kpis,
      objectives,
      pillars,
      plans,
      actionPlans,
      reports,
      projects,
      donors,
      decisions,
      orgUnits,
      measurements,
    ] = await Promise.all([
      this.kpiRepo.find(),
      this.objRepo.find(),
      this.pillarRepo.find(),
      this.planRepo.find(),
      this.apRepo.find(),
      this.reportRepo.find(),
      this.projRepo.find(),
      this.donorRepo.find(),
      this.decRepo.find({ order: { createdAt: 'DESC' } }),
      this.orgRepo.find(),
      this.measRepo.find({ order: { recordedAt: 'DESC' }, take: 500 }),
    ]);

    const num = (value: unknown): number => Number(value || 0);
    const avg = (values: number[]): number =>
      values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)) : 0;
    const round1 = (value: number): number => Number(value.toFixed(1));
    const groupBy = <T,>(items: T[], key: (item: T) => string): Map<string, T[]> => {
      const map = new Map<string, T[]>();
      for (const item of items) {
        const k = key(item);
        map.set(k, [...(map.get(k) || []), item]);
      }
      return map;
    };

    const kpisByObjective = groupBy(kpis, (k) => String(k.objectiveId));
    const reportsByUnit = groupBy(reports, (r) => String(r.orgUnitId));
    const plansByObjective = groupBy(actionPlans, (p) => String(p.objectiveId));
    const plansByUnit = groupBy(actionPlans, (p) => String(p.orgUnitId));

    const childrenByParent = new Map<string, string[]>();
    for (const unit of orgUnits) {
      if (unit.parentId) childrenByParent.set(unit.parentId, [...(childrenByParent.get(unit.parentId) || []), unit.id]);
    }
    const unitAndDescendants = (rootId: string): Set<string> => {
      const ids = new Set<string>([rootId]);
      const queue = [rootId];
      while (queue.length) {
        const current = queue.pop() as string;
        for (const child of childrenByParent.get(current) || []) {
          if (!ids.has(child)) {
            ids.add(child);
            queue.push(child);
          }
        }
      }
      return ids;
    };

    const objectiveAchievement = (objectiveId: string): number => {
      const related = kpisByObjective.get(objectiveId) || [];
      return related.length ? avg(related.map((k) => num(k.achievementPercent))) : 0;
    };

    const enrichedObjectives = objectives.map((objective) => {
      const relatedKpis = kpisByObjective.get(String(objective.id)) || [];
      const relatedPlans = plansByObjective.get(String(objective.id)) || [];
      const achievement = objectiveAchievement(String(objective.id));
      let status = '';
      if (relatedKpis.length === 0) status = 'delayed';
      else if (achievement >= 100) status = 'completed';
      else if (achievement >= 85) status = 'on_track';
      else if (achievement >= 70) status = 'at_risk';
      else status = 'delayed';
      return {
        ...objective,
        achievementPercent: achievement,
        kpiCount: relatedKpis.length,
        actionPlanCount: relatedPlans.length,
        status,
      };
    });

    const objectivesByPillar = groupBy(enrichedObjectives, (o) => String(o.pillarId));
    const enrichedPillars = pillars.map((pillar) => {
      const related = objectivesByPillar.get(String(pillar.id)) || [];
      const achievement = related.length ? avg(related.map((o) => num(o.achievementPercent))) : 0;
      return {
        ...pillar,
        achievementPercent: achievement,
        objectiveCount: related.length,
        kpiCount: related.reduce((sum, o) => sum + num(o.kpiCount), 0),
        status: achievement >= 85 ? 'on_track' : achievement >= 70 ? 'at_risk' : 'delayed',
      };
    });

    const orgUnitName = (unitId: string): string =>
      orgUnits.find((u) => u.id === unitId)?.name || 'Haramaya University';

    const orgPerformance = (unitId: string): number => {
      const relatedUnitIds = unitAndDescendants(unitId);
      const unitKpis = kpis.filter((k) => relatedUnitIds.has(k.orgUnitId));
      if (unitKpis.length) return avg(unitKpis.map((k) => num(k.achievementPercent)));
      const unitReports = (reportsByUnit.get(unitId) || []).filter((r) => r.status === ReportStatus.APPROVED);
      if (unitReports.length) return avg(unitReports.map((r) => num(r.achievementPercent)));
      return 0;
    };

    const orgDetails = (unitId: string) => {
      const relatedUnitIds = unitAndDescendants(unitId);
      const unitKpis = kpis.filter((k) => relatedUnitIds.has(k.orgUnitId));
      const unitReports = reports.filter((r) => relatedUnitIds.has(r.orgUnitId));
      const unitPlans = actionPlans.filter((p) => relatedUnitIds.has(p.orgUnitId));
      const approvedReports = unitReports.filter((r) => r.status === ReportStatus.APPROVED);
      return {
        performanceScore: round1(orgPerformance(unitId)),
        kpiCount: unitKpis.length,
        reportCount: unitReports.length,
        approvedReportCount: approvedReports.length,
        actionPlanCount: unitPlans.length,
        actionPlanProgress: unitPlans.length ? avg(unitPlans.map((p) => num(p.progressPercent))) : 0,
      };
    };

    const colleges = orgUnits
      .filter((u) => u.type === OrgUnitType.COLLEGE)
      .map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type, headName: u.headName, ...orgDetails(u.id) }));
    const directorates = orgUnits
      .filter((u) => u.type === OrgUnitType.DIRECTORATE)
      .map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type, headName: u.headName, ...orgDetails(u.id) }));
    const departments = orgUnits
      .filter((u) => u.type === OrgUnitType.DEPARTMENT)
      .map((u) => ({ id: u.id, code: u.code, name: u.name, type: u.type, headName: u.headName, ...orgDetails(u.id) }));

    const totalApprovedBudget = projects.reduce((sum, p) => sum + num(p.approvedBudgetEtb), 0);
    const totalExpenditure = projects.reduce((sum, p) => sum + num(p.expenditureEtb), 0);
    const budgetUtilization = totalApprovedBudget ? round1((totalExpenditure / totalApprovedBudget) * 100) : 0;

    const donorProjects = projects.map((project) => {
      const donor = donors.find((d) => d.id === project.donorId);
      const approvedBudget = num(project.approvedBudgetEtb);
      const expenditure = num(project.expenditureEtb);
      const utilization = approvedBudget ? round1((expenditure / approvedBudget) * 100) : 0;
      const physicalVariance = num(project.physicalActualPercent) - num(project.physicalTargetPercent);
      const financialVariance = approvedBudget - expenditure;
      const riskLevel =
        project.status === 'SUSPENDED' || expenditure > approvedBudget || physicalVariance < -20
          ? 'critical'
          : project.status === 'DELAYED' || utilization > 90 || physicalVariance < 0
            ? 'high'
            : 'medium';
      return {
        id: project.id,
        code: project.code,
        title: project.title,
        donorId: project.donorId,
        donorName: donor?.name || 'Partner Donor',
        orgUnitId: project.orgUnitId,
        orgUnitName: orgUnits.find((u) => u.id === project.orgUnitId)?.name || 'Haramaya University',
        coordinatorId: project.coordinatorId,
        status: project.status,
        approvedBudgetEtb: approvedBudget,
        allocatedBudgetEtb: num(project.allocatedBudgetEtb),
        expenditureEtb: expenditure,
        budgetUtilizationPercent: utilization,
        budgetVarianceEtb: financialVariance,
        physicalTargetPercent: num(project.physicalTargetPercent),
        physicalActualPercent: num(project.physicalActualPercent),
        physicalVariancePercent: round1(physicalVariance),
        milestonesCompleted: project.milestonesCompleted,
        totalMilestones: project.totalMilestones,
        startDate: project.startDate,
        endDate: project.endDate,
        riskLevel,
      };
    });

    const trendsMap = new Map<string, number[]>();
    for (const measurement of measurements) {
      const label = String(measurement.periodLabel || 'Unspecified');
      trendsMap.set(label, [...(trendsMap.get(label) || []), num(measurement.achievementPercent)]);
    }
    const annualTrends = Array.from(trendsMap.entries())
      .map(([period, values]) => ({ period, kpiAchievement: avg(values), measurementCount: values.length }))
      .sort((a, b) => a.period.localeCompare(b.period));
    if (annualTrends.length === 0) {
      annualTrends.push({ period: 'Current', kpiAchievement: avg(kpis.map((k) => num(k.achievementPercent))), measurementCount: kpis.length });
    }

    const severityRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    const alerts: Array<{
      id: string;
      type: string;
      severity: 'critical' | 'high' | 'medium' | 'low';
      title: string;
      description: string;
      entityType: string;
      entityId: string;
      orgUnitName: string;
      value: number | null;
      threshold: number | null;
      status: 'open' | 'acknowledged' | 'resolved';
      createdAt: string;
    }> = [];

    for (const kpi of kpis) {
      const achievement = num(kpi.achievementPercent);
      if (achievement < 80) {
        alerts.push({
          id: `kpi-${kpi.id}`,
          type: 'KPI_DEVIATION',
          severity: achievement < 60 ? 'critical' : 'high',
          title: `${kpi.code} missed its institutional target`,
          description: `${kpi.name} is at ${round1(achievement)}% achievement against a target of ${num(kpi.annualTarget)}. Requires corrective action from the responsible unit.`,
          entityType: 'kpi',
          entityId: kpi.id,
          orgUnitName: orgUnits.find((u) => u.id === kpi.orgUnitId)?.name || 'Haramaya University',
          value: achievement,
          threshold: 80,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }

    for (const objective of enrichedObjectives) {
      if (objective.status === 'at_risk' || objective.status === 'delayed') {
        alerts.push({
          id: `objective-${objective.id}`,
          type: 'UNDERPERFORMING_OBJECTIVE',
          severity: objective.status === 'delayed' ? 'critical' : 'high',
          title: `${objective.code} is ${objective.status.replace('_', ' ')}`,
          description: `${objective.title} is at ${round1(num(objective.achievementPercent))}% against a target of ${num(objective.targetPercent)}% in ${orgUnitName(objective.assignedUnitId)}.`,
          entityType: 'objective',
          entityId: objective.id,
          orgUnitName: orgUnitName(objective.assignedUnitId),
          value: num(objective.achievementPercent),
          threshold: num(objective.targetPercent),
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }

    for (const plan of actionPlans) {
      if (String(plan.status).toUpperCase() === 'OVERDUE') {
        alerts.push({
          id: `action-plan-${plan.id}`,
          type: 'OVERDUE_ACTION_PLAN',
          severity: 'high',
          title: `Overdue action plan: ${plan.title}`,
          description: `The plan for ${orgUnitName(plan.orgUnitId)} is past its planned end date and stands at ${round1(num(plan.progressPercent))}% completion.`,
          entityType: 'action_plan',
          entityId: plan.id,
          orgUnitName: orgUnitName(plan.orgUnitId),
          value: num(plan.progressPercent),
          threshold: 100,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }

    for (const project of donorProjects) {
      const isDelayed =
        project.status === 'DELAYED' ||
        project.status === 'SUSPENDED' ||
        project.physicalVariancePercent < 0 ||
        project.expenditureEtb > project.approvedBudgetEtb;
      if (isDelayed) {
        alerts.push({
          id: `donor-${project.id}`,
          type: 'DONOR_PROJECT_RISK',
          severity: project.riskLevel === 'critical' ? 'critical' : 'high',
          title: `Donor project risk: ${project.code}`,
          description: `${project.title} is at ${round1(project.physicalActualPercent)}% physical completion against a ${round1(project.physicalTargetPercent)}% target, with ${round1(project.budgetUtilizationPercent)}% budget utilization.`,
          entityType: 'donor_project',
          entityId: project.id,
          orgUnitName: project.orgUnitName,
          value: project.physicalActualPercent,
          threshold: project.physicalTargetPercent,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }

    if (budgetUtilization > 90 && totalApprovedBudget > 0) {
      alerts.push({
        id: 'budget-portfolio',
        type: 'BUDGET_WARNING',
        severity: 'high',
        title: 'Donor portfolio budget utilization is above 90%',
        description: `Total expenditure of ${totalExpenditure.toLocaleString()} ETB against ${totalApprovedBudget.toLocaleString()} ETB approved budget (${round1(budgetUtilization)}%).`,
        entityType: 'portfolio',
        entityId: 'portfolio',
        orgUnitName: 'Haramaya University',
        value: budgetUtilization,
        threshold: 90,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }

    alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.title.localeCompare(b.title));

    const approvedReports = reports
      .filter((r) => r.status === ReportStatus.APPROVED)
      .sort((a, b) => String(b.reviewedAt || b.createdAt).localeCompare(String(a.reviewedAt || a.createdAt)));

    const pendingDecisions = decisions.filter((d) => String(d.status).toUpperCase() === 'PENDING_REVIEW');

    return {
      generatedAt: new Date().toISOString(),
      metrics: {
        institutionalPerformancePercent: avg(kpis.map((k) => num(k.achievementPercent))),
        strategicObjectivesTotal: objectives.length,
        strategicObjectivesOnTrack: enrichedObjectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length,
        kpiAchievementRate: avg(kpis.map((k) => num(k.achievementPercent))),
        totalKpis: kpis.length,
        underperformingKpis: kpis.filter((k) => num(k.achievementPercent) < 80).length,
        annualActionPlanProgress: avg(actionPlans.map((p) => num(p.progressPercent))),
        actionPlansTotal: actionPlans.length,
        overdueActionPlans: actionPlans.filter((p) => String(p.status).toUpperCase() === 'OVERDUE').length,
        collegePerformanceAverage: avg(colleges.map((c) => c.performanceScore)),
        directoratePerformanceAverage: avg(directorates.map((d) => d.performanceScore)),
        departmentPerformanceAverage: avg(departments.map((d) => d.performanceScore)),
        budgetUtilizationPercent: budgetUtilization,
        approvedBudgetEtb: totalApprovedBudget,
        expenditureEtb: totalExpenditure,
        donorProjectsTotal: projects.length,
        delayedDonorProjects: donorProjects.filter((p) => p.riskLevel !== 'low').length,
        approvedReportsCount: approvedReports.length,
        pendingDecisionsCount: pendingDecisions.length,
        totalStrategicPlans: plans.length,
      },
      pillars: enrichedPillars,
      objectives: enrichedObjectives,
      colleges,
      directorates,
      departments,
      kpis: kpis.map((k) => ({
        id: k.id,
        code: k.code,
        title: k.name,
        orgUnitId: k.orgUnitId,
        orgUnitName: orgUnits.find((u) => u.id === k.orgUnitId)?.name || 'Haramaya University',
        measurementType: k.measurementType,
        measurementUnit: k.measurementUnit,
        baselineValue: num(k.baselineValue),
        annualTarget: num(k.annualTarget),
        q1Target: num(k.q1Target),
        q2Target: num(k.q2Target),
        q3Target: num(k.q3Target),
        q4Target: num(k.q4Target),
        currentActual: num(k.currentActual),
        achievementPercent: num(k.achievementPercent),
        status:
          num(k.achievementPercent) >= 100
            ? 'exceeding'
            : num(k.achievementPercent) >= 80
              ? 'on_track'
              : num(k.achievementPercent) >= 60
                ? 'warning'
                : 'critical',
        updatedAt: k.updatedAt,
      })),
      actionPlans: actionPlans.map((p) => ({
        id: p.id,
        title: p.title,
        objectiveId: p.objectiveId,
        orgUnitId: p.orgUnitId,
        orgUnitName: orgUnits.find((u) => u.id === p.orgUnitId)?.name || 'Haramaya University',
        periodType: p.periodType,
        status: p.status,
        completionPercent: num(p.progressPercent),
        budgetAllocatedEtb: num(p.budgetAllocatedEtb),
        startDate: p.plannedStart,
        endDate: p.plannedEnd,
      })),
      reports: reports.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        reportType: r.reportType,
        reportingPeriod: r.reportingPeriodLabel,
        orgUnitId: r.orgUnitId,
        orgUnitName: orgUnits.find((u) => u.id === r.orgUnitId)?.name || 'Haramaya University',
        objectiveId: r.objectiveId,
        kpiId: r.kpiId,
        plannedTarget: num(r.plannedTarget),
        actualAchievement: num(r.actualAchievement),
        achievementPercent: num(r.achievementPercent),
        status: r.status,
        submittedAt: r.submittedAt,
        reviewedAt: r.reviewedAt,
        reviewerComment: r.reviewerComment,
        versionNumber: r.versionNumber,
      })),
      strategicPlans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        title: p.title,
        periodLabel: p.periodLabel,
        startYear: p.startYear,
        endYear: p.endYear,
        status: p.status,
        version: p.versionLabel,
        ownerUnitId: p.ownerUnitId,
        summary: p.summary,
        progressPercent: 0,
        approvedById: p.approvedById,
        publishedAt: p.publishedAt,
        createdAt: p.createdAt,
      })),
      annualTrends,
      donorProjects,
      alerts,
      decisionSummary: {
        pending: pendingDecisions,
        recent: decisions.slice(0, 10),
      },
      recentlyApprovedReports: approvedReports.slice(0, 10).map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        reportType: r.reportType,
        reportingPeriod: r.reportingPeriodLabel,
        orgUnitName: orgUnits.find((u) => u.id === r.orgUnitId)?.name || 'Haramaya University',
        achievementPercent: num(r.achievementPercent),
        reviewedBy: r.reviewedById,
        reviewedAt: r.reviewedAt,
        versionNumber: r.versionNumber,
      })),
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

  async getDonorDashboard(user?: AuthenticatedUser) {
    const [allDonors, allProjects] = await Promise.all([this.donorRepo.find(), this.projRepo.find()]);
    const isCoord = Boolean(user?.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR));
    const projects = isCoord && user ? allProjects.filter((p) => p.coordinatorId === user.userId) : allProjects;
    const donorIds = new Set(projects.map((p) => p.donorId));
    const donors = isCoord && user
      ? allDonors.filter((d) => donorIds.has(d.id) || d.createdById === user.userId)
      : allDonors;
    const approvedBudget = projects.reduce((a, p) => a + Number(p.approvedBudgetEtb), 0);
    const expenditure = projects.reduce((a, p) => a + Number(p.expenditureEtb), 0);
    const avgPhysical = projects.length
      ? Number((projects.reduce((a, p) => a + Number(p.physicalActualPercent), 0) / projects.length).toFixed(1))
      : 0;
    return {
      totalDonors: donors.length,
      totalProjects: projects.length,
      approvedBudget,
      expenditure,
      averagePhysicalAccomplishment: avgPhysical,
      projects,
    };
  }

  async getAuditorDashboard(user?: AuthenticatedUser) {
    if (this.auditService && user) {
      return this.auditService.getAuditorDashboardMetrics(user);
    }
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
      announcements: filterAnnouncementsForUser(announcements, user),
    };
  }

  async getBootstrapSnapshot(user: AuthenticatedUser) {
    const isStudent = user.roles.includes(CoreActorRole.STUDENT) && user.roles.length === 1;
    const isDonorCoord = user.roles.includes(CoreActorRole.DONOR_PROJECT_COORDINATOR);
    const skipNonDonor = isStudent || isDonorCoord;

    // Fetch in moderate batches to avoid saturating TiDB Serverless TLS connection limits on cold starts.
    const [orgUnits, reportingCycles, strategicPlans, pillars, objectives, kpis, users, userRoles] =
      await Promise.all([
        this.orgRepo.find({ order: { type: 'ASC', name: 'ASC' } }),
        this.rpRepo.find({ order: { startDate: 'DESC' } }),
        isStudent
          ? this.planRepo.find({
              where: [
                { status: StrategicPlanStatus.PUBLISHED },
                { status: StrategicPlanStatus.ARCHIVED },
              ],
              order: { startYear: 'DESC' },
            })
          : this.planRepo.find({ order: { createdAt: 'DESC' } }),
        this.pillarRepo.find(),
        this.objRepo.find(),
        this.kpiRepo.find({ order: { code: 'ASC' } }),
        isStudent ? this.userRepo.find({ where: { id: user.userId } }) : this.userRepo.find(),
        this.userRoleRepo.find({ relations: ['role'] }),
      ]);

    const [
      actionPlans,
      activities,
      kpiMeasurements,
      reports,
      documents,
      auditFindings,
      correctiveActions,
      decisions,
      integrations,
      integrationLogs,
    ] = await Promise.all([
      skipNonDonor ? Promise.resolve([]) : this.apRepo.find({ order: { createdAt: 'DESC' } }),
      skipNonDonor ? Promise.resolve([]) : this.actRepo.find(),
      skipNonDonor ? Promise.resolve([]) : this.measRepo.find({ order: { recordedAt: 'DESC' }, take: 200 }),
      isStudent ? Promise.resolve([]) : this.reportRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.docRepo.find({ order: { uploadedAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.findingRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.caRepo.find({ order: { createdAt: 'DESC' } }),
      skipNonDonor ? Promise.resolve([]) : this.decRepo.find({ order: { createdAt: 'DESC' } }),
      skipNonDonor ? Promise.resolve([]) : this.intRepo.find(),
      skipNonDonor ? Promise.resolve([]) : this.intLogRepo.find({ order: { createdAt: 'DESC' }, take: 100 }),
    ]);

    const [
      donors,
      donorProjects,
      donorExpenditures,
      workPackages,
      projectActivities,
      projectMilestones,
      projectDeliverables,
      projectBudgetAllocations,
      projectBudgetRevisions,
      projectIndicators,
      projectPhysicalAccomplishments,
    ] = await Promise.all([
      isStudent ? Promise.resolve([]) : this.donorRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.projRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent ? Promise.resolve([]) : this.expRepo.find({ order: { recordedAt: 'DESC' } }),
      isStudent || !this.wpRepo ? Promise.resolve([]) : this.wpRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.pActRepo ? Promise.resolve([]) : this.pActRepo.find({ order: { dueDate: 'ASC' } }),
      isStudent || !this.milestoneRepo ? Promise.resolve([]) : this.milestoneRepo.find({ order: { dueDate: 'ASC' } }),
      isStudent || !this.deliverableRepo ? Promise.resolve([]) : this.deliverableRepo.find({ order: { dueDate: 'ASC' } }),
      isStudent || !this.allocRepo ? Promise.resolve([]) : this.allocRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.revRepo ? Promise.resolve([]) : this.revRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.indRepo ? Promise.resolve([]) : this.indRepo.find({ order: { code: 'ASC' } }),
      isStudent || !this.physRepo ? Promise.resolve([]) : this.physRepo.find({ order: { recordedAt: 'DESC' } }),
    ]);

    const [
      surveys,
      surveyQuestions,
      surveyResponses,
      suggestions,
      announcements,
      notifications,
      academicYears,
      strategicPeriods,
      auditSchedules,
      auditAssignments,
      auditScopes,
      performanceEvaluations,
      reportInspections,
      evidenceVerifications,
      auditReports,
      auditReportVersions,
      reportReviews,
      strategicPlanVersions,
    ] = await Promise.all([
      isDonorCoord ? Promise.resolve([]) : this.surveyRepo.find({ order: { createdAt: 'DESC' } }),
      isDonorCoord ? Promise.resolve([]) : this.surveyQRepo.find(),
      isDonorCoord ? Promise.resolve([]) : this.surveyRespRepo.find(),
      isDonorCoord ? Promise.resolve([]) : this.sugRepo.find({ order: { submittedAt: 'DESC' } }),
      this.annRepo.find({ order: { publishedAt: 'DESC' } }),
      this.notifRepo.find({ where: user.roles.map((r) => ({ targetRole: r })), order: { createdAt: 'DESC' } }),
      this.ayRepo ? this.ayRepo.find({ order: { startDate: 'DESC' } }) : Promise.resolve([]),
      this.spRepo ? this.spRepo.find({ order: { startYear: 'DESC' } }) : Promise.resolve([]),
      isStudent || !this.auditScheduleRepo ? Promise.resolve([]) : this.auditScheduleRepo.find({ order: { plannedStartDate: 'DESC' } }),
      isStudent || !this.auditAssignmentRepo ? Promise.resolve([]) : this.auditAssignmentRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.auditScopeRepo ? Promise.resolve([]) : this.auditScopeRepo.find(),
      isStudent || !this.perfEvalRepo ? Promise.resolve([]) : this.perfEvalRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.reportInspRepo ? Promise.resolve([]) : this.reportInspRepo.find({ order: { inspectedAt: 'DESC' } }),
      isStudent || !this.evVerifRepo ? Promise.resolve([]) : this.evVerifRepo.find({ order: { verifiedAt: 'DESC' } }),
      isStudent || !this.auditReportRepo ? Promise.resolve([]) : this.auditReportRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.auditReportVerRepo ? Promise.resolve([]) : this.auditReportVerRepo.find({ order: { createdAt: 'DESC' } }),
      isStudent || !this.reportReviewRepo ? Promise.resolve([]) : this.reportReviewRepo.find({ order: { reviewedAt: 'DESC' } }),
      isStudent || !this.planVerRepo ? Promise.resolve([]) : this.planVerRepo.find({ order: { createdAt: 'DESC' } }),
    ]);

    const sanitizeDocs = (list: typeof documents) =>
      list.map(({ storagePath: _storagePath, ...rest }) => rest);

    // Organizational access control: College Deans / Directorate Heads only
    // receive records that belong to their own unit or authorised subordinate
    // units; Department Heads only receive their own unit's records;
    // Donor Project Coordinators only receive their assigned projects & donors;
    // Internal Auditors only receive records in their authorized assignment scope.
    const isDean = user.roles.includes(CoreActorRole.COLLEGE_DEAN_DIRECTORATE_HEAD);
    const isDeptHead = user.roles.includes(CoreActorRole.DEPARTMENT_HEAD_PERFORMANCE_FOCAL_PERSON);
    const isAuditor = user.roles.includes(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR);
    const allowedUnitIds: Set<string> | null = isDean
      ? new Set([user.orgUnitId, ...(user.subordinateOrgUnitIds || [])].filter(Boolean) as string[])
      : isDeptHead
        ? new Set(user.orgUnitId ? [user.orgUnitId] : [])
        : null;

    const roleByUserId = new Map(userRoles.map((ur) => [ur.userId, ur.role?.name || 'STUDENT']));
    const orgUnitNameById = new Map(orgUnits.map((u) => [u.id, u.name]));
    const filteredNotifications = notifications.filter(
      (n) => !n.recipientUserId || n.recipientUserId === user.userId
    );
    const serializeUser = (u: (typeof users)[number]) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      employeeOrStudentId: u.employeeOrStudentId || '',
      role: roleByUserId.get(u.id) || 'STUDENT',
      status: u.status,
      orgUnitId: u.orgUnitId,
      orgUnitName: orgUnitNameById.get(u.orgUnitId || '') || 'Haramaya University',
      title: u.title || '',
      phone: u.phone || '',
      profileImage: u.profileImage || '',
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    });

    if (isStudent) {
      const visiblePlans = strategicPlans
        .filter(
          (p) =>
            p.status === StrategicPlanStatus.PUBLISHED ||
            (p.status === StrategicPlanStatus.ARCHIVED && (Boolean(p.publishedAt) || Boolean(p.approvedById)))
        )
        .map(({ reviewComment: _rc, ...safe }) => safe);
      const visiblePlanIds = new Set(visiblePlans.map((p) => p.id));
      const visiblePillars = pillars.filter((pil) => visiblePlanIds.has(pil.strategicPlanId));
      const visibleObjectives = objectives
        .filter((obj) => visiblePlanIds.has(obj.strategicPlanId) && obj.isPublicVisible !== false)
        .map(({ managementComment: _mc, progressUpdatedById: _pb, ...safe }) => safe);
      const visibleObjectiveIds = new Set(visibleObjectives.map((o) => o.id));
      const visibleKpis = kpis.filter(
        (k) => k.isActive && k.isPublicVisible !== false && visibleObjectiveIds.has(k.objectiveId)
      );
      const myParticipations = this.surveyPartRepo
        ? await this.surveyPartRepo.find({ where: { studentId: user.userId } })
        : [];
      const respondedIds = new Set([
        ...surveyResponses.filter((r) => r.studentId === user.userId).map((r) => r.surveyId),
        ...myParticipations.filter((p) => p.status === 'SUBMITTED').map((p) => p.surveyId),
      ]);
      const mySuggestions = suggestions.filter((s) => s.studentId === user.userId);
      const visibleSurveys = surveys.filter((s) => (s.status || '').toUpperCase() !== 'DRAFT');
      const staffUserIds = new Set<string>();
      for (const s of mySuggestions) if (s.respondedById) staffUserIds.add(s.respondedById);
      const visibleAnnouncements = filterAnnouncementsForUser(announcements, user);
      for (const a of visibleAnnouncements) if (a.publishedById) staffUserIds.add(a.publishedById);
      const staffUsers = staffUserIds.size
        ? await this.userRepo.find({ where: { id: In(Array.from(staffUserIds)) } })
        : [];
      const safeNames: Record<string, string> = Object.fromEntries([
        ...users.map((u) => [u.id, u.fullName]),
        ...staffUsers.map((u) => [u.id, u.fullName]),
      ]);

      return {
        users: users.map(serializeUser),
        orgUnits,
        academicYears,
        strategicPeriods,
        reportingCycles,
        strategicPlans: visiblePlans,
        pillars: visiblePillars,
        objectives: visibleObjectives,
        actionPlans: [],
        activities: [],
        kpis: visibleKpis,
        kpiMeasurements: [],
        reports: [],
        evidence: [],
        donors: [],
        donorProjects: [],
        donorExpenditures: [],
        auditFindings: [],
        correctiveActions: [],
        decisions: [],
        integrations: [],
        integrationLogs: [],
        surveys: visibleSurveys,
        surveyQuestions,
        mySurveyResponseIds: Array.from(respondedIds),
        surveyResponseCounts: surveyResponses.reduce<Record<string, number>>((acc, response) => {
          acc[response.surveyId] = (acc[response.surveyId] || 0) + 1;
          return acc;
        }, {}),
        suggestions: mySuggestions,
        announcements: visibleAnnouncements,
        notifications: filteredNotifications,
        userNamesById: safeNames,
      };
    }

    if (isAuditor && this.auditService) {
      const audScope = await this.auditService.getAuthorizedAuditScope(user);
      const unitAllowed = (uid: string) => audScope.allowedUnitIds.has(uid);
      const scopedProjects = donorProjects.filter((p) => unitAllowed(p.orgUnitId));
      const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
      const scopedDonorIds = new Set(scopedProjects.map((p) => p.donorId));
      const scopedDocs = documents.filter(
        (d) => unitAllowed(d.orgUnitId) && (!d.isConfidential || audScope.allowConfidential)
      );
      const scopedDocIds = new Set(scopedDocs.map((d) => d.id));
      const scopedFindings = auditFindings.filter((f) => unitAllowed(f.orgUnitId));
      const scopedActions = correctiveActions.filter((c) => unitAllowed(c.orgUnitId));
      const [auditLogs, loginHistory] = await Promise.all([
        this.logRepo.find({ order: { createdAt: 'DESC' }, take: 300 }),
        this.loginRepo.find({ order: { createdAt: 'DESC' }, take: 200 }),
      ]);
      return {
        users: users.map(serializeUser),
        orgUnits,
        academicYears,
        strategicPeriods,
        reportingCycles,
        strategicPlans,
        strategicPlanVersions,
        pillars,
        objectives: objectives.filter((o) => unitAllowed(o.assignedUnitId)),
        actionPlans: actionPlans.filter((p) => unitAllowed(p.orgUnitId)),
        activities: activities.filter((a) => unitAllowed(a.orgUnitId)),
        kpis: kpis.filter((k) => unitAllowed(k.orgUnitId)),
        kpiMeasurements: kpiMeasurements.filter((m) =>
          kpis.some((k) => k.id === m.kpiId && unitAllowed(k.orgUnitId))
        ),
        reports: reports.filter((r) => unitAllowed(r.orgUnitId)),
        reportReviews,
        evidence: sanitizeDocs(scopedDocs),
        donors: donors.filter((d) => scopedDonorIds.has(d.id)),
        donorProjects: scopedProjects,
        donorExpenditures: audScope.allowConfidential
          ? donorExpenditures.filter((e) => scopedProjectIds.has(e.projectId))
          : donorExpenditures.filter((e) => scopedProjectIds.has(e.projectId) && (!e.documentId || scopedDocIds.has(e.documentId))),
        projectWorkPackages: workPackages.filter((w) => scopedProjectIds.has(w.projectId)),
        projectActivities: projectActivities.filter((a) => unitAllowed(a.orgUnitId) || scopedProjectIds.has(a.projectId)),
        projectMilestones: projectMilestones.filter((m) => scopedProjectIds.has(m.projectId)),
        projectDeliverables: projectDeliverables.filter((d) => scopedProjectIds.has(d.projectId)),
        projectBudgetAllocations: projectBudgetAllocations.filter((a) => scopedProjectIds.has(a.projectId)),
        projectBudgetRevisions: projectBudgetRevisions.filter((r) => scopedProjectIds.has(r.projectId)),
        projectIndicators: projectIndicators.filter((i) => scopedProjectIds.has(i.projectId)),
        projectPhysicalAccomplishments: projectPhysicalAccomplishments.filter((a) => scopedProjectIds.has(a.projectId)),
        auditSchedules,
        auditAssignments: audScope.assignments,
        auditScopes: auditScopes.filter((s) => audScope.assignments.some((a) => a.id === s.assignmentId)),
        performanceEvaluations: performanceEvaluations.filter((e) => unitAllowed(e.orgUnitId)),
        reportInspections: reportInspections.filter((i) => unitAllowed(i.orgUnitId)),
        evidenceVerifications: evidenceVerifications.filter((ev) => scopedDocIds.has(ev.documentId)),
        auditReports: auditReports.filter(
          (r) => r.preparedById === user.userId || (r.coveredOrgUnitIdsJson || []).some((uid) => unitAllowed(uid))
        ),
        auditReportVersions,
        auditFindings: scopedFindings,
        correctiveActions: scopedActions,
        auditTrail: auditLogs,
        loginHistory,
        decisions: [],
        integrations: [],
        integrationLogs: [],
        surveys: audScope.allowStudentRecords ? surveys : [],
        surveyQuestions: audScope.allowStudentRecords ? surveyQuestions : [],
        mySurveyResponseIds: [],
        surveyResponseCounts: {},
        suggestions: audScope.allowStudentRecords ? suggestions : [],
        announcements: filterAnnouncementsForUser(announcements, user),
        notifications,
        userNamesById: Object.fromEntries(users.map((u) => [u.id, u.fullName])),
      };
    }

    if (isDonorCoord) {
      const myProjects = donorProjects.filter((p) => p.coordinatorId === user.userId);
      const myProjectIds = new Set(myProjects.map((p) => p.id));
      const myDonorIds = new Set(myProjects.map((p) => p.donorId));
      const myDonors = donors.filter((d) => myDonorIds.has(d.id) || d.createdById === user.userId);
      const allAllowedDonorIds = new Set(myDonors.map((d) => d.id));
      const myDocs = documents.filter(
        (d) =>
          (d.projectId && myProjectIds.has(d.projectId)) ||
          (d.donorId && allAllowedDonorIds.has(d.donorId)) ||
          d.uploadedById === user.userId
      );
      return {
        users: users.map(serializeUser),
        orgUnits,
        reportingCycles,
        strategicPlans,
        pillars,
        objectives,
        actionPlans: [],
        activities: [],
        kpis,
        kpiMeasurements: [],
        reports: reports.filter((r) => Boolean(r.projectId) && myProjectIds.has(r.projectId as string)),
        evidence: sanitizeDocs(myDocs),
        donors: myDonors,
        donorProjects: myProjects,
        donorExpenditures: donorExpenditures.filter((e) => myProjectIds.has(e.projectId)),
        projectWorkPackages: workPackages.filter((w) => myProjectIds.has(w.projectId)),
        projectActivities: projectActivities.filter((a) => myProjectIds.has(a.projectId)),
        projectMilestones: projectMilestones.filter((m) => myProjectIds.has(m.projectId)),
        projectDeliverables: projectDeliverables.filter((d) => myProjectIds.has(d.projectId)),
        projectBudgetAllocations: projectBudgetAllocations.filter((a) => myProjectIds.has(a.projectId)),
        projectBudgetRevisions: projectBudgetRevisions.filter((r) => myProjectIds.has(r.projectId)),
        projectIndicators: projectIndicators.filter((i) => myProjectIds.has(i.projectId)),
        projectPhysicalAccomplishments: projectPhysicalAccomplishments.filter((a) => myProjectIds.has(a.projectId)),
        auditFindings: auditFindings.filter((f) => f.orgUnitId === user.orgUnitId),
        correctiveActions: correctiveActions.filter((c) => c.orgUnitId === user.orgUnitId),
        decisions: [],
        integrations: [],
        integrationLogs: [],
        surveys: [],
        surveyQuestions: [],
        mySurveyResponseIds: [],
        surveyResponseCounts: {},
        suggestions: [],
        announcements: filterAnnouncementsForUser(announcements, user),
        notifications,
        userNamesById: Object.fromEntries(users.map((u) => [u.id, u.fullName])),
      };
    }

    if (allowedUnitIds) {
      const scope: Set<string> = allowedUnitIds;
      const scopedOrgUnits = orgUnits.filter((u) => scope.has(u.id));
      const scopedUsers = users.filter((u) => Boolean(u.orgUnitId) && scope.has(u.orgUnitId as string));
      const scopedProjects = donorProjects.filter((p) => scope.has(p.orgUnitId));
      const scopedProjectIds = new Set(scopedProjects.map((p) => p.id));
      const scopedDonorIds = new Set(scopedProjects.map((p) => p.donorId));
      return {
        users: scopedUsers.map(serializeUser),
        orgUnits: scopedOrgUnits,
        reportingCycles,
        strategicPlans,
        pillars,
        objectives: objectives.filter((o) => scope.has(o.assignedUnitId)),
        actionPlans: actionPlans.filter((p) => scope.has(p.orgUnitId)),
        activities: activities.filter((a) => scope.has(a.orgUnitId)),
        kpis: kpis.filter((k) => scope.has(k.orgUnitId)),
        kpiMeasurements: kpiMeasurements.filter((m) =>
          kpis.some((k) => k.id === m.kpiId && scope.has(k.orgUnitId)),
        ),
        reports: reports.filter((r) => scope.has(r.orgUnitId)),
        evidence: sanitizeDocs(documents.filter((d) => scope.has(d.orgUnitId) && !d.isConfidential)),
        donors: isDeptHead ? [] : donors.filter((d) => scopedDonorIds.has(d.id)),
        donorProjects: isDeptHead ? [] : scopedProjects,
        donorExpenditures: isDeptHead ? [] : donorExpenditures.filter((e) => scopedProjectIds.has(e.projectId)),
        projectWorkPackages: workPackages.filter((w) => scopedProjectIds.has(w.projectId)),
        projectActivities: projectActivities.filter((a) => scope.has(a.orgUnitId) || scopedProjectIds.has(a.projectId)),
        projectMilestones: isDeptHead ? [] : projectMilestones.filter((m) => scopedProjectIds.has(m.projectId)),
        projectDeliverables: isDeptHead ? [] : projectDeliverables.filter((d) => scopedProjectIds.has(d.projectId)),
        projectBudgetAllocations: isDeptHead ? [] : projectBudgetAllocations.filter((a) => scopedProjectIds.has(a.projectId)),
        projectBudgetRevisions: isDeptHead ? [] : projectBudgetRevisions.filter((r) => scopedProjectIds.has(r.projectId)),
        projectIndicators: isDeptHead ? [] : projectIndicators.filter((i) => scopedProjectIds.has(i.projectId)),
        projectPhysicalAccomplishments: isDeptHead ? [] : projectPhysicalAccomplishments.filter((a) => scopedProjectIds.has(a.projectId)),
        auditFindings: auditFindings.filter((f) => scope.has(f.orgUnitId)),
        correctiveActions: correctiveActions.filter((c) => scope.has(c.orgUnitId)),
        decisions: isDeptHead ? [] : decisions,
        integrations: isDeptHead ? [] : integrations,
        integrationLogs: isDeptHead ? [] : integrationLogs,
        surveys,
        surveyQuestions,
        mySurveyResponseIds: surveyResponses.filter((r) => r.studentId === user.userId).map((r) => r.surveyId),
        surveyResponseCounts: surveyResponses.reduce<Record<string, number>>((acc, response) => {
          acc[response.surveyId] = (acc[response.surveyId] || 0) + 1;
          return acc;
        }, {}),
        suggestions: suggestions.map((s) => (s.isAnonymous ? { ...s, studentId: null } : s)),
        announcements: filterAnnouncementsForUser(announcements, user),
        notifications: filteredNotifications,
        userNamesById: Object.fromEntries(scopedUsers.map((u) => [u.id, u.fullName])),
      };
    }

    return {
      users: users.map(serializeUser),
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
      evidence: sanitizeDocs(documents),
      donors,
      donorProjects,
      donorExpenditures,
      projectWorkPackages: workPackages,
      projectActivities,
      projectMilestones,
      projectDeliverables,
      projectBudgetAllocations,
      projectBudgetRevisions,
      projectIndicators,
      projectPhysicalAccomplishments,
      academicYears,
      strategicPeriods,
      auditSchedules,
      auditAssignments,
      auditScopes,
      performanceEvaluations,
      reportInspections,
      evidenceVerifications,
      auditReports,
      auditReportVersions,
      reportReviews,
      strategicPlanVersions,
      auditFindings,
      correctiveActions,
      decisions,
      integrations,
      integrationLogs,
      surveys,
      surveyQuestions,
      mySurveyResponseIds: surveyResponses.filter((r) => r.studentId === user.userId).map((r) => r.surveyId),
      surveyResponseCounts: surveyResponses.reduce<Record<string, number>>((acc, response) => {
        acc[response.surveyId] = (acc[response.surveyId] || 0) + 1;
        return acc;
      }, {}),
      suggestions: suggestions.map((s) => (s.isAnonymous ? { ...s, studentId: null } : s)),
      announcements: filterAnnouncementsForUser(announcements, user),
      notifications: filteredNotifications,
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

  @Get('executive/analytics')
  @Roles(CoreActorRole.UNIVERSITY_PRESIDENT_VICE_PRESIDENT)
  executiveAnalytics() {
    return this.service.getExecutiveAnalytics();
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
  donor(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getDonorDashboard(user);
  }

  @Get('auditor')
  @Roles(CoreActorRole.INTERNAL_AUDITOR_EVALUATOR)
  auditor(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getAuditorDashboard(user);
  }

  @Get('student')
  @Roles(CoreActorRole.STUDENT)
  student(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getStudentDashboard(user);
  }
}
