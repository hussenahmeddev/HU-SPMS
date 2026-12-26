import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { StudentSurvey, SurveyQuestion, SurveyResultsPayload } from '@/types/domain';

export type StudentSurveySection = 'active' | 'available' | 'responses' | 'history';

export const StudentSurveysWorkspace: React.FC<{ section: StudentSurveySection }> = ({ section }) => {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [activeSurvey, setActiveSurvey] = useState<StudentSurvey | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [summarySurvey, setSummarySurvey] = useState<StudentSurvey | null>(null);
  const [summaryPayload, setSummaryPayload] = useState<SurveyResultsPayload | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const { data: surveys = [], isLoading, error, refetch } = useQuery({
    queryKey: ['student-surveys'],
    queryFn: () => spmsService.listStudentSurveys(),
  });

  const requestedSurveyId = searchParams.get('surveyId');
  useEffect(() => {
    if (!requestedSurveyId || surveys.length === 0) return;
    const match = surveys.find((s) => s.id === requestedSurveyId);
    if (match && match.status === 'active' && (!match.userResponded || match.allowResponseEdit)) {
      openSurveyForm(match);
      setSearchParams({}, { replace: true });
    }
  }, [requestedSurveyId, surveys, setSearchParams]);

  const categories = useMemo(
    () => Array.from(new Set(surveys.map((s) => s.category || 'Institutional Feedback'))),
    [surveys]
  );

  const openSurveyForm = (survey: StudentSurvey) => {
    setActiveSurvey(survey);
    setFormError('');
    setAnswers(survey.myResponse?.answers ? { ...survey.myResponse.answers } : {});
  };

  const openSummary = async (survey: StudentSurvey) => {
    setSummarySurvey(survey);
    setSummaryLoading(true);
    setSummaryPayload(null);
    try {
      setSummaryPayload(await spmsService.getSurveyResults(survey.id));
    } catch (err) {
      notify({
        type: 'error',
        title: 'Summary Unavailable',
        message: err instanceof Error ? err.message : 'Unable to load summary.',
      });
      setSummarySurvey(null);
    } finally {
      setSummaryLoading(false);
    }
  };

  const filteredSurveys = useMemo(() => {
    return surveys.filter((s) => {
      if (section === 'active' && s.status !== 'active') return false;
      if (section === 'responses' && (s.isAnonymous !== false || !s.myResponse)) return false;
      if (section === 'history' && !s.userResponded && s.status !== 'closed') return false;
      if (categoryFilter !== 'all' && (s.category || 'Institutional Feedback') !== categoryFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return `${s.title} ${s.description} ${s.purpose || ''} ${s.category || ''}`.toLowerCase().includes(q);
    });
  }, [surveys, section, categoryFilter, statusFilter, search]);

  if (isLoading) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Unable to load student surveys." onRetry={() => refetch()} />;

  const answeredCount = activeSurvey
    ? activeSurvey.questions.filter((q) => {
        const v = answers[q.id];
        return v !== undefined && v !== null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== '');
      }).length
    : 0;
  const totalQuestions = activeSurvey?.questions.length || 0;
  const completionPct = totalQuestions ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const handleSubmit = async (isDraft: boolean) => {
    if (!activeSurvey || submitting) return;
    setFormError('');
    if (!isDraft) {
      for (const q of activeSurvey.questions) {
        const v = answers[q.id];
        const empty =
          v === undefined ||
          v === null ||
          (typeof v === 'string' && v.trim() === '') ||
          (Array.isArray(v) && v.length === 0);
        if (empty && q.isRequired !== false) {
          setFormError(`Please answer required question: "${q.prompt}"`);
          return;
        }
      }
    }
    setSubmitting(true);
    try {
      const res = await spmsService.submitStudentSurvey(activeSurvey.id, answers, isDraft);
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard-overview'] }),
      ]);
      notify({
        type: 'success',
        title: isDraft ? 'Draft Saved' : 'Survey Response Recorded',
        message: res.message,
      });
      if (!isDraft) setActiveSurvey(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to submit survey response.';
      setFormError(message);
      notify({ type: 'error', title: 'Submission Failed', message });
    } finally {
      setSubmitting(false);
    }
  };

  const renderQuestionInput = (q: SurveyQuestion, idx: number) => {
    const val = answers[q.id];
    const type = q.type;
    const min = q.scaleMin ?? 1;
    const max = q.scaleMax ?? 5;
    const scaleValues = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    const likertLabels =
      q.scaleLabels && q.scaleLabels.length === scaleValues.length
        ? q.scaleLabels
        : ['Strongly Disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly Agree'];

    return (
      <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-bold text-[#12324D]">
            Q{idx + 1}. {q.prompt}
            {q.isRequired !== false && <span className="ml-1 text-[#DC4652]">*</span>}
          </p>
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#64748B]">
            {q.isRequired !== false ? 'Required' : 'Optional'}
          </span>
        </div>

        {(type === 'rating' || type === 'likert') && (
          <div className="flex flex-wrap gap-2">
            {scaleValues.map((num, sIdx) => {
              const selected = Number(val) === num;
              const label = type === 'likert' ? `${num} · ${likertLabels[sIdx] || ''}` : `${num}`;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: num }))}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    selected
                      ? 'border-[#1166A5] bg-[#1166A5] text-white'
                      : 'border-slate-200 bg-white text-[#12324D] hover:bg-sky-50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {(type === 'single_choice' || type === 'multiple_choice') && (
          <div className="space-y-1.5">
            {(q.options || []).map((opt) => (
              <label
                key={opt}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#12324D] hover:bg-sky-50/50"
              >
                <input
                  type="radio"
                  name={`q-${q.id}`}
                  checked={val === opt}
                  onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                  className="accent-[#1166A5]"
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        )}

        {type === 'multiple_select' && (
          <div className="space-y-1.5">
            {(q.options || []).map((opt) => {
              const list = Array.isArray(val) ? (val as string[]) : [];
              const checked = list.includes(opt);
              return (
                <label
                  key={opt}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#12324D] hover:bg-sky-50/50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked ? [...list, opt] : list.filter((x) => x !== opt);
                      setAnswers((prev) => ({ ...prev, [q.id]: next }));
                    }}
                    className="accent-[#1166A5]"
                  />
                  <span>{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {type === 'short_answer' && (
          <input
            type="text"
            value={String(val || '')}
            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
            placeholder="Enter your short answer..."
            maxLength={500}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          />
        )}

        {(type === 'long_answer' || type === 'text') && (
          <textarea
            rows={3}
            value={String(val || '')}
            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
            placeholder="Write your detailed response..."
            maxLength={4000}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          />
        )}
      </div>
    );
  };

  const titleBySection: Record<StudentSurveySection, string> = {
    active: 'Active University Surveys',
    available: 'Available Surveys Directory',
    responses: 'My Submitted Survey Responses',
    history: 'Survey Participation History',
  };

  const subtitleBySection: Record<StudentSurveySection, string> = {
    active: 'Currently open surveys eligible for your participation.',
    available: 'Browse open, scheduled, and closed institutional surveys by category.',
    responses: 'Review or edit your identified survey submissions where editing is permitted.',
    history: 'Track previously participated surveys, completion timestamps, and published summaries.',
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">{titleBySection[section]}</h2>
        <p className="text-xs text-[#64748B]">{subtitleBySection[section]}</p>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-[#12324D]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1166A5]" />
        <div>
          <p className="font-bold">Survey Anonymity & Privacy Protection</p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            For <strong>anonymous surveys</strong>, the backend never stores your student ID with your answers—only whether
            you participated is tracked to prevent duplicates. For <strong>identified surveys</strong>, your answers are
            linked to your profile so you can view or edit them before locking.
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search surveys by title, purpose or description..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        {section === 'available' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Open</option>
            <option value="scheduled">Scheduled</option>
            <option value="closed">Closed</option>
          </select>
        )}
      </div>

      {/* Survey Cards */}
      {filteredSurveys.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
          <ClipboardCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          {section === 'responses'
            ? 'No identified survey responses found. Anonymous submissions are stored without your identity.'
            : 'No surveys match the selected view or filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredSurveys.map((srv) => {
            const isAnon = srv.isAnonymous !== false;
            const canStart = srv.status === 'active' && (!srv.userResponded || srv.allowMultipleSubmissions);
            const canEdit =
              srv.status === 'active' && !isAnon && Boolean(srv.allowResponseEdit) && Boolean(srv.myResponse) && !srv.myResponse?.isLocked;

            return (
              <div key={srv.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#1166A5]">
                      {srv.category || srv.reportingPeriod}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isAnon ? 'bg-emerald-50 text-[#16A36A]' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {isAnon ? <Lock className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                      {isAnon ? 'Anonymous' : 'Identified'}
                    </span>
                  </div>
                  <StatusBadge status={srv.userResponded ? 'submitted' : srv.status} />
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{srv.title}</h3>
                <p className="mt-1 text-xs text-[#64748B]">{srv.description}</p>
                {srv.purpose && (
                  <p className="mt-1.5 text-[11px] text-[#1166A5]">
                    <strong>Purpose:</strong> {srv.purpose}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> ~{srv.estimatedMinutes ?? Math.max(2, srv.questions.length * 2)} min
                  </span>
                  <span>{srv.questions.length} questions</span>
                  {srv.startDate && <span>Opens: {srv.startDate}</span>}
                  <span>Deadline: {srv.deadline}</span>
                </div>

                {section === 'responses' && srv.myResponse && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="font-semibold text-[#12324D]">
                      Submitted on {new Date(srv.myResponse.submittedAt).toLocaleString()} · Status:{' '}
                      <span className="uppercase text-[#16A36A]">{srv.myResponse.status}</span>
                      {srv.myResponse.isLocked && ' (Locked)'}
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {srv.userResponded
                      ? isAnon
                        ? 'Completed (Anonymous — identity not stored)'
                        : `Completed (${srv.myResponse?.status || 'submitted'})`
                      : srv.status === 'scheduled'
                        ? `Opens ${srv.startDate || 'soon'}`
                        : srv.status === 'closed'
                          ? 'Closed'
                          : 'Ready to participate'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {srv.showResultsSummary && (
                      <button
                        type="button"
                        onClick={() => void openSummary(srv)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" /> Summary
                      </button>
                    )}
                    {canStart && (
                      <button
                        type="button"
                        onClick={() => openSurveyForm(srv)}
                        className="rounded-xl bg-[#1166A5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#07518C]"
                      >
                        Start Survey
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openSurveyForm(srv)}
                        className="rounded-xl border border-[#1166A5] px-3.5 py-1.5 text-xs font-semibold text-[#1166A5] hover:bg-sky-50"
                      >
                        Edit My Response
                      </button>
                    )}
                    {srv.userResponded && !canStart && !canEdit && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#16A36A]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Participated
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Survey Participation Modal */}
      <Modal
        open={Boolean(activeSurvey)}
        onClose={() => {
          if (!submitting) setActiveSurvey(null);
        }}
        title={activeSurvey?.title || 'Participate in Survey'}
        subtitle={
          activeSurvey
            ? `${activeSurvey.reportingPeriod} · Deadline ${activeSurvey.deadline} · ${
                activeSurvey.isAnonymous !== false ? 'Anonymous Survey' : 'Identified Survey'
              }`
            : undefined
        }
        size="xl"
      >
        {activeSurvey && (
          <div className="space-y-4">
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-[#12324D]">
              <p className="font-bold text-[#1166A5]">Privacy & Instructions</p>
              <p className="mt-1">{activeSurvey.privacyNotice}</p>
              {activeSurvey.instructions && (
                <p className="mt-1 text-[#64748B]">{activeSurvey.instructions}</p>
              )}
            </div>

            {/* Progress Indicator */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#64748B]">
                  Completion Progress ({answeredCount}/{totalQuestions} answered)
                </span>
                <span className="font-bold text-[#1166A5]">{completionPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#1166A5] transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {activeSurvey.questions.map((q, idx) => renderQuestionInput(q, idx))}
            </div>

            {formError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#DC4652]">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setActiveSurvey(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D]"
              >
                Cancel
              </button>
              {activeSurvey.isAnonymous === false && activeSurvey.allowSaveProgress && !activeSurvey.userResponded && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit(true)}
                  className="rounded-xl border border-[#1166A5] px-4 py-2 text-xs font-semibold text-[#1166A5] hover:bg-sky-50"
                >
                  Save Draft
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                className="rounded-xl bg-[#1166A5] px-5 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : activeSurvey.userResponded ? 'Update Response' : 'Submit Survey Response'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Published Summary Modal */}
      <Modal
        open={Boolean(summarySurvey)}
        onClose={() => {
          setSummarySurvey(null);
          setSummaryPayload(null);
        }}
        title={summarySurvey ? `Published Summary — ${summarySurvey.title}` : 'Survey Summary'}
        size="lg"
      >
        {summaryLoading ? (
          <p className="p-6 text-center text-xs text-[#64748B]">Loading aggregate summary...</p>
        ) : summaryPayload ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-xs">
              Total Anonymous Responses: <strong className="text-[#1166A5]">{summaryPayload.totalResponses}</strong>
            </div>
            {summaryPayload.questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-slate-200 p-4 text-xs">
                <p className="font-bold text-[#12324D]">
                  Q{idx + 1}. {q.prompt}
                </p>
                <p className="mt-1 text-[#64748B]">Responses: {q.responseCount}</p>
                {q.averageRating !== undefined && (
                  <p className="mt-1 font-semibold text-[#1166A5]">Average Rating: {q.averageRating} / 5</p>
                )}
                {q.optionCounts && (
                  <div className="mt-2 space-y-1">
                    {Object.entries(q.optionCounts).map(([opt, count]) => (
                      <div key={opt} className="flex justify-between rounded bg-slate-50 px-2.5 py-1">
                        <span>{opt}</span>
                        <span className="font-bold text-[#1166A5]">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
