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
import type { PerformanceReport, PlanActivity } from '@/types/domain';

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

/** Captures blobs passed to URL.createObjectURL so browser download output can be inspected. */
function stubDownloads() {
  const blobs: Blob[] = [];
  const createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:dept-test-${blobs.length}`;
  });
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  return {
    blobs,
    createObjectURL,
    revokeObjectURL,
    clickSpy,
    downloadNames: () => clickSpy.mock.instances.map((anchor) => (anchor as unknown as HTMLAnchorElement).download),
    restore: () => clickSpy.mockRestore(),
  };
}

async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

const reportNarratives = {
  activitiesCompleted: 'Completed curriculum review, mock exit exams and capstone evaluations.',
  challenges: 'Shortage of lab demonstrators during finals week.',
  gapReasons: 'Practical sessions ran below plan for three lab sections.',
  correctiveMeasures: 'Recruit two part-time demonstrators for the next quarter.',
  narrativeSummary: 'Overall performance is on track with minor implementation gaps.',
};

type ReportDraftInput = Omit<PerformanceReport, 'id' | 'code' | 'submittedAt' | 'version'> & { id?: string };

const baseReportInput = (): ReportDraftInput => ({
  title: 'Department Midterm Performance Report',
  reportType: 'midterm',
  reportingPeriod: 'FY 2026/27 Midterm Review',
  academicYear: '2026/27 (2019 E.C.)',
  orgUnitId: 'org-se',
  orgUnitName: 'Department of Software Engineering',
  objectiveId: 'obj-2',
  kpiId: 'kpi-1',
  plannedTarget: 100,
  actualAchievement: 70,
  achievementPercent: 70,
  status: 'draft',
  submittedBy: 'Hussen Ahmed',
  evidenceIds: [],
  ...reportNarratives,
});

const reportInput = (overrides: Partial<ReportDraftInput> = {}): ReportDraftInput => ({
  ...baseReportInput(),
  ...overrides,
});

const activityInput = (): Omit<PlanActivity, 'id'> => ({
  actionPlanId: 'ap-2',
  orgUnitId: 'org-se',
  orgUnitName: 'Department of Software Engineering',
  title: 'Pilot Industry Mentorship Clinic for Capstone Teams',
  milestone: 'At least 10 capstone teams matched with industry mentors',
  deliverable: 'Signed mentorship matching register and session minutes',
  targetValue: '10 teams',
  actualValue: '0',
  startDate: '2026-12-20',
  dueDate: '2027-01-20',
  status: 'in_progress',
  ownerName: 'Hussen Ahmed',
  progressPercent: 10,
});

const evidenceInput = () => ({
  title: 'Capstone Industry Mentor Feedback Forms',
  fileName: 'Capstone_Feedback_Forms.pdf',
  fileType: 'application/pdf',
  fileSizeKb: 640,
  orgUnitId: 'org-se',
  orgUnitName: 'Department of Software Engineering',
  uploadedBy: 'Hussen Ahmed',
  reportId: 'rep-5' as string | undefined,
  periodLabel: 'FY 2026/27 Quarter 2',
  description: 'Signed evaluation forms from industry mentors.',
  notes: 'Signed mentor forms.',
  kpiId: undefined as string | undefined,
  objectiveId: undefined as string | undefined,
  activityId: undefined as string | undefined,
});


/** Wraps recordKPIMeasurement with the logged-in Head as the recording officer. */
const recordMeasurement = (
  kpiId: string,
  input: {
    periodLabel: string;
    recordedValue: number;
    targetValue: number;
    notes: string;
    evidenceId?: string;
    correctionOfId?: string;
  }
) => spmsService.recordKPIMeasurement(kpiId, { ...input, recordedBy: 'Hussen Ahmed' });

describe('HU-SPMS Actor 5: Department Head / Performance Focal Person Workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDb.resetToSeed();
  });

  it('renders the scoped Department Head dashboard with 12 real metric cards, 6 charts, filters and required panels', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    renderAt('/department');

    await waitFor(
      () => {
        expect(screen.getAllByText(/Assigned Objectives/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );

    // 12 required KPI cards.
    const expectedTiles = [
      'Assigned Objectives',
      'Assigned KPIs',
      'Active Action Plans',
      'Total Activities',
      'Completed Activities',
      'In-Progress Activities',
      'Overdue Activities',
      'KPI Achievement Rate',
      'Pending Reports',
      'Returned Reports',
      'Upcoming Reporting Deadlines',
      'Evidence Pending Verification',
    ];
    for (const label of expectedTiles) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    // Real seeded values: kpi-1 is the only KPI in scope with 104% achievement.
    expect(screen.getAllByText('104%').length).toBeGreaterThan(0);

    // 6 required charts.
    expect(screen.getByText('KPI Target vs Actual')).toBeInTheDocument();
    expect(screen.getByText('Objective Performance')).toBeInTheDocument();
    expect(screen.getByText('Activity Completion & Progress')).toBeInTheDocument();
    expect(screen.getByText('Reporting Submission Status')).toBeInTheDocument();
    expect(screen.getByText('Quarterly Progress')).toBeInTheDocument();
    expect(screen.getByText('KPI Achievement Trends')).toBeInTheDocument();

    // Required panels.
    expect(screen.getAllByText(/Upcoming Reporting Deadlines/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Underperforming KPIs/i)).toBeInTheDocument();
    expect(screen.getByText(/Overdue Activities & Milestones/i)).toBeInTheDocument();
    expect(screen.getByText('Recently Updated Action Plans')).toBeInTheDocument();
    expect(screen.getAllByText(/Reports Requiring Attention/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Returned Reports/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Recent Evidence/i)).toBeInTheDocument();
    expect(screen.getByText(/Alerts & Notices/i)).toBeInTheDocument();
    expect(screen.getByText('Recent Department Activity')).toBeInTheDocument();
    expect(screen.getByText(/Department Staff/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Dashboard CSV/i })).toBeInTheDocument();

    // 5 filters exist and are scoped to own-department objectives and KPIs only.
    const objectiveSelect = screen.getByLabelText('Objective') as HTMLSelectElement;
    const objectiveOptions = Array.from(objectiveSelect.options).map((o) => o.textContent || '');
    expect(objectiveOptions.join(' | ')).toMatch(/SO-1\.2/);
    expect(objectiveOptions.join(' | ')).not.toMatch(/SO-1\.1|SO-2\.1|SO-3\.1/);

    const kpiSelect = screen.getByLabelText('KPI') as HTMLSelectElement;
    const kpiOptions = Array.from(kpiSelect.options).map((o) => o.textContent || '');
    expect(kpiOptions.join(' | ')).toMatch(/KPI-ACE-01/);
    expect(kpiOptions.join(' | ')).not.toMatch(/KPI-ACE-02|KPI-RES-01|KPI-GOV-01/);
    expect(screen.getByLabelText('Academic Year')).toBeInTheDocument();
    expect(screen.getByLabelText('Strategic Period')).toBeInTheDocument();
    expect(screen.getByLabelText('Reporting Period')).toBeInTheDocument();

    // Filters update the dashboard and can be reset.
    fireEvent.change(objectiveSelect, { target: { value: 'obj-2' } });
    await waitFor(() => {
      expect(screen.getByText(/Filters active:/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Objective: SO-1\.2/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Filters active:/i)).not.toBeInTheDocument();
    });

    // Own department only; sibling, other-college and parent-college records are absent.
    expect(screen.queryByText(/Department of Computer Science/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Department of Agricultural Economics/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/College of Agriculture and Environmental Sciences/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/KPI-ACE-02/)).not.toBeInTheDocument();
  }, 20000);

  it('drills down from dashboard metric cards into scoped workspace routes and exports dashboard CSV', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const dl = stubDownloads();
    try {
      const view = renderAt('/department');
      await waitFor(
        () => {
          expect(screen.getAllByText(/Assigned Objectives/i).length).toBeGreaterThan(0);
        },
        { timeout: 8000 }
      );

      fireEvent.click(screen.getByRole('button', { name: /Export Dashboard CSV/i }));
      await waitFor(() => {
        expect(dl.clickSpy).toHaveBeenCalledTimes(1);
      });
      expect(dl.downloadNames()[0]).toMatch(/^department-dashboard-.*\.csv$/);

      // Drill down: Assigned Objectives card -> My Strategic Objectives.
      fireEvent.click(screen.getByRole('button', { name: /Assigned Objectives/i }));
      await waitFor(
        () => {
          expect(screen.getByText(/My Strategic Objectives\s*[\u2014\u2013-]\s*Assigned Objectives/)).toBeInTheDocument();
        },
        { timeout: 8000 }
      );
      view.unmount();

      // Drill down: Overdue Activities card -> overdue activities workspace.
      const second = renderAt('/department');
      await waitFor(
        () => {
          expect(screen.getAllByText(/Overdue Activities/i).length).toBeGreaterThan(0);
        },
        { timeout: 8000 }
      );
      fireEvent.click(screen.getByRole('button', { name: /Overdue Activities/i }));
      await waitFor(
        () => {
          expect(screen.getByText(/Action Plans & Activities\s*[\u2014\u2013-]\s*Overdue Activities/)).toBeInTheDocument();
        },
        { timeout: 8000 }
      );
      second.unmount();
    } finally {
      dl.restore();
    }
  }, 30000);

  it('renders every Department Head workspace route with scoped data and never exposes other departments', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const routes: Array<[string, RegExp]> = [
      ['/department/info', /Department Information\s*[\u2014\u2013-]\s*Department Profile/i],
      ['/department/info/structure', /Department Information\s*[\u2014\u2013-]\s*Department Structure/i],
      ['/department/info/staff', /Department Information\s*[\u2014\u2013-]\s*Assigned Staff/i],
      ['/department/info/responsibilities', /Department Information\s*[\u2014\u2013-]\s*Department Responsibilities/i],
      ['/department/info/alignment', /Department Information\s*[\u2014\u2013-]\s*Department Strategic Alignment/i],
      ['/department/objectives', /My Strategic Objectives\s*[\u2014\u2013-]\s*Assigned Objectives/i],
      ['/department/objectives/details', /My Strategic Objectives\s*[\u2014\u2013-]\s*Objective Details/i],
      ['/department/objectives/progress', /My Strategic Objectives\s*[\u2014\u2013-]\s*Objective Progress/i],
      ['/department/objectives/kpi-alignment', /My Strategic Objectives\s*[\u2014\u2013-]\s*Objective KPI Alignment/i],
      ['/department/objectives/history', /My Strategic Objectives\s*[\u2014\u2013-]\s*Objective Performance History/i],
      ['/department/action-plans', /Action Plans & Activities\s*[\u2014\u2013-]\s*Assigned Plans/i],
      ['/department/action-plans/activities', /Action Plans & Activities\s*[\u2014\u2013-]\s*My Activities/i],
      ['/department/action-plans/milestones', /Action Plans & Activities\s*[\u2014\u2013-]\s*Milestones/i],
      ['/department/action-plans/completed', /Action Plans & Activities\s*[\u2014\u2013-]\s*Completed Activities/i],
      ['/department/action-plans/overdue', /Action Plans & Activities\s*[\u2014\u2013-]\s*Overdue Activities/i],
      ['/department/kpis', /KPI Management - Assigned KPIs/i],
      ['/department/kpis/targets', /KPI Management - KPI Targets/i],
      ['/department/kpis/actuals', /KPI Management - Actual Measurements/i],
      ['/department/kpis/achievement', /KPI Management - KPI Achievement/i],
      ['/department/kpis/history', /KPI Management - KPI History/i],
      ['/department/reports/create', /Performance Reporting - Create Report/i],
      ['/department/reports/drafts', /Performance Reporting - Draft Reports/i],
      ['/department/reports/quarterly', /Performance Reporting - Quarterly Reports/i],
      ['/department/reports/midterm', /Performance Reporting - Midterm Reports/i],
      ['/department/reports/annual', /Performance Reporting - Annual Reports/i],
      ['/department/reports/submitted', /Performance Reporting - Submitted Reports/i],
      ['/department/reports/returned', /Performance Reporting - Returned Reports/i],
      ['/department/reports/approved', /Performance Reporting - Approved Reports/i],
      ['/department/evidence/upload', /Evidence Management - Upload Evidence/i],
      ['/department/evidence/documents', /Evidence Management - My Documents/i],
      ['/department/evidence/submitted', /Evidence Management - Submitted Evidence/i],
      ['/department/analytics', /Performance Analytics - Department Overview/i],
      ['/department/history', /Reporting History/i],
      ['/department/notifications', /Notification Center/i],
      ['/department/profile', /My Profile/i],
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
      expect(screen.queryByText(/Department of Computer Science/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Department of Agricultural Economics/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/College of Agriculture and Environmental Sciences/i)).not.toBeInTheDocument();
      view.unmount();
    }
  }, 90000);

  it('shows only own-department objectives, KPIs, plans, activities, reports, evidence and staff', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');

    const objectives = renderAt('/department/objectives');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Improve National Exit Exam/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/Modernize Undergraduate/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Scale Climate-Smart Agricultural Extension/i)).not.toBeInTheDocument();
    objectives.unmount();

    const kpis = renderAt('/department/kpis');
    await waitFor(
      () => {
        expect(screen.getAllByText(/KPI-ACE-01/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/KPI-ACE-02/)).not.toBeInTheDocument();
    expect(screen.queryByText(/KPI-RES-01/)).not.toBeInTheDocument();
    kpis.unmount();

    const plans = renderAt('/department/action-plans');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Software Engineering Exit Exam & Capstone Excellence Plan/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/CCI Outcome-Based Curriculum & Lab Modernization Action Plan/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Midterm Research Publication Acceleration Initiative/i)).not.toBeInTheDocument();
    plans.unmount();

    const activities = renderAt('/department/action-plans/activities');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Conduct 3 Mock Exit Exams for Graduating Batch/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.getAllByText(/Industry Co-Supervised Final Year Capstone Reviews/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Upgrade Parallel Computing & AI Teaching Lab Workstations/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Award FY 2026\/27 Thematic Seed Research Grants/i)).not.toBeInTheDocument();
    activities.unmount();

    const evidence = renderAt('/department/evidence/documents');
    await waitFor(
      () => {
        expect(screen.getAllByText(/SE Mock Exit Exam Attendance & Score Sheet/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/East Hararghe Farmer Field School Attendance Registry/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/CCI Senate Curriculum Approval Minutes/i)).not.toBeInTheDocument();
    evidence.unmount();

    const reports = renderAt('/department/reports/create');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Q2 Software Engineering Capstone Mentorship Draft/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/Q2 Computer Science Lab Modernization & KPI Report/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Midterm Agricultural Extension & Seed Distribution Report/i)).not.toBeInTheDocument();
    reports.unmount();

    const staff = renderAt('/department/info/staff');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Hussen Ahmed/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByText(/Dr\. Feyisa Tolera/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tewodros Ayele/i)).not.toBeInTheDocument();
    staff.unmount();
  }, 30000);

  it('enforces departmental activity creation, assignment, completion, evidence and history rules', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');

    // Field validation.
    await expect(
      spmsService.createActivity({ ...activityInput(), title: 'ab' })
    ).rejects.toThrow('Activity title must be at least 3 characters.');
    await expect(
      spmsService.createActivity({ ...activityInput(), milestone: '   ' })
    ).rejects.toThrow('Activity milestone is required.');
    await expect(
      spmsService.createActivity({ ...activityInput(), deliverable: '' })
    ).rejects.toThrow('Activity deliverable is required.');
    await expect(
      spmsService.createActivity({ ...activityInput(), targetValue: '  ' })
    ).rejects.toThrow('Activity target value is required.');
    await expect(
      spmsService.createActivity({ ...activityInput(), dueDate: '20-01-2027' })
    ).rejects.toThrow('Due date must be a valid date (YYYY-MM-DD).');
    await expect(
      spmsService.createActivity({ ...activityInput(), startDate: '2027-02-01', dueDate: '2027-01-20' })
    ).rejects.toThrow('Start date cannot be after the due date.');
    await expect(
      spmsService.createActivity({ ...activityInput(), status: 'bogus' as PlanActivity['status'] })
    ).rejects.toThrow('Activity status must be');

    // Department scope is enforced on the plan, the org unit and linked evidence.
    await expect(
      spmsService.createActivity({ ...activityInput(), actionPlanId: 'ap-1' })
    ).rejects.toThrow('Activity must be created under an action plan of your own department.');
    await expect(
      spmsService.createActivity({ ...activityInput(), orgUnitId: 'org-cs' })
    ).rejects.toThrow('You can only create activities for your own department.');
    await expect(
      spmsService.createActivity({ ...activityInput(), evidenceIds: ['ev-2'] })
    ).rejects.toThrow('Evidence documents must belong to the same department as the record.');

    // Valid creation with an assigned responsible staff member and dates.
    const responsibleUser = mockDb
      .getState()
      .users.find((u) => u.orgUnitId === 'org-se' && u.role !== 'DEPARTMENT_HEAD');
    expect(responsibleUser).toBeTruthy();
    const created = await spmsService.createActivity({
      ...activityInput(),
      responsibleUserId: responsibleUser!.id,
    });
    expect(created.id).toMatch(/^act-/);
    let state = mockDb.getState();
    expect(state.activities[0].id).toBe(created.id);
    expect(state.activities[0].orgUnitId).toBe('org-se');
    expect(state.activities[0].orgUnitName).toBe('Department of Software Engineering');
    expect(state.activities[0].responsibleUserId).toBe(responsibleUser!.id);
    expect(state.activities[0].status).toBe('in_progress');
    expect(state.activities[0].progressPercent).toBe(10);
    expect(state.auditTrail[0].action).toBe('ACTIVITY_CREATED');
    expect(state.auditTrail[0].entityType).toBe('PlanActivity');
    expect(state.auditTrail[0].entityId).toBe(created.id);
    expect(state.auditTrail[0].actorName).toBe('Hussen Ahmed');
    const planAfterCreate = state.actionPlans.find((p) => p.id === 'ap-2')!;
    expect(planAfterCreate.completionPercent).toBe(Number(((100 + 89 + 10) / 3).toFixed(2)));

    // Cross-department updates, history and missing records are rejected.
    await expect(
      spmsService.updateActivityStatus('act-3', 'in_progress', '31 PCs')
    ).rejects.toThrow('You can only update activities in your own department.');
    await expect(spmsService.getActivityHistory('act-3')).rejects.toThrow(
      'You can only view history for activities in your own department.'
    );
    await expect(
      spmsService.updateActivityStatus('act-missing', 'in_progress')
    ).rejects.toThrow('Activity not found.');
    await expect(
      spmsService.updateActivityStatus('act-2', 'in_progress', undefined, { dueDate: 'not-a-date' })
    ).rejects.toThrow('Due date must be a valid date (YYYY-MM-DD).');
    await expect(
      spmsService.updateActivityStatus('act-2', 'in_progress', undefined, {
        startDate: '2026-12-30',
        dueDate: '2026-12-28',
      })
    ).rejects.toThrow('Start date cannot be after the due date.');
    await expect(
      spmsService.updateActivityStatus('act-2', 'in_progress', undefined, { evidenceIds: ['ev-2'] })
    ).rejects.toThrow('Evidence documents must belong to the same department as the record.');

    // Completion is blocked until notes, evidence and an actual value are supplied.
    await expect(spmsService.updateActivityStatus('act-2', 'completed', '28 teams')).rejects.toThrow(
      /Completion notes \(at least 5 characters\) are required/
    );
    await expect(
      spmsService.updateActivityStatus('act-2', 'completed', '28 teams', {
        completionNotes: 'All 28 teams evaluated by the industry panel.',
      })
    ).rejects.toThrow('At least one supporting evidence document must be linked before marking an activity as completed.');
    await expect(
      spmsService.updateActivityStatus('act-2', 'completed', '0', {
        completionNotes: 'All 28 teams evaluated by the industry panel.',
        evidenceIds: ['ev-1'],
      })
    ).rejects.toThrow('The actual achievement value is required before marking an activity as completed.');

    const completed = (await spmsService.updateActivityStatus('act-2', 'completed', '28 teams', {
      completionNotes: 'All 28 teams evaluated by the industry panel; signed rubrics filed.',
      evidenceIds: ['ev-1'],
    })) as PlanActivity;
    expect(completed.status).toBe('completed');
    expect(completed.progressPercent).toBe(100);
    expect(completed.actualValue).toBe('28 teams');
    expect(completed.completionNotes).toContain('All 28 teams');
    expect(completed.evidenceIds).toEqual(['ev-1']);
    expect(completed.completedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('ACTIVITY_COMPLETED');
    expect(state.auditTrail[0].entityId).toBe('act-2');
    expect(state.actionPlans.find((p) => p.id === 'ap-2')!.completionPercent).toBe(
      Number(((100 + 100 + 10) / 3).toFixed(2))
    );

    // Completing the last open activity closes the parent action plan.
    await spmsService.updateActivityStatus(created.id, 'completed', '10 teams', {
      completionNotes: 'Ten capstone teams matched with industry mentors.',
      evidenceIds: ['ev-1'],
    });
    const finalPlan = mockDb.getState().actionPlans.find((p) => p.id === 'ap-2')!;
    expect(finalPlan.status).toBe('completed');
    expect(finalPlan.completionPercent).toBe(100);

    // Activity history is derived from real audit entries.
    const history = await spmsService.getActivityHistory('act-2');
    expect(history.length).toBeGreaterThanOrEqual(1);
    expect(history[0].action).toBe('ACTIVITY_COMPLETED');
    expect(history[0].actorName).toBe('Hussen Ahmed');
    expect(history[0].summary).toContain('Industry Co-Supervised Final Year Capstone Reviews');
    const createdHistory = await spmsService.getActivityHistory(created.id);
    expect(createdHistory.map((h) => h.action)).toEqual(
      expect.arrayContaining(['ACTIVITY_CREATED', 'ACTIVITY_COMPLETED'])
    );
  }, 20000);

  it('enforces KPI measurement validation, duplicate prevention and the correction workflow', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');

    // Input validation.
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: '   ',
        recordedValue: 90,
        targetValue: 85,
        notes: 'Missing period',
      })
    ).rejects.toThrow('Reporting period is required.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: -1,
        targetValue: 85,
        notes: 'Negative actual',
      })
    ).rejects.toThrow('Recorded value must be a non-negative number.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: 90,
        targetValue: -5,
        notes: 'Negative target',
      })
    ).rejects.toThrow('Target value must be a non-negative number.');

    // Department scope and evidence validation.
    await expect(
      recordMeasurement('kpi-2', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: 90,
        targetValue: 90,
        notes: 'Cross-department attempt',
      })
    ).rejects.toThrow('You can only record measurements for KPIs assigned to your own department.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: 90,
        targetValue: 85,
        notes: 'Cross-unit evidence',
        evidenceId: 'ev-2',
      })
    ).rejects.toThrow('Supporting evidence must belong to the same department as the KPI.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: 90,
        targetValue: 85,
        notes: 'Missing evidence',
        evidenceId: 'ev-missing',
      })
    ).rejects.toThrow('Supporting evidence document was not found.');
    mockDb.update((draft) => {
      draft.evidence.find((e) => e.id === 'ev-1')!.verificationStatus = 'rejected';
    });
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 3',
        recordedValue: 90,
        targetValue: 85,
        notes: 'Rejected evidence',
        evidenceId: 'ev-1',
      })
    ).rejects.toThrow('Rejected evidence cannot be attached to a KPI measurement.');
    mockDb.update((draft) => {
      draft.evidence.find((e) => e.id === 'ev-1')!.verificationStatus = 'pending';
    });

    // Duplicate KPI + period measurements are blocked (normalised period comparison).
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Q2',
        recordedValue: 95,
        targetValue: 85,
        notes: 'Duplicate attempt',
      })
    ).rejects.toThrow(/already exists\. Correct the returned measurement/);
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: '  fy 2026/27   q2 ',
        recordedValue: 95,
        targetValue: 85,
        notes: 'Case/spacing variant duplicate',
      })
    ).rejects.toThrow(/already exists/);

    // Valid new period measurement in the department's own KPI.
    await recordMeasurement('kpi-1', {
      periodLabel: 'FY 2026/27 Quarter 3',
      recordedValue: 93,
      targetValue: 87,
      notes: 'Q3 mock exit exam pass rate improved further.',
      evidenceId: 'ev-1',
    });
    let state = mockDb.getState();
    const recorded = state.kpiMeasurements[0];
    expect(recorded.kpiId).toBe('kpi-1');
    expect(recorded.periodLabel).toBe('FY 2026/27 Quarter 3');
    expect(recorded.recordedValue).toBe(93);
    expect(recorded.achievementPercent).toBe(Number(((93 / 87) * 100).toFixed(2)));
    expect(recorded.verificationStatus).toBe('pending');
    expect(recorded.supersedesId).toBeUndefined();
    expect(recorded.recordedBy).toBe('Hussen Ahmed');
    expect(recorded.evidenceId).toBe('ev-1');
    expect(state.auditTrail[0].action).toBe('KPI_MEASURED');
    expect(state.auditTrail[0].entityType).toBe('KPI');
    expect(state.auditTrail[0].entityId).toBe('kpi-1');
    const kpiAfterRecord = state.kpis.find((k) => k.id === 'kpi-1')!;
    expect(kpiAfterRecord.currentActual).toBe(93);
    expect(kpiAfterRecord.achievementPercent).toBe(recorded.achievementPercent);
    expect(kpiAfterRecord.status).toBe('exceeding');

    // Authorised reviewer (Dean) returns the seeded Q2 measurement for correction.
    await spmsService.loginAsRole('DEAN');
    await expect(
      spmsService.validateKpiMeasurement('kpi-1', 'returned', 'bad', 'km-2')
    ).rejects.toThrow('A correction comment (at least 5 characters) is required when returning a KPI actual.');
    await spmsService.validateKpiMeasurement(
      'kpi-1',
      'returned',
      'Recompute the cohort denominator before resubmitting.',
      'km-2'
    );
    state = mockDb.getState();
    const returned = state.kpiMeasurements.find((m) => m.id === 'km-2')!;
    expect(returned.verificationStatus).toBe('returned');
    expect(returned.verifiedBy).toBe('Dr. Chaltu Regassa');
    expect(returned.reviewComment).toContain('Recompute the cohort denominator');
    expect(state.auditTrail[0].action).toBe('KPI_ACTUAL_RETURNED');
    expect(state.notifications[0].targetRoles).toEqual(['DEPARTMENT_HEAD']);
    expect(state.notifications[0].linkPath).toBe('/department/kpis/actuals');

    // Department Head records a corrected measurement that supersedes the returned row.
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    await recordMeasurement('kpi-1', {
      periodLabel: 'FY 2026/27 Q2',
      recordedValue: 95,
      targetValue: 85,
      notes: 'Corrected cohort denominator per Dean review.',
      correctionOfId: 'km-2',
    });
    state = mockDb.getState();
    const revised = state.kpiMeasurements[0];
    expect(revised.kpiId).toBe('kpi-1');
    expect(revised.periodLabel).toBe('FY 2026/27 Q2');
    expect(revised.recordedValue).toBe(95);
    expect(revised.supersedesId).toBe('km-2');
    expect(revised.verificationStatus).toBe('pending');
    expect(revised.achievementPercent).toBe(Number(((95 / 85) * 100).toFixed(2)));
    expect(state.auditTrail[0].action).toBe('KPI_MEASUREMENT_REVISED');
    expect(state.auditTrail[0].summary).toContain('superseding km-2');

    // Only one correction is allowed per returned measurement, in the same period.
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Q2',
        recordedValue: 96,
        targetValue: 85,
        notes: 'Second revision attempt',
        correctionOfId: 'km-2',
      })
    ).rejects.toThrow('A correction for this returned measurement has already been recorded.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Quarter 4',
        recordedValue: 94,
        targetValue: 88,
        notes: 'Out-of-period correction',
        correctionOfId: 'km-2',
      })
    ).rejects.toThrow('The measurement being corrected was not found for this KPI and reporting period.');
    await expect(
      recordMeasurement('kpi-1', {
        periodLabel: 'FY 2026/27 Q1',
        recordedValue: 86,
        targetValue: 80,
        notes: 'Correction against a non-returned measurement',
        correctionOfId: 'km-1',
      })
    ).rejects.toThrow('Only a measurement returned for correction can be revised for the same reporting period.');
  }, 20000);

  it('runs the full report workflow draft -> submit -> return -> correct -> resubmit -> approve with immutable approved records and traceable history', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');

    // Validation rules for draft reports.
    await expect(spmsService.saveReport(reportInput({ title: 'abc' }))).rejects.toThrow(
      'Report title must be at least 5 characters.'
    );
    await expect(spmsService.saveReport(reportInput({ reportingPeriod: '   ' }))).rejects.toThrow(
      'Reporting period is required.'
    );
    await expect(spmsService.saveReport(reportInput({ plannedTarget: 0 }))).rejects.toThrow(
      'Planned target must be greater than zero.'
    );
    await expect(spmsService.saveReport(reportInput({ actualAchievement: -1 }))).rejects.toThrow(
      'Actual achievement must be zero or greater.'
    );
    await expect(spmsService.saveReport(reportInput({ activitiesCompleted: '  ' }))).rejects.toThrow(
      'Activities completed is required.'
    );
    await expect(spmsService.saveReport(reportInput({ narrativeSummary: '' }))).rejects.toThrow(
      'Narrative summary is required.'
    );
    await expect(spmsService.saveReport(reportInput({ reportingDate: '2026-13-40' }))).rejects.toThrow(
      'Reporting date must be a valid date (YYYY-MM-DD).'
    );
    await expect(spmsService.saveReport(reportInput({ baselineValue: -1 }))).rejects.toThrow(
      'Baseline value must be zero or greater.'
    );
    await expect(spmsService.saveReport(reportInput({ previousAchievement: 250 }))).rejects.toThrow(
      'Previous-period achievement must be between 0 and 200 percent.'
    );
    await expect(spmsService.saveReport(reportInput({ implementationProgress: 120 }))).rejects.toThrow(
      'Implementation progress must be between 0 and 100 percent.'
    );
    await expect(spmsService.saveReport(reportInput({ performanceStatus: 'amazing' }))).rejects.toThrow(
      'Performance status must be one of exceeded, on_track, at_risk, off_track or critical.'
    );
    await expect(spmsService.saveReport(reportInput({ reportingPeriod: 'FY 2026/27 Quarter 9' }))).rejects.toThrow(
      'is not a configured reporting period.'
    );

    // Department scope and alignment.
    await expect(spmsService.saveReport(reportInput({ orgUnitId: 'org-cs' }))).rejects.toThrow(
      'You can only create or edit reports for your own department.'
    );
    await expect(spmsService.saveReport(reportInput({ kpiId: 'kpi-2' }))).rejects.toThrow(
      'You can only report against KPIs assigned to your own department.'
    );
    await expect(spmsService.saveReport(reportInput({ objectiveId: 'obj-1' }))).rejects.toThrow(
      'The selected KPI is not aligned to the selected strategic objective.'
    );
    await expect(spmsService.saveReport(reportInput({ evidenceIds: ['ev-2'] }))).rejects.toThrow(
      'Evidence documents must belong to the same department as the record.'
    );
    await expect(spmsService.saveReport(reportInput({ evidenceIds: ['ev-missing'] }))).rejects.toThrow(
      'Evidence document ev-missing was not found.'
    );

    // Create a new draft with computed achievement and status.
    const created = await spmsService.saveReport(reportInput());
    expect(created.id).toMatch(/^rep-/);
    expect(created.status).toBe('draft');
    expect(created.version).toBe(1);
    expect(created.achievementPercent).toBe(70);
    expect(created.performanceStatus).toBe('at_risk');
    expect(created.orgUnitId).toBe('org-se');
    expect(created.orgUnitName).toBe('Department of Software Engineering');
    expect(created.reportingOfficer).toBe('Hussen Ahmed');
    expect(created.evidenceIds).toEqual([]);
    let state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('REPORT_CREATED');
    expect(state.auditTrail[0].entityId).toBe(created.id);
    expect(state.auditTrail[0].actorName).toBe('Hussen Ahmed');

    // Duplicate report (same unit + type + period + KPI + objective) is blocked.
    await expect(spmsService.saveReport(reportInput())).rejects.toThrow(/already exists .*Update the existing report/);

    // Edit the seeded draft rep-5: version increments and audit is recorded.
    const draftEdit = await spmsService.saveReport(
      reportInput({
        id: 'rep-5',
        reportType: 'quarterly',
        reportingPeriod: 'FY 2026/27 Quarter 2',
        title: 'Q2 Software Engineering Capstone Mentorship Draft (Rev. 2)',
        actualAchievement: 88,
        plannedTarget: 100,
        baselineValue: 78,
        previousAchievement: 82,
        implementationProgress: 89,
        remarks: 'Pending final rubric signatures.',
      })
    );
    expect(draftEdit.status).toBe('draft');
    expect(draftEdit.version).toBe(2);
    expect(draftEdit.title).toContain('Rev. 2');
    expect(draftEdit.achievementPercent).toBe(88);
    expect(draftEdit.performanceStatus).toBe('on_track');
    expect(draftEdit.baselineValue).toBe(78);
    expect(draftEdit.previousAchievement).toBe(82);
    expect(draftEdit.implementationProgress).toBe(89);
    expect(draftEdit.remarks).toBe('Pending final rubric signatures.');
    state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('REPORT_UPDATED');
    expect(state.auditTrail[0].entityId).toBe('rep-5');

    // Submitted reports are read-only and cross-department edits are forbidden.
    await expect(
      spmsService.saveReport(
        reportInput({
          id: 'rep-1',
          reportType: 'quarterly',
          reportingPeriod: 'FY 2026/27 Quarter 2',
          actualAchievement: 92,
        })
      )
    ).rejects.toThrow(/Submitted reports are read-only\. A report in status submitted/);
    await expect(
      spmsService.saveReport(
        reportInput({
          id: 'rep-2',
          reportType: 'quarterly',
          reportingPeriod: 'FY 2026/27 Quarter 2',
        })
      )
    ).rejects.toThrow('You are not authorised to edit a report from another department.');

    // Submission requires supporting evidence.
    await expect(spmsService.submitReport('rep-5')).rejects.toThrow(
      'Attach at least one supporting evidence document (or evidence reference) before submitting the report.'
    );
    const attached = await spmsService.uploadEvidence({
      title: 'Q2 Capstone Industry Rubrics Pack',
      fileName: 'Q2_Capstone_Rubrics.pdf',
      fileType: 'application/pdf',
      fileSizeKb: 860,
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      reportId: 'rep-5',
      periodLabel: 'FY 2026/27 Quarter 2',
      uploadedBy: 'Hussen Ahmed',
      notes: 'Signed rubrics from all industry mentors.',
    });
    expect(attached.reportId).toBe('rep-5');

    const submitted = await spmsService.submitReport('rep-5');
    expect(submitted.status).toBe('submitted');
    expect(submitted.submittedAt).toBeTruthy();
    state = mockDb.getState();
    expect(state.reports.find((r) => r.id === 'rep-5')!.status).toBe('submitted');
    expect(state.auditTrail[0].action).toBe('REPORT_SUBMITTED');
    expect(state.auditTrail[0].entityType).toBe('PerformanceReport');
    expect(state.auditTrail[0].entityId).toBe('rep-5');
    expect(state.notifications[0].targetRoles).toEqual(['DEAN', 'SPDO']);
    expect(state.notifications[0].title).toBe('New Department Report Submitted');
    await expect(spmsService.submitReport('rep-5')).rejects.toThrow('Cannot submit report from status submitted.');
    await expect(
      spmsService.saveReport(
        reportInput({
          id: 'rep-5',
          reportType: 'quarterly',
          reportingPeriod: 'FY 2026/27 Quarter 2',
        })
      )
    ).rejects.toThrow(/Submitted reports are read-only/);

    // Dean returns the report with reviewer comments.
    await spmsService.loginAsRole('DEAN');
    await spmsService.reviewReport(
      'rep-5',
      'returned',
      'Dr. Chaltu Regassa',
      'Clarify Q2 variance in the narrative and attach the updated rubric summary.'
    );
    state = mockDb.getState();
    let rep5 = state.reports.find((r) => r.id === 'rep-5')!;
    expect(rep5.status).toBe('returned');
    expect(rep5.reviewedBy).toBe('Dr. Chaltu Regassa');
    expect(rep5.reviewedAt).toBeTruthy();
    expect(rep5.reviewerComment).toContain('Clarify Q2 variance');
    expect(rep5.finalized).toBe(false);
    expect(state.auditTrail[0].action).toBe('REPORT_RETURNED');
    expect(state.notifications[0].targetRoles).toEqual(['DEPARTMENT_HEAD']);
    expect(state.notifications[0].title).toBe('Report Returned for Correction');
    expect(state.notifications[0].linkPath).toBe('/department/reports/returned');

    // Department Head corrects the returned report (version preserved, status remains returned).
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const corrected = await spmsService.saveReport(
      reportInput({
        id: 'rep-5',
        reportType: 'quarterly',
        reportingPeriod: 'FY 2026/27 Quarter 2',
        title: 'Q2 Software Engineering Capstone Mentorship Report (Corrected)',
        actualAchievement: 88,
        plannedTarget: 100,
        narrativeSummary:
          'Revised narrative clarifies the 12% capstone completion variance and documents remedial mentor sessions.',
        evidenceIds: [attached.id],
        evidenceRefs: ['Q2 Capstone Rubrics Pack', 'Capstone midpoint attendance register'],
      })
    );
    expect(corrected.status).toBe('returned');
    expect(corrected.version).toBe(3);
    expect(corrected.title).toContain('(Corrected)');
    expect(corrected.narrativeSummary).toContain('Revised narrative');
    expect(corrected.evidenceIds).toEqual([attached.id]);
    expect(corrected.evidenceRefs).toEqual(['Q2 Capstone Rubrics Pack', 'Capstone midpoint attendance register']);
    state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('REPORT_UPDATED');
    expect(state.auditTrail[0].summary).toContain('v3');

    const resubmitted = await spmsService.submitReport('rep-5');
    expect(resubmitted.status).toBe('resubmitted');
    expect(resubmitted.reviewedBy).toBeUndefined();
    expect(resubmitted.reviewerComment).toBeUndefined();
    expect(resubmitted.finalized).toBe(false);
    state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('REPORT_RESUBMITTED');
    expect(state.notifications[0].title).toBe('Corrected Report Resubmitted');
    expect(state.notifications[0].targetRoles).toEqual(['DEAN', 'SPDO']);

    // Dean approves the resubmission; the record becomes finalised.
    await spmsService.loginAsRole('DEAN');
    await spmsService.reviewReport('rep-5', 'approved', 'Dr. Chaltu Regassa', 'Approved after correction.');
    state = mockDb.getState();
    rep5 = state.reports.find((r) => r.id === 'rep-5')!;
    expect(rep5.status).toBe('approved');
    expect(rep5.finalized).toBe(true);
    expect(rep5.reviewedBy).toBe('Dr. Chaltu Regassa');
    expect(rep5.reviewerComment).toBe('Approved after correction.');
    expect(state.auditTrail[0].action).toBe('REPORT_APPROVED');
    expect(state.notifications[0].targetRoles).toEqual(['SPDO', 'DEPARTMENT_HEAD']);
    expect(state.notifications[0].title).toBe('Report Approved');

    // Approved reports are immutable, even for their owning Department Head.
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    await expect(
      spmsService.saveReport(
        reportInput({
          id: 'rep-5',
          reportType: 'quarterly',
          reportingPeriod: 'FY 2026/27 Quarter 2',
          actualAchievement: 99,
        })
      )
    ).rejects.toThrow('Approved performance reports are immutable.');

    // History exposes version snapshots and reviewer decisions; cross-unit history is blocked.
    const history = await spmsService.getReportHistory('rep-5');
    expect(history.reportId).toBe('rep-5');
    expect(history.versions[0].versionNumber).toBe(3);
    expect(history.versions[0].status).toBe('approved');
    expect(history.versions.length).toBeGreaterThan(1);
    const returnReview = history.reviews.find((r) => r.decision === 'returned');
    expect(returnReview).toBeTruthy();
    expect(returnReview!.reviewerName).toBe('Dr. Chaltu Regassa');
    expect(returnReview!.comment).toMatch(/Clarify Q2 variance/);
    const approveReview = history.reviews.find((r) => r.decision === 'approved');
    expect(approveReview).toBeTruthy();
    expect(approveReview!.comment).toMatch(/Approved after correction/);
    await expect(spmsService.getReportHistory('rep-2')).rejects.toThrow(
      'You can only view history for reports in your own department.'
    );

    // Report exports: PDF, Excel and CSV download with audit logging; scope and existence enforced.
    const dl = stubDownloads();
    try {
      await expect(spmsService.downloadReportFile('rep-2', 'pdf')).rejects.toThrow(
        'You can only export reports belonging to your own department.'
      );
      await expect(spmsService.downloadReportFile('rep-missing', 'pdf')).rejects.toThrow('Report not found');

      await spmsService.downloadReportFile('rep-5', 'csv');
      expect(dl.downloadNames()).toEqual(['RPT-Q2-SE-DRAFT.csv']);
      const csvText = await readBlobText(dl.blobs[dl.blobs.length - 1]);
      expect(csvText).toContain('RPT-Q2-SE-DRAFT');
      expect(csvText).toContain('Department of Software Engineering');
      expect(csvText).toContain('approved');
      let audit = mockDb.getState().auditTrail[0];
      expect(audit.action).toBe('REPORT_EXPORTED');
      expect(audit.entityId).toBe('rep-5');
      expect(audit.summary).toContain('as CSV');

      await spmsService.downloadReportFile('rep-5', 'xlsx');
      expect(dl.downloadNames()).toContain('RPT-Q2-SE-DRAFT.xlsx');
      const xlsxBlob = dl.blobs[dl.blobs.length - 1];
      expect(xlsxBlob.size).toBeGreaterThan(500);
      expect(xlsxBlob.type).toContain('spreadsheetml');
      audit = mockDb.getState().auditTrail[0];
      expect(audit.action).toBe('REPORT_EXPORTED');
      expect(audit.summary).toContain('as XLSX');

      await spmsService.downloadReportFile('rep-5', 'pdf');
      expect(dl.downloadNames()).toContain('RPT-Q2-SE-DRAFT.pdf');
      const pdfText = await readBlobText(dl.blobs[dl.blobs.length - 1]);
      expect(pdfText.startsWith('%PDF-')).toBe(true);
      expect(pdfText).toContain('Report Identification');
      expect(pdfText).toContain('RPT-Q2-SE-DRAFT');
      expect(pdfText).toContain('Approved after correction.');
      expect(pdfText).toContain('Q2 Capstone Industry Rubrics Pack');
      audit = mockDb.getState().auditTrail[0];
      expect(audit.action).toBe('REPORT_EXPORTED');
      expect(audit.summary).toContain('as PDF');
    } finally {
      dl.restore();
    }
  }, 30000);

  it('enforces evidence validation, linkage, versioning, verification segregation and secure download', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');

    // File, title and size validation.
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), title: '   ' })).rejects.toThrow(
      'Evidence title is required.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), fileName: '' })).rejects.toThrow(
      'Evidence file name is required.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), fileName: 'setup.exe' })).rejects.toThrow(
      'Unsupported evidence file type. Allowed formats: PDF, DOCX, XLSX, JPG and PNG.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), fileSizeKb: 0 })).rejects.toThrow(
      'Evidence file size must be greater than zero.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), fileSizeKb: 10241 })).rejects.toThrow(
      'Evidence files must not exceed 10 MB.'
    );

    // Department scope and linked-record validation.
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), orgUnitId: 'org-cs' })).rejects.toThrow(
      'You can only upload evidence for your own department.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), reportId: 'rep-2' })).rejects.toThrow(
      'Linked performance report must belong to the same department as the evidence.'
    );
    await expect(spmsService.uploadEvidence({ ...evidenceInput(), reportId: 'rep-missing' })).rejects.toThrow(
      'Linked performance report was not found.'
    );
    await expect(
      spmsService.uploadEvidence({ ...evidenceInput(), reportId: undefined, kpiId: 'kpi-2' })
    ).rejects.toThrow('Linked KPI must belong to the same department as the evidence.');
    await expect(
      spmsService.uploadEvidence({ ...evidenceInput(), reportId: undefined, objectiveId: 'obj-1' })
    ).rejects.toThrow('Linked strategic objective must belong to the same department as the evidence.');
    await expect(
      spmsService.uploadEvidence({ ...evidenceInput(), reportId: undefined, activityId: 'act-3' })
    ).rejects.toThrow('Linked activity must belong to the same department as the evidence.');

    // Valid upload is metadata-only (never leaks storage paths), pending verification and audited.
    const v1 = await spmsService.uploadEvidence(evidenceInput());
    expect(v1.id).toMatch(/^ev-/);
    expect(v1.version).toBe(1);
    expect(v1.verificationStatus).toBe('pending');
    expect(v1.uploadedBy).toBe('Hussen Ahmed');
    expect(v1.orgUnitId).toBe('org-se');
    expect(v1.orgUnitName).toBe('Department of Software Engineering');
    expect(v1.uploadedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(v1.versionHistory).toBeUndefined();
    expect((v1 as unknown as Record<string, unknown>).storagePath).toBeUndefined();
    let state = mockDb.getState();
    expect(state.auditTrail[0].action).toBe('EVIDENCE_UPLOADED');
    expect(state.auditTrail[0].entityType).toBe('Document');
    expect(state.auditTrail[0].entityId).toBe(v1.id);

    // Replacing the same evidence title for the same report creates version 2 and preserves version history.
    const v2 = await spmsService.uploadEvidence({
      ...evidenceInput(),
      fileName: 'Capstone_Feedback_Forms_v2.pdf',
      fileSizeKb: 720,
      notes: 'Rescanned forms with legible signatures.',
    });
    expect(v2.version).toBe(2);
    expect(v2.fileName).toBe('Capstone_Feedback_Forms_v2.pdf');
    expect(v2.versionHistory).toHaveLength(1);
    expect(v2.versionHistory![0]).toMatchObject({
      version: 1,
      fileName: 'Capstone_Feedback_Forms.pdf',
      uploadedBy: 'Hussen Ahmed',
    });

    // Department Head cannot verify or reject their own uploads or other units' evidence.
    await expect(spmsService.verifyEvidence(v1.id, 'verified', 'Hussen Ahmed')).rejects.toThrow(
      'You cannot verify or reject evidence that you uploaded yourself.'
    );
    await expect(spmsService.verifyEvidence(v1.id, 'verified', 'External Verifier')).rejects.toThrow(
      'You cannot verify or reject evidence that you uploaded yourself.'
    );
    await expect(spmsService.verifyEvidence('ev-1', 'verified', 'Hussen Ahmed')).rejects.toThrow(
      'You cannot verify or reject evidence that you uploaded yourself.'
    );
    await expect(spmsService.verifyEvidence('ev-2', 'verified', 'Hussen Ahmed')).rejects.toThrow(
      'You can only verify or reject evidence belonging to your own department.'
    );
    await expect(spmsService.verifyEvidence('ev-missing', 'verified', 'Hussen Ahmed')).rejects.toThrow(
      'Evidence document not found'
    );

    // Authorised reviewer (Dean) verifies and rejects with validation and notifications.
    await spmsService.loginAsRole('DEAN');
    await expect(
      spmsService.verifyEvidence(v2.id, 'pending' as never, 'Dr. Chaltu Regassa')
    ).rejects.toThrow('Verification status must be either verified or rejected.');
    await expect(
      spmsService.verifyEvidence(v2.id, 'rejected', 'Dr. Chaltu Regassa', 'bad')
    ).rejects.toThrow('A rejection comment (at least 5 characters) is required.');

    await spmsService.verifyEvidence(v1.id, 'verified', 'Dr. Chaltu Regassa', 'Signatures match the mentor register.');
    state = mockDb.getState();
    const verified = state.evidence.find((e) => e.id === v1.id)!;
    expect(verified.verificationStatus).toBe('verified');
    expect(verified.verifiedBy).toBe('Dr. Chaltu Regassa');
    expect(verified.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(verified.reviewComment).toBe('Signatures match the mentor register.');
    expect((verified as unknown as Record<string, unknown>).storagePath).toBeUndefined();
    expect(state.auditTrail[0].action).toBe('EVIDENCE_VERIFIED');
    expect(state.auditTrail[0].entityId).toBe(v1.id);
    expect(state.notifications[0].targetRoles).toEqual(['DEPARTMENT_HEAD']);
    expect(state.notifications[0].title).toBe('Evidence Verified');

    await spmsService.verifyEvidence(
      v2.id,
      'rejected',
      'Dr. Chaltu Regassa',
      'Signature page is illegible; upload a rescanned copy.'
    );
    state = mockDb.getState();
    const rejected = state.evidence.find((e) => e.id === v2.id)!;
    expect(rejected.verificationStatus).toBe('rejected');
    expect(rejected.verifiedBy).toBe('Dr. Chaltu Regassa');
    expect(rejected.reviewComment).toContain('Signature page is illegible');
    expect(state.auditTrail[0].action).toBe('EVIDENCE_REJECTED');
    expect(state.notifications[0].targetRoles).toEqual(['DEPARTMENT_HEAD']);
    expect(state.notifications[0].title).toBe('Evidence Rejected');
    expect(state.notifications[0].type).toBe('action_required');

    // Evidence preview/download is scoped and audited.
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const dl = stubDownloads();
    try {
      await expect(spmsService.downloadEvidenceFile('ev-2')).rejects.toThrow(
        'You can only download evidence belonging to your own department.'
      );
      await expect(spmsService.downloadEvidenceFile('ev-missing')).rejects.toThrow(
        'Evidence document not found'
      );

      await spmsService.downloadEvidenceFile('ev-1');
      expect(dl.downloadNames()).toEqual(['SE_Mock_Exit_Exam_Q2_2026.pdf']);
      const ev1Pdf = await readBlobText(dl.blobs[0]);
      expect(ev1Pdf.startsWith('%PDF-')).toBe(true);
      expect(ev1Pdf).toContain('Evidence Record');
      expect(ev1Pdf).toContain('SE Mock Exit Exam Attendance & Score Sheet');
      expect(ev1Pdf).toContain('Uploaded By: Hussen Ahmed');
      expect(ev1Pdf).toContain('Version 1');

      await spmsService.downloadEvidenceFile(v2.id);
      expect(dl.downloadNames()).toContain('Capstone_Feedback_Forms_v2.pdf');
      const v2Pdf = await readBlobText(dl.blobs[dl.blobs.length - 1]);
      expect(v2Pdf.startsWith('%PDF-')).toBe(true);
      expect(v2Pdf).toContain('Version 2');
      expect(v2Pdf).toContain('Version History');
      expect(v2Pdf).toContain('v1: Capstone_Feedback_Forms.pdf');
    } finally {
      dl.restore();
    }
  }, 20000);

  it('supports notification centre actions, notification preferences, self-service profile updates and password change', async () => {
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const dl = stubDownloads();
    try {
      const notifications = renderAt('/department/notifications');
      await waitFor(
        () => {
          expect(screen.getAllByText('Returned Report Requires Evidence').length).toBeGreaterThan(0);
        },
        { timeout: 8000 }
      );
      expect(
        screen.getByText(/Computer Science Q2 report returned by Dean for missing store GRV/)
      ).toBeInTheDocument();
      // Notifications addressed to other actors never appear in the Department Head inbox.
      expect(screen.queryByText(/Decision Item Awaiting Executive Review/)).not.toBeInTheDocument();

      const search = screen.getByPlaceholderText('Search notifications by title or message...');
      fireEvent.change(search, { target: { value: 'zzzz-no-match' } });
      await waitFor(() => {
        expect(screen.getByText('No notifications in this view.')).toBeInTheDocument();
      });
      fireEvent.change(search, { target: { value: '' } });
      await waitFor(() => {
        expect(screen.getAllByText('Returned Report Requires Evidence').length).toBeGreaterThan(0);
      });

      // Export notification history.
      fireEvent.click(screen.getByRole('button', { name: /Export History/i }));
      await waitFor(() => {
        expect(dl.clickSpy).toHaveBeenCalledTimes(1);
      });
      expect(dl.downloadNames()[0]).toBe('hu-notifications-history.csv');
      const csv = await readBlobText(dl.blobs[0]);
      expect(csv).toContain('Returned Report Requires Evidence');
      expect(csv).toContain('Unread');

      // Mark all Department Head notifications as read without touching other actors' inboxes.
      const unreadForDept = () =>
        mockDb.getState().notifications.filter((n) => n.targetRoles.includes('DEPARTMENT_HEAD') && !n.isRead)
          .length;
      const otherUnread = () =>
        mockDb.getState().notifications.filter((n) => !n.targetRoles.includes('DEPARTMENT_HEAD') && !n.isRead)
          .length;
      expect(unreadForDept()).toBeGreaterThan(0);
      const otherBefore = otherUnread();
      fireEvent.click(screen.getByRole('button', { name: /Mark All Read/i }));
      await waitFor(
        () => {
          expect(unreadForDept()).toBe(0);
        },
        { timeout: 8000 }
      );
      expect(otherUnread()).toBe(otherBefore);
      await waitFor(
        () => {
          expect(screen.getByText(/\(0 unread\)/)).toBeInTheDocument();
        },
        { timeout: 8000 }
      );
      notifications.unmount();

      // Notification preferences are editable on the profile page and persisted.
      const profile = renderAt('/department/profile');
      await waitFor(
        () => {
          expect(screen.getByText('Notification Preferences')).toBeInTheDocument();
        },
        { timeout: 8000 }
      );
      await waitFor(
        () => {
          expect(screen.getByRole('button', { name: /Save Notification Preferences/i })).toBeEnabled();
        },
        { timeout: 8000 }
      );
      expect(screen.getByText('Account Security & Session Information')).toBeInTheDocument();
      const digest = document.getElementById('dept-pref-emailDigest') as HTMLInputElement;
      expect(digest).toBeTruthy();
      expect(digest.checked).toBe(false);
      fireEvent.click(digest);
      expect(digest.checked).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: /Save Notification Preferences/i }));
      await waitFor(
        () => {
          expect(mockDb.getState().notificationPreferences.emailDigest).toBe(true);
        },
        { timeout: 8000 }
      );
      profile.unmount();

      // Profile self-service validation and permitted-field enforcement.
      await expect(spmsService.updateProfile({ fullName: 'A' })).rejects.toThrow(
        'Full name must be at least 2 characters.'
      );
      await expect(spmsService.changePassword('', 'short')).rejects.toThrow(
        'New password must be at least 8 characters long.'
      );
      await expect(spmsService.changePassword('', 'LongEnough#2026')).rejects.toThrow(
        'Current password is required for verification.'
      );

      const tamperedPatch = {
        fullName: 'Hussen Ahmed Ali',
        phone: '+251 911 000 111',
        title: 'Head, Department of Software Engineering',
        role: 'SYSTEM_ADMIN',
        orgUnitId: 'org-cs',
      } as unknown as Parameters<typeof spmsService.updateProfile>[0];
      const updated = await spmsService.updateProfile(tamperedPatch);
      expect(updated.fullName).toBe('Hussen Ahmed Ali');
      expect(updated.role).toBe('DEPARTMENT_HEAD');
      expect(updated.orgUnitId).toBe('org-se');
      const stored = mockDb.getState().users.find((u) => u.id === 'usr-dept')!;
      expect(stored.fullName).toBe('Hussen Ahmed Ali');
      expect(stored.phone).toBe('+251 911 000 111');
      expect(stored.role).toBe('DEPARTMENT_HEAD');
      expect(stored.orgUnitId).toBe('org-se');
      expect(mockDb.getState().auditTrail[0].action).toBe('PROFILE_UPDATED');
      expect(mockDb.getState().auditTrail[0].entityId).toBe('usr-dept');

      const changed = await spmsService.changePassword('CurrentPass#2026', 'NewSecurePass#2026');
      expect(changed).toEqual({ updated: true });
      expect(mockDb.getState().auditTrail[0].action).toBe('PASSWORD_CHANGED');

      const prefs = await spmsService.getNotificationPreferences();
      expect(prefs.emailDigest).toBe(true);
      await spmsService.updateNotificationPreferences({ ...prefs, deadlineAlerts: false });
      const reloaded = await spmsService.getNotificationPreferences();
      expect(reloaded.deadlineAlerts).toBe(false);
      expect(reloaded.emailDigest).toBe(true);
    } finally {
      dl.restore();
    }
  }, 20000);

  it('corrects and resubmits a Dean-returned report through the reporting workspace UI while approved records stay locked', async () => {
    await spmsService.loginAsRole('DEAN');
    await spmsService.reviewReport(
      'rep-5',
      'returned',
      'Dr. Chaltu Regassa',
      'Attach the industry rubric evidence pack and clarify the capstone variance.'
    );
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const attachment = await spmsService.uploadEvidence({
      title: 'Q2 Capstone Rubric Evidence Pack',
      fileName: 'Q2_Capstone_Rubrics_Pack.pdf',
      fileType: 'application/pdf',
      fileSizeKb: 540,
      orgUnitId: 'org-se',
      orgUnitName: 'Department of Software Engineering',
      reportId: 'rep-5',
      uploadedBy: 'Hussen Ahmed',
      notes: 'Signed industry rubric pack attached for Dean review.',
    });

    const returnedView = renderAt('/department/reports/returned');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Q2 Software Engineering Capstone Mentorship Draft/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.getByText(/Attach the industry rubric evidence pack and clarify the capstone variance/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Correct Returned/i }));
    await waitFor(
      () => {
        expect(screen.getByText(/Returned by Dr\. Chaltu Regassa/i)).toBeInTheDocument();
      },
      { timeout: 8000 }
    );
    // The editor pre-selects the returned report's evidence; attach the newly uploaded rubric pack.
    const evidenceCheckbox = screen
      .getByText('Q2 Capstone Rubric Evidence Pack')
      .closest('label')!
      .querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(evidenceCheckbox.checked).toBe(false);
    fireEvent.click(evidenceCheckbox);
    expect(evidenceCheckbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Save & Resubmit Report/i }));
    await waitFor(
      () => {
        expect(mockDb.getState().reports.find((r) => r.id === 'rep-5')!.status).toBe('resubmitted');
      },
      { timeout: 8000 }
    );
    const rep5 = mockDb.getState().reports.find((r) => r.id === 'rep-5')!;
    expect(rep5.version).toBe(2);
    expect(rep5.evidenceIds).toEqual([attachment.id]);
    expect(rep5.reviewedBy).toBeUndefined();
    expect(mockDb.getState().auditTrail[0].action).toBe('REPORT_RESUBMITTED');
    returnedView.unmount();

    // The Dean approves the resubmission; the approved route is read-only for the Department Head.
    await spmsService.loginAsRole('DEAN');
    await spmsService.reviewReport('rep-5', 'approved', 'Dr. Chaltu Regassa', 'Approved with evidence pack.');
    await spmsService.loginAsRole('DEPARTMENT_HEAD');
    const approvedView = renderAt('/department/reports/approved');
    await waitFor(
      () => {
        expect(screen.getAllByText(/Q2 Software Engineering Capstone Mentorship Draft/i).length).toBeGreaterThan(0);
      },
      { timeout: 8000 }
    );
    expect(screen.queryByRole('button', { name: /Correct Returned/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Draft/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Resubmit/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Q2 Computer Science Lab Modernization/i)).not.toBeInTheDocument();
    approvedView.unmount();
  }, 30000);
});
