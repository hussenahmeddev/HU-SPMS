import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  MapPin,
  Megaphone,
  MessageSquarePlus,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { QuickActionsCard, StatCard, WelcomeBanner } from '@/components/dashboard/DashboardWidgets';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { Announcement, EngagementActivity, StudentSuggestion } from '@/types/domain';

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);
  const [selectedSuggestion, setSelectedSuggestion] = useState<StudentSuggestion | null>(null);
  const [selectedConsultation, setSelectedConsultation] = useState<EngagementActivity | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-dashboard-overview', user?.id],
    queryFn: () => spmsService.getStudentDashboardData(),
  });

  if (isLoading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        message="Unable to load your Student Workspace overview. Please try again."
        onRetry={() => refetch()}
      />
    );
  }

  const {
    kpis,
    profile,
    currentPlan,
    pillars,
    priorities,
    publicObjectives,
    publicHighlights,
    activeSurveys,
    latestAnnouncements,
    communityEngagement,
    recentSuggestions,
    upcomingConsultations,
    recentNotifications,
  } = data;

  const openAnnouncement = async (ann: Announcement) => {
    setSelectedAnnouncement(ann);
    if (!ann.isRead) {
      try {
        await spmsService.markStudentAnnouncementRead(ann.id);
        void refetch();
      } catch {
        // Non-blocking read receipt
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* A. WELCOME STUDENT */}
      <WelcomeBanner
        title={`Welcome Student, ${profile.fullName || user?.fullName}`}
        subtitle={`Explore Haramaya University's published strategic direction, participate in surveys, share suggestions, and join campus consultations.`}
        periodBadge={`${profile.academicYear} · Student Portal`}
        onRefresh={() => refetch()}
        metrics={[
          {
            label: 'ACADEMIC UNIT',
            value: profile.departmentName || profile.orgUnitName,
            delta: profile.collegeName || 'Haramaya University',
            icon: GraduationCap,
          },
          {
            label: 'STUDENT IDENTIFIER',
            value: profile.studentId || 'Registered',
            delta: [
              profile.academicProfile.program,
              profile.academicProfile.yearOfStudy ? `Year ${profile.academicProfile.yearOfStudy}` : null,
              profile.academicProfile.semester,
            ]
              .filter(Boolean)
              .join(' · ') || 'Active Student Account',
            icon: Award,
          },
          {
            label: 'PARTICIPATION STATUS',
            value: `${kpis.mySurveyParticipation} Survey${kpis.mySurveyParticipation === 1 ? '' : 's'}`,
            delta: `${kpis.activeSurveys} currently open`,
            icon: ClipboardCheck,
          },
          {
            label: 'UNREAD UPDATES',
            value: kpis.newAnnouncements + recentNotifications.filter((n) => !n.isRead).length,
            delta: `${kpis.newAnnouncements} announcements · ${recentNotifications.filter((n) => !n.isRead).length} alerts`,
            icon: Bell,
          },
        ]}
      />

      {/* 7 DASHBOARD KPI CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          item={{
            label: 'Published Strategic Plans',
            value: kpis.publishedStrategicPlans,
            sublabel: currentPlan ? currentPlan.periodLabel : 'Public roadmap',
            progressPercent: currentPlan ? Math.round(currentPlan.progressPercent) : 100,
            targetLabel: 'Approved & Public',
            icon: BookOpen,
            accent: 'blue',
            onClick: () => navigate('/student/plan/current'),
          }}
        />
        <StatCard
          item={{
            label: 'Active Surveys',
            value: kpis.activeSurveys,
            sublabel: 'Open for your input',
            progressPercent: kpis.activeSurveys > 0 ? 100 : 0,
            targetLabel: 'Student voice',
            icon: ClipboardCheck,
            accent: 'emerald',
            onClick: () => navigate('/student/surveys/active'),
          }}
        />
        <StatCard
          item={{
            label: 'My Survey Participation',
            value: kpis.mySurveyParticipation,
            sublabel: 'Completed surveys',
            progressPercent: kpis.activeSurveys + kpis.mySurveyParticipation > 0
              ? Math.round((kpis.mySurveyParticipation / Math.max(1, kpis.activeSurveys + kpis.mySurveyParticipation)) * 100)
              : 0,
            targetLabel: 'Participation record',
            icon: CheckCircle2,
            accent: 'purple',
            onClick: () => navigate('/student/surveys/history'),
          }}
        />
        <StatCard
          item={{
            label: 'My Suggestions',
            value: kpis.mySuggestions,
            sublabel: 'Ideas submitted',
            progressPercent: kpis.mySuggestions > 0 ? 100 : 0,
            targetLabel: 'Track status',
            icon: MessageSquarePlus,
            accent: 'amber',
            onClick: () => navigate('/student/suggestions'),
          }}
        />
        <StatCard
          item={{
            label: 'Pending Feedback',
            value: kpis.pendingFeedback,
            sublabel: 'Open surveys & reviews',
            progressPercent: kpis.pendingFeedback === 0 ? 100 : 45,
            targetLabel: '0 awaiting',
            icon: Clock,
            accent: 'amber',
            onClick: () => navigate('/student/surveys/active'),
          }}
        />
        <StatCard
          item={{
            label: 'Upcoming Consultations',
            value: kpis.upcomingConsultations,
            sublabel: 'Town-halls & forums',
            progressPercent: kpis.upcomingConsultations > 0 ? 100 : 0,
            targetLabel: 'Open registration',
            icon: Users,
            accent: 'blue',
            onClick: () => navigate('/student/community/consultations'),
          }}
        />
        <StatCard
          item={{
            label: 'New Announcements',
            value: kpis.newAnnouncements,
            sublabel: `${latestAnnouncements.length} published notices`,
            progressPercent: kpis.newAnnouncements === 0 ? 100 : 60,
            targetLabel: 'Official updates',
            icon: Megaphone,
            accent: 'emerald',
            onClick: () => navigate('/student/community/announcements'),
          }}
        />
      </div>

      {/* Quick Access & Important Notifications Strip */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <QuickActionsCard
            title="Quick Student Actions"
            subtitle="Participate in university planning, feedback & community engagement"
            actions={[
              {
                title: 'Take Active Surveys',
                subtitle: `${kpis.activeSurveys} open · share your voice`,
                icon: ClipboardCheck,
                color: 'blue',
                onClick: () => navigate('/student/surveys/active'),
              },
              {
                title: 'Submit Suggestion',
                subtitle: 'Propose campus improvements',
                icon: MessageSquarePlus,
                color: 'emerald',
                onClick: () => navigate('/student/suggestions/submit'),
              },
              {
                title: 'University Announcements',
                subtitle: `${kpis.newAnnouncements} unread public notices`,
                icon: Megaphone,
                color: 'orange',
                onClick: () => navigate('/student/community/announcements'),
              },
              {
                title: 'Explore Strategic Plan',
                subtitle: currentPlan ? currentPlan.periodLabel : 'Pillars & priorities',
                icon: Compass,
                color: 'purple',
                onClick: () => navigate('/student/plan/current'),
              },
            ]}
          />
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#1166A5]" />
              <h3 className="text-sm font-bold text-[#12324D]">Important Student Notifications</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/notifications')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {recentNotifications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B]">
                No new student notifications right now.
              </p>
            ) : (
              recentNotifications.slice(0, 4).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigate(n.linkPath || '/student/notifications')}
                  className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition hover:border-[#1166A5]/40 ${
                    n.isRead ? 'border-slate-100 bg-slate-50/50' : 'border-sky-200 bg-sky-50/60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#12324D]">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">{n.message}</p>
                  </div>
                  {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#1166A5]" />}
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* B. UNIVERSITY STRATEGIC PRIORITIES */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1166A5]">
              Institutional Transparency
            </span>
            <h3 className="text-base font-bold text-[#12324D]">
              University Strategic Priorities {currentPlan ? `(${currentPlan.periodLabel})` : ''}
            </h3>
            <p className="text-xs text-[#64748B]">
              {currentPlan?.summary || 'Approved and published strategic direction shaping your academic and campus experience.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/student/plan/current')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
            >
              Read Full Plan <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/student/plan/highlights')}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#1166A5] hover:bg-sky-100"
            >
              <TrendingUp className="h-3.5 w-3.5" /> Public Highlights
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Published Strategic Pillars ({pillars.length})
            </h4>
            {pillars.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                No published strategic pillars are available yet.
              </p>
            ) : (
              pillars.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigate('/student/plan/pillars')}
                  className="cursor-pointer rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:border-[#1166A5]/40 hover:bg-white"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#1166A5] px-2 py-0.5 text-[11px] font-bold text-white">
                      {p.code}
                    </span>
                    <span className="text-xs font-bold text-[#16A36A]">{p.achievementPercent}% Public Progress</span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#12324D]">{p.title}</p>
                  <p className="mt-1 text-xs text-[#64748B]">{p.description}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Development Priorities
              </h4>
              <div className="mt-2 space-y-2">
                {(priorities.length > 0 ? priorities.slice(0, 4) : []).map((pri) => (
                  <div key={pri.id} className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1166A5]" />
                    <div>
                      <p className="font-semibold text-[#12324D]">{pri.title}</p>
                      {pri.contributionSummary && (
                        <p className="mt-0.5 text-[11px] text-[#64748B]">{pri.contributionSummary}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Public Strategic Objectives & Highlights
                </h4>
                <button
                  type="button"
                  onClick={() => navigate('/student/plan/objectives')}
                  className="text-[11px] font-semibold text-[#1166A5] hover:underline"
                >
                  All Objectives
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {publicObjectives.slice(0, 3).map((obj) => (
                  <div key={obj.id} className="rounded-xl border border-slate-200/80 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1166A5]">{obj.code}</span>
                      <span className="font-semibold text-[#16A36A]">{obj.achievementPercent}%</span>
                    </div>
                    <p className="mt-1 font-semibold text-[#12324D]">{obj.title}</p>
                  </div>
                ))}
                {publicHighlights.indicators.slice(0, 2).map((ind) => (
                  <div key={ind.id} className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2 text-xs">
                    <span className="truncate font-medium text-[#12324D]">
                      <Target className="mr-1.5 inline h-3.5 w-3.5 text-[#16A36A]" />
                      {ind.title}
                    </span>
                    <span className="shrink-0 font-bold text-[#16A36A]">{ind.achievementPercent}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* C. ACTIVE SURVEYS & D. LATEST ANNOUNCEMENTS */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* C. Active Surveys */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#12324D]">Active Surveys</h3>
              <p className="text-xs text-[#64748B]">Institutional surveys currently open for student feedback</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/surveys/active')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              All Surveys
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {activeSurveys.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                No active surveys are open at the moment. Check Survey History for past participation.
              </p>
            ) : (
              activeSurveys.map((srv) => (
                <div key={srv.id} className="rounded-xl border border-slate-200/80 p-4 transition hover:border-[#1166A5]/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#1166A5]">
                        {srv.category || srv.reportingPeriod}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        {srv.isAnonymous !== false ? 'Anonymous' : 'Identified'}
                      </span>
                      {srv.estimatedMinutes && (
                        <span className="text-[11px] text-[#64748B]">~{srv.estimatedMinutes} min</span>
                      )}
                    </div>
                    <StatusBadge status={srv.userResponded ? 'submitted' : 'active'} />
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-[#12324D]">{srv.title}</h4>
                  <p className="mt-1 text-xs text-[#64748B]">{srv.description}</p>
                  {srv.purpose && (
                    <p className="mt-1 text-[11px] text-[#1166A5]">Purpose: {srv.purpose}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <span className="text-[11px] text-[#64748B]">Deadline: {srv.deadline}</span>
                    <button
                      type="button"
                      onClick={() => navigate(`/student/surveys/active?surveyId=${srv.id}`)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#07518C]"
                    >
                      {srv.userResponded ? (srv.allowResponseEdit ? 'Edit Response' : 'View Status') : 'Start Survey'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* D. Latest Announcements */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-[#12324D]">Latest Announcements</h3>
              <p className="text-xs text-[#64748B]">Official published university updates</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/community/announcements')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              Read All
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {latestAnnouncements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-[#64748B]">
                No published announcements available.
              </p>
            ) : (
              latestAnnouncements.map((ann) => (
                <div key={ann.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#1166A5]">
                      {ann.category}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {ann.publishedAt ? new Date(ann.publishedAt).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <h4 className="mt-2 text-xs font-bold text-[#12324D]">{ann.title}</h4>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">{ann.content}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[10px] text-[#64748B]">{ann.publishedBy}</span>
                    <button
                      type="button"
                      onClick={() => void openAnnouncement(ann)}
                      className="text-[11px] font-semibold text-[#1166A5] hover:underline"
                    >
                      Read More →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* E. COMMUNITY ENGAGEMENT, F. RECENT SUGGESTIONS, G. UPCOMING CONSULTATIONS */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* E. Community Engagement */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#12324D]">Community Engagement</h3>
              <p className="text-[11px] text-[#64748B]">Activities & campus initiatives</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/community/activities')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              Explore
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {communityEngagement.length === 0 ? (
              <p className="p-4 text-center text-xs text-[#64748B]">No community opportunities listed.</p>
            ) : (
              communityEngagement.slice(0, 4).map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-[#1166A5]">
                      {item.activityType.replace(/_/g, ' ')}
                    </span>
                    <StatusBadge status={item.userRegistered ? 'registered' : item.status} />
                  </div>
                  <p className="mt-1 font-bold text-[#12324D]">{item.title}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {item.eventDate} · {item.startTime} · {item.venue || 'Online'}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* F. Recent Suggestions */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#12324D]">Recent Suggestions</h3>
              <p className="text-[11px] text-[#64748B]">Your submitted ideas & responses</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/suggestions')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              My Suggestions
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {recentSuggestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B]">
                <p>No suggestions submitted yet.</p>
                <button
                  type="button"
                  onClick={() => navigate('/student/suggestions/submit')}
                  className="mt-2 font-semibold text-[#1166A5] hover:underline"
                >
                  Submit your first suggestion →
                </button>
              </div>
            ) : (
              recentSuggestions.slice(0, 4).map((sug) => (
                <button
                  key={sug.id}
                  type="button"
                  onClick={() => setSelectedSuggestion(sug)}
                  className="w-full rounded-xl border border-slate-100 bg-slate-50 p-3 text-left text-xs transition hover:border-[#1166A5]/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-[#1166A5]">
                      {sug.referenceNumber || sug.category}
                    </span>
                    <StatusBadge status={sug.status} />
                  </div>
                  <p className="mt-1 font-bold text-[#12324D]">{sug.title}</p>
                  {sug.officialResponse && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#16A36A]">
                      Response: {sug.officialResponse}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </section>

        {/* G. Upcoming Consultations */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#12324D]">Upcoming Consultations</h3>
              <p className="text-[11px] text-[#64748B]">Dialogue sessions & town-halls</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/student/community/consultations')}
              className="text-xs font-semibold text-[#1166A5] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {upcomingConsultations.length === 0 ? (
              <p className="p-4 text-center text-xs text-[#64748B]">No upcoming consultations scheduled.</p>
            ) : (
              upcomingConsultations.slice(0, 4).map((con) => (
                <div key={con.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1166A5]">
                      <Calendar className="h-3 w-3" /> {con.eventDate} · {con.startTime}
                    </span>
                    <StatusBadge status={con.userRegistered ? 'registered' : con.status} />
                  </div>
                  <p className="mt-1 font-bold text-[#12324D]">{con.title}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#64748B]">{con.description}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 truncate text-[#64748B]">
                      <MapPin className="h-3 w-3 shrink-0" /> {con.venue || 'Online'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedConsultation(con)}
                      className="shrink-0 font-semibold text-[#1166A5] hover:underline"
                    >
                      Details
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Modals for quick Read More / Details */}
      <Modal
        open={Boolean(selectedAnnouncement)}
        onClose={() => setSelectedAnnouncement(null)}
        title={selectedAnnouncement?.title || 'Announcement'}
        subtitle={
          selectedAnnouncement
            ? `${selectedAnnouncement.category} · Published by ${selectedAnnouncement.publishedBy}`
            : undefined
        }
        size="md"
      >
        {selectedAnnouncement && (
          <div className="space-y-4 text-xs">
            <p className="whitespace-pre-line leading-relaxed text-[#12324D]">
              {selectedAnnouncement.content}
            </p>
            {selectedAnnouncement.externalLink && (
              <a
                href={selectedAnnouncement.externalLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1166A5] hover:underline"
              >
                Open Related Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedAnnouncement(null);
                  navigate('/student/community/announcements');
                }}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
              >
                Open Announcements Page
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(selectedSuggestion)}
        onClose={() => setSelectedSuggestion(null)}
        title={selectedSuggestion?.title || 'Suggestion Details'}
        subtitle={
          selectedSuggestion
            ? `${selectedSuggestion.referenceNumber || ''} · ${selectedSuggestion.category}`
            : undefined
        }
        size="md"
      >
        {selectedSuggestion && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge status={selectedSuggestion.status} />
              <span className="text-[#64748B]">Submitted {selectedSuggestion.submittedAt}</span>
            </div>
            <p className="rounded-xl bg-slate-50 p-3 text-[#12324D]">{selectedSuggestion.description}</p>
            {selectedSuggestion.officialResponse && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="font-bold text-[#16A36A]">
                  Institutional Response ({selectedSuggestion.respondingOffice || selectedSuggestion.respondedBy})
                </p>
                <p className="mt-1 text-[#12324D]">{selectedSuggestion.officialResponse}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(selectedConsultation)}
        onClose={() => setSelectedConsultation(null)}
        title={selectedConsultation?.title || 'Consultation Details'}
        subtitle={
          selectedConsultation
            ? `${selectedConsultation.organizerName} · ${selectedConsultation.eventDate} (${selectedConsultation.startTime}${
                selectedConsultation.endTime ? `–${selectedConsultation.endTime}` : ''
              })`
            : undefined
        }
        size="md"
      >
        {selectedConsultation && (
          <div className="space-y-3 text-xs">
            <p className="text-[#12324D]">{selectedConsultation.description}</p>
            {selectedConsultation.instructions && (
              <div className="rounded-xl bg-sky-50 p-3 text-[#12324D]">
                <p className="font-bold text-[#1166A5]">Participation Instructions</p>
                <p className="mt-1">{selectedConsultation.instructions}</p>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedConsultation(null);
                  navigate('/student/community/consultations');
                }}
                className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white"
              >
                Manage Registration
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
