import React from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { PortalLayout } from '@/components/layout/PortalLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import {
  AccountPendingPage,
  AccountSuspendedPage,
  ForgotPasswordPage,
  LoginPage,
  NotFoundPage,
  ResetPasswordPage,
  UnauthorizedPage,
} from '@/pages/auth/AuthPages';
import {
  AdminDashboard,
  AuditorDashboard,
  DeanDashboard,
  DepartmentDashboard,
  DonorDashboard,
  ExecutiveDashboard,
  SpdoDashboard,
  StudentDashboard,
} from '@/pages/dashboards/AllActorDashboards';
import { RiskAlertsWorkspace } from '@/pages/dashboards/RiskAlertsWorkspace';
import {
  OrgStructureWorkspace,
  ReportingCyclesWorkspace,
  RolesPermissionsWorkspace,
  SystemConfigWorkspace,
  SystemMonitoringWorkspace,
  UsersWorkspace,
} from '@/pages/modules/AdminModules';
import {
  ActionPlansWorkspace,
  KpiWorkspace,
  ObjectivesWorkspace,
  PillarsWorkspace,
  StrategicPlansWorkspace,
} from '@/pages/modules/PlanningModules';
import {
  EvidenceWorkspace,
  OrganizationalPerformanceWorkspace,
  PerformanceReportsWorkspace,
  ReportGenerationCenter,
} from '@/pages/modules/ReportingModules';
import {
  AuditWorkspace,
  DonorProjectsWorkspace,
  IntegrationsWorkspace,
  NotificationsWorkspace,
  ProfileWorkspace,
  StudentEngagementWorkspace,
} from '@/pages/modules/DonorAuditDecisionModules';
import { DecisionSupportWorkspace } from '@/pages/dashboards/DecisionSupportWorkspace';
import { DeanUnitWorkspace } from '@/pages/modules/dean/DeanUnitWorkspace';
import { DeanObjectivesWorkspace } from '@/pages/modules/dean/DeanObjectivesWorkspace';
import { DeanActionPlansWorkspace } from '@/pages/modules/dean/DeanActionPlansWorkspace';
import { DeanDepartmentsWorkspace } from '@/pages/modules/dean/DeanDepartmentsWorkspace';
import { DeanKpiWorkspace } from '@/pages/modules/dean/DeanKpiWorkspace';
import { DeanReportsWorkspace } from '@/pages/modules/dean/DeanReportsWorkspace';
import { DeanEvidenceWorkspace } from '@/pages/modules/dean/DeanEvidenceWorkspace';
import { DeanAnalyticsWorkspace } from '@/pages/modules/dean/DeanAnalyticsWorkspace';
import { DeptInfoWorkspace } from '@/pages/modules/dept/DeptInfoWorkspace';
import { DeptObjectivesWorkspace } from '@/pages/modules/dept/DeptObjectivesWorkspace';
import { DeptActionPlansWorkspace } from '@/pages/modules/dept/DeptActionPlansWorkspace';
import { DeptKpiWorkspace } from '@/pages/modules/dept/DeptKpiWorkspace';
import { DeptReportsWorkspace } from '@/pages/modules/dept/DeptReportsWorkspace';
import { DeptEvidenceWorkspace } from '@/pages/modules/dept/DeptEvidenceWorkspace';
import { DeptAnalyticsWorkspace } from '@/pages/modules/dept/DeptAnalyticsWorkspace';
import { DeptHistoryWorkspace } from '@/pages/modules/dept/DeptHistoryWorkspace';
import { DeptProfileWorkspace } from '@/pages/modules/dept/DeptProfileWorkspace';
import { DonorManagementWorkspace } from '@/pages/modules/donor/DonorManagementWorkspace';
import { DonorProjectManagementWorkspace } from '@/pages/modules/donor/DonorProjectManagementWorkspace';
import { DonorActivitiesWorkspace } from '@/pages/modules/donor/DonorActivitiesWorkspace';
import { DonorBudgetWorkspace } from '@/pages/modules/donor/DonorBudgetWorkspace';
import { DonorPhysicalWorkspace } from '@/pages/modules/donor/DonorPhysicalWorkspace';
import { DonorReportsWorkspace } from '@/pages/modules/donor/DonorReportsWorkspace';
import { DonorDocumentsWorkspace } from '@/pages/modules/donor/DonorDocumentsWorkspace';
import { DonorAnalyticsWorkspace } from '@/pages/modules/donor/DonorAnalyticsWorkspace';
import { DonorProfileWorkspace } from '@/pages/modules/donor/DonorProfileWorkspace';
import { AuditorPlanningWorkspace } from '@/pages/modules/auditor/AuditorPlanningWorkspace';
import { AuditorEvaluationWorkspace } from '@/pages/modules/auditor/AuditorEvaluationWorkspace';
import { AuditorReportInspectionWorkspace } from '@/pages/modules/auditor/AuditorReportInspectionWorkspace';
import { AuditorEvidenceWorkspace } from '@/pages/modules/auditor/AuditorEvidenceWorkspace';
import { AuditorFindingsWorkspace } from '@/pages/modules/auditor/AuditorFindingsWorkspace';
import { AuditorCorrectiveActionsWorkspace } from '@/pages/modules/auditor/AuditorCorrectiveActionsWorkspace';
import { AuditorTrailWorkspace } from '@/pages/modules/auditor/AuditorTrailWorkspace';
import { AuditorAuditReportsWorkspace } from '@/pages/modules/auditor/AuditorAuditReportsWorkspace';
import { AuditorProfileWorkspace } from '@/pages/modules/auditor/AuditorProfileWorkspace';
import { StudentStrategicPlanWorkspace } from '@/pages/modules/student/StudentStrategicPlanWorkspace';
import { StudentSurveysWorkspace } from '@/pages/modules/student/StudentSurveysWorkspace';
import { StudentSuggestionsWorkspace } from '@/pages/modules/student/StudentSuggestionsWorkspace';
import { StudentCommunityWorkspace } from '@/pages/modules/student/StudentCommunityWorkspace';
import { StudentProfileWorkspace } from '@/pages/modules/student/StudentProfileWorkspace';

