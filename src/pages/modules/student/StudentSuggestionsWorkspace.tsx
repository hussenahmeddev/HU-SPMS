import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  FileUp,
  Lock,
  MessageSquarePlus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { StudentSuggestion } from '@/types/domain';

export type StudentSuggestionSection = 'submit' | 'my' | 'status' | 'responded';

const DEFAULT_CATEGORIES = [
  'Academic Development',
  'Student Services',
  'Infrastructure',
  'Technology and Digital Services',
  'Research and Innovation',
  'Campus Environment',
  'Community Engagement',
  'Institutional Development',
  'Other',
];

export const StudentSuggestionsWorkspace: React.FC<{ section: StudentSuggestionSection }> = ({ section }) => {
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [relevantArea, setRelevantArea] = useState('');
  const [assignedUnitId, setAssignedUnitId] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [detailSuggestion, setDetailSuggestion] = useState<StudentSuggestion | null>(null);

  const { data: meta } = useQuery({
    queryKey: ['student-suggestions-meta'],
    queryFn: () => spmsService.getStudentSuggestionsMeta(),
  });

  const { data: suggestions = [], isLoading, error, refetch } = useQuery({
    queryKey: ['student-my-suggestions'],
    queryFn: () => spmsService.listMyStudentSuggestions(),
  });

  const categories = meta?.categories?.length ? meta.categories : DEFAULT_CATEGORIES;
  const areas = meta?.areas || [];
  const allowAnonymous = meta?.allowAnonymousSuggestions !== false;

  const visibleSuggestions = useMemo(() => {
    return suggestions.filter((s) => {
      if (section === 'responded') {
        const hasResp = Boolean(s.officialResponse) || ['responded', 'accepted_for_consideration', 'in_progress', 'implemented', 'declined', 'closed'].includes(s.status);
        if (!hasResp) return false;
      }
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return `${s.referenceNumber || ''} ${s.title} ${s.category} ${s.description} ${s.officialResponse || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [suggestions, section, statusFilter, search]);

  if (isLoading) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Unable to load your suggestions." onRetry={() => refetch()} />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');
    if (title.trim().length < 4) {
      setSubmitError('Suggestion title must be at least 4 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setSubmitError('Please provide a detailed description (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const created = await spmsService.createStudentSuggestion({
        title: title.trim(),
        category,
        description: description.trim(),
        relevantArea: relevantArea.trim() || undefined,
        assignedUnitId: assignedUnitId || undefined,
        isAnonymous,
        attachment,
      });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['student-dashboard-overview'] }),
      ]);
      notify({
        type: 'success',
        title: 'Suggestion Submitted',
        message: `Reference ${created.referenceNumber || created.id} recorded.`,
      });
      setTitle('');
      setDescription('');
      setRelevantArea('');
      setAssignedUnitId('');
      setIsAnonymous(false);
      setAttachment(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit suggestion.';
      setSubmitError(msg);
      notify({ type: 'error', title: 'Submission Failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  if (section === 'submit') {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Submit Institutional Improvement Suggestion</h2>
          <p className="text-xs text-[#64748B]">
            Share constructive recommendations with university offices. Track every review step and authorized response.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Suggestion Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise summary of your suggestion..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Relevant University Office / Unit</label>
              <select
                value={assignedUnitId}
                onChange={(e) => {
                  setAssignedUnitId(e.target.value);
                  const found = areas.find((a) => a.id === e.target.value);
                  if (found) setRelevantArea(found.name);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              >
                <option value="">General / SPDO Routing</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Relevant Area or Service (Optional)</label>
            <input
              value={relevantArea}
              onChange={(e) => setRelevantArea(e.target.value)}
              placeholder="e.g., Main Library East Wing, Student Dormitories, e-Learning Portal..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Detailed Description *</label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the current challenge and your proposed improvement..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">
              Optional Supporting Attachment (PDF, DOCX, JPG, PNG up to 5 MB)
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-100">
              <FileUp className="h-4 w-4 text-[#1166A5]" />
              {attachment ? attachment.name : 'Choose Supporting File'}
              <input
                type="file"
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setAttachment(file);
                }}
              />
            </label>
          </div>

          {allowAnonymous && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs">
              <label className="flex items-start gap-2.5 font-semibold text-[#12324D]">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="mt-0.5 accent-[#1166A5]"
                />
                <span>Submit this suggestion anonymously</span>
              </label>
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-[#64748B]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1166A5]" />
                {isAnonymous
                  ? 'Your student identity will NOT be linked to this suggestion. Because no student identity is stored, you will not receive personal tracking updates or individual responses in "My Suggestions".'
                  : 'Your student identity is kept confidential to authorized review offices so you can track workflow status and receive official institutional responses.'}
              </p>
            </div>
          )}

          {submitError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-[#DC4652]">
              {submitError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              <MessageSquarePlus className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Suggestion'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const headings: Record<Exclude<StudentSuggestionSection, 'submit'>, { title: string; subtitle: string }> = {
    my: {
      title: 'My Submitted Suggestions',
      subtitle: 'Reference numbers, categories, submission dates, current workflow status, and institutional feedback.',
    },
    status: {
      title: 'Suggestion Workflow & Status Tracking',
      subtitle: 'Real-time progress from initial submission through responsible office review and institutional action.',
    },
    responded: {
      title: 'Responded Suggestions & Institutional Outcomes',
      subtitle: 'Suggestions that have received an official authorized response from a university office.',
    },
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">{headings[section].title}</h2>
        <p className="text-xs text-[#64748B]">{headings[section].subtitle}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference number, title, category or response..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="received">Received</option>
          <option value="under_review">Under Review</option>
          <option value="forwarded_to_responsible_office">Forwarded to Responsible Office</option>
          <option value="response_pending">Response Pending</option>
          <option value="responded">Responded</option>
          <option value="accepted_for_consideration">Accepted for Consideration</option>
          <option value="in_progress">In Progress</option>
          <option value="implemented">Implemented</option>
          <option value="declined">Declined</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {visibleSuggestions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
          No suggestions found in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSuggestions.map((s) => (
            <div key={s.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#1166A5]">
                    {s.referenceNumber || `SUG-${s.id.slice(0, 8)}`}
                  </span>
                  <span className="text-xs font-semibold text-[#64748B]">{s.category}</span>
                  {s.relevantArea && (
                    <span className="text-[11px] text-[#64748B]">· {s.relevantArea}</span>
                  )}
                </div>
                <StatusBadge status={s.status} />
              </div>

              <h3 className="mt-2 text-sm font-bold text-[#12324D]">{s.title}</h3>
              <p className="mt-1 text-xs text-[#64748B]">{s.description}</p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                <span>Submitted on {s.submittedAt}</span>
                <button
                  type="button"
                  onClick={() => setDetailSuggestion(s)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-[#12324D] hover:bg-slate-200"
                >
                  <Eye className="h-3.5 w-3.5" /> View Details & Timeline
                </button>
              </div>

              {s.officialResponse && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#16A36A]">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                      {s.respondingOffice || s.respondedBy || 'Authorized University Office'}
                    </span>
                    {s.respondedAt && <span className="text-[11px] text-[#64748B]">Responded {s.respondedAt}</span>}
                  </div>
                  <p className="mt-1 text-[#12324D]">{s.officialResponse}</p>
                  {s.decisionOutcome && (
                    <p className="mt-1 text-[11px] font-semibold text-[#1166A5]">Outcome: {s.decisionOutcome}</p>
                  )}
                  {s.responseExplanation && (
                    <p className="mt-1 text-[11px] text-[#64748B]">{s.responseExplanation}</p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(detailSuggestion)}
        onClose={() => setDetailSuggestion(null)}
        title={detailSuggestion?.title || 'Suggestion Details'}
        subtitle={
          detailSuggestion
            ? `${detailSuggestion.referenceNumber || ''} · ${detailSuggestion.category}`
            : undefined
        }
        size="lg"
      >
        {detailSuggestion && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detailSuggestion.status} />
              <span className="text-[#64748B]">
                Submitted {detailSuggestion.submittedAt}
                {detailSuggestion.isAnonymous && (
                  <span className="ml-2 inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Anonymous
                  </span>
                )}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-[#12324D]">Description</p>
              <p className="mt-1 leading-relaxed text-[#64748B]">{detailSuggestion.description}</p>
              {detailSuggestion.assignedUnitName && (
                <p className="mt-2 font-semibold text-[#1166A5]">
                  Assigned Responsible Office: {detailSuggestion.assignedUnitName}
                </p>
              )}
              {detailSuggestion.hasAttachment && (
                <p className="mt-1 text-[#64748B]">Attachment: {detailSuggestion.attachmentName}</p>
              )}
            </div>

            {detailSuggestion.officialResponse && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="font-bold text-[#16A36A]">
                  Institutional Response ({detailSuggestion.respondingOffice || detailSuggestion.respondedBy})
                </p>
                <p className="mt-1 text-[#12324D]">{detailSuggestion.officialResponse}</p>
                {detailSuggestion.decisionOutcome && (
                  <p className="mt-1 font-semibold text-[#1166A5]">Decision: {detailSuggestion.decisionOutcome}</p>
                )}
                {detailSuggestion.responseExplanation && (
                  <p className="mt-1 text-[#64748B]">{detailSuggestion.responseExplanation}</p>
                )}
              </div>
            )}

            <div>
              <h4 className="mb-2 font-bold uppercase tracking-wider text-[#64748B]">Workflow Timeline</h4>
              <div className="space-y-2">
                {(detailSuggestion.history || []).length === 0 ? (
                  <p className="text-[#64748B]">Status: {detailSuggestion.status.replace(/_/g, ' ')}</p>
                ) : (
                  detailSuggestion.history!.map((h, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#1166A5]">{h.status.replace(/_/g, ' ')}</span>
                        <span className="text-[11px] text-[#64748B]">
                          {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-[#12324D]">{h.note}</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {h.actor}
                        {h.office ? ` · ${h.office}` : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
