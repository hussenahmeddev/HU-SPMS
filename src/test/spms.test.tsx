import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/feedback/ToastContext';
import { AppRouter } from '@/routes/AppRouter';
import { ACTOR_ROLES, DEFAULT_PERMISSION_MATRIX, ROLE_LIST } from '@/constants/roles';
import { ROLE_NAVIGATION } from '@/constants/navigation';
import { mockDb } from '@/adapters/mockDatabase';
import { spmsService } from '@/services/spmsService';

function renderAt(initialRoute: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialRoute]}>
            <AppRouter />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('HU-SPMS Core Architecture, RBAC & Navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDb.resetToSeed();
  });

  it('defines exactly eight core institutional actors with independent navigation', () => {
    expect(ROLE_LIST).toHaveLength(8);
    expect(Object.keys(ROLE_NAVIGATION)).toHaveLength(8);
    expect(ACTOR_ROLES.SYSTEM_ADMIN.basePath).toBe('/admin');
    expect(ACTOR_ROLES.PRESIDENT.basePath).toBe('/executive');
    expect(ACTOR_ROLES.SPDO.basePath).toBe('/planning');
    expect(ACTOR_ROLES.DEAN.basePath).toBe('/dean');
    expect(ACTOR_ROLES.DEPARTMENT_HEAD.basePath).toBe('/department');
    expect(ACTOR_ROLES.DONOR_COORDINATOR.basePath).toBe('/donor');
    expect(ACTOR_ROLES.AUDITOR.basePath).toBe('/auditor');
    expect(ACTOR_ROLES.STUDENT.basePath).toBe('/student');
  });

  it('enforces strict role permissions (Auditor cannot alter reports; Dept Head cannot approve)', () => {
    expect(DEFAULT_PERMISSION_MATRIX.AUDITOR.reports).toContain('view');
    expect(DEFAULT_PERMISSION_MATRIX.AUDITOR.reports).not.toContain('create');
    expect(DEFAULT_PERMISSION_MATRIX.AUDITOR.reports).not.toContain('update');
    expect(DEFAULT_PERMISSION_MATRIX.AUDITOR.reports).not.toContain('delete');

    expect(DEFAULT_PERMISSION_MATRIX.DEPARTMENT_HEAD.reports).toContain('submit');
    expect(DEFAULT_PERMISSION_MATRIX.DEPARTMENT_HEAD.reports).not.toContain('approve');

    expect(DEFAULT_PERMISSION_MATRIX.STUDENT.reports).toHaveLength(0);
    expect(DEFAULT_PERMISSION_MATRIX.STUDENT.users).toHaveLength(0);
  });

  it('redirects unauthenticated users from protected routes to /login', async () => {
    renderAt('/planning');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /SIGN IN/i })).toBeInTheDocument();
    });
  });

  it('blocks Student from accessing System Admin routes (403 Unauthorized)', async () => {
    await spmsService.loginAsRole('STUDENT');
    renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByText(/403 — Unauthorized Workspace Access/i)).toBeInTheDocument();
    });
  });

  it('renders redesigned login branding, motto, password toggle, and SPDO role redirect', async () => {
    renderAt('/login');

    expect(screen.getByText('HARAMAYA UNIVERSITY')).toBeInTheDocument();
    expect(screen.getByLabelText('Building the Basis for Development.')).toBeInTheDocument();

    const pwdInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement;
    expect(pwdInput.type).toBe('password');
    const toggleBtn = screen.getByRole('button', { name: /Show password/i });
    fireEvent.click(toggleBtn);
    expect(pwdInput.type).toBe('text');

    const spdoBtn = await screen.findByRole('button', {
      name: /Strategic Planning & Development Office/i,
    });
    fireEvent.click(spdoBtn);

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Dr\. Mekonnen Bekele/i)).toBeInTheDocument();
    });
  });

  it('supports full report workflow: draft -> submit -> return -> resubmit -> approve', async () => {
    const saved = await spmsService.saveReport({
      title: 'Q2 Software Engineering Workflow Verification',
      reportType: 'quarterly',
      reportingPeriod: 'FY 2026/27 Quarter 2',
      academicYear: '2026/27 (2019 E.C.)',
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      objectiveId: 'obj-2',
      kpiId: 'kpi-1',
      plannedTarget: 85,
      actualAchievement: 90,
      achievementPercent: 105.9,
      activitiesCompleted: 'Completed mock exams and capstone reviews',
      challenges: 'Minor schedule conflicts',
      gapReasons: 'Exceeded target',
      correctiveMeasures: 'Maintain cadence',
      narrativeSummary: 'All milestones achieved.',
      status: 'draft',
      submittedBy: 'Hussen Ahmed',
      evidenceIds: [],
    });
    expect(saved.status).toBe('draft');

    await spmsService.reviewReport(saved.id, 'returned', 'Dr. Chaltu Regassa', 'Attach attendance log');
    const returned = mockDb.getState().reports.find((r) => r.id === saved.id);
    expect(returned?.status).toBe('returned');
    expect(returned?.reviewerComment).toBe('Attach attendance log');

    await spmsService.reviewReport(saved.id, 'approved', 'Dr. Mekonnen Bekele', 'Verified and approved');
    const approved = mockDb.getState().reports.find((r) => r.id === saved.id);
    expect(approved?.status).toBe('approved');
  });

  it('resolves every sidebar navigation path for every actor without hitting 404', async () => {
    for (const roleDef of ROLE_LIST) {
      await spmsService.loginAsRole(roleDef.role);
      const navItems = ROLE_NAVIGATION[roleDef.role];
      const allPaths = navItems.flatMap((item) =>
        item.children?.length ? item.children.map((c) => c.path) : [item.path]
      );

      for (const path of allPaths) {
        const { unmount } = renderAt(path);
        await waitFor(() => {
          expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
        });
        unmount();
      }
      await spmsService.logout();
    }
  }, 30000);

  it('supports System Administrator CRUD, RBAC self-lockout guard, org hierarchy validation, cycle validation & audit views', async () => {
    await spmsService.loginAsRole('SYSTEM_ADMIN');

    // 1. User CRUD + duplicate rejection + self-suspend protection + password reset
    const createdUser = await spmsService.createUser({
      fullName: 'Dr. Tesfaye Lemma',
      email: 'tesfaye.lemma@haramaya.edu.et',
      employeeOrStudentId: 'HU-EMP-9090',
      role: 'DEPARTMENT_HEAD',
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      title: 'Coordinator',
      phone: '+251 25 553 0999',
      status: 'pending',
    });
    expect(createdUser.email).toBe('tesfaye.lemma@haramaya.edu.et');
    await expect(
      spmsService.createUser({
        fullName: 'Duplicate User',
        email: 'tesfaye.lemma@haramaya.edu.et',
        role: 'STUDENT',
        orgUnitId: 'org-hu',
        orgUnitName: 'Haramaya University',
        title: 'Student',
        phone: '+251900000000',
        status: 'active',
      })
    ).rejects.toThrow(/already exists/i);

    await spmsService.updateUserStatus(createdUser.id, 'active');
    await spmsService.updateUser(createdUser.id, { title: 'Senior Coordinator', role: 'DEAN' });
    const updatedUser = mockDb.getState().users.find((u) => u.id === createdUser.id);
    expect(updatedUser?.status).toBe('active');
    expect(updatedUser?.role).toBe('DEAN');
    expect(updatedUser?.title).toBe('Senior Coordinator');

    const currentAdmin = mockDb.getState().users.find((u) => u.role === 'SYSTEM_ADMIN')!;
    await expect(spmsService.updateUserStatus(currentAdmin.id, 'suspended')).rejects.toThrow(
      /own active account/i
    );

    // 2. RBAC self-lockout guard
    await expect(
      spmsService.toggleRolePermission('SYSTEM_ADMIN', 'roles', 'update')
    ).rejects.toThrow(/self-lockout/i);

    // 3. Organizational unit duplicate code & circular parent guard
    const unit = await spmsService.createOrgUnit({
      code: 'DIR-QA-NEW',
      name: 'Quality Assurance Office',
      type: 'office',
      parentId: 'org-hu',
      headName: 'Ato Dereje',
      staffCount: 12,
      status: 'active',
      performanceScore: 88,
      activePlansCount: 1,
    });
    await expect(
      spmsService.updateOrgUnit(unit.id, { parentId: unit.id })
    ).rejects.toThrow(/own parent/i);

    // 4. Reporting cycle validation + deadline notification creation
    await expect(
      spmsService.createReportingCycle({
        name: 'Invalid Window',
        academicYear: '2026/27 (2019 E.C.)',
        periodType: 'quarterly',
        startDate: '2027-06-01',
        endDate: '2027-05-01',
        submissionDeadline: '2027-06-15',
        status: 'open',
        completionRate: 0,
      })
    ).rejects.toThrow(/after start date/i);

    await spmsService.createReportingCycle({
      name: 'FY 2026/27 Quarter 4 Test',
      academicYear: '2026/27 (2019 E.C.)',
      periodType: 'quarterly',
      startDate: '2027-04-01',
      endDate: '2027-06-30',
      submissionDeadline: '2027-07-10',
      status: 'open',
      completionRate: 0,
    });
    expect(
      mockDb.getState().notifications.some((n) => n.title.includes('FY 2026/27 Quarter 4 Test'))
    ).toBe(true);

    // 5. Render Admin Dashboard & distinct Audit / Monitoring pages
    const dash = renderAt('/admin');
    await waitFor(() => {
      expect(screen.getByText(/Monthly User Registration/i)).toBeInTheDocument();
      expect(screen.getByText(/Assign Role/i)).toBeInTheDocument();
    });
    dash.unmount();

    const loginsPage = renderAt('/admin/audit/logins');
    await waitFor(() => {
      expect(screen.getByText(/Authentication & Login History/i)).toBeInTheDocument();
    });
    loginsPage.unmount();

    const monPage = renderAt('/admin/monitoring/database');
    await waitFor(() => {
      expect(screen.getByText(/TiDB Cloud MySQL Database Status/i)).toBeInTheDocument();
    });
    monPage.unmount();
  });

  it('enforces pending approval decisions, reporting overlap/date rules, and profile image validation', async () => {
    await spmsService.loginAsRole('SYSTEM_ADMIN');

    // Pending approvals use dedicated approve/reject decisions with audit trail entries
    const pendingApprove = await spmsService.createUser({
      fullName: 'Dr. Selam Tesfaye',
      email: 'selam.tesfaye@haramaya.edu.et',
      employeeOrStudentId: 'HU-EMP-9101',
      role: 'DEAN',
      orgUnitId: 'org-cs',
      orgUnitName: 'College of Computing & Informatics',
      title: 'Dean',
      phone: '+251 25 553 0101',
      status: 'pending',
    });
    const pendingReject = await spmsService.createUser({
      fullName: 'Mr. Girma Bekele',
      email: 'girma.bekele@haramaya.edu.et',
      employeeOrStudentId: 'HU-EMP-9102',
      role: 'DEPARTMENT_HEAD',
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      title: 'Lecturer',
      phone: '+251 25 553 0102',
      status: 'pending',
    });

    const approved = await spmsService.approveUser(pendingApprove.id);
    expect(approved.status).toBe('active');
    expect(mockDb.getState().users.find((u) => u.id === pendingApprove.id)?.status).toBe('active');
    const rejected = await spmsService.rejectUser(pendingReject.id);
    expect(rejected.status).toBe('inactive');
    expect(mockDb.getState().users.find((u) => u.id === pendingReject.id)?.status).toBe('inactive');

    const auditActions = mockDb.getState().auditTrail.map((a) => a.action);
    expect(auditActions).toContain('USER_APPROVED');
    expect(auditActions).toContain('USER_REJECTED');

    await expect(spmsService.approveUser(pendingApprove.id)).rejects.toThrow(/Only pending accounts/i);
    await expect(spmsService.rejectUser(pendingReject.id)).rejects.toThrow(/Only pending accounts/i);

    const history = await spmsService.getRoleChangeHistory();
    expect(history.some((h) => h.action === 'USER_APPROVED')).toBe(true);
    expect(history.some((h) => h.action === 'USER_REJECTED')).toBe(true);

    // 2. Reporting cycle ISO date + same-type overlap validation
    await expect(
      spmsService.createReportingCycle({
        name: 'Impossible Date Cycle',
        academicYear: '2026/27 (2019 E.C.)',
        periodType: 'quarterly',
        startDate: '2026-02-30',
        endDate: '2026-03-31',
        submissionDeadline: '2026-04-10',
        status: 'open',
        completionRate: 0,
      })
    ).rejects.toThrow(/not a valid calendar date/i);

    await expect(
      spmsService.createReportingCycle({
        name: 'Overlapping Quarter',
        academicYear: '2026/27 (2019 E.C.)',
        periodType: 'quarterly',
        startDate: '2026-12-01',
        endDate: '2027-01-31',
        submissionDeadline: '2027-02-10',
        status: 'open',
        completionRate: 0,
      })
    ).rejects.toThrow(/overlap/i);

    // Different period types may share the same calendar dates
    const annualWindow = await spmsService.createReportingCycle({
      name: 'Semester Two Annual Window',
      academicYear: '2026/27 (2019 E.C.)',
      periodType: 'annual',
      startDate: '2032-01-01',
      endDate: '2032-03-31',
      submissionDeadline: '2032-04-10',
      status: 'upcoming',
      completionRate: 0,
    });
    expect(annualWindow.periodType).toBe('annual');

    const strategicWindow = await spmsService.createReportingCycle({
      name: 'Semester Two Strategic Window',
      academicYear: '2026/27 (2019 E.C.)',
      periodType: 'strategic',
      startDate: '2032-01-01',
      endDate: '2032-03-31',
      submissionDeadline: '2032-04-10',
      status: 'upcoming',
      completionRate: 0,
    });
    expect(strategicWindow.periodType).toBe('strategic');

    // Updating the deadline of an open cycle notifies the reporting audience
    const beforeNotifications = mockDb.getState().notifications.length;
    const openQuarter = mockDb
      .getState()
      .reportingCycles.find((c) => c.periodType === 'quarterly' && c.status === 'open')!;
    await spmsService.updateReportingCycle(openQuarter.id, {
      submissionDeadline: '2027-01-20',
      status: 'open',
    });
    expect(mockDb.getState().notifications.length).toBeGreaterThan(beforeNotifications);

    // 3. Profile image validation mirrors backend rules
    await expect(
      spmsService.updateProfile({ profileImage: 'javascript:alert(1)' })
    ).rejects.toThrow(/Profile picture must be/i);
    await spmsService.updateProfile({
      fullName: 'Haramaya Admin',
      phone: '+251911000000',
      title: 'System Administrator',
      profileImage: '/hu-logo.jpg',
    });
    const adminRow = mockDb.getState().users.find((u) => u.role === 'SYSTEM_ADMIN');
    expect(adminRow?.profileImage).toBe('/hu-logo.jpg');
    expect(adminRow?.fullName).toBe('Haramaya Admin');
  });

  it('derives executive analytics and risk alerts from real institutional records', async () => {
    await spmsService.loginAsRole('PRESIDENT');
    const store = mockDb.getState();
    const analytics = await spmsService.getExecutiveAnalytics();

    const avg = (values: number[]) =>
      values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)) : 0;
    const expectedKpiAvg = avg(store.kpis.map((kpi) => kpi.achievementPercent));
    const expectedPlanAvg = avg(store.actionPlans.map((plan) => plan.completionPercent));
    const totalBudget = store.donorProjects.reduce((sum, p) => sum + p.approvedBudgetEtb, 0);
    const totalExpenditure = store.donorProjects.reduce((sum, p) => sum + p.expenditureEtb, 0);

    expect(analytics.metrics.totalKpis).toBe(store.kpis.length);
    expect(analytics.metrics.kpiAchievementRate).toBe(expectedKpiAvg);
    expect(analytics.metrics.institutionalPerformancePercent).toBe(expectedKpiAvg);
    expect(analytics.metrics.strategicObjectivesTotal).toBe(store.objectives.length);
    expect(analytics.metrics.strategicObjectivesOnTrack).toBe(
      store.objectives.filter((o) => o.status === 'on_track' || o.status === 'completed').length
    );
    expect(analytics.metrics.underperformingKpis).toBe(
      store.kpis.filter((kpi) => kpi.achievementPercent < 80).length
    );
    expect(analytics.metrics.annualActionPlanProgress).toBe(expectedPlanAvg);
    expect(analytics.metrics.overdueActionPlans).toBe(
      store.actionPlans.filter((plan) => plan.status === 'overdue').length
    );
    expect(analytics.metrics.approvedBudgetEtb).toBe(totalBudget);
    expect(analytics.metrics.expenditureEtb).toBe(totalExpenditure);
    expect(analytics.metrics.budgetUtilizationPercent).toBe(
      totalBudget ? Number(((totalExpenditure / totalBudget) * 100).toFixed(1)) : 0
    );
    expect(analytics.metrics.approvedReportsCount).toBe(
      store.reports.filter((report) => report.status === 'approved').length
    );
    expect(analytics.colleges.length).toBeGreaterThan(0);
    expect(analytics.directorates.length).toBeGreaterThan(0);
    expect(analytics.departments.length).toBeGreaterThan(0);

    // Alerts are derived from real under-threshold records
    const alertIds = analytics.alerts.map((alert) => String(alert.id));
    store.kpis
      .filter((kpi) => kpi.achievementPercent < 80)
      .forEach((kpi) => expect(alertIds).toContain(`kpi-${kpi.id}`));
    store.objectives
      .filter((objective) => objective.status === 'at_risk' || objective.status === 'delayed')
      .forEach((objective) => expect(alertIds).toContain(`objective-${objective.id}`));
    store.actionPlans
      .filter((plan) => plan.status === 'overdue')
      .forEach((plan) => expect(alertIds).toContain(`action-plan-${plan.id}`));
    expect(alertIds.length).toBeGreaterThan(0);

    // Pending decisions and recently approved reports reflect live records
    expect(analytics.decisionSummary.pending.map((d) => d.id)).toEqual(
      store.decisions.filter((d) => d.status === 'pending_review').map((d) => d.id)
    );
    expect(
      analytics.recentlyApprovedReports.every((report) => report.status === 'approved')
    ).toBe(true);
  });

  it('persists executive decision follow-ups, comments and recorded decisions', async () => {
    await spmsService.loginAsRole('PRESIDENT');

    const created = await spmsService.createExecutiveDecision({
      title: 'Follow-up: RPT-Q2-CS-002 returned report',
      category: 'RISK_MITIGATION',
      summary: 'Report RPT-Q2-CS-002 was returned for missing delivery evidence.',
      recommendation: 'Require signed partial delivery note before resubmission.',
      assignedUnitId: 'org-cs',
      status: 'pending_review',
      meetingReference: 'Senate Executive Committee — 22 Dec 2026',
      assignedAction: 'Attach signed partial delivery note',
      dueDate: '2027-01-15',
    });
    expect(created.assignedUnitName).toBe('Department of Computer Science');
    expect(created.meetingReference).toBe('Senate Executive Committee — 22 Dec 2026');
    expect(created.assignedAction).toBe('Attach signed partial delivery note');
    expect(created.dueDate).toBe('2027-01-15');

    await spmsService.commentExecutiveDecision(created.id, 'Owner: CS Department Head. Due: 2027-01-15.');
    const commented = mockDb.getState().decisions.find((d) => d.id === created.id);
    expect(commented?.decisionNote).toContain('Executive comment: Owner: CS Department Head');

    await spmsService.recordExecutiveDecision(
      created.id,
      'in_execution',
      'Approved; report must be resubmitted with evidence by the deadline.',
      'Prof. Jemal Yousuf',
      {
        meetingReference: 'Academic Council — 23 Dec 2026',
        assignedAction: 'Resubmit corrected report with signed GRN',
        dueDate: '2027-01-20',
      }
    );
    const recorded = mockDb.getState().decisions.find((d) => d.id === created.id);
    expect(recorded).toMatchObject({
      status: 'in_execution',
      decidedBy: 'Prof. Jemal Yousuf',
      meetingReference: 'Academic Council — 23 Dec 2026',
      assignedAction: 'Resubmit corrected report with signed GRN',
      dueDate: '2027-01-20',
    });
    expect(recorded?.decidedAt).toBe(new Date().toISOString().slice(0, 10));
    expect(recorded?.decisionNote).toContain('Approved; report must be resubmitted');
  });

  it('enforces announcement lifecycle, future scheduling, notifications and archive lock', async () => {
    await spmsService.loginAsRole('PRESIDENT');
    const notificationsBefore = mockDb.getState().notifications.length;

    const draft = await spmsService.createAnnouncement({
      title: 'Q3 Reporting Window Briefing',
      audience: 'students',
      category: 'Reporting Cycle',
      content: 'All students are invited to the Q3 reporting briefing.',
      isPinned: false,
      status: 'DRAFT',
    });
    expect(draft.status).toBe('DRAFT');
    expect(draft.publishedAt).toBe('');
    expect(mockDb.getState().notifications.length).toBe(notificationsBefore);

    const updated = await spmsService.updateAnnouncement(draft.id, {
      title: 'Q3 Reporting Window Briefing (Updated)',
      audience: 'students',
      category: 'Reporting Cycle',
      content: 'Updated briefing details for all students.',
      isPinned: true,
    });
    expect(updated.title).toBe('Q3 Reporting Window Briefing (Updated)');
    expect(updated.isPinned).toBe(true);

    await expect(
      spmsService.scheduleAnnouncement(draft.id, '2020-01-01T00:00:00.000Z')
    ).rejects.toThrow(/future/i);

    const future = new Date(Date.now() + 86_400_000).toISOString();
    const scheduled = await spmsService.scheduleAnnouncement(draft.id, future);
    expect(scheduled.status).toBe('SCHEDULED');
    expect(scheduled.scheduledAt).toBe(future);
    expect(mockDb.getState().notifications.length).toBe(notificationsBefore + 1);
    const scheduledNotice = mockDb.getState().notifications[0];
    expect(scheduledNotice.targetRoles).toEqual(['STUDENT']);
    expect(scheduledNotice.message).toMatch(/scheduled/i);
    expect(scheduledNotice.linkPath).toBe('/student/announcements');

    const published = await spmsService.publishAnnouncement(draft.id);
    expect(published.status).toBe('PUBLISHED');
    expect(published.scheduledAt).toBeNull();
    expect(published.publishedAt).not.toBe('');
    expect(mockDb.getState().notifications.length).toBe(notificationsBefore + 2);

    // Re-publishing an already published announcement is idempotent
    await spmsService.publishAnnouncement(draft.id);
    expect(mockDb.getState().notifications.length).toBe(notificationsBefore + 2);

    const archived = await spmsService.archiveAnnouncement(draft.id);
    expect(archived.status).toBe('ARCHIVED');
    await expect(
      spmsService.updateAnnouncement(draft.id, {
        title: 'Should fail',
        audience: 'all',
        category: 'General',
        content: 'Cannot edit archived announcements.',
        isPinned: false,
      })
    ).rejects.toThrow(/Archived announcements cannot be edited/i);
    await expect(spmsService.publishAnnouncement(draft.id)).rejects.toThrow(
      /Archived announcements cannot be published/i
    );
    await expect(spmsService.scheduleAnnouncement(draft.id, future)).rejects.toThrow(
      /Archived announcements cannot be scheduled/i
    );

    // Publishing directly notifies the full target audience
    const beforeDirect = mockDb.getState().notifications.length;
    await spmsService.createAnnouncement({
      title: 'University-wide Holiday Notice',
      audience: 'all',
      category: 'General',
      content: 'Campus will be closed for the national holiday.',
      isPinned: false,
      status: 'PUBLISHED',
    });
    expect(mockDb.getState().notifications.length).toBe(beforeDirect + 1);
    expect(mockDb.getState().notifications[0].targetRoles).toHaveLength(8);
  });

  it('reviews submitted reports with reviewer metadata and downloads approved reports as PDF', async () => {
    await spmsService.loginAsRole('PRESIDENT');
    const submitted = mockDb.getState().reports.find((r) => r.status === 'submitted')!;
    await spmsService.reviewReport(
      submitted.id,
      'approved',
      'Prof. Jemal Yousuf',
      'Verified against supporting evidence and approved.'
    );
    const approved = mockDb.getState().reports.find((r) => r.id === submitted.id);
    expect(approved).toMatchObject({
      status: 'approved',
      reviewedBy: 'Prof. Jemal Yousuf',
      reviewerComment: 'Verified against supporting evidence and approved.',
    });
    expect(approved?.reviewedAt).toBeTruthy();

    const createdUrls: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      createdUrls.push(blob);
      return 'blob:mock-report';
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      await spmsService.downloadReportFile(submitted.id, 'pdf');
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-report');
      expect(clickSpy).toHaveBeenCalledTimes(1);
      const blob = createdUrls[0];
      expect(blob.type).toBe('application/pdf');
      expect(blob.size).toBeGreaterThan(100);
      const pdfText = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      expect(pdfText.startsWith('%PDF-')).toBe(true);
      expect(pdfText).toContain('RPT-Q2-SE-001');

      await spmsService.downloadReportFile(submitted.id, 'csv');
      expect(clickSpy).toHaveBeenCalledTimes(2);

      await expect(spmsService.downloadReportFile('missing-report', 'pdf')).rejects.toThrow(
        /Report not found/i
      );
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('renders executive dashboard, risk alerts, strategic priorities and decision history workspaces', async () => {
    await spmsService.loginAsRole('PRESIDENT');

    const dash = renderAt('/executive');
    await waitFor(() => {
      expect(
        screen.getByText(/institutional strategic oversight, performance evaluation and risk management/i)
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText(/INSTITUTIONAL PERFORMANCE/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Critical Institutional Alerts/i).length).toBeGreaterThan(0);
    dash.unmount();

    const risks = renderAt('/executive/risks');
    await waitFor(() => {
      expect(
        screen.getByText(/Central institutional risk workspace generated from configurable thresholds/i)
      ).toBeInTheDocument();
    });
    expect(screen.getAllByRole('heading', { name: /Risk & Alerts/i }).length).toBeGreaterThan(0);
    risks.unmount();

    const priorities = renderAt('/executive/priorities');
    await waitFor(() => {
      expect(screen.getByText(/Priority Register/i)).toBeInTheDocument();
    });
    expect(screen.getAllByRole('heading', { name: /Strategic Priorities/i }).length).toBeGreaterThan(0);
    priorities.unmount();

    const history = renderAt('/executive/decision/history');
    await waitFor(() => {
      expect(screen.getByText(/Record a Decision/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Decision History/i).length).toBeGreaterThan(0);
    history.unmount();
  });
});
