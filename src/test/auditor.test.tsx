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
import { ROLE_NAVIGATION } from '@/constants/navigation';
import { computeReportingCompliance } from '@/pages/modules/auditor/AuditorShared';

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
    return `blob:auditor-test-${blobs.length}`;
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
    downloadNames: () =>
      clickSpy.mock.instances.map((anchor) => (anchor as unknown as HTMLAnchorElement).download),
    restore: () => clickSpy.mockRestore(),
  };
}

describe('HU-SPMS Actor 7: Internal Auditor / Evaluator Workspace', () => {
  beforeEach(async () => {
    mockDb.resetToSeed();
    await spmsService.loginAsRole('AUDITOR');
  });

  it('preserves exactly 11 main sidebar items and renders every Auditor route with authorized scope', async () => {
    expect(ROLE_NAVIGATION.AUDITOR).toHaveLength(11);

    const routes: Array<[string, string]> = [
      ['/auditor', 'Independent Institutional Performance Evaluation, Compliance Verification & Governance Assurance'],
      ['/auditor/planning/schedule', 'Institutional Audit Schedule'],
      ['/auditor/planning/assignments', 'Audit Assignments & Responsibilities'],
      ['/auditor/planning/scope', 'Audit Scope & Criteria Definition'],
      ['/auditor/evaluation/plans', 'Strategic Plan Evaluation'],
      ['/auditor/evaluation/kpis', 'KPI Evaluation & Verification'],
      ['/auditor/evaluation/objectives', 'Strategic Objective Evaluation'],
      ['/auditor/evaluation/action-plans', 'Action Plan Implementation Evaluation'],
      ['/auditor/reports/submitted', 'Submitted Reports Awaiting Audit Inspection'],
      ['/auditor/reports/approved', 'Approved Reports Compliance Inspection'],
      ['/auditor/reports/historical', 'Historical Performance Reports Archive'],
      ['/auditor/reports/versions', 'Report Versions & Audit Comparison'],
      ['/auditor/evidence', 'All Supporting Evidence & Documents'],
      ['/auditor/evidence/pending', 'Evidence Pending Audit Verification'],
      ['/auditor/evidence/verified', 'Verified Institutional Evidence'],
      ['/auditor/evidence/missing', 'Missing or Rejected Supporting Evidence'],
      ['/auditor/findings', 'Audit Findings Register'],
      ['/auditor/findings/create', 'Create Audit Finding'],
      ['/auditor/findings/critical', 'Critical & High-Severity Audit Findings'],
      ['/auditor/findings/resolved', 'Resolved & Formally Closed Findings'],
      ['/auditor/corrective/required', 'Required Corrective Actions'],
      ['/auditor/corrective/pending', 'Pending Corrective Actions'],
      ['/auditor/corrective/overdue', 'Overdue Corrective Actions'],
      ['/auditor/corrective/completed', 'Submitted & Verified Corrective Actions'],
      ['/auditor/trail/activity', 'System User Activity Trail'],
      ['/auditor/trail/modifications', 'Record Modifications & Value Change Trail'],
      ['/auditor/trail/approvals', 'Institutional Approval & Review History'],
      ['/auditor/reports/audit', 'Internal Audit Reports & Governance Review'],
      ['/auditor/notifications', 'Notification'],
      ['/auditor/profile', 'Assigned Audit Engagements'],
    ];

    for (const [route, expectedText] of routes) {
      const view = renderAt(route);
      await waitFor(() => {
        expect(screen.getAllByText(new RegExp(expectedText, 'i')).length).toBeGreaterThan(0);
      });
      // Out-of-scope College of Business and Economics (not covered by auditor assignments) must not leak
      expect(screen.queryByText(/College of Business and Economics/i)).toBeNull();
      view.unmount();
    }
  });

  it('renders all 14 KPI cards, 8 charts, 7 filters, 10 alert panels, obligation-based compliance & exports CSV', async () => {
    const dl = stubDownloads();
    renderAt('/auditor');

    await waitFor(() => {
      expect(
        screen.getByText(/Independent Institutional Performance Evaluation, Compliance Verification & Governance Assurance/i)
      ).toBeInTheDocument();
    });

    const kpis = [
      'Total Reports Reviewed',
      'Pending Audit Reviews',
      'Verified Reports',
      'Reports Requiring Further Review',
      'Total Audit Findings',
      'Critical Findings',
      'Major Findings',
      'Minor Findings',
      'Pending Corrective Actions',
      'Overdue Corrective Actions',
      'Evidence Pending Verification',
      'Verified Evidence',
      'Reporting Compliance Rate',
      'Completed Audit Assignments',
    ];
    kpis.forEach((label) => {
      expect(screen.getAllByText(new RegExp(label, 'i')).length).toBeGreaterThan(0);
    });

    [
      'Audit Findings by Severity',
      'Audit Findings by Organizational Unit',
      'Monthly Audit Trends',
      'Corrective Action Completion',
      'Evidence Verification Results',
      'Reporting Compliance by Organizational Unit',
      'Performance Evaluation Results',
      'Audit Assignment Completion',
    ].forEach((chartTitle) => {
      expect(screen.getByText(chartTitle)).toBeInTheDocument();
    });

    [
      'Critical Findings Requiring Immediate Attention',
      'Recently Created Audit Findings',
      'Corrective Actions Approaching Deadlines',
      'Overdue Corrective Actions',
      'Reports Awaiting Inspection',
      'Evidence Awaiting Verification',
      'Organizational Units With Reporting Compliance Issues',
      'Recently Completed Audit Assignments',
      'Audit Recommendations Requiring Follow-Up',
      'Recent Audit Activities and Notifications',
    ].forEach((panelTitle) => {
      expect(screen.getAllByText(panelTitle).length).toBeGreaterThan(0);
    });

    // Reporting compliance uses obligations across authorized units, not approved report count
    const state = mockDb.getState();
    const compliance = computeReportingCompliance(
      state.orgUnits.filter((u) => u.id !== 'org-cbe' && u.id !== 'org-audit'),
      state.reportingCycles,
      state.reports
    );
    expect(compliance.totalObligations).toBeGreaterThan(0);
    expect(screen.getAllByText(new RegExp(`${compliance.overallRate}%`)).length).toBeGreaterThan(0);

    const exportBtn = screen.getByRole('button', { name: /Export/i });
    exportBtn.click();
    await waitFor(() => {
      expect(dl.clickSpy).toHaveBeenCalled();
    });
    expect(dl.downloadNames()[0]).toContain('hu-auditor-dashboard-summary');
    dl.restore();
  });

  it('enforces audit lifecycle, segregation of duties, evidence gates & audit report review workflow', async () => {
    // 1. Auditor cannot alter original reports
    await expect(
      spmsService.reviewReport('rep-1', 'approved', 'Dawit Hailemariam', 'Unauthorized approval')
    ).rejects.toThrow(/Internal Auditors cannot alter original performance report status/i);

    // 2. Auditor records separate report inspection without changing report status
    const beforeReport = mockDb.getState().reports.find((r) => r.id === 'rep-1')!;
    expect(beforeReport.status).toBe('submitted');
    const inspection = (await spmsService.inspectReport('rep-1', {
      assignmentId: 'aasn-1',
      inspectionOutcome: 'VERIFIED_COMPLETE',
      completenessVerified: true,
      periodVerified: true,
      sourceConsistencyVerified: true,
      observations: 'Verified mock exit exam scores against diagnostic sheet.',
      flaggedForInvestigation: false,
    })) as { inspectionOutcome: string };
    expect(inspection.inspectionOutcome).toBe('VERIFIED_COMPLETE');
    expect(mockDb.getState().reports.find((r) => r.id === 'rep-1')!.status).toBe('submitted');

    // 3. Evidence verification with additional evidence request & history preservation
    await spmsService.verifyEvidenceExtended('ev-1', {
      status: 'additional_evidence_required',
      comments: 'Attach signed exam committee attendance annex.',
    });
    expect(
      mockDb.getState().evidenceVerifications.some(
        (v) => v.documentId === 'ev-1' && v.decision === 'additional_evidence_required'
      )
    ).toBe(true);

    // 4. Finding cannot be closed without evidence & verified corrective actions
    const newFinding = await spmsService.createAuditFinding({
      title: 'Unverified Lab Procurement Invoice',
      assignmentId: 'aasn-1',
      orgUnitId: 'org-cs',
      orgUnitName: 'Department of Computer Science',
      severity: 'high',
      status: 'issued',
      findingType: 'evidence_gap',
      description: 'Lab invoice lacks delivery verification.',
      recommendation: 'Submit signed delivery receipt.',
      auditorName: 'Dawit Hailemariam',
    });

    const newAction = await spmsService.createCorrectiveAction({
      findingId: newFinding.id,
      orgUnitId: 'org-cs',
      orgUnitName: 'Department of Computer Science',
      title: 'Upload Signed Delivery Receipt',
      assignedTo: 'Tewodros Ayele',
      dueDate: '2027-01-20',
      status: 'assigned',
      evidenceSubmitted: false,
    });

    // Independence: auditor cannot complete unit corrective action
    await expect(
      spmsService.submitCorrectiveActionImplementation(newAction.id, {
        completionNotes: 'Trying to self-complete',
        evidenceIds: ['ev-1'],
        submitForVerification: true,
      })
    ).rejects.toThrow(/Independence violation/i);

    // Independence: auditor cannot close finding while action is unverified
    await expect(
      spmsService.updateAuditFinding(newFinding.id, { status: 'closed' })
    ).rejects.toThrow(/without supporting evidence|remain unverified/i);

    // Independence: auditor cannot record management response on behalf of unit
    await expect(
      spmsService.recordFindingManagementResponse(newFinding.id, 'Unit accepts finding.')
    ).rejects.toThrow(/Independence violation/i);

    // Unit Head responds and submits completion with evidence; Auditor verifies and closes
    await spmsService.loginAsRole('DEAN');
    await spmsService.recordFindingManagementResponse(newFinding.id, 'CS Department will upload signed receipt.');
    await spmsService.submitCorrectiveActionImplementation(newAction.id, {
      completionNotes: 'Signed store delivery receipt attached.',
      evidenceIds: ['ev-3'],
      submitForVerification: true,
    });

    await spmsService.loginAsRole('AUDITOR');
    await spmsService.verifyCorrectiveAction(newAction.id, 'CLOSED', 'Verified receipt against store ledger.');
    await spmsService.updateAuditFinding(newFinding.id, {
      status: 'closed',
      supportingEvidenceIds: ['ev-3'],
      comment: 'Verified and closed.',
    });
    expect(mockDb.getState().auditFindings.find((f) => f.id === newFinding.id)!.status).toBe('closed');

    // 5. Formal Audit Report cannot be self-approved by Auditor; President approves
    const auditReport = (await spmsService.saveAuditReport({
      title: 'Q2 Independent Assurance Report',
      auditType: 'ORGANIZATIONAL_PERFORMANCE',
      assignmentId: 'aasn-1',
      auditPeriod: 'FY 2026/27 Quarter 2',
      auditObjectives: 'Verify Q2 performance reports.',
      auditScope: 'CCI and ICT units.',
      coveredOrgUnitIds: ['org-cci'],
      methodology: 'Inspection and reconciliation.',
      evaluationCriteria: 'HU Strategic Plan 2025-2030.',
      inspectedRecordsSummary: 'RPT-Q2-SE-001',
      executiveSummary: 'Controls effective.',
      keyObservations: '1 finding closed.',
      findingIds: [newFinding.id],
      riskImpactAnalysis: 'Moderate residual risk.',
      recommendations: 'Maintain digital evidence uploads.',
      conclusion: 'Satisfactory.',
      supportingEvidenceIds: ['ev-3'],
    })) as { id: string; status: string };
    expect(auditReport.status).toBe('draft');
    await spmsService.submitAuditReport(auditReport.id);
    await expect(
      spmsService.reviewAuditReport(auditReport.id, 'approved', 'Self-approval attempt')
    ).rejects.toThrow(/Segregation of duties|authorized institutional review/i);

    await spmsService.loginAsRole('PRESIDENT');
    await spmsService.reviewAuditReport(auditReport.id, 'approved', 'Approved by President.');
    expect(mockDb.getState().auditReports.find((r) => r.id === auditReport.id)!.status).toBe('approved');
  });
});
