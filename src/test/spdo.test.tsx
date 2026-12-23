import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

describe('HU-SPMS Actor 3: SPDO Strategic Planning & Development Workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDb.resetToSeed();
  });

  it('manages strategic plan lifecycle with version snapshots, return comments, publish and archive lock', async () => {
    await spmsService.loginAsRole('SPDO');
    const created = await spmsService.createStrategicPlan({
      code: 'SP-2027-2032',
      title: 'Haramaya University Strategic Plan 2027-2032',
      periodLabel: 'FY 2027/28 - FY 2031/32',
      startYear: 2027,
      endYear: 2032,
      summary: 'Five-year strategic direction for teaching, research and community engagement.',
      version: 'v1.0',
      status: 'draft',
      ownerUnit: 'Strategic Planning & Development Office',
      progressPercent: 0,
      vision: 'A premier research university serving the region.',
      mission: 'Produce competent graduates and solve societal problems through research.',
      goals: ['Improve graduate employability', 'Expand applied research output'],
      priorities: ['Digital transformation', 'Research excellence'],
      outcomes: ['90% graduate employability'],
    });
    expect(created.status).toBe('draft');
    expect(created.vision).toContain('premier research university');
    expect(created.goals).toHaveLength(2);

    await expect(
      spmsService.createStrategicPlan({
        code: 'SP-2027-2032',
        title: 'Duplicate code plan',
        periodLabel: 'FY 2027/28 - FY 2031/32',
        startYear: 2027,
        endYear: 2032,
        summary: 'Duplicate plan with same code should be rejected.',
        version: 'v1.0',
        status: 'draft',
        ownerUnit: 'SPDO',
        progressPercent: 0,
        goals: [],
        priorities: [],
        outcomes: [],
      })
    ).rejects.toThrow();

    const updated = await spmsService.updateStrategicPlan(
      created.id,
      {
        vision: 'A globally recognised research university.',
        changeSummary: 'Refined vision statement',
      },
      'SPDO Planner'
    );
    expect(updated?.version).toBe('v1.1');

    await expect(
      spmsService.updateStrategicPlanStatus(created.id, 'published', 'Prof. President')
    ).rejects.toThrow();

    await spmsService.updateStrategicPlanStatus(created.id, 'under_review', undefined, 'Submitted for review', 'SPDO');
    await expect(
      spmsService.updateStrategicPlanStatus(created.id, 'returned', undefined, 'no', 'President')
    ).rejects.toThrow();
    await spmsService.updateStrategicPlanStatus(
      created.id,
      'returned',
      undefined,
      'Please align the vision with the national TVET strategy.',
      'President'
    );
    const returnedPlan = mockDb.getState().strategicPlans.find((plan) => plan.id === created.id);
    expect(returnedPlan?.status).toBe('returned');
    expect(returnedPlan?.reviewComment).toContain('national TVET strategy');

    await spmsService.updateStrategicPlanStatus(created.id, 'under_review', undefined, 'Resubmitted', 'SPDO');
    expect(mockDb.getState().strategicPlans.find((plan) => plan.id === created.id)?.status).toBe('under_review');
    await spmsService.updateStrategicPlanStatus(created.id, 'approved', 'Prof. President', 'Approved by Senate', 'President');
    await spmsService.updateStrategicPlanStatus(created.id, 'published', undefined, 'Published', 'President');

    await expect(
      spmsService.updateStrategicPlan(created.id, { title: 'Illegal edit after publish' })
    ).rejects.toThrow();

    await spmsService.updateStrategicPlanStatus(created.id, 'archived', undefined, 'Superseded', 'SPDO');
    await expect(
      spmsService.updateStrategicPlanStatus(created.id, 'under_review', undefined, 'Reopen', 'SPDO')
    ).rejects.toThrow();

    const versions = await spmsService.listStrategicPlanVersions(created.id);
    expect(versions.length).toBeGreaterThanOrEqual(6);
    expect(versions.some((version) => version.remarks.includes('Refined vision'))).toBe(true);
    expect(versions.some((version) => version.remarks.includes('national TVET'))).toBe(true);
    expect(versions[0].status).toBe('archived');
  });

  it('calculates direction-aware KPI achievement and preserves measurement history', async () => {
    await spmsService.loginAsRole('SPDO');
    const before = mockDb.getState().kpiMeasurements.length;
    const kpi = await spmsService.createKPI({
      code: 'KPI-SPDO-TEST',
      title: 'Average Procurement Turnaround Time',
      description: 'Average days taken to complete procurement requests.',
      category: 'Institutional Governance',
      objectiveId: 'obj-1',
      orgUnitId: 'org-spdo',
      orgUnitName: 'Strategic Planning & Development Office',
      unitType: 'number',
      unitLabel: 'days',
      baselineValue: 20,
      annualTarget: 8,
      q1Target: 16,
      q2Target: 13,
      q3Target: 10,
      q4Target: 8,
      currentActual: 14,
      achievementPercent: 0,
      status: 'on_track',
      direction: 'lower_is_better',
      measurementMethod: 'Procurement register review',
      isActive: true,
    });

    await spmsService.recordKPIMeasurement(kpi.id, {
      periodLabel: 'FY 2026/27 Q2',
      recordedValue: 10,
      targetValue: 13,
      recordedBy: 'SPDO M&E Officer',
      notes: 'Improved by one working day',
    });
    const atTarget = mockDb.getState().kpis.find((item) => item.id === kpi.id);
    expect(atTarget?.achievementPercent).toBe(100);
    expect(atTarget?.status).toBe('exceeding');

    await spmsService.recordKPIMeasurement(kpi.id, {
      periodLabel: 'FY 2026/27 Q3',
      recordedValue: 18,
      targetValue: 10,
      recordedBy: 'SPDO M&E Officer',
      notes: 'Delayed due to supplier verification',
    });
    const after = mockDb.getState();
    const offTrack = after.kpis.find((item) => item.id === kpi.id);
    expect(offTrack?.achievementPercent).toBeLessThan(100);
    expect(after.kpiMeasurements.length).toBe(before + 2);
    const latest = after.kpiMeasurements.find((m) => m.kpiId === kpi.id);
    expect(latest?.recordedValue).toBe(18);
  });

  it('updates activity progress with evidence and records SPDO verification', async () => {
    await spmsService.loginAsRole('SPDO');
    const activity = mockDb.getState().activities[0];
    await spmsService.updateActivityStatus(activity.id, 'completed', '100%', {
      progressPercent: 100,
      evidenceIds: ['ev-1'],
      verified: true,
      verifiedBy: 'SPDO M&E Officer',
    });
    const updated = mockDb.getState().activities.find((item) => item.id === activity.id);
    expect(updated?.status).toBe('completed');
    expect(updated?.progressPercent).toBe(100);
    expect(updated?.evidenceIds).toEqual(['ev-1']);
    expect(updated?.verifiedBy).toBe('SPDO M&E Officer');
    expect(updated?.verifiedAt).toBeTruthy();
  });

  it('sends reporting cycle reminders only for open periods and notifies responsible units', async () => {
    await spmsService.loginAsRole('SPDO');
    const cycles = mockDb.getState().reportingCycles;
    const openCycle = cycles.find((cycle) => cycle.status === 'open');
    const closedCycle = cycles.find((cycle) => cycle.status === 'closed');
    expect(openCycle).toBeTruthy();
    expect(closedCycle).toBeTruthy();

    const notificationsBefore = mockDb.getState().notifications.length;
    const result = await spmsService.sendReportingCycleReminder(openCycle!.id);
    expect(result.remindersSent).toBeGreaterThan(0);
    expect(mockDb.getState().notifications.length).toBeGreaterThan(notificationsBefore);

    await expect(spmsService.sendReportingCycleReminder(closedCycle!.id)).rejects.toThrow();
    await expect(spmsService.sendReportingCycleReminder('missing-cycle')).rejects.toThrow();
  });

  it('runs survey creation, close/reopen, anonymised results and suggestion status management', async () => {
    await spmsService.loginAsRole('SPDO');
    const survey = await spmsService.createSurvey({
      title: 'FY 2026/27 Library Services Survey',
      description: 'Gather student feedback on library hours, digital resources and study spaces.',
      reportingPeriod: 'FY 2026/27 Quarter 2',
      deadline: '2027-01-20',
      status: 'active',
      questions: [
        { prompt: 'How satisfied are you with library opening hours?', type: 'rating' },
        { prompt: 'What resource should the library add next?', type: 'text' },
      ],
    });
    expect(survey.status).toBe('active');
    expect(survey.questions).toHaveLength(2);

    await expect(
      spmsService.createSurvey({
        title: survey.title,
        description: survey.description,
        reportingPeriod: survey.reportingPeriod,
        deadline: survey.deadline,
        questions: survey.questions,
      })
    ).rejects.toThrow();

    const closed = await spmsService.updateSurveyStatus(survey.id, 'closed');
    expect(closed.status).toBe('closed');
    await expect(
      spmsService.submitSurveyResponse(survey.id, { 'q-1': 5 })
    ).rejects.toThrow();

    const reopened = await spmsService.updateSurveyStatus(survey.id, 'active');
    expect(reopened.status).toBe('active');

    const seeded = mockDb.getState().surveys.find((item) => item.id === 'srv-1');
    const results = await spmsService.getSurveyResults(seeded!.id);
    expect(results.totalResponses).toBe(seeded!.totalResponses);
    expect(results.questions.length).toBe(seeded!.questions.length);
    expect(results.questions[0].type).toBe('rating');
    expect(results.questions[0].averageRating).toBeGreaterThan(0);
    expect(JSON.stringify(results)).not.toContain('studentId');

    const suggestion = mockDb.getState().suggestions[0];
    await spmsService.updateSuggestionStatus(suggestion.id, 'under_review', undefined, 'SPDO Analyst');
    expect(mockDb.getState().suggestions.find((item) => item.id === suggestion.id)?.status).toBe('under_review');
    await expect(
      spmsService.updateSuggestionStatus(suggestion.id, 'responded', 'too short', 'SPDO Analyst')
    ).rejects.toThrow();
    await spmsService.updateSuggestionStatus(
      suggestion.id,
      'responded',
      'The suggestion has been reviewed and referred to the library directorate for implementation.',
      'SPDO Analyst'
    );
    await spmsService.updateSuggestionStatus(suggestion.id, 'implemented', undefined, 'SPDO Analyst');
    const finalSuggestion = mockDb.getState().suggestions.find((item) => item.id === suggestion.id);
    expect(finalSuggestion?.status).toBe('implemented');
    expect(finalSuggestion?.respondedBy).toBe('SPDO Analyst');
  });

  it('renders SPDO dashboard, report generation/export center, donor reports, survey results and notifications', async () => {
    await spmsService.loginAsRole('SPDO');

    const dashboard = renderAt('/planning');
    await waitFor(() => {
      expect(screen.getAllByText(/Strategic Planning/i).length).toBeGreaterThan(0);
    });
    dashboard.unmount();

    const exportCenter = renderAt('/planning/generate/export');
    await waitFor(() => {
      expect(screen.getAllByText(/Report Generation & Export Center/i).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText(/Export History/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Performance Report Package/i)).toBeInTheDocument();
    exportCenter.unmount();

    const quarterly = renderAt('/planning/generate/quarterly');
    await waitFor(() => {
      expect(screen.getByText(/5\. Findings, Performance Gaps & Recommendations/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/1\. Executive Summary/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. KPI Actual vs Target/i)).toBeInTheDocument();
    quarterly.unmount();

    const donorReports = renderAt('/planning/donor/reports');
    await waitFor(() => {
      expect(screen.getByText(/Donor Project Progress Reports/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Report Readiness/i).length).toBeGreaterThan(0);
    donorReports.unmount();

    const surveyResults = renderAt('/planning/engagement/results');
    await waitFor(() => {
      expect(screen.getByText(/Student Survey Results & Participation Analytics/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Privacy notice/i)).toBeInTheDocument();
    surveyResults.unmount();

    const notifications = renderAt('/planning/notifications');
    await waitFor(() => {
      expect(screen.getByText(/Notification Center/i)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Search notifications/i)).toBeInTheDocument();
    notifications.unmount();
  }, 30000);
});
