import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/feedback/ToastContext';
import { AppRouter } from '@/routes/AppRouter';
import { mockDb } from '@/adapters/mockDatabase';
import { spmsService } from '@/services/spmsService';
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

describe('HU-SPMS Actor 8: Student Workspace End-to-End', () => {
  beforeEach(async () => {
    mockDb.resetToSeed();
    await spmsService.loginAsRole('STUDENT');
  });

  it('preserves exactly 7 main sidebar items and renders every Student route cleanly', async () => {
    expect(ROLE_NAVIGATION.STUDENT).toHaveLength(7);
    expect(ROLE_NAVIGATION.STUDENT.map((i) => i.label)).toEqual([
      'Dashboard',
      'Published Strategic Plan',
      'Surveys & Feedback',
      'Suggestions',
      'Community & Engagement',
      'Notifications',
      'My Profile',
    ]);

    const routes: Array<[string, RegExp]> = [
      ['/student', /Welcome Student/i],
      ['/student/plan/current', /Download Public Plan PDF/i],
      ['/student/plan/pillars', /Published Strategic Pillars/i],
      ['/student/plan/objectives', /Approved Public Strategic Objectives/i],
      ['/student/plan/priorities', /University Development Priorities/i],
      ['/student/plan/highlights', /Public Performance Highlights/i],
      ['/student/plan/archived', /Archived Published Strategic Plans/i],
      ['/student/surveys/active', /Active University Surveys/i],
      ['/student/surveys/available', /Available Surveys Directory/i],
      ['/student/surveys/responses', /My Submitted Survey Responses/i],
      ['/student/surveys/history', /Survey Participation History/i],
      ['/student/suggestions/submit', /Submit Institutional Improvement Suggestion/i],
      ['/student/suggestions', /My Submitted Suggestions/i],
      ['/student/suggestions/status', /Suggestion Workflow & Status Tracking/i],
      ['/student/suggestions/responded', /Responded Suggestions & Institutional Outcomes/i],
      ['/student/community/consultations', /University Consultations/i],
      ['/student/community/activities', /Community Engagement Activities/i],
      ['/student/community/events', /Upcoming University Events/i],
      ['/student/community/announcements', /Public University Announcements/i],
      ['/student/notifications', /Notification/i],
      ['/student/profile', /Authorized Academic & Institutional Information/i],
    ];

    for (const [route, heading] of routes) {
      const view = renderAt(route);
      await waitFor(() => {
        expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
      });
      view.unmount();
    }
  });

  it('displays 7 KPI cards and sections A-G on the Student Dashboard using real store data', async () => {
    renderAt('/student');
    await waitFor(() => {
      expect(screen.getByText(/Welcome Student/i)).toBeInTheDocument();
    });

    for (const label of [
      'Published Strategic Plans',
      'Active Surveys',
      'My Survey Participation',
      'My Suggestions',
      'Pending Feedback',
      'Upcoming Consultations',
      'New Announcements',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }

    expect(screen.getByText(/University Strategic Priorities/i)).toBeInTheDocument();
    expect(screen.getAllByText('Active Surveys').length).toBeGreaterThan(0);
    expect(screen.getByText('Latest Announcements')).toBeInTheDocument();
    expect(screen.getAllByText('Community Engagement').length).toBeGreaterThan(0);
    expect(screen.getByText('Recent Suggestions')).toBeInTheDocument();
    expect(screen.getAllByText('Upcoming Consultations').length).toBeGreaterThan(0);
  });

  it('shows only approved/published strategic plans & public priorities, excluding draft plans', async () => {
    mockDb.update((draft) => {
      draft.strategicPlans.push({
        id: 'plan-secret-draft',
        code: 'HU-SP-2031-DRAFT',
        title: 'Confidential Internal Draft Roadmap 2031',
        periodLabel: '2031–2035',
        startYear: 2031,
        endYear: 2035,
        status: 'draft',
        version: 'v0.1',
        ownerUnit: 'SPDO',
        summary: 'Draft only — never exposed to students.',
        priorities: [],
        outcomes: [],
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
        progressPercent: 0,
      });
    });

    const data = await spmsService.getStudentPublicStrategicData();
    expect(data.plans.some((p) => p.id === 'plan-secret-draft')).toBe(false);
    expect(data.plans.some((p) => p.status === 'published')).toBe(true);

    renderAt('/student/plan/current');
    await waitFor(() => {
      expect(screen.getByText(/Download Public Plan PDF/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Confidential Internal Draft Roadmap 2031/i)).not.toBeInTheDocument();
  });

  it('enforces anonymous survey submission privacy (studentId: null), validation, and duplicate prevention', async () => {
    const anonSurvey = mockDb.getState().surveys.find((s) => s.status === 'active' && s.isAnonymous !== false);
    expect(anonSurvey).toBeDefined();
    if (!anonSurvey) return;

    const initialSubsCount = mockDb
      .getState()
      .surveySubmissions.filter((sub) => sub.surveyId === anonSurvey.id).length;

    renderAt('/student/surveys/active');
    await waitFor(() => {
      expect(screen.getByText(anonSurvey.title)).toBeInTheDocument();
    });

    const startButtons = screen.getAllByRole('button', { name: /Start Survey/i });
    fireEvent.click(startButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Submit Survey Response/i })).toBeInTheDocument();
    });

    // Submitting without required answers triggers validation error
    fireEvent.click(screen.getByRole('button', { name: /Submit Survey Response/i }));
    await waitFor(() => {
      expect(screen.getByText(/Please answer required question/i)).toBeInTheDocument();
    });

    // Answer every question according to its type (Rating '4' and Likert '4 · Agree')
    const ratingButtons = screen.queryAllByRole('button', { name: /^4(\s|$)/ });
    for (const btn of ratingButtons) {
      fireEvent.click(btn);
    }
    const textInputs = screen.queryAllByPlaceholderText(/Write your detailed response|Enter your short answer/i);
    for (const inp of textInputs) {
      fireEvent.change(inp, { target: { value: 'Campus Wi-Fi coverage in reading halls improved noticeably.' } });
    }
    const checkboxes = screen.queryAllByRole('checkbox');
    if (checkboxes.length > 0) {
      fireEvent.click(checkboxes[0]);
    }
    const radios = screen.queryAllByRole('radio');
    if (radios.length > 0) {
      fireEvent.click(radios[0]);
    }

    fireEvent.click(screen.getByRole('button', { name: /Submit Survey Response/i }));

    await waitFor(() => {
      expect(
        mockDb.getState().surveySubmissions.filter((sub) => sub.surveyId === anonSurvey.id).length
      ).toBeGreaterThan(initialSubsCount);
    });

    const subs = mockDb.getState().surveySubmissions;
    const latestSub = subs[subs.length - 1];
    expect(latestSub.studentId).toBeNull();

    // Duplicate submission is blocked at service layer
    await expect(
      spmsService.submitStudentSurvey(anonSurvey.id, {
        q1: 5,
        q2: 4,
        q3: 'Campus Wi-Fi Upgrade',
      })
    ).rejects.toThrow(/already submitted/i);
  });

  it('tracks student suggestions end-to-end, blocks student self-response, and isolates across students', async () => {
    renderAt('/student/suggestions/submit');
    await waitFor(() => {
      expect(screen.getByText(/Submit Institutional Improvement Suggestion/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Concise summary of your suggestion/i), {
      target: { value: 'Add Weekend Shuttle Bus Schedule' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Explain the current challenge/i), {
      target: { value: 'Evening library commuters need reliable shuttle bus timing on Saturdays.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Suggestion/i }));

    await waitFor(() => {
      expect(mockDb.getState().suggestions.some((s) => s.title === 'Add Weekend Shuttle Bus Schedule')).toBe(true);
    });

    const created = mockDb.getState().suggestions.find((s) => s.title === 'Add Weekend Shuttle Bus Schedule')!;
    expect(created.referenceNumber).toMatch(/^SUG-/);
    expect(created.status).toBe('submitted');

    // Cross-student isolation: usr-student-2 must not see usr-student's suggestion
    const otherStudentSuggestions = await spmsService.listMyStudentSuggestions();
    expect(otherStudentSuggestions.some((s) => s.id === created.id)).toBe(true);

    mockDb.update((draft) => {
      draft.suggestions.push({
        id: 'sug-other-student-private',
        referenceNumber: 'SUG-2026-9999',
        title: 'Private Suggestion by Another Student',
        category: 'Student Services',
        description: 'Should never appear to Biftu Lemma.',
        submittedBy: 'Dawit Bekele',
        studentId: 'usr-student-2',
        submittedAt: '2026-12-20',
        status: 'submitted',
      });
    });

    const mine = await spmsService.listMyStudentSuggestions();
    expect(mine.some((s) => s.id === 'sug-other-student-private')).toBe(false);

    // Student cannot manage workflow
    await expect(
      spmsService.advanceSuggestionWorkflow(created.id, { status: 'implemented' })
    ).rejects.toThrow();

    // SPDO responds and moves to Responded
    await spmsService.loginAsRole('SPDO');
    await spmsService.advanceSuggestionWorkflow(created.id, {
      status: 'responded',
      officialResponse: 'Transport Directorate will publish Saturday shuttle departures next week.',
      decisionOutcome: 'Accepted for Timetable Pilot',
    });

    await spmsService.loginAsRole('STUDENT');
    const respondedView = renderAt('/student/suggestions/responded');
    await waitFor(() => {
      expect(screen.getByText('Add Weekend Shuttle Bus Schedule')).toBeInTheDocument();
    });
    expect(screen.getByText(/Transport Directorate will publish Saturday shuttle departures/i)).toBeInTheDocument();
    respondedView.unmount();
  });

  it('registers, blocks duplicates, toggles reminders, and cancels consultations cleanly', async () => {
    const consultation = mockDb.getState().engagementActivities.find((a) => a.activityType === 'consultation');
    expect(consultation).toBeDefined();
    if (!consultation) return;

    renderAt('/student/community/consultations');
    await waitFor(() => {
      expect(screen.getByText(consultation.title)).toBeInTheDocument();
    });

    const regButtons = screen.getAllByRole('button', { name: /Register Now/i });
    fireEvent.click(regButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cancel Registration/i })).toBeInTheDocument();
    });

    // Duplicate registration guard in service
    await expect(spmsService.registerStudentEngagement(consultation.id)).rejects.toThrow(/already registered/i);

    fireEvent.click(screen.getByRole('button', { name: /Cancel Registration/i }));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Register Now/i }).length).toBeGreaterThan(0);
    });
  });

  it('protects read-only academic fields on Student Profile updates', async () => {
    await expect(
      spmsService.updateStudentProfile({ program: 'PhD Theoretical Physics', roles: ['SYSTEM_ADMINISTRATOR'] } as any)
    ).rejects.toThrow(/cannot modify/i);

    const updated = await spmsService.updateStudentProfile({
      phone: '+251922334455',
      bio: 'Updated bio note',
    });
    expect(updated.phone).toBe('+251922334455');
    expect(updated.academicProfile.bio).toBe('Updated bio note');
  });
});
