import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Megaphone,
  Search,
  Users,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { Announcement, EngagementActivity } from '@/types/domain';

export type StudentCommunitySection = 'consultations' | 'activities' | 'events' | 'announcements';

export const StudentCommunityWorkspace: React.FC<{ section: StudentCommunitySection }> = ({ section }) => {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<EngagementActivity | null>(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  const activityType =
    section === 'consultations'
      ? 'consultation'
      : section === 'activities'
        ? 'community_activity'
        : section === 'events'
          ? 'event'
          : undefined;

  const {
    data: activities = [],
    isLoading: loadingAct,
    error: errAct,
    refetch: refetchAct,
  } = useQuery({
    queryKey: ['student-engagement', activityType || 'all'],
    queryFn: () => spmsService.listStudentEngagement(activityType),
    enabled: section !== 'announcements',
  });

  const {
    data: announcements = [],
    isLoading: loadingAnn,
    error: errAnn,
    refetch: refetchAnn,
  } = useQuery({
    queryKey: ['student-announcements'],
    queryFn: () => spmsService.listStudentAnnouncements(),
    enabled: section === 'announcements',
  });

  const announcementCategories = useMemo(
    () => Array.from(new Set(announcements.map((a) => a.category))),
    [announcements]
  );

  const visibleAnnouncements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      if (!q) return true;
      return `${a.title} ${a.content} ${a.category} ${a.publishedBy}`.toLowerCase().includes(q);
    });
  }, [announcements, categoryFilter, search]);

  const visibleActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (!q) return true;
      return `${a.title} ${a.description} ${a.organizerName} ${a.venue || ''}`.toLowerCase().includes(q);
    });
  }, [activities, search]);

  if (section === 'announcements') {
    if (loadingAnn) return <DashboardSkeleton />;
    if (errAnn) return <ErrorState message="Unable to load public announcements." onRetry={() => refetchAnn()} />;

    const handleReadAnnouncement = async (ann: Announcement) => {
      setSelectedAnnouncement(ann);
      if (!ann.isRead) {
        try {
          await spmsService.markStudentAnnouncementRead(ann.id);
          await refetchAnn();
          await queryClient.invalidateQueries({ queryKey: ['student-dashboard-overview'] });
        } catch {
          // Non-blocking
        }
      }
    };

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Public University Announcements</h2>
          <p className="text-xs text-[#64748B]">
            Official institutional updates and student notices approved and published by university leadership.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card">
          <div className="relative min-w-52 flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter announcements by category"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Categories</option>
            {announcementCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {visibleAnnouncements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
            <Megaphone className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            No published announcements match your search.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAnnouncements.map((ann) => (
              <article
                key={ann.id}
                className={`rounded-2xl border bg-white p-5 shadow-card transition ${
                  ann.isRead ? 'border-slate-200/80' : 'border-sky-200 bg-sky-50/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-[#1166A5]">
                      {ann.category}
                    </span>
                    {ann.isPinned && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Pinned
                      </span>
                    )}
                    <StatusBadge status={ann.isRead ? 'read' : 'new'} />
                  </div>
                  <span className="text-xs text-[#64748B]">
                    {ann.publishedAt ? new Date(ann.publishedAt).toLocaleDateString() : ''}
                  </span>
                </div>
                <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{ann.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{ann.content}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="font-medium text-[#1166A5]">Published by {ann.publishedBy}</span>
                  <button
                    type="button"
                    onClick={() => void handleReadAnnouncement(ann)}
                    className="font-semibold text-[#1166A5] hover:underline"
                  >
                    Read Full Notice →
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <Modal
          open={Boolean(selectedAnnouncement)}
          onClose={() => setSelectedAnnouncement(null)}
          title={selectedAnnouncement?.title || 'Announcement'}
          subtitle={
            selectedAnnouncement
              ? `${selectedAnnouncement.category} · ${selectedAnnouncement.publishedBy}`
              : undefined
          }
          size="md"
        >
          {selectedAnnouncement && (
            <div className="space-y-4 text-xs">
              <p className="whitespace-pre-line leading-relaxed text-[#12324D]">
                {selectedAnnouncement.content}
              </p>
              {selectedAnnouncement.attachmentUrl && (
                <a
                  href={selectedAnnouncement.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#1166A5] hover:underline"
                >
                  Open Attachment <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {selectedAnnouncement.externalLink && (
                <a
                  href={selectedAnnouncement.externalLink}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-4 inline-flex items-center gap-1 font-semibold text-[#1166A5] hover:underline"
                >
                  External Link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </Modal>
      </div>
    );
  }

  if (loadingAct) return <DashboardSkeleton />;
  if (errAct) return <ErrorState message="Unable to load engagement opportunities." onRetry={() => refetchAct()} />;

  const handleRegister = async (act: EngagementActivity) => {
    if (busyId) return;
    setBusyId(act.id);
    try {
      await spmsService.registerStudentEngagement(act.id);
      await Promise.all([
        refetchAct(),
        queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard-overview'] }),
      ]);
      notify({
        type: 'success',
        title: 'Registration Confirmed',
        message: `You are registered for "${act.title}".`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Registration Unavailable',
        message: err instanceof Error ? err.message : 'Unable to complete registration.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (act: EngagementActivity) => {
    if (busyId) return;
    setBusyId(act.id);
    try {
      await spmsService.cancelStudentEngagement(act.id);
      await Promise.all([
        refetchAct(),
        queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard-overview'] }),
      ]);
      notify({
        type: 'info',
        title: 'Registration Cancelled',
        message: `Your registration for "${act.title}" was cancelled.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Cancellation Failed',
        message: err instanceof Error ? err.message : 'Unable to cancel registration.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReminder = async (act: EngagementActivity) => {
    if (busyId) return;
    setBusyId(act.id);
    try {
      const next = !act.reminderEnabled;
      await spmsService.toggleEngagementReminder(act.id, next);
      await refetchAct();
      notify({
        type: 'success',
        title: next ? 'Reminder Enabled' : 'Reminder Muted',
        message: next ? 'You will receive reminders for this session.' : 'Event reminder muted.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Update Reminder',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const metaBySection = {
    consultations: {
      title: 'University Consultations',
      subtitle: 'Institutional dialogue sessions, strategic planning forums, and student consultation meetings.',
    },
    activities: {
      title: 'Community Engagement Activities',
      subtitle: 'University community service, sustainability initiatives, and student participation opportunities.',
    },
    events: {
      title: 'Upcoming University Events',
      subtitle: 'Scheduled exhibitions, workshops, academic forums, and student engagement events.',
    },
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">{metaBySection[section].title}</h2>
        <p className="text-xs text-[#64748B]">{metaBySection[section].subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, organizer or venue..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {visibleActivities.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
          <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          No scheduled items found in this section.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleActivities.map((act) => {
            const isClosed = act.status === 'cancelled' || act.status === 'completed';
            return (
              <div key={act.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#1166A5]">
                      {act.code}
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-[#64748B]">
                      {act.participationMode.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <StatusBadge status={act.userRegistered ? 'registered' : act.status} />
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{act.title}</h3>
                <p className="mt-1 text-xs text-[#64748B]">{act.description}</p>
                {act.purpose && (
                  <p className="mt-1 text-[11px] text-[#1166A5]">
                    <strong>Purpose:</strong> {act.purpose}
                  </p>
                )}

                <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-[#12324D]">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#1166A5]" />
                    <span>
                      {act.eventDate} · {act.startTime}
                      {act.endTime ? ` – ${act.endTime}` : ''}
                    </span>
                  </p>
                  {act.venue && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#1166A5]" />
                      <span>{act.venue}</span>
                    </p>
                  )}
                  <p className="text-[11px] text-[#64748B]">Organizer: {act.organizerName}</p>
                  {act.maxCapacity && (
                    <p className="text-[11px] text-[#64748B]">
                      Participants: {act.registeredCount} / {act.maxCapacity}
                      {act.seatsRemaining !== null ? ` (${act.seatsRemaining} seats remaining)` : ''}
                    </p>
                  )}
                </div>

                {act.changeNote && (
                  <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    Update Notice: {act.changeNote}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedActivity(act)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                  >
                    Participation Info
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    {act.userRegistered ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === act.id}
                          onClick={() => void handleReminder(act)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1166A5] hover:bg-sky-50"
                        >
                          {act.reminderEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                          {act.reminderEnabled ? 'Reminder On' : 'Set Reminder'}
                        </button>
                        {!isClosed && (
                          <button
                            type="button"
                            disabled={busyId === act.id}
                            onClick={() => void handleCancel(act)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-[#DC4652] hover:bg-rose-100"
                          >
                            {busyId === act.id ? 'Working...' : 'Cancel Registration'}
                          </button>
                        )}
                      </>
                    ) : (
                      act.registrationEnabled &&
                      !isClosed && (
                        <button
                          type="button"
                          disabled={busyId === act.id}
                          onClick={() => void handleRegister(act)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {busyId === act.id ? 'Registering...' : 'Register Now'}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedActivity)}
        onClose={() => setSelectedActivity(null)}
        title={selectedActivity?.title || 'Participation Information'}
        subtitle={selectedActivity ? `${selectedActivity.code} · ${selectedActivity.organizerName}` : undefined}
        size="md"
      >
        {selectedActivity && (
          <div className="space-y-3 text-xs">
            <p className="text-[#12324D]">{selectedActivity.description}</p>
            {selectedActivity.requirements && (
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-[#12324D]">Participation Requirements</p>
                <p className="mt-1 text-[#64748B]">{selectedActivity.requirements}</p>
              </div>
            )}
            {selectedActivity.instructions && (
              <div className="rounded-xl bg-sky-50 p-3">
                <p className="font-bold text-[#1166A5]">Registration & Participation Instructions</p>
                <p className="mt-1 text-[#12324D]">{selectedActivity.instructions}</p>
              </div>
            )}
            {selectedActivity.onlineLink && (
              <a
                href={selectedActivity.onlineLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1166A5] hover:underline"
              >
                Online Meeting Link <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {selectedActivity.outcomeSummary && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="font-bold text-[#16A36A]">Published Outcome Summary</p>
                <p className="mt-1 text-[#12324D]">{selectedActivity.outcomeSummary}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
