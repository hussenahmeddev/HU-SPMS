import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/feedback/ToastContext';
import { AppRouter } from '@/routes/AppRouter';
import { mockDb } from '@/adapters/mockDatabase';
import { spmsService } from '@/services/spmsService';
import { DONOR_DOCUMENT_CATEGORIES } from '@/pages/modules/donor/DonorDocumentsWorkspace';
import { ROLE_NAVIGATION } from '@/constants/navigation';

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

function stubDownloads() {
  const blobs: Blob[] = [];
  const createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:donor-test-${blobs.length}`;
  });
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  return {
    blobs,
    clickSpy,
    downloadNames: () => clickSpy.mock.instances.map((anchor) => (anchor as unknown as HTMLAnchorElement).download),
    restore: () => clickSpy.mockRestore(),
  };
}

describe('HU-SPMS Actor 6: Donor Project Coordinator Workspace', () => {
  beforeEach(async () => {
    mockDb.resetToSeed();
    await spmsService.loginAsRole('DONOR_COORDINATOR');
  });

  it('preserves exactly 11 main sidebar items and renders every Donor Coordinator route with scoped data', async () => {
    expect(ROLE_NAVIGATION.DONOR_COORDINATOR).toHaveLength(11);

    const routes: Array<[string, string]> = [
      ['/donor', 'Donor-Funded Project Portfolio, Financial Integrity & Physical Accomplishment Monitoring'],
      ['/donor/donors', 'Donor Organizations & Funding Partners'],
      ['/donor/donors/add', 'Donor Organizations & Funding Partners'],
      ['/donor/donors/details', 'Donor Organization Profile & Agreements'],
      ['/donor/projects', 'All Donor-Funded Projects'],
      ['/donor/projects/register', 'Register Donor-Funded Project'],
      ['/donor/projects/active', 'Active & Delayed Projects'],
      ['/donor/projects/completed', 'Completed & Closed Projects'],
      ['/donor/projects/suspended', 'Suspended & Cancelled Projects'],
      ['/donor/activities', 'Project Activities & Corrective Actions'],
      ['/donor/activities/work-packages', 'Project Work Packages'],
      ['/donor/activities/milestones', 'Project Milestones & Schedule Tracking'],
      ['/donor/activities/deliverables', 'Project Deliverables & Verification'],
      ['/donor/budget/approved', 'Approved Project Budgets & Revision History'],
      ['/donor/budget/allocations', 'Budget Allocations & Reallocation Requests'],
      ['/donor/budget/expenditure', 'Project Expenditure Records & Verification'],
      ['/donor/budget/remaining', 'Remaining Budgets, Funding Received & Commitments'],
      ['/donor/physical/targets', 'Project Output & Outcome Targets'],
      ['/donor/physical/accomplishments', 'Physical Accomplishments & Verification'],
      ['/donor/physical/indicators', 'Project Performance Indicators'],
      ['/donor/reports/quarterly', 'Quarterly Project Report'],
      ['/donor/reports/midterm', 'Midterm Implementation Report'],
      ['/donor/reports/annual', 'Annual Donor & Institutional Report'],
      ['/donor/reports/financial', 'Financial Accountability Report'],
      ['/donor/reports/physical', 'Physical Progress & Output Report'],
      ['/donor/documents', 'Donor Agreements, Financial Vouchers & Supporting Evidence'],
      ['/donor/analytics', 'Multi-Dimensional Donor Project Performance Intelligence'],
      ['/donor/notifications', 'Notification'],
      ['/donor/profile', 'Assigned Donor Projects'],
    ];

    for (const [route, expectedText] of routes) {
      const view = renderAt(route);
      await waitFor(() => {
        expect(screen.getAllByText(new RegExp(expectedText, 'i')).length).toBeGreaterThan(0);
      });
      // Other coordinator's isolated project/donor must never appear
      expect(screen.queryByText(/DP-2026-99/)).toBeNull();
      expect(screen.queryByText(/Unassigned External Foundation/)).toBeNull();
      view.unmount();
    }
  });

  it('renders the 14 KPI cards, 8 charts, 12 monitoring panels, currency segregation, and exports dashboard CSV', async () => {
    const dl = stubDownloads();
    renderAt('/donor');

    await waitFor(() => {
      expect(
        screen.getByText(/Donor-Funded Project Portfolio, Financial Integrity & Physical Accomplishment Monitoring/i)
      ).toBeInTheDocument();
    });

    // 14 KPI labels
    const kpis = [
      'Total Donors',
      'Total Projects',
      'Active Projects',
      'Completed Projects',
      'Delayed Projects',
      'Suspended Projects',
      'Total Approved Budget',
      'Total Funding Received',
      'Total Expenditure',
      'Remaining Available Budget',
      'Budget Utilization Rate',
      'Physical Accomplishment Rate',
      'Projects Requiring Attention',
      'Upcoming Project Deadlines',
    ];
    kpis.forEach((label) => {
      expect(screen.getAllByText(new RegExp(label, 'i')).length).toBeGreaterThan(0);
    });

    // Both ETB and USD appear separately without silent currency mixing
    expect(screen.getAllByText(/ETB/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/USD/i).length).toBeGreaterThan(0);

    // 8 chart headings
    [
      'Project Status Distribution',
      'Approved Budget vs Actual Expenditure',
      'Monthly Expenditure Trends',
      'Project Implementation Progress',
      'Milestone Achievement',
      'Financial Progress vs Physical Progress',
      'Donor Funding Distribution',
      'Project Budget Utilization Comparison',
    ].forEach((chartTitle) => {
      expect(screen.getByText(chartTitle)).toBeInTheDocument();
    });

    // 12 monitoring panels
    [
      'Projects Approaching Deadlines',
      'Delayed Projects Requiring Intervention',
      'Projects With Low Physical Accomplishment',
      'Projects With Unusual Budget Utilization',
      'Pending Financial Reports',
      'Pending Physical Progress Reports',
      'Upcoming Milestones',
      'Recently Recorded Expenditures',
      'Recently Submitted Project Reports',
      'Projects Awaiting Review or Approval',
      'Donor Reporting Deadlines',
      'Recent Project Activities & Notifications',
    ].forEach((panelTitle) => {
      expect(screen.getByText(panelTitle)).toBeInTheDocument();
    });

    const csvBtn = screen.getByRole('button', { name: /Export CSV/i });
    csvBtn.click();
    await waitFor(() => {
      expect(dl.clickSpy).toHaveBeenCalled();
    });
    expect(dl.downloadNames()[0]).toContain('hu-donor-coordinator-portfolio');
    dl.restore();
  });

  it('enforces coordinator isolation, donor duplicate prevention, and institutional separation of duties', async () => {
    const snap = await spmsService.getStoreSnapshot();
    expect(snap.donorProjects.some((p) => p.id === 'proj-1')).toBe(true);
    expect(snap.donorProjects.some((p) => p.id === 'proj-6')).toBe(false);
    expect(snap.donors.some((d) => d.id === 'don-4')).toBe(false);
    expect(snap.evidence.some((e) => e.id === 'ev-8')).toBe(false);

    // Cannot create duplicate donor
    await expect(
      spmsService.createDonor({
        name: 'USAID Feed the Future Innovation Lab',
        code: 'USAID-DUP',
        country: 'USA',
        contactPerson: 'Test',
        email: 'dup@usaid.gov',
        focusArea: 'Research',
        totalCommittedEtb: 1000000,
        activeProjectsCount: 0,
      })
    ).rejects.toThrow(/already exists/i);

    const donor = await spmsService.createDonor({
      name: 'Nordic Climate Innovation Fund',
      code: 'NCIF',
      category: 'Bilateral',
      country: 'Norway',
      contactPerson: 'Ingrid Solberg',
      email: 'ingrid@ncif.no',
      focusArea: 'Climate & Soil Research',
      agreementReference: 'MOU-NCIF-2026',
      agreementStartDate: '2026-01-01',
      agreementEndDate: '2029-12-31',
      totalCommittedEtb: 12000000,
      activeProjectsCount: 0,
    });
    expect(donor.code).toBe('NCIF');

    // Coordinator registers project -> submits for approval -> cannot self-approve
    const createdProj = await spmsService.createDonorProject({
      code: 'DP-2026-88',
      title: 'Arid Zone Soil Carbon Lab',
      donorId: donor.id,
      donorName: donor.name,
      orgUnitId: 'org-research',
      orgUnitName: 'Research & Extension Directorate',
      strategicObjectiveId: 'obj-3',
      coordinatorId: 'usr-donor',
      coordinatorName: 'Selamawit Bekele',
      status: 'draft',
      currency: 'USD',
      exchangeRateToEtb: 120,
      approvedBudgetEtb: 24000000,
      approvedBudgetNative: 200000,
      allocatedBudgetEtb: 12000000,
      expenditureEtb: 0,
      physicalTargetPercent: 50,
      physicalActualPercent: 0,
      startDate: '2026-12-01',
      endDate: '2028-12-01',
      milestonesCompleted: 0,
      totalMilestones: 4,
      deliverablesSummary: 'Soil lab commissioning & training.',
    });
    expect(createdProj.status).toBe('draft');

    await spmsService.submitProjectForApproval(createdProj.id);
    await expect(
      spmsService.approveDonorProject(createdProj.id, 'APPROVED', 'Trying self-approval')
    ).rejects.toThrow(/Only SPDO or the University President/i);

    // SPDO approves project registration; Coordinator activates
    await spmsService.loginAsRole('SPDO');
    await spmsService.approveDonorProject(createdProj.id, 'APPROVED', 'Verified against institutional plan.');

    await spmsService.loginAsRole('DONOR_COORDINATOR');
    await spmsService.activateDonorProject(createdProj.id);
    expect(mockDb.getState().donorProjects.find((p) => p.id === createdProj.id)?.status).toBe('active');
  });

  it('enforces activity evidence, budget ceilings, expenditure verification/adjustment, indicator directions & report workflow', async () => {
    // Activity completion without supporting evidence is rejected
    const wp = await spmsService.createWorkPackage({
      projectId: 'proj-1',
      code: 'WP-99',
      title: 'Soil Sampling Campaign',
      objectives: 'Collect regional topsoil cores',
      responsiblePerson: 'Dr. Dawit Tesfaye',
      startDate: '2026-12-01',
      endDate: '2027-06-30',
    });
    const act = await spmsService.createProjectActivity({
      projectId: 'proj-1',
      workPackageId: wp.id,
      orgUnitId: 'org-research',
      responsiblePerson: 'Dr. Dawit Tesfaye',
      title: 'Collect 200 Oromia Soil Samples',
      startDate: '2026-12-05',
      dueDate: '2027-02-15',
      status: 'in_progress',
      progressPercent: 50,
    });
    await expect(
      spmsService.updateProjectActivity(act.id, {
        status: 'completed',
        progressPercent: 100,
        completionNotes: 'Completed setup work cleanly.',
        evidenceIds: [],
      })
    ).rejects.toThrow(/supporting evidence/i);

    await spmsService.updateProjectActivity(act.id, {
      status: 'completed',
      progressPercent: 100,
      evidenceIds: ['ev-6'],
      completionNotes: 'Samples catalogued with receipt ev-6.',
    });
    expect(mockDb.getState().projectActivities.find((a) => a.id === act.id)?.status).toBe('completed');

    // Budget allocation cannot exceed approved budget
    await expect(
      spmsService.createBudgetAllocation({
        projectId: 'proj-1',
        category: 'Unfunded Expansion',
        allocatedAmount: 90_000_000,
        committedAmount: 0,
        currency: 'ETB',
        exchangeRateToEtb: 1,
      })
    ).rejects.toThrow(/exceed.*approved budget/i);

    // Expenditure duplicate reference is blocked, coordinator cannot verify, auditor verifies, adjustment preserves original
    const exp = await spmsService.recordDonorExpenditure({
      projectId: 'proj-1',
      periodLabel: 'FY 2026/27 Q2',
      category: 'Field Operations',
      transactionDate: '2026-12-22',
      referenceNumber: 'PV-TEST-881',
      currency: 'ETB',
      originalAmount: 250000,
      exchangeRate: 1,
      amountEtb: 250000,
      description: 'Field transport & per diem',
      documentId: 'ev-6',
      recordedBy: 'Selamawit Bekele',
    });
    expect(exp.verificationStatus).toBe('pending');

    await expect(
      spmsService.recordDonorExpenditure({
        projectId: 'proj-1',
        periodLabel: 'FY 2026/27 Q2',
        category: 'Field Operations',
        transactionDate: '2026-12-22',
        referenceNumber: 'PV-TEST-881',
        amountEtb: 250000,
        description: 'Duplicate voucher',
        recordedBy: 'Selamawit Bekele',
      })
    ).rejects.toThrow(/already exists/i);

    await expect(spmsService.verifyDonorExpenditure(exp.id, 'VERIFIED')).rejects.toThrow(
      /Only authorized auditors/i
    );

    await spmsService.loginAsRole('AUDITOR');
    await spmsService.verifyDonorExpenditure(exp.id, 'VERIFIED', 'Audit checked.');
    expect(mockDb.getState().donorExpenditures.find((e) => e.id === exp.id)?.verificationStatus).toBe('verified');

    await spmsService.loginAsRole('DONOR_COORDINATOR');
    await spmsService.adjustDonorExpenditure(exp.id, {
      amountDeltaEtb: -25000,
      referenceNumber: 'PV-TEST-881-ADJ',
      transactionDate: '2026-12-24',
      reason: 'Per diem refund returned to grant account',
    });
    const adjEntry = mockDb.getState().donorExpenditures.find((e) => e.referenceNumber === 'PV-TEST-881-ADJ');
    expect(adjEntry?.isAdjustment).toBe(true);
    expect(adjEntry?.adjustsExpenditureId).toBe(exp.id);

    // Lower-is-better vs Higher-is-better indicators
    const lowerInd = await spmsService.createProjectIndicator({
      projectId: 'proj-1',
      code: 'PIND-TURN',
      name: 'Lab Sample Turnaround Days',
      unit: 'days',
      measurementMethod: 'number',
      direction: 'lower_is_better',
      baselineValue: 20,
      targetValue: 10,
      frequency: 'QUARTERLY',
    });
    expect(lowerInd.direction).toBe('lower_is_better');

    // Report workflow: Draft -> Submitted -> Returned (SPDO) -> Corrected & Resubmitted -> Approved (SPDO) -> Locked
    const draftRep = await spmsService.saveReport({
      title: 'USAID-HSI Midterm Performance Narrative',
      reportType: 'midterm',
      donorReportCategory: 'midterm',
      projectId: 'proj-1',
      reportingPeriod: 'FY 2026/27 Midterm Review',
      academicYear: '2025/2026',
      orgUnitId: 'org-research',
      orgUnitName: 'Research & Extension Directorate',
      objectiveId: 'obj-3',
      kpiId: 'kpi-3',
      plannedTarget: 80,
      actualAchievement: 74,
      achievementPercent: 92.5,
      activitiesCompleted: 'Completed greenhouse calibration and training.',
      challenges: 'Customs hold on spectrometer.',
      gapReasons: 'Two shipments delayed at port.',
      correctiveMeasures: 'Expedite university customs clearance.',
      narrativeSummary: 'Implementation progressing well.',
      status: 'draft',
      submittedBy: 'Selamawit Bekele',
      evidenceIds: ['ev-6'],
    });
    await spmsService.submitReport(draftRep.id);

    await spmsService.loginAsRole('SPDO');
    await spmsService.reviewReport(draftRep.id, 'returned', 'Attach updated customs voucher note.');

    await spmsService.loginAsRole('DONOR_COORDINATOR');
    const updatedRep = await spmsService.saveReport({
      ...draftRep,
      narrativeSummary: 'Implementation progressing well with customs clearance scheduled.',
      status: 'submitted',
    });
    expect(updatedRep.status).toBe('resubmitted');

    await spmsService.loginAsRole('SPDO');
    await spmsService.reviewReport(draftRep.id, 'approved', 'Verified and approved.');
    const approvedState = mockDb.getState().reports.find((r) => r.id === draftRep.id)!;
    expect(approvedState.status).toBe('approved');

    await spmsService.loginAsRole('DONOR_COORDINATOR');
    await expect(
      spmsService.saveReport({ ...approvedState, narrativeSummary: 'Attempt silent edit after approval' })
    ).rejects.toThrow(/immutable/i);

    // 14 Document categories constant verified
    expect(DONOR_DOCUMENT_CATEGORIES).toHaveLength(14);
  });
});
