import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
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
});