const HomeRedirect: React.FC = () => {
  const { isAuthenticated, getHomePath } = useAuth();
  return <Navigate to={isAuthenticated ? getHomePath() : '/login'} replace />;
};

const PortalShell: React.FC = () => (
  <PortalLayout>
    <Outlet />
  </PortalLayout>
);

export const AppRouter: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="/account-pending" element={<AccountPendingPage />} />
      <Route path="/account-suspended" element={<AccountSuspendedPage />} />

      {/* 1. SYSTEM ADMINISTRATOR */}
      <Route element={<ProtectedRoute allowedRoles={['SYSTEM_ADMIN']} />}>
        <Route path="/admin" element={<PortalShell />}>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<UsersWorkspace filterMode="all" />} />
          <Route path="users/add" element={<UsersWorkspace filterMode="add" />} />
          <Route path="users/pending" element={<UsersWorkspace filterMode="pending" />} />
          <Route path="users/active" element={<UsersWorkspace filterMode="active" />} />
          <Route path="users/suspended" element={<UsersWorkspace filterMode="suspended" />} />
          <Route path="roles" element={<RolesPermissionsWorkspace mode="roles" />} />
          <Route path="roles/permissions" element={<RolesPermissionsWorkspace mode="permissions" />} />
          <Route path="roles/matrix" element={<RolesPermissionsWorkspace mode="matrix" />} />
          <Route path="org/university" element={<OrgStructureWorkspace unitType="university" />} />
          <Route path="org/colleges" element={<OrgStructureWorkspace unitType="college" />} />
          <Route path="org/directorates" element={<OrgStructureWorkspace unitType="directorate" />} />
          <Route path="org/departments" element={<OrgStructureWorkspace unitType="department" />} />
          <Route path="org/offices" element={<OrgStructureWorkspace unitType="office" />} />
          <Route path="config/academic-years" element={<ReportingCyclesWorkspace filterType="all" viewMode="academic_years" />} />
          <Route path="config/strategic-periods" element={<ReportingCyclesWorkspace filterType="strategic" viewMode="strategic_periods" />} />
          <Route path="config/quarterly-periods" element={<ReportingCyclesWorkspace filterType="quarterly" viewMode="cycles" />} />
          <Route path="config/midterm-periods" element={<ReportingCyclesWorkspace filterType="midterm" viewMode="cycles" />} />
          <Route path="config/annual-periods" element={<ReportingCyclesWorkspace filterType="annual" viewMode="cycles" />} />
          <Route path="config/deadlines" element={<ReportingCyclesWorkspace filterType="all" viewMode="deadlines" />} />
          <Route path="integrations" element={<IntegrationsWorkspace mode="overview" />} />
          <Route path="integrations/systems" element={<IntegrationsWorkspace mode="systems" />} />
          <Route path="integrations/api" element={<IntegrationsWorkspace mode="api" />} />
          <Route path="integrations/import" element={<IntegrationsWorkspace mode="import" />} />
          <Route path="integrations/export" element={<IntegrationsWorkspace mode="export" />} />
          <Route path="integrations/history" element={<IntegrationsWorkspace mode="history" />} />
          <Route path="integrations/logs" element={<IntegrationsWorkspace mode="logs" />} />
          <Route path="integrations/failed" element={<IntegrationsWorkspace mode="failed" />} />
          <Route path="settings/general" element={<SystemConfigWorkspace section="general" />} />
          <Route path="settings/profile" element={<SystemConfigWorkspace section="profile" />} />
          <Route path="settings/branding" element={<SystemConfigWorkspace section="branding" />} />
          <Route path="settings/notifications" element={<SystemConfigWorkspace section="notifications" />} />
          <Route path="settings/security" element={<SystemConfigWorkspace section="security" />} />
          <Route path="audit/logs" element={<AuditWorkspace mode="logs" />} />
          <Route path="audit/logins" element={<AuditWorkspace mode="logins" />} />
          <Route path="audit/security" element={<AuditWorkspace mode="security" />} />
          <Route path="monitoring/api" element={<SystemMonitoringWorkspace focus="api" />} />
          <Route path="monitoring/database" element={<SystemMonitoringWorkspace focus="database" />} />
          <Route path="monitoring/storage" element={<SystemMonitoringWorkspace focus="storage" />} />
          <Route path="monitoring/errors" element={<SystemMonitoringWorkspace focus="errors" />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<ProfileWorkspace />} />
        </Route>
      </Route>

      {/* 2. UNIVERSITY PRESIDENT / VICE PRESIDENT */}
      <Route element={<ProtectedRoute allowedRoles={['PRESIDENT']} />}>
        <Route path="/executive" element={<PortalShell />}>
          <Route index element={<ExecutiveDashboard />} />
          <Route path="strategic-plan" element={<StrategicPlansWorkspace filterStatus="all" />} />
          <Route path="pillars" element={<PillarsWorkspace />} />
          <Route path="objectives" element={<ObjectivesWorkspace />} />
          <Route path="priorities" element={<StrategicPlansWorkspace filterStatus="priorities" />} />
          <Route path="kpis" element={<KpiWorkspace mode="library" />} />
          <Route path="objective-achievement" element={<ObjectivesWorkspace />} />
          <Route path="annual-performance" element={<PerformanceReportsWorkspace mode="annual" />} />
          <Route path="quarterly-performance" element={<PerformanceReportsWorkspace mode="quarterly" />} />
          <Route path="variance" element={<KpiWorkspace mode="gaps" />} />
          <Route path="colleges" element={<OrganizationalPerformanceWorkspace unitFilter="college" />} />
          <Route path="directorates" element={<OrganizationalPerformanceWorkspace unitFilter="directorate" />} />
          <Route path="departments" element={<OrganizationalPerformanceWorkspace unitFilter="department" />} />
          <Route path="reports/quarterly" element={<PerformanceReportsWorkspace mode="quarterly" />} />
          <Route path="reports/midterm" element={<PerformanceReportsWorkspace mode="midterm" />} />
          <Route path="reports/annual" element={<PerformanceReportsWorkspace mode="annual" />} />
          <Route path="reports/historical" element={<PerformanceReportsWorkspace mode="historical" />} />
          <Route path="donor/projects" element={<DonorProjectsWorkspace mode="projects" />} />
          <Route path="donor/progress" element={<DonorProjectsWorkspace mode="physical" />} />
          <Route path="donor/budget" element={<DonorProjectsWorkspace mode="budget" />} />
          <Route path="donor/risks" element={<DonorProjectsWorkspace mode="risks" />} />
          <Route path="risks" element={<RiskAlertsWorkspace />} />
          <Route path="decision/insights" element={<DecisionSupportWorkspace mode="insights" />} />
          <Route path="decision/trends" element={<DecisionSupportWorkspace mode="trends" />} />
          <Route path="decision/ai-summaries" element={<DecisionSupportWorkspace mode="ai-summaries" />} />
          <Route path="decision/history" element={<DecisionSupportWorkspace mode="history" />} />
          <Route path="announcements" element={<StudentEngagementWorkspace mode="announcements" />} />
          <Route path="profile" element={<ProfileWorkspace />} />
        </Route>
      </Route>

      {/* 3. STRATEGIC PLANNING AND DEVELOPMENT OFFICE (SPDO) */}
      <Route element={<ProtectedRoute allowedRoles={['SPDO']} />}>
        <Route path="/planning" element={<PortalShell />}>
          <Route index element={<SpdoDashboard />} />
          <Route path="plans" element={<StrategicPlansWorkspace filterStatus="all" />} />
          <Route path="plans/create" element={<StrategicPlansWorkspace filterStatus="create" />} />
          <Route path="plans/drafts" element={<StrategicPlansWorkspace filterStatus="draft" />} />
          <Route path="plans/review" element={<StrategicPlansWorkspace filterStatus="under_review" />} />
          <Route path="plans/approved" element={<StrategicPlansWorkspace filterStatus="approved" />} />
          <Route path="plans/published" element={<StrategicPlansWorkspace filterStatus="published" />} />
          <Route path="plans/archived" element={<StrategicPlansWorkspace filterStatus="archived" />} />
          <Route path="pillars" element={<PillarsWorkspace />} />
          <Route path="pillars/create" element={<PillarsWorkspace openCreate />} />
          <Route path="pillars/objectives" element={<ObjectivesWorkspace />} />
          <Route path="pillars/performance" element={<PillarsWorkspace mode="performance" />} />
          <Route path="objectives" element={<ObjectivesWorkspace />} />
          <Route path="objectives/create" element={<ObjectivesWorkspace openCreate />} />
          <Route path="objectives/assignments" element={<ObjectivesWorkspace mode="assignments" />} />
          <Route path="objectives/progress" element={<ObjectivesWorkspace mode="progress" />} />
          <Route path="objectives/evaluation" element={<ObjectivesWorkspace mode="evaluation" />} />
          <Route path="action-plans" element={<ActionPlansWorkspace mode="plans" />} />
          <Route path="action-plans/create" element={<ActionPlansWorkspace mode="create" />} />
          <Route path="action-plans/activities" element={<ActionPlansWorkspace mode="activities" />} />
          <Route path="action-plans/milestones" element={<ActionPlansWorkspace mode="milestones" />} />
          <Route path="action-plans/assignments" element={<ActionPlansWorkspace mode="assignments" />} />
          <Route path="action-plans/status" element={<ActionPlansWorkspace mode="status" />} />
          <Route path="kpis" element={<KpiWorkspace mode="library" />} />
          <Route path="kpis/create" element={<KpiWorkspace mode="create" />} />
          <Route path="kpis/categories" element={<KpiWorkspace mode="categories" />} />
          <Route path="kpis/units" element={<KpiWorkspace mode="units" />} />
          <Route path="kpis/assignments" element={<KpiWorkspace mode="assignments" />} />
          <Route path="kpis/targets" element={<KpiWorkspace mode="targets" />} />
          <Route path="kpis/actuals" element={<KpiWorkspace mode="actuals" />} />
          <Route path="kpis/history" element={<KpiWorkspace mode="history" />} />
          <Route path="monitoring/institutional" element={<OrganizationalPerformanceWorkspace unitFilter="all" />} />
          <Route path="monitoring/colleges" element={<OrganizationalPerformanceWorkspace unitFilter="college" />} />
          <Route path="monitoring/directorates" element={<OrganizationalPerformanceWorkspace unitFilter="directorate" />} />
          <Route path="monitoring/departments" element={<OrganizationalPerformanceWorkspace unitFilter="department" />} />
          <Route path="monitoring/kpi-achievement" element={<KpiWorkspace mode="library" />} />
          <Route path="monitoring/gaps" element={<KpiWorkspace mode="gaps" />} />
          <Route path="monitoring/trends" element={<OrganizationalPerformanceWorkspace unitFilter="all" viewMode="trends" />} />
          <Route path="reports" element={<PerformanceReportsWorkspace mode="all" />} />
          <Route path="reports/quarterly" element={<PerformanceReportsWorkspace mode="quarterly" />} />
          <Route path="reports/midterm" element={<PerformanceReportsWorkspace mode="midterm" />} />
          <Route path="reports/annual" element={<PerformanceReportsWorkspace mode="annual" />} />
          <Route path="reports/pending" element={<PerformanceReportsWorkspace mode="pending" />} />
          <Route path="reports/submitted" element={<PerformanceReportsWorkspace mode="submitted" />} />
          <Route path="reports/returned" element={<PerformanceReportsWorkspace mode="returned" />} />
          <Route path="reports/approved" element={<PerformanceReportsWorkspace mode="approved" />} />
          <Route path="cycles" element={<ReportingCyclesWorkspace filterType="all" />} />
          <Route path="cycles/quarterly" element={<ReportingCyclesWorkspace filterType="quarterly" />} />
          <Route path="cycles/midterm" element={<ReportingCyclesWorkspace filterType="midterm" />} />
          <Route path="cycles/annual" element={<ReportingCyclesWorkspace filterType="annual" />} />
          <Route path="cycles/deadlines" element={<ReportingCyclesWorkspace filterType="all" viewMode="deadlines" />} />
          <Route path="cycles/progress" element={<ReportingCyclesWorkspace filterType="all" viewMode="progress" />} />
          <Route path="donor/projects" element={<DonorProjectsWorkspace mode="projects" />} />
          <Route path="donor/performance" element={<DonorProjectsWorkspace mode="physical" />} />
          <Route path="donor/milestones" element={<DonorProjectsWorkspace mode="physical" />} />
          <Route path="donor/physical" element={<DonorProjectsWorkspace mode="physical" />} />
          <Route path="donor/budget" element={<DonorProjectsWorkspace mode="budget" />} />
          <Route path="donor/reports" element={<DonorProjectsWorkspace mode="reports" />} />
          <Route path="analytics/kpis" element={<KpiWorkspace mode="library" />} />
          <Route path="analytics/objectives" element={<ObjectivesWorkspace mode="progress" />} />
          <Route path="analytics/comparison" element={<OrganizationalPerformanceWorkspace unitFilter="all" viewMode="comparison" />} />
          <Route path="analytics/yoy" element={<OrganizationalPerformanceWorkspace unitFilter="all" viewMode="yoy" />} />
          <Route path="analytics/gaps" element={<KpiWorkspace mode="gaps" />} />
          <Route path="generate/quarterly" element={<ReportGenerationCenter defaultCategory="quarterly" />} />
          <Route path="generate/midterm" element={<ReportGenerationCenter defaultCategory="midterm" />} />
          <Route path="generate/annual" element={<ReportGenerationCenter defaultCategory="annual" />} />
          <Route path="generate/institutional" element={<ReportGenerationCenter defaultCategory="institutional" />} />
          <Route path="generate/executive" element={<ReportGenerationCenter defaultCategory="executive" />} />
          <Route path="generate/export" element={<ReportGenerationCenter defaultCategory="export" />} />
          <Route path="engagement/surveys" element={<StudentEngagementWorkspace mode="surveys" />} />
          <Route path="engagement/results" element={<StudentEngagementWorkspace mode="survey-results" />} />
          <Route path="engagement/suggestions" element={<StudentEngagementWorkspace mode="suggestions" />} />
          <Route path="engagement/consultations" element={<StudentEngagementWorkspace mode="consultations" />} />
          <Route path="engagement/community" element={<StudentEngagementWorkspace mode="announcements" />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<ProfileWorkspace />} />
        </Route>
      </Route>

      {/* 4. COLLEGE DEAN / DIRECTORATE HEAD */}
      <Route element={<ProtectedRoute allowedRoles={['DEAN']} />}>
        <Route path="/dean" element={<PortalShell />}>
          <Route index element={<DeanDashboard />} />
          <Route path="unit/profile" element={<DeanUnitWorkspace mode="profile" />} />
          <Route path="unit/structure" element={<DeanUnitWorkspace mode="structure" />} />
          <Route path="unit/departments" element={<DeanUnitWorkspace mode="departments" />} />
          <Route path="unit/staff" element={<DeanUnitWorkspace mode="staff" />} />
          <Route path="objectives" element={<DeanObjectivesWorkspace mode="assigned" />} />
          <Route path="objectives/details" element={<DeanObjectivesWorkspace mode="details" />} />
          <Route path="objectives/progress" element={<DeanObjectivesWorkspace mode="progress" />} />
          <Route path="action-plans" element={<DeanActionPlansWorkspace mode="plans" />} />
          <Route path="action-plans/activities" element={<DeanActionPlansWorkspace mode="activities" />} />
          <Route path="action-plans/milestones" element={<DeanActionPlansWorkspace mode="milestones" />} />
          <Route path="action-plans/progress" element={<DeanActionPlansWorkspace mode="progress" />} />
          <Route path="departments" element={<DeanDepartmentsWorkspace mode="all" />} />
          <Route path="departments/details" element={<DeanDepartmentsWorkspace mode="details" />} />
          <Route path="departments/performance" element={<DeanDepartmentsWorkspace mode="performance" />} />
          <Route path="departments/reporting" element={<DeanDepartmentsWorkspace mode="reporting" />} />
          <Route path="kpis" element={<DeanKpiWorkspace mode="assigned" />} />
          <Route path="kpis/targets" element={<DeanKpiWorkspace mode="targets" />} />
          <Route path="kpis/actuals" element={<DeanKpiWorkspace mode="actuals" />} />
          <Route path="kpis/history" element={<DeanKpiWorkspace mode="history" />} />
          <Route path="reports/submissions" element={<DeanReportsWorkspace mode="submissions" />} />
          <Route path="reports/pending" element={<DeanReportsWorkspace mode="pending" />} />
          <Route path="reports/returned" element={<DeanReportsWorkspace mode="returned" />} />
          <Route path="reports/consolidated" element={<DeanReportsWorkspace mode="consolidated" />} />
          <Route path="reports/approved" element={<DeanReportsWorkspace mode="approved" />} />
          <Route path="evidence" element={<DeanEvidenceWorkspace mode="all" />} />
          <Route path="analytics" element={<DeanAnalyticsWorkspace mode="all" />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<ProfileWorkspace />} />
        </Route>
      </Route>

      {/* 5. DEPARTMENT HEAD / PERFORMANCE FOCAL PERSON */}
      <Route element={<ProtectedRoute allowedRoles={['DEPARTMENT_HEAD']} />}>
        <Route path="/department" element={<PortalShell />}>
          <Route index element={<DepartmentDashboard />} />
          <Route path="info" element={<DeptInfoWorkspace mode="profile" />} />
          <Route path="info/structure" element={<DeptInfoWorkspace mode="structure" />} />
          <Route path="info/staff" element={<DeptInfoWorkspace mode="staff" />} />
          <Route path="info/responsibilities" element={<DeptInfoWorkspace mode="responsibilities" />} />
          <Route path="info/alignment" element={<DeptInfoWorkspace mode="alignment" />} />
          <Route path="objectives" element={<DeptObjectivesWorkspace mode="assigned" />} />
          <Route path="objectives/details" element={<DeptObjectivesWorkspace mode="details" />} />
          <Route path="objectives/progress" element={<DeptObjectivesWorkspace mode="progress" />} />
          <Route path="objectives/kpi-alignment" element={<DeptObjectivesWorkspace mode="kpi" />} />
          <Route path="objectives/history" element={<DeptObjectivesWorkspace mode="history" />} />
          <Route path="action-plans" element={<DeptActionPlansWorkspace mode="plans" />} />
          <Route path="action-plans/activities" element={<DeptActionPlansWorkspace mode="activities" />} />
          <Route path="action-plans/milestones" element={<DeptActionPlansWorkspace mode="milestones" />} />
          <Route path="action-plans/completed" element={<DeptActionPlansWorkspace mode="completed" />} />
          <Route path="action-plans/overdue" element={<DeptActionPlansWorkspace mode="overdue" />} />
          <Route path="kpis" element={<DeptKpiWorkspace mode="assigned" />} />
          <Route path="kpis/targets" element={<DeptKpiWorkspace mode="targets" />} />
          <Route path="kpis/actuals" element={<DeptKpiWorkspace mode="actuals" />} />
          <Route path="kpis/achievement" element={<DeptKpiWorkspace mode="achievement" />} />
          <Route path="kpis/history" element={<DeptKpiWorkspace mode="history" />} />
          <Route path="reports/create" element={<DeptReportsWorkspace mode="create" />} />
          <Route path="reports/drafts" element={<DeptReportsWorkspace mode="drafts" />} />
          <Route path="reports/quarterly" element={<DeptReportsWorkspace mode="quarterly" />} />
          <Route path="reports/midterm" element={<DeptReportsWorkspace mode="midterm" />} />
          <Route path="reports/annual" element={<DeptReportsWorkspace mode="annual" />} />
          <Route path="reports/submitted" element={<DeptReportsWorkspace mode="submitted" />} />
          <Route path="reports/returned" element={<DeptReportsWorkspace mode="returned" />} />
          <Route path="reports/approved" element={<DeptReportsWorkspace mode="approved" />} />
          <Route path="evidence/upload" element={<DeptEvidenceWorkspace mode="upload" />} />
          <Route path="evidence/documents" element={<DeptEvidenceWorkspace mode="documents" />} />
          <Route path="evidence/submitted" element={<DeptEvidenceWorkspace mode="submitted" />} />
          <Route path="analytics" element={<DeptAnalyticsWorkspace mode="all" />} />
          <Route path="history" element={<DeptHistoryWorkspace />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<DeptProfileWorkspace />} />
        </Route>
      </Route>

      {/* 6. DONOR PROJECT COORDINATOR */}
      <Route element={<ProtectedRoute allowedRoles={['DONOR_COORDINATOR']} />}>
        <Route path="/donor" element={<PortalShell />}>
          <Route index element={<DonorDashboard />} />
          <Route path="donors" element={<DonorManagementWorkspace mode="all" />} />
          <Route path="donors/add" element={<DonorManagementWorkspace mode="add" />} />
          <Route path="donors/details" element={<DonorManagementWorkspace mode="details" />} />
          <Route path="projects" element={<DonorProjectManagementWorkspace mode="all" />} />
          <Route path="projects/register" element={<DonorProjectManagementWorkspace mode="register" />} />
          <Route path="projects/active" element={<DonorProjectManagementWorkspace mode="active" />} />
          <Route path="projects/completed" element={<DonorProjectManagementWorkspace mode="completed" />} />
          <Route path="projects/suspended" element={<DonorProjectManagementWorkspace mode="suspended" />} />
          <Route path="activities" element={<DonorActivitiesWorkspace mode="activities" />} />
          <Route path="activities/work-packages" element={<DonorActivitiesWorkspace mode="work-packages" />} />
          <Route path="activities/milestones" element={<DonorActivitiesWorkspace mode="milestones" />} />
          <Route path="activities/deliverables" element={<DonorActivitiesWorkspace mode="deliverables" />} />
          <Route path="budget/approved" element={<DonorBudgetWorkspace mode="approved" />} />
          <Route path="budget/allocations" element={<DonorBudgetWorkspace mode="allocations" />} />
          <Route path="budget/expenditure" element={<DonorBudgetWorkspace mode="expenditure" />} />
          <Route path="budget/remaining" element={<DonorBudgetWorkspace mode="remaining" />} />
          <Route path="physical/targets" element={<DonorPhysicalWorkspace mode="targets" />} />
          <Route path="physical/accomplishments" element={<DonorPhysicalWorkspace mode="accomplishments" />} />
          <Route path="physical/indicators" element={<DonorPhysicalWorkspace mode="indicators" />} />
          <Route path="reports/quarterly" element={<DonorReportsWorkspace mode="quarterly" />} />
          <Route path="reports/midterm" element={<DonorReportsWorkspace mode="midterm" />} />
          <Route path="reports/annual" element={<DonorReportsWorkspace mode="annual" />} />
          <Route path="reports/financial" element={<DonorReportsWorkspace mode="financial" />} />
          <Route path="reports/physical" element={<DonorReportsWorkspace mode="physical" />} />
          <Route path="documents" element={<DonorDocumentsWorkspace />} />
          <Route path="analytics" element={<DonorAnalyticsWorkspace />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<DonorProfileWorkspace />} />
        </Route>
      </Route>

      {/* 7. INTERNAL AUDITOR / EVALUATOR */}
      <Route element={<ProtectedRoute allowedRoles={['AUDITOR']} />}>
        <Route path="/auditor" element={<PortalShell />}>
          <Route index element={<AuditorDashboard />} />
          <Route path="planning/schedule" element={<AuditorPlanningWorkspace mode="schedule" />} />
          <Route path="planning/assignments" element={<AuditorPlanningWorkspace mode="assignments" />} />
          <Route path="planning/scope" element={<AuditorPlanningWorkspace mode="scope" />} />
          <Route path="evaluation/plans" element={<AuditorEvaluationWorkspace mode="plans" />} />
          <Route path="evaluation/kpis" element={<AuditorEvaluationWorkspace mode="kpis" />} />
          <Route path="evaluation/objectives" element={<AuditorEvaluationWorkspace mode="objectives" />} />
          <Route path="evaluation/action-plans" element={<AuditorEvaluationWorkspace mode="action-plans" />} />
          <Route path="reports/submitted" element={<AuditorReportInspectionWorkspace mode="submitted" />} />
          <Route path="reports/approved" element={<AuditorReportInspectionWorkspace mode="approved" />} />
          <Route path="reports/historical" element={<AuditorReportInspectionWorkspace mode="historical" />} />
          <Route path="reports/versions" element={<AuditorReportInspectionWorkspace mode="versions" />} />
          <Route path="evidence" element={<AuditorEvidenceWorkspace mode="all" />} />
          <Route path="evidence/pending" element={<AuditorEvidenceWorkspace mode="pending" />} />
          <Route path="evidence/verified" element={<AuditorEvidenceWorkspace mode="verified" />} />
          <Route path="evidence/missing" element={<AuditorEvidenceWorkspace mode="missing" />} />
          <Route path="findings" element={<AuditorFindingsWorkspace mode="all" />} />
          <Route path="findings/create" element={<AuditorFindingsWorkspace mode="create" />} />
          <Route path="findings/critical" element={<AuditorFindingsWorkspace mode="critical" />} />
          <Route path="findings/resolved" element={<AuditorFindingsWorkspace mode="resolved" />} />
          <Route path="corrective/required" element={<AuditorCorrectiveActionsWorkspace mode="required" />} />
          <Route path="corrective/pending" element={<AuditorCorrectiveActionsWorkspace mode="pending" />} />
          <Route path="corrective/overdue" element={<AuditorCorrectiveActionsWorkspace mode="overdue" />} />
          <Route path="corrective/completed" element={<AuditorCorrectiveActionsWorkspace mode="completed" />} />
          <Route path="trail/activity" element={<AuditorTrailWorkspace mode="activity" />} />
          <Route path="trail/modifications" element={<AuditorTrailWorkspace mode="modifications" />} />
          <Route path="trail/approvals" element={<AuditorTrailWorkspace mode="approvals" />} />
          <Route path="reports/audit" element={<AuditorAuditReportsWorkspace />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<AuditorProfileWorkspace />} />
        </Route>
      </Route>

      {/* 8. STUDENT */}
      <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
        <Route path="/student" element={<PortalShell />}>
          <Route index element={<StudentDashboard />} />
          <Route path="plan/current" element={<StudentStrategicPlanWorkspace section="current" />} />
          <Route path="plan/pillars" element={<StudentStrategicPlanWorkspace section="pillars" />} />
          <Route path="plan/objectives" element={<StudentStrategicPlanWorkspace section="objectives" />} />
          <Route path="plan/priorities" element={<StudentStrategicPlanWorkspace section="priorities" />} />
          <Route path="plan/highlights" element={<StudentStrategicPlanWorkspace section="highlights" />} />
          <Route path="plan/archived" element={<StudentStrategicPlanWorkspace section="archived" />} />
          <Route path="surveys/active" element={<StudentSurveysWorkspace section="active" />} />
          <Route path="surveys/available" element={<StudentSurveysWorkspace section="available" />} />
          <Route path="surveys/responses" element={<StudentSurveysWorkspace section="responses" />} />
          <Route path="surveys/history" element={<StudentSurveysWorkspace section="history" />} />
          <Route path="suggestions/submit" element={<StudentSuggestionsWorkspace section="submit" />} />
          <Route path="suggestions" element={<StudentSuggestionsWorkspace section="my" />} />
          <Route path="suggestions/status" element={<StudentSuggestionsWorkspace section="status" />} />
          <Route path="suggestions/responded" element={<StudentSuggestionsWorkspace section="responded" />} />
          <Route path="community/consultations" element={<StudentCommunityWorkspace section="consultations" />} />
          <Route path="community/activities" element={<StudentCommunityWorkspace section="activities" />} />
          <Route path="community/events" element={<StudentCommunityWorkspace section="events" />} />
          <Route path="community/announcements" element={<StudentCommunityWorkspace section="announcements" />} />
          <Route path="announcements" element={<StudentCommunityWorkspace section="announcements" />} />
          <Route path="notifications" element={<NotificationsWorkspace />} />
          <Route path="profile" element={<StudentProfileWorkspace />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};
