import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/feedback/ToastContext';
import { AppRouter } from '@/routes/AppRouter';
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

describe('HU-SPMS Actor 4: College Dean / Directorate Head Workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDb.resetToSeed();
  });

  it('renders the scoped Dean dashboard with real college metrics, analytics charts and required panels', async () => {
    await spmsService.loginAsRole('DEAN');
    renderAt('/dean');

    await waitFor(
      () => {
        expect(screen.getAllByText(/Assigned Objectives/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.getAllByText(/Total Departments/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Overall Unit Performance/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Department KPI Achievement/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Pending Reviews/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Returned Reports/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Overdue Activities/i).length).toBeGreaterThan(0);

    // Analytics charts
    expect(screen.getByText(/Department Performance/i)).toBeInTheDocument();
    expect(screen.getByText(/KPI Achievement by Department/i)).toBeInTheDocument();
    expect(screen.getByText(/Quarterly Performance/i)).toBeInTheDocument();
    expect(screen.getByText(/Action Plan Completion/i)).toBeInTheDocument();
    expect(screen.getByText(/Reporting Completion/i)).toBeInTheDocument();

    // Required panels
    expect(screen.getByText(/Upcoming Deadlines/i)).toBeInTheDocument();
    expect(screen.getByText(/Underperforming Departments/i)).toBeInTheDocument();
    expect(screen.getByText(/Critical KPI Deviations/i)).toBeInTheDocument();
    expect(screen.getByText(/Overdue Department Activities/i)).toBeInTheDocument();
    expect(screen.getByText(/Pending Submissions/i)).toBeInTheDocument();
    expect(screen.getByText(/Org Performance Alerts/i)).toBeInTheDocument();
    expect(screen.getByText(/Recent Activities/i)).toBeInTheDocument();
    expect(screen.getByText(/Export Dashboard CSV/i)).toBeInTheDocument();

    // Scoped to the Dean's college only; other colleges' units never appear.
    expect(screen.queryByText(/College of Agriculture and Environmental Sciences/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Department of Agricultural Economics/i)).not.toBeInTheDocument();
  });

  it('renders every Dean workspace route with scoped data and never exposes other colleges', async () => {
    await spmsService.loginAsRole('DEAN');
    const routes: Array<[string, RegExp]> = [
      ['/dean/unit/profile', /My Organizational Unit/i],
      ['/dean/unit/structure', /My Organizational Unit/i],
      ['/dean/unit/departments', /My Organizational Unit/i],
      ['/dean/unit/staff', /My Organizational Unit/i],
      ['/dean/objectives', /Strategic Objectives/i],
      ['/dean/objectives/details', /Strategic Objectives/i],
      ['/dean/objectives/progress', /Strategic Objectives/i],
      ['/dean/action-plans', /Action Plans/i],
      ['/dean/action-plans/activities', /Action Plans/i],
      ['/dean/action-plans/milestones', /Action Plans/i],
      ['/dean/action-plans/progress', /Action Plans/i],
      ['/dean/departments', /Department Management/i],
      ['/dean/departments/details', /Department Management/i],
      ['/dean/departments/performance', /Department Management/i],
      ['/dean/departments/reporting', /Department Management/i],
      ['/dean/kpis', /KPI Monitoring/i],
      ['/dean/kpis/targets', /KPI Monitoring/i],
      ['/dean/kpis/actuals', /KPI Monitoring/i],
      ['/dean/kpis/history', /KPI Monitoring/i],
      ['/dean/reports/submissions', /Performance Reports/i],
      ['/dean/reports/pending', /Performance Reports/i],
      ['/dean/reports/returned', /Performance Reports/i],
      ['/dean/reports/consolidated', /Performance Reports/i],
      ['/dean/reports/approved', /Performance Reports/i],
      ['/dean/evidence', /Evidence & Documents/i],
      ['/dean/analytics', /Performance Analytics/i],
    ];

    for (const [route, pattern] of routes) {
      const view = renderAt(route);
      await waitFor(
        () => {
          expect(screen.getAllByText(pattern).length).toBeGreaterThan(0);
        },
        { timeout: 8000 }
      );
      expect(screen.queryByText(/Page Not Found|404 Not Found/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Department of Agricultural Economics/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/College of Agriculture and Environmental Sciences/i)).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('shows only assigned CCI departments and staff in the unit workspaces', async () => {
    await spmsService.loginAsRole('DEAN');

    const depts = renderAt('/dean/departments');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Department of Software Engineering/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.getAllByText(/Department of Computer Science/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Department of Information Systems/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Department of Agricultural Economics/i)).not.toBeInTheDocument();
    depts.unmount();

    const staff = renderAt('/dean/unit/staff');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Hussen Ahmed/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/Dr\. Feyisa Tolera/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Dr\. Chaltu Regassa/i).length).toBeGreaterThan(0);
    staff.unmount();
  });

  it('filters department analytics interactively and reflects the chosen department', async () => {
    await spmsService.loginAsRole('DEAN');
    renderAt('/dean/analytics');

    await waitFor(
      () => {
        expect(screen.getAllByText(/Department Comparison & Drill-Down/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    const select = screen.getByLabelText('Department');
    fireEvent.change(select, { target: { value: 'org-cs' } });
    await waitFor(() => {
      expect(screen.getAllByText(/Department: Department of Computer Science/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Drill-down active:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Department of Computer Science/i).length).toBeGreaterThan(0);
  });

  it('records objective progress within scope with management comments, status recalculation and audit trail', async () => {
    await spmsService.loginAsRole('DEAN');
    await spmsService.updateObjectiveProgress('obj-1', 88, 'Strong progress on digital learning rollout');

    const objective = mockDb.getState().objectives.find((o) => o.id === 'obj-1');
    expect(objective).toMatchObject({
      achievementPercent: 88,
      status: 'on_track',
      managementComment: 'Strong progress on digital learning rollout',
      progressUpdatedBy: 'Dr. Chaltu Regassa',
    });
    expect(objective?.progressUpdatedAt).toBeTruthy();
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'OBJECTIVE_PROGRESS_UPDATED',
      entityId: 'obj-1',
    });
    expect(mockDb.getState().notifications[0].targetRoles).toContain('DEPARTMENT_HEAD');

    await spmsService.updateObjectiveProgress('obj-1', 100);
    expect(mockDb.getState().objectives.find((o) => o.id === 'obj-1')?.status).toBe('completed');
    await spmsService.updateObjectiveProgress('obj-1', 60);
    expect(mockDb.getState().objectives.find((o) => o.id === 'obj-1')?.status).toBe('delayed');

    await expect(spmsService.updateObjectiveProgress('obj-1', 70, 'x')).rejects.toThrow(
      /at least 3 characters/i
    );
    await expect(spmsService.updateObjectiveProgress('missing-objective', 70)).rejects.toThrow(
      /not found/i
    );
  });

  it('sends activity feedback with validated comments, audit trail and department notifications', async () => {
    await spmsService.loginAsRole('DEAN');
    await spmsService.sendActivityFeedback(
      'act-3',
      'corrective_action',
      'Submit a revised completion timeline by Friday'
    );

    const activity = mockDb.getState().activities.find((a) => a.id === 'act-3');
    expect(activity).toMatchObject({
      feedbackType: 'corrective_action',
      managerComment: 'Submit a revised completion timeline by Friday',
      feedbackBy: 'Dr. Chaltu Regassa',
    });
    expect(activity?.feedbackAt).toBeTruthy();
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'ACTIVITY_CORRECTIVE_ACTION',
      entityId: 'act-3',
    });
    expect(mockDb.getState().notifications[0].targetRoles).toContain('DEPARTMENT_HEAD');

    await spmsService.sendActivityFeedback('act-3', 'progress_update', 'Share weekly progress updates');
    expect(mockDb.getState().activities.find((a) => a.id === 'act-3')).toMatchObject({
      feedbackType: 'progress_update',
      managerComment: 'Share weekly progress updates',
    });
    expect(mockDb.getState().auditTrail[0].action).toBe('ACTIVITY_UPDATE_REQUESTED');

    await expect(
      spmsService.sendActivityFeedback('act-3', 'progress_update', 'no')
    ).rejects.toThrow(/at least 5 characters/i);
    await expect(
      spmsService.sendActivityFeedback('missing-activity', 'progress_update', 'Valid comment text')
    ).rejects.toThrow(/not found/i);
  });

  it('returns and validates KPI measurements with comments, recomputing KPI actuals and locks validated rows', async () => {
    await spmsService.loginAsRole('DEAN');
    const baseline = mockDb.getState().kpis.find((k) => k.id === 'kpi-1')?.baselineValue;

    await expect(
      spmsService.validateKpiMeasurement('kpi-1', 'returned', '', 'km-2')
    ).rejects.toThrow(/at least 5 characters/i);

    await spmsService.validateKpiMeasurement(
      'kpi-1',
      'returned',
      'Recompute cohort denominator and attach the moderation sheet',
      'km-2'
    );
    expect(mockDb.getState().kpiMeasurements.find((m) => m.id === 'km-2')).toMatchObject({
      verificationStatus: 'returned',
      verifiedBy: 'Dr. Chaltu Regassa',
      reviewComment: 'Recompute cohort denominator and attach the moderation sheet',
    });
    expect(mockDb.getState().kpis.find((k) => k.id === 'kpi-1')?.currentActual).toBe(baseline);
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'KPI_ACTUAL_RETURNED',
      entityId: 'kpi-1',
    });
    expect(mockDb.getState().notifications[0].targetRoles).toContain('DEPARTMENT_HEAD');

    await spmsService.validateKpiMeasurement(
      'kpi-1',
      'validated',
      'Verified with corrected moderation sheet',
      'km-2'
    );
    expect(mockDb.getState().kpiMeasurements.find((m) => m.id === 'km-2')?.verificationStatus).toBe(
      'validated'
    );
    expect(mockDb.getState().kpis.find((k) => k.id === 'kpi-1')).toMatchObject({
      currentActual: 91.5,
      achievementPercent: 107.6,
      status: 'exceeding',
    });
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'KPI_ACTUAL_VALIDATED',
      entityId: 'kpi-1',
    });

    await expect(
      spmsService.validateKpiMeasurement('kpi-1', 'validated', 'Again', 'km-2')
    ).rejects.toThrow(/already been validated/i);
  });

  it('reviews, approves, consolidates reports and preserves review history', async () => {
    await spmsService.loginAsRole('DEAN');

    await spmsService.reviewReport('rep-1', 'under_review', 'Dr. Chaltu Regassa', 'Reviewing the evidence pack');
    await spmsService.reviewReport(
      'rep-1',
      'approved',
      'Dr. Chaltu Regassa',
      'Verified against supporting evidence and approved'
    );
    const approved = mockDb.getState().reports.find((r) => r.id === 'rep-1');
    expect(approved).toMatchObject({
      status: 'approved',
      finalized: true,
      reviewedBy: 'Dr. Chaltu Regassa',
      reviewerComment: 'Verified against supporting evidence and approved',
    });
    expect(approved?.reviewedAt).toBeTruthy();
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'REPORT_APPROVED',
      entityId: 'rep-1',
    });
    expect(mockDb.getState().notifications[0].targetRoles).toEqual(
      expect.arrayContaining(['SPDO', 'DEPARTMENT_HEAD'])
    );

    const approvedHistory = await spmsService.getReportHistory('rep-1');
    expect(approvedHistory.reportId).toBe('rep-1');
    expect(approvedHistory.versions.length).toBeGreaterThanOrEqual(1);
    expect(approvedHistory.versions[0].status).toBe('approved');
    expect(approvedHistory.reviews.some((r) => r.decision === 'approved')).toBe(true);
    expect(approvedHistory.reviews.some((r) => r.decision === 'under_review')).toBe(true);

    const beforeCount = mockDb.getState().reports.length;
    const consolidated = await spmsService.consolidateReports({
      sourceReportIds: ['rep-1', 'rep-4'],
      title: 'CCI Q2 Consolidated Performance Report',
      reportType: 'quarterly',
      reportingPeriod: 'FY 2026/27 Quarter 2',
      objectiveId: 'obj-2',
      kpiId: 'kpi-1',
      narrativeSummary: 'Consolidated college Q2 results across departments.',
    });
    const sources = mockDb.getState().reports.filter((r) => ['rep-1', 'rep-4'].includes(r.id));
    expect(consolidated).toMatchObject({
      status: 'submitted',
      reportType: 'quarterly',
      orgUnitId: 'org-cci',
      consolidatedFrom: ['rep-1', 'rep-4'],
      version: 1,
      narrativeSummary: 'Consolidated college Q2 results across departments.',
    });
    expect(consolidated.plannedTarget).toBe(sources.reduce((sum, r) => sum + r.plannedTarget, 0));
    expect(consolidated.actualAchievement).toBe(
      sources.reduce((sum, r) => sum + r.actualAchievement, 0)
    );
    expect(mockDb.getState().reports.length).toBe(beforeCount + 1);
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'REPORT_CONSOLIDATED',
      entityId: consolidated.id,
    });
    expect(mockDb.getState().notifications[0].targetRoles).toContain('SPDO');

    const consolidatedHistory = await spmsService.getReportHistory(consolidated.id);
    expect(consolidatedHistory.versions[0]).toMatchObject({
      versionNumber: 1,
      status: 'submitted',
    });

    await expect(
      spmsService.consolidateReports({
        sourceReportIds: [],
        title: 'Empty consolidation',
        reportType: 'quarterly',
        reportingPeriod: 'FY 2026/27 Quarter 2',
        objectiveId: 'obj-2',
        kpiId: 'kpi-1',
      })
    ).rejects.toThrow(/at least one/i);
  });

  it('uploads versioned evidence, verifies/rejects with comments and downloads a secure PDF', async () => {
    await spmsService.loginAsRole('DEAN');
    const baseEvidence = {
      title: 'Exit Exam Moderation Sheet',
      fileType: 'application/pdf',
      fileSizeKb: 240,
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      uploadedBy: 'Dr. Chaltu Regassa',
      reportId: 'rep-1',
      objectiveId: 'obj-2',
      kpiId: 'kpi-1',
      periodLabel: 'FY 2026/27 Q2',
      description: 'Signed moderation sheet for Q2 exit exam',
    };

    const v1 = await spmsService.uploadEvidence({
      ...baseEvidence,
      fileName: 'moderation-v1.pdf',
      notes: 'Initial upload',
    });
    expect(v1).toMatchObject({ version: 1, verificationStatus: 'pending' });
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'EVIDENCE_UPLOADED',
      entityId: v1.id,
    });

    const v2 = await spmsService.uploadEvidence({
      ...baseEvidence,
      fileName: 'moderation-v2.pdf',
      notes: 'Resubmitted with corrections',
    });
    expect(v2.version).toBe(2);
    expect(v2.versionHistory).toHaveLength(1);
    expect(v2.versionHistory?.[0]).toMatchObject({
      version: 1,
      fileName: 'moderation-v1.pdf',
      uploadedBy: 'Dr. Chaltu Regassa',
    });

    await expect(
      spmsService.verifyEvidence(v2.id, 'rejected', 'Dr. Chaltu Regassa', '')
    ).rejects.toThrow(/at least 5 characters/i);

    await spmsService.verifyEvidence(v2.id, 'rejected', 'Dr. Chaltu Regassa', 'Missing examiner signature');
    let stored = mockDb.getState().evidence.find((e) => e.id === v2.id);
    expect(stored).toMatchObject({
      verificationStatus: 'rejected',
      verifiedBy: 'Dr. Chaltu Regassa',
      reviewComment: 'Missing examiner signature',
    });
    expect(stored?.verifiedAt).toBeTruthy();
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'EVIDENCE_REJECTED',
      entityId: v2.id,
    });
    expect(mockDb.getState().notifications[0].targetRoles).toContain('DEPARTMENT_HEAD');

    await spmsService.verifyEvidence(v2.id, 'verified', 'Dr. Chaltu Regassa', 'Signature confirmed on resubmission');
    stored = mockDb.getState().evidence.find((e) => e.id === v2.id);
    expect(stored).toMatchObject({
      verificationStatus: 'verified',
      verifiedBy: 'Dr. Chaltu Regassa',
      reviewComment: 'Signature confirmed on resubmission',
    });
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'EVIDENCE_VERIFIED',
      entityId: v2.id,
    });

    const createdUrls: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      createdUrls.push(blob);
      return 'blob:mock-evidence';
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      await spmsService.downloadEvidenceFile(v2.id);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-evidence');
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
      expect(pdfText).toContain('Exit Exam Moderation Sheet');
      expect(pdfText).toContain('moderation-v2.pdf');
      expect(pdfText).toContain('v1: moderation-v1.pdf');

      await expect(spmsService.downloadEvidenceFile('missing-evidence')).rejects.toThrow(/not found/i);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('updates permitted organizational unit profile details with audit logging', async () => {
    await spmsService.loginAsRole('DEAN');
    await spmsService.updateOrgUnit('org-cci', {
      name: 'College of Computing and Informatics',
      headName: 'Dr. Chaltu Regassa (Dean)',
      staffCount: 220,
    });
    const unit = mockDb.getState().orgUnits.find((u) => u.id === 'org-cci');
    expect(unit).toMatchObject({
      name: 'College of Computing and Informatics',
      headName: 'Dr. Chaltu Regassa (Dean)',
      staffCount: 220,
    });
    expect(mockDb.getState().auditTrail[0]).toMatchObject({
      action: 'ORG_UNIT_UPDATED',
      entityId: 'org-cci',
      actorName: 'Dr. Chaltu Regassa',
    });
  });
});
