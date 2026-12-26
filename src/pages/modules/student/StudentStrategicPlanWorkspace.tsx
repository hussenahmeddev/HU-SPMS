import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  Layers,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { ChartCard, ComparisonBarChart } from '@/components/charts/PerformanceCharts';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/feedback/ToastContext';
import { spmsService } from '@/services/spmsService';

export type StrategicPlanSection =
  | 'current'
  | 'pillars'
  | 'objectives'
  | 'priorities'
  | 'highlights'
  | 'archived';

export const StudentStrategicPlanWorkspace: React.FC<{ section: StrategicPlanSection }> = ({ section }) => {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [pillarFilter, setPillarFilter] = useState('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-public-strategic-plans'],
    queryFn: () => spmsService.getStudentPublicStrategicData(),
  });

  const publishedPlans = useMemo(
    () => (data?.plans || []).filter((p) => p.status === 'published'),
    [data]
  );
  const archivedPlans = useMemo(
    () => (data?.plans || []).filter((p) => p.status === 'archived'),
    [data]
  );
  const currentPlan = publishedPlans[0] || data?.plans[0] || null;

  if (isLoading) return <DashboardSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        message="Unable to load published strategic plan information."
        onRetry={() => refetch()}
      />
    );
  }

  const handleDownloadPdf = async (planId: string) => {
    if (downloadingId) return;
    setDownloadingId(planId);
    try {
      await spmsService.downloadStudentPublicPlanPdf(planId);
      notify({
        type: 'success',
        title: 'Document Downloaded',
        message: 'Published strategic plan PDF generated.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Unable to download document.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  if (section === 'current') {
    if (!currentPlan) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-[#12324D]">No published strategic plan available</p>
          <p className="mt-1 text-xs text-[#64748B]">
            Only approved and officially published university strategic plans are displayed to students.
          </p>
        </div>
      );
    }

    const planPillars = data.pillars.filter((p) => p.planId === currentPlan.id);
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#1166A5] px-2.5 py-1 text-xs font-bold text-white">
                  {currentPlan.code} · {currentPlan.version}
                </span>
                <StatusBadge status={currentPlan.status} />
                <span className="text-xs font-semibold text-[#64748B]">
                  Strategic Period: {currentPlan.periodLabel}
                </span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-[#12324D]">{currentPlan.title}</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Prepared by {currentPlan.ownerUnit}
                {currentPlan.publishedAt ? ` · Published ${currentPlan.publishedAt}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {currentPlan.publicDocumentUrl && (
                <a
                  href={currentPlan.publicDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4 text-[#1166A5]" /> Official Document Link
                </a>
              )}
              <button
                type="button"
                disabled={downloadingId === currentPlan.id}
                onClick={() => void handleDownloadPdf(currentPlan.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {downloadingId === currentPlan.id ? 'Generating PDF...' : 'Download Public Plan PDF'}
              </button>
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-slate-50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Plan Overview</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#12324D]">{currentPlan.summary}</p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1166A5]">University Vision</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#12324D]">
                {currentPlan.vision || 'To be a premier African university recognized for academic excellence, research, and community transformation.'}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#16A36A]">University Mission</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#12324D]">
                {currentPlan.mission || 'To advance knowledge, skills, and ethical leadership through outcome-based education, problem-solving research, and community engagement.'}
              </p>
            </div>
          </div>

          {(currentPlan.priorities.length > 0 || (currentPlan.goals || []).length > 0) && (
            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Major Approved Priorities & Goals
              </h3>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                {(currentPlan.priorities.length ? currentPlan.priorities : currentPlan.goals || []).map((item) => (
                  <div key={item} className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-white p-3 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                    <span className="font-medium text-[#12324D]">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <h3 className="text-sm font-bold text-[#12324D]">Strategic Pillars Overview ({planPillars.length})</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {planPillars.map((pil) => (
              <div key={pil.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#1166A5] px-2 py-0.5 text-xs font-bold text-white">{pil.code}</span>
                  <span className="text-xs font-bold text-[#16A36A]">{pil.achievementPercent}% Progress</span>
                </div>
                <p className="mt-2 text-sm font-bold text-[#12324D]">{pil.title}</p>
                <p className="mt-1 text-xs text-[#64748B]">{pil.description}</p>
                <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#1166A5]"
                    style={{ width: `${Math.min(100, pil.achievementPercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'pillars') {
    const q = search.trim().toLowerCase();
    const visiblePillars = data.pillars.filter((pil) => {
      if (!q) return true;
      return `${pil.code} ${pil.title} ${pil.description} ${pil.leadUnitName}`.toLowerCase().includes(q);
    });
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Published Strategic Pillars</h2>
            <p className="text-xs text-[#64748B]">
              Major strategic focus areas guiding Haramaya University’s academic, research, and campus development.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pillars..."
              className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="space-y-4">
          {visiblePillars.map((pil) => {
            const pilObjectives = data.objectives.filter((o) => o.pillarId === pil.id);
            return (
              <div key={pil.id} className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#1166A5] px-2.5 py-1 text-xs font-bold text-white">
                      {pil.code}
                    </span>
                    <h3 className="text-base font-bold text-[#12324D]">{pil.title}</h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-[#64748B]">Weight: {pil.weightPercent}%</span>
                    <span className="font-bold text-[#16A36A]">{pil.achievementPercent}% Progress</span>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{pil.description}</p>
                <p className="mt-1 text-[11px] font-medium text-[#1166A5]">Lead Unit: {pil.leadUnitName}</p>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Associated Public Objectives ({pilObjectives.length})
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {pilObjectives.map((obj) => (
                      <div key={obj.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#1166A5]">{obj.code}</span>
                          <StatusBadge status={obj.status} />
                        </div>
                        <p className="mt-1 font-semibold text-[#12324D]">{obj.title}</p>
                        <p className="mt-1 text-[11px] text-[#64748B]">{obj.expectedOutcome}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'objectives') {
    const q = search.trim().toLowerCase();
    const visibleObjectives = data.objectives.filter((o) => {
      if (pillarFilter !== 'all' && o.pillarId !== pillarFilter) return false;
      if (!q) return true;
      return `${o.code} ${o.title} ${o.description} ${o.expectedOutcome} ${o.assignedUnitName}`.toLowerCase().includes(q);
    });
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">Approved Public Strategic Objectives</h2>
            <p className="text-xs text-[#64748B]">
              Student-visible strategic objectives, their aligned pillars, and public implementation highlights.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search objectives..."
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <select
              value={pillarFilter}
              onChange={(e) => setPillarFilter(e.target.value)}
              aria-label="Filter by pillar"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="all">All Strategic Pillars</option>
              {data.pillars.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code}: {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleObjectives.map((obj) => {
            const pillar = data.pillars.find((p) => p.id === obj.pillarId);
            return (
              <div key={obj.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-xs font-bold text-[#1166A5]">
                      {obj.code}
                    </span>
                    {pillar && (
                      <span className="text-[11px] font-semibold text-[#64748B]">
                        {pillar.code} · {pillar.title}
                      </span>
                    )}
                  </div>
                  <StatusBadge status={obj.status} />
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#12324D]">{obj.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{obj.description}</p>
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-[#12324D]">Expected Outcome</p>
                  <p className="mt-0.5 text-[#64748B]">{obj.expectedOutcome}</p>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">Responsible Unit: {obj.assignedUnitName}</span>
                  <span className="font-bold text-[#16A36A]">
                    {obj.achievementPercent}% / {obj.targetPercent}% Target
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'priorities') {
    const q = search.trim().toLowerCase();
    const visiblePriorities = data.developmentPriorities.filter((pr) =>
      !q ? true : `${pr.title} ${pr.description} ${pr.contributionSummary}`.toLowerCase().includes(q)
    );
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">University Development Priorities</h2>
            <p className="text-xs text-[#64748B]">
              How Haramaya University’s major institutional development priorities enhance student learning, research, and campus life.
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search priorities..."
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visiblePriorities.map((pr, idx) => (
            <div key={pr.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1166A5] text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <h3 className="text-sm font-bold text-[#12324D]">{pr.title}</h3>
              </div>
              <p className="mt-2 text-xs text-[#64748B]">{pr.description}</p>
              <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs">
                <p className="font-semibold text-[#16A36A]">Contribution to University & Student Development</p>
                <p className="mt-1 text-[#12324D]">{pr.contributionSummary}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'highlights') {
    const { indicators, achievements, publicInitiatives } = data.publicHighlights;
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Public Performance Highlights</h2>
          <p className="text-xs text-[#64748B]">
            Verified and officially published performance indicators and progress summaries approved for public visibility.
          </p>
        </div>

        {indicators.length > 0 && (
          <ChartCard
            title="Published Institutional Progress Indicators"
            subtitle="Verified public achievement rates (%)"
            unit="%"
          >
            <ComparisonBarChart
              data={indicators.map((ind) => ({
                code: ind.code,
                achievement: Math.round(ind.achievementPercent),
                target: 100,
              }))}
              xKey="code"
              bars={[
                { key: 'achievement', name: 'Verified Achievement (%)', color: '#16A36A' },
                { key: 'target', name: 'Benchmark (%)', color: '#94A3B8' },
              ]}
              height={240}
            />
          </ChartCard>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {indicators.map((ind) => (
            <div key={ind.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-xs font-bold text-[#1166A5]">{ind.code}</span>
                <span className="text-xs font-bold text-[#16A36A]">{ind.achievementPercent}% Achieved</span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-[#12324D]">{ind.title}</h3>
              {ind.description && <p className="mt-1 text-xs text-[#64748B]">{ind.description}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>Unit: {ind.orgUnitName}</span>
                <span>
                  Actual: <strong className="text-[#12324D]">{ind.currentActual} {ind.unitLabel}</strong> / Target{' '}
                  {ind.annualTarget} {ind.unitLabel}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <h3 className="text-sm font-bold text-[#12324D]">
            Verified Institutional Achievements ({achievements.length})
          </h3>
          <div className="mt-3 space-y-3">
            {achievements.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
                No published progress highlights for this cycle yet.
              </p>
            ) : (
              achievements.map((ach) => (
                <div key={ach.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#1166A5]">
                      {ach.code} · {ach.reportingPeriod}
                    </span>
                    <span className="text-[#64748B]">
                      {ach.publishedDate ? `Published ${ach.publishedDate}` : 'Approved'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#12324D]">{ach.title}</p>
                  <p className="mt-1 text-[#64748B]">{ach.highlightsSummary}</p>
                  <p className="mt-2 font-semibold text-[#16A36A]">
                    {ach.orgUnitName} · {ach.achievementPercent}% Achievement
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {publicInitiatives.length > 0 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
            <h3 className="text-sm font-bold text-[#12324D]">Publicly Approved University Initiatives</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {publicInitiatives.map((proj) => (
                <div key={proj.id} className="rounded-xl border border-slate-200 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#1166A5]">{proj.code}</span>
                    <StatusBadge status={proj.status} />
                  </div>
                  <p className="mt-1 font-bold text-[#12324D]">{proj.title}</p>
                  <p className="mt-1 text-[#64748B]">{proj.description}</p>
                  <p className="mt-2 text-[11px] text-[#16A36A]">
                    Partner: {proj.donorName} · {proj.physicalActualPercent}% Physical Progress
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Archived Plans + comparison
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">Archived Published Strategic Plans</h2>
        <p className="text-xs text-[#64748B]">
          Review historical published strategic plans and compare previous priorities with the current institutional roadmap.
        </p>
      </div>

      {archivedPlans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
          <Archive className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          No archived published strategic plans are available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {archivedPlans.map((plan) => (
            <div key={plan.id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-[#12324D]">
                  {plan.code} · {plan.periodLabel}
                </span>
                <StatusBadge status={plan.status} />
              </div>
              <h3 className="mt-2 text-base font-bold text-[#12324D]">{plan.title}</h3>
              <p className="mt-1 text-xs text-[#64748B]">{plan.summary}</p>
              {plan.priorities.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-[#12324D]">
                  {plan.priorities.map((pr) => (
                    <li key={pr} className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1166A5]" />
                      {pr}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-semibold text-[#16A36A]">Final Progress: {plan.progressPercent}%</span>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(plan.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-[#1166A5] hover:bg-sky-50"
                >
                  <Download className="h-3.5 w-3.5" /> Historical PDF
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {currentPlan && archivedPlans.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <h3 className="text-sm font-bold text-[#12324D]">Previous vs Current Strategic Priorities Comparison</h3>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5">Strategic Plan</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Key Focus Priorities</th>
                  <th className="px-4 py-2.5 text-right">Progress</th>
                </tr>
              </thead>
              <tbody>
                {[currentPlan, ...archivedPlans].map((plan) => (
                  <tr key={plan.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-bold text-[#12324D]">{plan.title}</td>
                    <td className="px-4 py-3">{plan.periodLabel}</td>
                    <td className="px-4 py-3"><StatusBadge status={plan.status} /></td>
                    <td className="px-4 py-3 text-[#64748B]">{plan.priorities.join(' · ') || plan.summary}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#1166A5]">{plan.progressPercent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
