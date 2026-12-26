import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { MockStoreState } from '@/adapters/mockDatabase';
import type { PerformanceReport, ReportHistoryPayload } from '@/types/domain';
import {
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  reportsForMode,
  ScopeEmpty,
  statusLabel,
  todayIso,
  useDeptScope,
  type DeptScope,
} from './DeptShared';

type ReportMode =
  | 'create'
  | 'drafts'
  | 'quarterly'
  | 'midterm'
  | 'annual'
  | 'submitted'
  | 'returned'
  | 'approved'
  | 'all';

const REPORT_TYPES: Array<{ value: 'quarterly' | 'midterm' | 'annual'; label: string }> = [
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'midterm', label: 'Midterm' },
  { value: 'annual', label: 'Annual' },
];

const PERFORMANCE_STATUSES: Array<{ value: string; label: string }> = [
  { value: 'exceeded', label: 'Exceeded' },
  { value: 'on_track', label: 'On Track' },
  { value: 'at_risk', label: 'At Risk' },
  { value: 'off_track', label: 'Off Track' },
  { value: 'critical', label: 'Critical' },
];

const EDITABLE_STATUSES: PerformanceReport['status'][] = ['draft', 'returned'];
const READ_ONLY_MESSAGE =
  'This report has been submitted and is read-only. It can only be edited if the reviewer returns it for correction.';

const derivePerformanceStatus = (achievement: number): string => {
  if (achievement >= 100) return 'exceeded';
  if (achievement >= 85) return 'on_track';
  if (achievement >= 70) return 'at_risk';
  return 'off_track';
};

const quarterTargetFor = (store: MockStoreState, kpiId: string, periodName: string): number | null => {
  const kpi = store.kpis.find((k) => k.id === kpiId);
  if (!kpi) return null;
  const label = periodName.toLowerCase();
  if (/quarter\s*1|\bq1\b/.test(label)) return kpi.q1Target || kpi.annualTarget;
  if (/quarter\s*2|\bq2\b/.test(label)) return kpi.q2Target || kpi.annualTarget;
  if (/quarter\s*3|\bq3\b/.test(label)) return kpi.q3Target || kpi.annualTarget;
  if (/quarter\s*4|\bq4\b/.test(label)) return kpi.q4Target || kpi.annualTarget;
  return kpi.annualTarget;
};

interface ReportFormValues {
  title: string;
  reportType: 'quarterly' | 'midterm' | 'annual';
  reportingPeriod: string;
  objectiveId: string;
  kpiId: string;
  plannedTarget: string;
  actualAchievement: string;
  baselineValue: string;
  previousAchievement: string;
  performanceStatus: string;
  implementationProgress: string;
  activitiesCompleted: string;
  challenges: string;
  gapReasons: string;
  correctiveMeasures: string;
  narrativeSummary: string;
  remarks: string;
  reportingOfficer: string;
  reportingDate: string;
  evidenceIds: string[];
  evidenceRefs: string;
  correctionNote: string;
}

const normalizeType = (value: PerformanceReport['reportType']): 'quarterly' | 'midterm' | 'annual' =>
  value === 'midterm' || value === 'annual' ? value : 'quarterly';

const makeInitialForm = (
  store: MockStoreState,
  scope: DeptScope,
  existing: PerformanceReport | null,
  officerName: string,
  defaultObjectiveId?: string,
  defaultKpiId?: string
): ReportFormValues => {
  if (existing) {
    return {
      title: existing.title || '',
      reportType: normalizeType(existing.reportType),
      reportingPeriod: existing.reportingPeriod || '',
      objectiveId: existing.objectiveId || '',
      kpiId: existing.kpiId || '',
      plannedTarget: String(existing.plannedTarget ?? ''),
      actualAchievement: String(existing.actualAchievement ?? ''),
      baselineValue: existing.baselineValue !== undefined ? String(existing.baselineValue) : '',
      previousAchievement:
        existing.previousAchievement !== undefined ? String(existing.previousAchievement) : '',
      performanceStatus: existing.performanceStatus || '',
      implementationProgress:
        existing.implementationProgress !== undefined ? String(existing.implementationProgress) : '',
      activitiesCompleted: existing.activitiesCompleted || '',
      challenges: existing.challenges || '',
      gapReasons: existing.gapReasons || '',
      correctiveMeasures: existing.correctiveMeasures || '',
      narrativeSummary: existing.narrativeSummary || '',
      remarks: existing.remarks || '',
      reportingOfficer: existing.reportingOfficer || existing.submittedBy || officerName,
      reportingDate: existing.reportingDate || todayIso(),
      evidenceIds: [...(existing.evidenceIds || [])],
      evidenceRefs: (existing.evidenceRefs || []).join(', '),
      correctionNote: '',
    };
  }
  const openCycle = store.reportingCycles.find((c) => c.status === 'open' && c.periodType !== 'strategic');
  const objective =
    scope.objectives.find((o) => o.id === defaultObjectiveId) || scope.objectives[0] || null;
  const kpi =
    scope.kpis.find((k) => k.id === defaultKpiId) ||
    scope.kpis.find((k) => k.objectiveId === objective?.id) ||
    scope.kpis[0] ||
    null;
  const period = openCycle?.name || '';
  const target = kpi ? quarterTargetFor(store, kpi.id, period) : null;
  return {
    title: '',
    reportType: (openCycle?.periodType === 'midterm' || openCycle?.periodType === 'annual'
      ? openCycle.periodType
      : 'quarterly') as 'quarterly' | 'midterm' | 'annual',
    reportingPeriod: period,
    objectiveId: objective?.id || '',
    kpiId: kpi?.id || '',
    plannedTarget: target !== null ? String(target) : '',
    actualAchievement: kpi ? String(kpi.currentActual ?? '') : '',
    baselineValue: kpi ? String(kpi.baselineValue ?? '') : '',
    previousAchievement: '',
    performanceStatus: '',
    implementationProgress: '',
    activitiesCompleted: '',
    challenges: '',
    gapReasons: '',
    correctiveMeasures: '',
    narrativeSummary: '',
    remarks: '',
    reportingOfficer: officerName,
    reportingDate: todayIso(),
    evidenceIds: [],
    evidenceRefs: '',
    correctionNote: '',
  };
};

/* -------------------------------------------------------------------------- */
/*  Report Editor (shared by create page and edit/correct modal)              */
/* -------------------------------------------------------------------------- */
const ReportEditor: React.FC<{
  store: MockStoreState;
  scope: DeptScope;
  existing: PerformanceReport | null;
  defaultObjectiveId?: string;
  defaultKpiId?: string;
  onSaved: (report: PerformanceReport, submitted: boolean) => void;
  onCancel?: () => void;
}> = ({ store, scope, existing, defaultObjectiveId, defaultKpiId, onSaved, onCancel }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState<ReportFormValues>(() =>
    makeInitialForm(store, scope, existing, user?.fullName || 'Department Head', defaultObjectiveId, defaultKpiId)
  );
  const [formError, setFormError] = useState('');
  const [savingAction, setSavingAction] = useState<'draft' | 'submit' | null>(null);

  const cycles = useMemo(
    () => store.reportingCycles.filter((cycle) => cycle.periodType !== 'strategic'),
    [store]
  );
  const isReturned = existing?.status === 'returned';
  const isLockedCorrection = existing?.status === 'approved' || (existing ? !EDITABLE_STATUSES.includes(existing.status) : false);

  if (isLockedCorrection) {
    return (
      <InfoNote tone="warning">
        {existing?.status === 'approved'
          ? 'Approved performance reports are finalised and cannot be modified or overwritten. You may view, export or inspect the version history of this report.'
          : READ_ONLY_MESSAGE}
      </InfoNote>
    );
  }

  const setField = <K extends keyof ReportFormValues>(key: K, value: ReportFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError('');
  };

  const selectedKpi = scope.kpis.find((k) => k.id === form.kpiId) || null;
  const selectedObjective = scope.objectives.find((o) => o.id === form.objectiveId) || null;
  const selectedCycle = cycles.find((c) => c.name === form.reportingPeriod) || null;
  const alignedKpis = scope.kpis.filter((k) => k.objectiveId === form.objectiveId);
  const planned = Number(form.plannedTarget);
  const actual = Number(form.actualAchievement);
  const computedAchievement =
    form.plannedTarget.trim() !== '' && form.actualAchievement.trim() !== '' && Number.isFinite(planned) && planned > 0 && Number.isFinite(actual) && actual >= 0
      ? Number(((actual / planned) * 100).toFixed(2))
      : 0;

  const selectableEvidence = scope.evidence.filter(
    (doc) =>
      doc.verificationStatus !== 'rejected' &&
      (!doc.reportId || doc.reportId === existing?.id || (existing?.evidenceIds || []).includes(doc.id))
  );

  const toggleEvidence = (id: string) => {
    setForm((prev) => ({
      ...prev,
      evidenceIds: prev.evidenceIds.includes(id)
        ? prev.evidenceIds.filter((x) => x !== id)
        : [...prev.evidenceIds, id],
    }));
    setFormError('');
  };

  const validate = (submit: boolean): string => {
    if (form.title.trim().length < 5) return 'Report title must be at least 5 characters.';
    if (!form.reportingPeriod) return 'Select the reporting period.';
    if (cycles.length > 0 && !selectedCycle && !existing) {
      return 'Select a configured reporting period maintained by the SPDO.';
    }
    if (!selectedObjective) return 'Select a strategic objective assigned to your department.';
    if (!selectedKpi) return 'Select a KPI assigned to your department.';
    if (selectedKpi.objectiveId && selectedKpi.objectiveId !== selectedObjective.id) {
      return 'The selected KPI is not aligned to the selected strategic objective.';
    }
    if (form.plannedTarget.trim() === '' || !Number.isFinite(planned) || planned <= 0) {
      return 'Planned target must be a number greater than zero.';
    }
    if (form.actualAchievement.trim() === '' || !Number.isFinite(actual) || actual < 0) {
      return 'Actual achievement must be zero or greater.';
    }
    if (form.reportingDate && !/^\d{4}-\d{2}-\d{2}$/.test(form.reportingDate)) {
      return 'Reporting date must be a valid date (YYYY-MM-DD).';
    }
    if (form.baselineValue.trim() !== '') {
      const b = Number(form.baselineValue);
      if (!Number.isFinite(b) || b < 0) return 'Baseline value must be zero or greater.';
    }
    if (form.previousAchievement.trim() !== '') {
      const p = Number(form.previousAchievement);
      if (!Number.isFinite(p) || p < 0 || p > 200) return 'Previous-period achievement must be between 0 and 200 percent.';
    }
    if (form.implementationProgress.trim() !== '') {
      const pr = Number(form.implementationProgress);
      if (!Number.isFinite(pr) || pr < 0 || pr > 100) return 'Implementation progress must be between 0 and 100 percent.';
    }
    if (form.performanceStatus && !PERFORMANCE_STATUSES.some((s) => s.value === form.performanceStatus)) {
      return 'Select a valid performance status.';
    }
    const narratives: Array<[string, string]> = [
      ['Activities completed', form.activitiesCompleted],
      ['Challenges', form.challenges],
      ['Gap reasons', form.gapReasons],
      ['Corrective measures', form.correctiveMeasures],
      ['Narrative summary', form.narrativeSummary],
    ];
    for (const [label, value] of narratives) {
      if (!value.trim()) return `${label} is required.`;
    }
    for (const evidenceId of form.evidenceIds) {
      const doc = scope.evidence.find((d) => d.id === evidenceId);
      if (!doc) return 'One of the selected evidence documents no longer exists.';
      if (doc.orgUnitId !== scope.unitId) return 'Supporting evidence must belong to your own department.';
      if (doc.verificationStatus === 'rejected') return `Evidence "${doc.title}" was rejected and cannot be attached.`;
    }
    const refs = form.evidenceRefs.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean);
    if (submit && form.evidenceIds.length === 0 && refs.length === 0) {
      return 'Attach at least one supporting evidence document or enter an evidence reference before submitting the report.';
    }
    return '';
  };

  const save = async (submit: boolean) => {
    if (savingAction) return;
    const validation = validate(submit);
    if (validation) {
      setFormError(validation);
      return;
    }
    setSavingAction(submit ? 'submit' : 'draft');
    setFormError('');
    try {
      const refs = form.evidenceRefs.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean);
      const baseline = form.baselineValue.trim() !== '' ? Number(form.baselineValue) : undefined;
      const previous = form.previousAchievement.trim() !== '' ? Number(form.previousAchievement) : undefined;
      const progress = form.implementationProgress.trim() !== '' ? Number(form.implementationProgress) : undefined;
      const statusValue = form.performanceStatus || derivePerformanceStatus(computedAchievement);
      const remarksPieces = [form.remarks.trim(), form.correctionNote.trim() ? `Correction note: ${form.correctionNote.trim()}` : ''].filter(Boolean);
      const academicYear =
        selectedCycle?.academicYear || existing?.academicYear || store.settings.currentAcademicYear || store.academicYears[0]?.label || '';
      const saved = await spmsService.saveReport({
        id: existing?.id,
        title: form.title.trim(),
        reportType: form.reportType,
        reportingPeriod: form.reportingPeriod,
        academicYear,
        orgUnitId: scope.unitId,
        orgUnitName: scope.root?.name || existing?.orgUnitName || '',
        objectiveId: form.objectiveId,
        kpiId: form.kpiId,
        plannedTarget: planned,
        actualAchievement: actual,
        achievementPercent: computedAchievement,
        activitiesCompleted: form.activitiesCompleted.trim(),
        challenges: form.challenges.trim(),
        gapReasons: form.gapReasons.trim(),
        correctiveMeasures: form.correctiveMeasures.trim(),
        narrativeSummary: form.narrativeSummary.trim(),
        status: submit ? 'submitted' : 'draft',
        submittedBy: existing?.submittedBy || user?.fullName || 'Department Head',
        evidenceIds: form.evidenceIds,
        evidenceRefs: refs.length ? refs : undefined,
        remarks: remarksPieces.join('\n') || undefined,
        reportingOfficer: form.reportingOfficer.trim() || user?.fullName || 'Department Head',
        reportingDate: form.reportingDate || todayIso(),
        baselineValue: baseline,
        previousAchievement: previous,
        performanceStatus: statusValue,
        implementationProgress: progress,
      });
      notify({
        type: 'success',
        title: submit
          ? isReturned
            ? 'Report Resubmitted'
            : 'Report Submitted'
          : existing
            ? 'Report Updated'
            : 'Draft Saved',
        message: submit
          ? `${saved?.code || 'Report'} was ${isReturned ? 'corrected and resubmitted' : 'submitted'} for review by the College Dean / SPDO.`
          : `${saved?.code || 'Report'} saved as ${saved?.status === 'returned' ? 'corrected (ready to resubmit)' : 'draft'} (v${saved?.version || 1}).`,
      });
      onSaved(saved, submit);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save the report.';
      setFormError(message);
      notify({ type: 'error', title: submit ? 'Submission Failed' : 'Save Failed', message });
    } finally {
      setSavingAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {existing && isReturned && (
        <InfoNote tone="warning">
          <strong>Returned for correction.</strong>{' '}
          {existing.reviewerComment ? `Reviewer comment: "${existing.reviewerComment}". ` : ''}
          {existing.reviewedBy ? `Returned by ${existing.reviewedBy}${existing.reviewedAt ? ` on ${formatDate(existing.reviewedAt)}` : ''}. ` : ''}
          Update the report content and attach any required evidence, then save the correction and resubmit. A new
          version will be recorded and the previous version remains in the audit history.
        </InfoNote>
      )}
      {!existing && (
        <InfoNote>
          Complete all required fields to save a draft or submit for review. Achievement % is calculated automatically
          from actual / planned target. The report is submitted with your department identity only; you cannot approve
          your own report.
        </InfoNote>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="dept-report-title" className="mb-1 block text-xs font-semibold">Report Title *</label>
          <input
            id="dept-report-title"
            value={form.title}
            onChange={(e) => setField('title', e.target.value)}
            placeholder="e.g. Q2 Software Engineering Performance Report"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-type" className="mb-1 block text-xs font-semibold">Report Type *</label>
          <select
            id="dept-report-type"
            value={form.reportType}
            onChange={(e) => setField('reportType', e.target.value as ReportFormValues['reportType'])}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            {REPORT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="dept-report-period" className="mb-1 block text-xs font-semibold">Reporting Period *</label>
          <select
            id="dept-report-period"
            value={form.reportingPeriod}
            onChange={(e) => {
              const nextPeriod = e.target.value;
              const cycle = cycles.find((c) => c.name === nextPeriod);
              setForm((prev) => {
                const nextType =
                  cycle && (cycle.periodType === 'quarterly' || cycle.periodType === 'midterm' || cycle.periodType === 'annual')
                    ? cycle.periodType
                    : prev.reportType;
                const autoTarget = prev.kpiId ? quarterTargetFor(store, prev.kpiId, nextPeriod) : null;
                return {
                  ...prev,
                  reportingPeriod: nextPeriod,
                  reportType: nextType,
                  plannedTarget: autoTarget !== null && (!existing || existing.reportingPeriod !== nextPeriod)
                    ? String(autoTarget)
                    : prev.plannedTarget,
                };
              });
              setFormError('');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Select a reporting period</option>
            {cycles.map((cycle) => (
              <option key={cycle.id} value={cycle.name}>
                {cycle.name} ({statusLabel(cycle.status)})
              </option>
            ))}
          </select>
          {selectedCycle && (
            <p className="mt-1 text-[10px] text-[#64748B]">
              {selectedCycle.startDate} to {selectedCycle.endDate} / Submission deadline {formatDate(selectedCycle.submissionDeadline)}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="dept-report-objective" className="mb-1 block text-xs font-semibold">Strategic Objective *</label>
          <select
            id="dept-report-objective"
            value={form.objectiveId}
            onChange={(e) => {
              const objectiveId = e.target.value;
              const nextKpis = scope.kpis.filter((k) => k.objectiveId === objectiveId);
              const nextKpi = nextKpis.find((k) => k.id === form.kpiId) || nextKpis[0] || null;
              setForm((prev) => ({
                ...prev,
                objectiveId,
                kpiId: nextKpi?.id || '',
                plannedTarget: nextKpi
                  ? String(quarterTargetFor(store, nextKpi.id, prev.reportingPeriod) ?? nextKpi.annualTarget)
                  : '',
                actualAchievement: nextKpi ? String(nextKpi.currentActual ?? '') : prev.actualAchievement,
                baselineValue: nextKpi ? String(nextKpi.baselineValue ?? '') : prev.baselineValue,
              }));
              setFormError('');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Select a strategic objective</option>
            {scope.objectives.map((o) => (
              <option key={o.id} value={o.id}>{o.code} - {o.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dept-report-kpi" className="mb-1 block text-xs font-semibold">KPI *</label>
          <select
            id="dept-report-kpi"
            value={form.kpiId}
            onChange={(e) => {
              const kpiId = e.target.value;
              const kpi = scope.kpis.find((k) => k.id === kpiId);
              setForm((prev) => ({
                ...prev,
                kpiId,
                plannedTarget: kpi ? String(quarterTargetFor(store, kpi.id, prev.reportingPeriod) ?? kpi.annualTarget) : prev.plannedTarget,
                baselineValue: kpi ? String(kpi.baselineValue ?? '') : prev.baselineValue,
              }));
              setFormError('');
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Select a KPI</option>
            {(alignedKpis.length ? alignedKpis : scope.kpis).map((k) => (
              <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
            ))}
          </select>
          {selectedObjective && alignedKpis.length === 0 && (
            <p className="mt-1 text-[10px] font-semibold text-amber-700">
              No KPI is aligned to this objective yet; reports can only be submitted once a KPI is aligned.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="dept-report-planned" className="mb-1 block text-xs font-semibold">
            Planned Target {selectedKpi ? `(${selectedKpi.unitLabel})` : ''} *
          </label>
          <input
            id="dept-report-planned"
            type="number"
            min={0}
            step="0.01"
            value={form.plannedTarget}
            onChange={(e) => setField('plannedTarget', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-actual" className="mb-1 block text-xs font-semibold">
            Actual Achievement {selectedKpi ? `(${selectedKpi.unitLabel})` : ''} *
          </label>
          <input
            id="dept-report-actual"
            type="number"
            min={0}
            step="0.01"
            value={form.actualAchievement}
            onChange={(e) => setField('actualAchievement', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-achievement" className="mb-1 block text-xs font-semibold">Achievement % (calculated)</label>
          <input
            id="dept-report-achievement"
            value={`${computedAchievement.toFixed(2)}%`}
            readOnly
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#1166A5]"
          />
        </div>
        <div>
          <label htmlFor="dept-report-baseline" className="mb-1 block text-xs font-semibold">Baseline Value</label>
          <input
            id="dept-report-baseline"
            type="number"
            min={0}
            step="0.01"
            value={form.baselineValue}
            onChange={(e) => setField('baselineValue', e.target.value)}
            placeholder={selectedKpi ? `Approved baseline: ${selectedKpi.baselineValue}` : 'e.g. 78'}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-previous" className="mb-1 block text-xs font-semibold">Previous-Period Achievement (%)</label>
          <input
            id="dept-report-previous"
            type="number"
            min={0}
            max={200}
            step="0.1"
            value={form.previousAchievement}
            onChange={(e) => setField('previousAchievement', e.target.value)}
            placeholder="e.g. 92.5"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-perf-status" className="mb-1 block text-xs font-semibold">Performance Status</label>
          <select
            id="dept-report-perf-status"
            value={form.performanceStatus}
            onChange={(e) => setField('performanceStatus', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Auto from achievement ({derivePerformanceStatus(computedAchievement)})</option>
            {PERFORMANCE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dept-report-progress" className="mb-1 block text-xs font-semibold">Implementation Progress (%)</label>
          <input
            id="dept-report-progress"
            type="number"
            min={0}
            max={100}
            step="1"
            value={form.implementationProgress}
            onChange={(e) => setField('implementationProgress', e.target.value)}
            placeholder="e.g. 89"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-officer" className="mb-1 block text-xs font-semibold">Reporting Officer</label>
          <input
            id="dept-report-officer"
            value={form.reportingOfficer}
            onChange={(e) => setField('reportingOfficer', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-date" className="mb-1 block text-xs font-semibold">Reporting Date</label>
          <input
            id="dept-report-date"
            type="date"
            value={form.reportingDate}
            onChange={(e) => setField('reportingDate', e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold">Submission Date</p>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#12324D]">
            {existing && existing.status !== 'draft' && existing.submittedAt
              ? `${formatDate(existing.submittedAt)} (last submitted)`
              : 'Set automatically on submission'}
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold">Department</p>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#12324D]">
            {scope.root?.name || 'Department'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dept-report-activities" className="mb-1 block text-xs font-semibold">Activities Completed *</label>
          <textarea
            id="dept-report-activities"
            rows={2}
            value={form.activitiesCompleted}
            onChange={(e) => setField('activitiesCompleted', e.target.value)}
            placeholder="Summarise completed departmental activities and outputs..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-challenges" className="mb-1 block text-xs font-semibold">Challenges *</label>
          <textarea
            id="dept-report-challenges"
            rows={2}
            value={form.challenges}
            onChange={(e) => setField('challenges', e.target.value)}
            placeholder="Describe implementation challenges encountered..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-gaps" className="mb-1 block text-xs font-semibold">Reasons for Performance Gaps *</label>
          <textarea
            id="dept-report-gaps"
            rows={2}
            value={form.gapReasons}
            onChange={(e) => setField('gapReasons', e.target.value)}
            placeholder="Explain any variance between planned target and actual achievement..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-corrective" className="mb-1 block text-xs font-semibold">Corrective Measures *</label>
          <textarea
            id="dept-report-corrective"
            rows={2}
            value={form.correctiveMeasures}
            onChange={(e) => setField('correctiveMeasures', e.target.value)}
            placeholder="Describe corrective measures and next steps..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>
      <div>
        <label htmlFor="dept-report-narrative" className="mb-1 block text-xs font-semibold">Narrative Summary *</label>
        <textarea
          id="dept-report-narrative"
          rows={3}
          value={form.narrativeSummary}
          onChange={(e) => setField('narrativeSummary', e.target.value)}
          placeholder="Overall departmental performance narrative for the reporting period..."
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="dept-report-remarks" className="mb-1 block text-xs font-semibold">Remarks</label>
          <textarea
            id="dept-report-remarks"
            rows={2}
            value={form.remarks}
            onChange={(e) => setField('remarks', e.target.value)}
            placeholder="Optional additional remarks..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-report-correction-note" className="mb-1 block text-xs font-semibold">
            {isReturned ? 'Correction / Resubmission Note' : 'Correction Note'}
          </label>
          <textarea
            id="dept-report-correction-note"
            rows={2}
            value={form.correctionNote}
            onChange={(e) => setField('correctionNote', e.target.value)}
            placeholder={isReturned ? 'Summarise how the reviewer comments were addressed...' : 'Added to remarks if provided'}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 p-3">
        <p className="text-xs font-semibold text-[#12324D]">Supporting Evidence Documents ({form.evidenceIds.length} selected)</p>
        <p className="mt-0.5 text-[10px] text-[#64748B]">
          Select documents uploaded to {scope.root?.name || 'your department'}. Rejected documents cannot be attached. At least one document or
          an evidence reference is required before submission.
        </p>
        {selectableEvidence.length === 0 ? (
          <p className="mt-2 text-[11px] text-[#64748B]">
            No eligible evidence documents uploaded yet. Upload evidence from Evidence Management, or record an evidence
            reference below.
          </p>
        ) : (
          <div className="mt-2 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {selectableEvidence.map((doc) => (
              <label key={doc.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={form.evidenceIds.includes(doc.id)}
                  onChange={() => toggleEvidence(doc.id)}
                  className="h-3.5 w-3.5"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-[#12324D]">{doc.title}</span>
                  <span className="block truncate text-[10px] text-[#64748B]">
                    {doc.fileName} / v{doc.version || 1} / {statusLabel(doc.verificationStatus)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="mt-3">
          <label htmlFor="dept-report-evidence-refs" className="mb-1 block text-xs font-semibold">Evidence References</label>
          <input
            id="dept-report-evidence-refs"
            value={form.evidenceRefs}
            onChange={(e) => setField('evidenceRefs', e.target.value)}
            placeholder="e.g. Registry minute 2026/45, Signed attendance sheet (comma separated)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {existing && (existing.reviewerComment || existing.reviewedBy) && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-[#12324D]">
          <p className="font-semibold text-[#1166A5]">Reviewer Comments & Correction History</p>
          {existing.reviewerComment && <p className="mt-1 italic">"{existing.reviewerComment}"</p>}
          <p className="mt-1 text-[10px] text-[#64748B]">
            {existing.reviewedBy ? `${existing.reviewedBy}${existing.reviewedAt ? ` / ${formatDate(existing.reviewedAt)}` : ''}` : ''}
            {existing.version ? ` / Report version v${existing.version}` : ''}
          </p>
        </div>
      )}

      {formError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={Boolean(savingAction)}
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          disabled={Boolean(savingAction)}
          onClick={() => save(false)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-60"
        >
          <FileText className="h-3.5 w-3.5" />
          {savingAction === 'draft' ? 'Saving...' : isReturned ? 'Save Correction' : 'Save as Draft'}
        </button>
        <button
          type="button"
          disabled={Boolean(savingAction)}
          onClick={() => save(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          {savingAction === 'submit' ? 'Submitting...' : isReturned ? 'Save & Resubmit Report' : 'Submit Report'}
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Reports Workspace                                                         */
/* -------------------------------------------------------------------------- */
export const DeptReportsWorkspace: React.FC<{ mode?: ReportMode }> = ({ mode = 'create' }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

  const [detailReport, setDetailReport] = useState<PerformanceReport | null>(null);
  const [previewReport, setPreviewReport] = useState<PerformanceReport | null>(null);
  const [editingReport, setEditingReport] = useState<PerformanceReport | null>(null);
  const [submitTarget, setSubmitTarget] = useState<PerformanceReport | null>(null);
  const [submitSaving, setSubmitSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);
  const [historyReport, setHistoryReport] = useState<PerformanceReport | null>(null);
  const [historyData, setHistoryData] = useState<ReportHistoryPayload | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const scopedReports = scope?.reports || [];
  const reports = useMemo(
    () => (mode === 'create' || mode === 'all' ? scopedReports : reportsForMode(scopedReports, mode)),
    [scopedReports, mode]
  );

  const stats = useMemo(() => {
    const drafts = scopedReports.filter((r) => r.status === 'draft');
    const pending = scopedReports.filter((r) => ['submitted', 'resubmitted', 'under_review'].includes(r.status));
    const returned = scopedReports.filter((r) => r.status === 'returned');
    const approved = scopedReports.filter((r) => r.status === 'approved');
    const rejected = scopedReports.filter((r) => r.status === 'rejected');
    return { drafts, pending, returned, approved, rejected };
  }, [scopedReports]);

  const closeHistory = () => {
    setHistoryReport(null);
    setHistoryData(null);
    setHistoryError('');
  };

  const openHistory = async (report: PerformanceReport) => {
    setHistoryReport(report);
    setHistoryData(null);
    setHistoryError('');
    setHistoryLoading(true);
    try {
      const payload = await spmsService.getReportHistory(report.id);
      setHistoryData(payload);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to load report history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load performance reports." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so performance reports cannot be shown. Contact the system administrator." />
    );
  }

  const objectiveLabel = (id: string) => {
    const obj = store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} - ${obj.title}` : '-';
  };
  const kpiLabel = (id: string) => {
    const kpi = scope.kpis.find((k) => k.id === id);
    return kpi ? `${kpi.code} - ${kpi.title}` : '-';
  };
  const reportEvidence = (report: PerformanceReport) =>
    scope.evidence.filter((doc) => doc.reportId === report.id || (report.evidenceIds || []).includes(doc.id));
  const canEdit = (report: PerformanceReport) => EDITABLE_STATUSES.includes(report.status);
  const isReadOnly = (report: PerformanceReport) => !canEdit(report);

  const openSubmit = (report: PerformanceReport) => {
    if (!EDITABLE_STATUSES.includes(report.status)) {
      notify({
        type: 'warning',
        title: 'Report Read-Only',
        message: report.status === 'approved' ? 'Approved reports are finalised and cannot be resubmitted.' : READ_ONLY_MESSAGE,
      });
      return;
    }
    const linkedDocs = scope.evidence.filter(
      (doc) =>
        doc.orgUnitId === report.orgUnitId &&
        (doc.reportId === report.id || (report.evidenceIds || []).includes(doc.id)) &&
        doc.verificationStatus !== 'rejected'
    );
    const refs = (report.evidenceRefs || []).filter(Boolean);
    if (linkedDocs.length === 0 && refs.length === 0) {
      notify({
        type: 'warning',
        title: 'Supporting Evidence Required',
        message: 'Attach at least one supporting evidence document (or evidence reference) before submitting this report.',
      });
      return;
    }
    setSubmitError('');
    setSubmitTarget(report);
  };

  const confirmSubmit = async () => {
    if (!submitTarget || submitSaving) return;
    setSubmitSaving(true);
    setSubmitError('');
    try {
      const wasReturned = submitTarget.status === 'returned';
      await spmsService.submitReport(submitTarget.id);
      notify({
        type: 'success',
        title: wasReturned ? 'Report Resubmitted' : 'Report Submitted',
        message: `${submitTarget.code} was ${wasReturned ? 'resubmitted' : 'submitted'} for review by the College Dean / SPDO. The report is now read-only until reviewed.`,
      });
      setSubmitTarget(null);
      setDetailReport(null);
      refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to submit the report.';
      setSubmitError(message);
      notify({ type: 'error', title: 'Submission Failed', message });
    } finally {
      setSubmitSaving(false);
    }
  };

  const exportReport = async (report: PerformanceReport, format: 'pdf' | 'xlsx') => {
    if (downloading) return;
    setDownloading(`${report.id}-${format}`);
    try {
      await spmsService.downloadReportFile(report.id, format, `${report.code}-v${report.version || 1}`);
      notify({
        type: 'success',
        title: 'Export Generated',
        message: `${report.code} exported as ${format.toUpperCase()}. Export activity has been recorded in the audit trail.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Export Failed',
        message: err instanceof Error ? err.message : 'Unable to export the report.',
      });
    } finally {
      setDownloading(null);
    }
  };

  const filters: TableFilterConfig<PerformanceReport>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(scopedReports.map((r) => r.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (r, v) => r.status === v,
    },
    {
      key: 'period',
      label: 'Reporting Period',
      options: Array.from(new Set(scopedReports.map((r) => r.reportingPeriod))).map((p) => ({ value: p, label: p })),
      predicate: (r, v) => r.reportingPeriod === v,
    },
    {
      key: 'type',
      label: 'Report Type',
      options: REPORT_TYPES.map((t) => ({ value: t.value, label: t.label })),
      predicate: (r, v) => r.reportType === v,
    },
  ];

  const columns: TableColumn<PerformanceReport>[] = [
    {
      key: 'report',
      header: 'Report',
      accessor: (r) => `${r.code} ${r.title} ${r.reportingPeriod} ${r.reportType}`,
      render: (r) => (
        <div className="max-w-[280px]">
          <p className="font-bold text-[#12324D]">{r.code} - {r.title}</p>
          <p className="text-[11px] text-[#64748B]">{statusLabel(r.reportType)} / {r.reportingPeriod}</p>
          <p className="text-[10px] text-[#94A3B8]">{r.academicYear}</p>
        </div>
      ),
    },
    {
      key: 'alignment',
      header: 'Objective & KPI',
      accessor: (r) => `${objectiveLabel(r.objectiveId)} ${kpiLabel(r.kpiId)}`,
      render: (r) => (
        <div className="max-w-[220px] text-[11px]">
          <p className="font-semibold text-[#12324D]">{objectiveLabel(r.objectiveId)}</p>
          <p className="text-[#64748B]">{kpiLabel(r.kpiId)}</p>
        </div>
      ),
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (r) => Number(r.achievementPercent || 0),
      render: (r) => (
        <div className="min-w-[110px]">
          <ProgressBar value={Number(r.achievementPercent || 0)} label={`${Number(r.achievementPercent || 0).toFixed(1)}%`} />
          <p className="mt-0.5 text-[10px] text-[#64748B]">{r.actualAchievement} / {r.plannedTarget}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Version',
      accessor: (r) => `${r.status} ${r.version || 1}`,
      render: (r) => (
        <div className="text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <StatusBadge status={r.status} />
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{r.version || 1}</span>
          </div>
          {r.reviewerComment && (
            <p className="mt-1 max-w-[190px] truncate italic text-[#DC4652]" title={r.reviewerComment}>"{r.reviewerComment}"</p>
          )}
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Submitted / Reviewed',
      accessor: (r) => `${r.submittedBy} ${r.submittedAt} ${r.reviewedBy || ''}`,
      render: (r) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{r.reportingOfficer || r.submittedBy}</p>
          <p className="text-[#64748B]">
            {r.status === 'draft' ? `Draft / ${formatDate(r.reportingDate || r.submittedAt)}` : `Submitted ${formatDate(r.submittedAt)}`}
          </p>
          {r.reviewedBy && (
            <p className="text-[#64748B]">Reviewed by {r.reviewedBy} / {formatDate(r.reviewedAt)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex max-w-[300px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() => setPreviewReport(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <FileText className="h-3 w-3" /> Preview
          </button>
          {canEdit(r) && (
            <button
              type="button"
              onClick={() => setEditingReport(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
            >
              {r.status === 'returned' ? <RotateCcw className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
              {r.status === 'returned' ? 'Correct Returned' : 'Edit Draft'}
            </button>
          )}
          {canEdit(r) && (
            <button
              type="button"
              onClick={() => openSubmit(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
            >
              <Send className="h-3 w-3" /> {r.status === 'returned' ? 'Resubmit' : 'Submit'}
            </button>
          )}
          <button
            type="button"
            onClick={() => openHistory(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <History className="h-3 w-3" /> History
          </button>
          <button
            type="button"
            disabled={downloading === `${r.id}-pdf`}
            onClick={() => exportReport(r, 'pdf')}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100 disabled:opacity-60"
          >
            <Download className="h-3 w-3" /> PDF
          </button>
          <button
            type="button"
            disabled={downloading === `${r.id}-xlsx`}
            onClick={() => exportReport(r, 'xlsx')}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3 w-3" /> Excel
          </button>
        </div>
      ),
    },
  ];

  const heading: Record<ReportMode, string> = {
    create: 'Performance Reporting - Create Report',
    drafts: 'Performance Reporting - Draft Reports',
    quarterly: 'Performance Reporting - Quarterly Reports',
    midterm: 'Performance Reporting - Midterm Reports',
    annual: 'Performance Reporting - Annual Reports',
    submitted: 'Performance Reporting - Submitted Reports',
    returned: 'Performance Reporting - Returned Reports',
    approved: 'Performance Reporting - Approved Reports',
    all: 'Performance Reporting - All Reports',
  };

  const listEmptyDescription: Record<ReportMode, string> = {
    create: 'No reports yet.',
    drafts: 'Drafts you save will appear here for editing and submission.',
    quarterly: 'Quarterly performance reports for your department will appear here.',
    midterm: 'Midterm performance reports for your department will appear here.',
    annual: 'Annual performance reports for your department will appear here.',
    submitted: 'Reports submitted for review by the College Dean / SPDO will appear here.',
    returned: 'Reports returned for correction will appear here with the reviewer comments.',
    approved: 'Approved and finalised reports will appear here.',
    all: 'No reports available for your department.',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            {scope.root.name} performance reporting workflow: Draft, Submitted, Under Review, Returned / Approved, Resubmitted.
            Submitted reports are read-only; you cannot approve your own report.
          </p>
        </div>
        {mode !== 'create' && (
          <button
            type="button"
            onClick={() => navigate('/department/reports/create')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white shadow-card hover:bg-[#07518C]"
          >
            <Plus className="h-3.5 w-3.5" /> Create Report
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Total Reports" value={scopedReports.length} tone="blue" />
        <MetricTile label="Drafts" value={stats.drafts.length} tone="purple" />
        <MetricTile label="Submitted / Under Review" value={stats.pending.length} tone="amber" />
        <MetricTile label="Returned for Correction" value={stats.returned.length} tone={stats.returned.length ? 'rose' : 'emerald'} />
        <MetricTile label="Approved" value={stats.approved.length} tone="emerald" />
      </div>

      {stats.returned.length > 0 && (
        <InfoNote tone="warning">
          {stats.returned.length} report(s) were returned by the reviewer. Open "Returned Reports" to review the
          comments, correct the report and resubmit it. Versions and reviewer corrections are preserved.
        </InfoNote>
      )}

      {mode === 'create' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="mb-4 text-sm font-bold text-[#12324D]">New Department Performance Report</h3>
            <ReportEditor
              store={store}
              scope={scope}
              existing={null}
              onSaved={(_saved, submitted) => {
                refetch();
                navigate(submitted ? '/department/reports/submitted' : '/department/reports/drafts');
              }}
            />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#12324D]">Recent Reports in Your Department</h3>
                <p className="text-[11px] text-[#64748B]">Continue a draft, correct a returned report, or inspect submitted and approved records.</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/department/reports/drafts')}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
              >
                Open Draft Reports
              </button>
            </div>
            {scopedReports.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
                No reports have been created for {scope.root.name} yet. Use the form above to create the first report.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {scopedReports.slice(0, 4).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-[11px]">
                    <div>
                      <p className="font-bold text-[#12324D]">{r.code} - {r.title}</p>
                      <p className="text-[#64748B]">{statusLabel(r.reportType)} / {r.reportingPeriod} / v{r.version || 1}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={r.status} />
                      <button
                        type="button"
                        onClick={() => setDetailReport(r)}
                        className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-[#12324D] hover:bg-slate-200"
                      >
                        View
                      </button>
                      {canEdit(r) && (
                        <button
                          type="button"
                          onClick={() => setEditingReport(r)}
                          className="rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-semibold text-[#1166A5] hover:bg-sky-100"
                        >
                          {r.status === 'returned' ? 'Correct' : 'Edit'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <DataTable
          data={reports}
          columns={columns}
          rowKey={(r) => r.id}
          filters={filters}
          searchPlaceholder="Search reports by code, title, period, objective, KPI or reviewer..."
          exportFilename={`department-reports-${mode}`}
          emptyTitle="No reports in this view"
          emptyDescription={listEmptyDescription[mode]}
          pageSize={8}
          onRowClick={(r) => setDetailReport(r)}
        />
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailReport)}
        onClose={() => setDetailReport(null)}
        title={detailReport ? `${detailReport.code} - ${detailReport.title}` : ''}
        subtitle={detailReport ? `${statusLabel(detailReport.reportType)} / ${detailReport.reportingPeriod} / ${detailReport.orgUnitName}` : undefined}
        size="lg"
      >
        {detailReport && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={detailReport.status} />
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{detailReport.version || 1}</span>
                {detailReport.finalized && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A36A]">Finalised & Locked</span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#1166A5]">{Number(detailReport.achievementPercent || 0).toFixed(2)}% achievement</span>
            </div>

            {isReadOnly(detailReport) && (
              <InfoNote tone={detailReport.status === 'returned' ? 'warning' : 'info'}>
                {detailReport.status === 'approved'
                  ? 'This report has been approved and finalised. Approved records are never overwritten; the content, versions and reviewer decisions remain traceable in history.'
                  : detailReport.status === 'returned'
                    ? 'This report was returned for correction. Use "Correct Returned" to edit it and resubmit.'
                    : READ_ONLY_MESSAGE}
              </InfoNote>
            )}

            <ProgressBar value={Number(detailReport.achievementPercent || 0)} />

            {detailReport.reviewerComment && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs">
                <p className="font-bold text-[#DC4652]">Reviewer Comments</p>
                <p className="mt-1 italic text-[#12324D]">"{detailReport.reviewerComment}"</p>
                <p className="mt-1 text-[10px] text-[#64748B]">
                  {detailReport.reviewedBy || 'Reviewer'}
                  {detailReport.reviewedAt ? ` / ${formatDate(detailReport.reviewedAt)}` : ''}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Report Type: </span><strong>{statusLabel(detailReport.reportType)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Period: </span><strong>{detailReport.reportingPeriod}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Academic Year: </span><strong>{detailReport.academicYear}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Department: </span><strong>{detailReport.orgUnitName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Officer: </span><strong>{detailReport.reportingOfficer || detailReport.submittedBy}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reporting Date: </span><strong>{formatDate(detailReport.reportingDate || detailReport.submittedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Submission Date: </span><strong>{detailReport.status === 'draft' ? 'Not yet submitted' : formatDate(detailReport.submittedAt)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Strategic Objective: </span><strong>{objectiveLabel(detailReport.objectiveId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">KPI: </span><strong>{kpiLabel(detailReport.kpiId)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Planned Target: </span><strong>{detailReport.plannedTarget}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Actual Achievement: </span><strong>{detailReport.actualAchievement}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Achievement: </span><strong className="text-[#1166A5]">{Number(detailReport.achievementPercent || 0).toFixed(2)}%</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Baseline: </span><strong>{detailReport.baselineValue ?? '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Previous-Period Achievement: </span><strong>{detailReport.previousAchievement !== undefined ? `${detailReport.previousAchievement}%` : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Performance Status: </span><strong>{detailReport.performanceStatus ? statusLabel(detailReport.performanceStatus) : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Implementation Progress: </span><strong>{detailReport.implementationProgress !== undefined ? `${detailReport.implementationProgress}%` : '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Submitted By: </span><strong>{detailReport.submittedBy || '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Reviewed By: </span><strong>{detailReport.reviewedBy || 'Pending review'}</strong></p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Activities Completed</p><p className="mt-1 text-[#475569]">{detailReport.activitiesCompleted || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Challenges</p><p className="mt-1 text-[#475569]">{detailReport.challenges || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Reasons for Performance Gaps</p><p className="mt-1 text-[#475569]">{detailReport.gapReasons || '-'}</p></div>
              <div className="rounded-xl border border-slate-200 p-3"><p className="font-bold text-[#12324D]">Corrective Measures</p><p className="mt-1 text-[#475569]">{detailReport.correctiveMeasures || '-'}</p></div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
              <p className="font-bold text-[#12324D]">Narrative Summary</p>
              <p className="mt-1 text-[#475569]">{detailReport.narrativeSummary || '-'}</p>
              {detailReport.remarks && (
                <>
                  <p className="mt-2 font-bold text-[#12324D]">Remarks</p>
                  <p className="mt-1 whitespace-pre-line text-[#475569]">{detailReport.remarks}</p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Supporting Evidence ({reportEvidence(detailReport).length})</p>
              {reportEvidence(detailReport).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#64748B]">
                  No linked evidence documents.{(detailReport.evidenceRefs || []).length > 0 ? ` Evidence references: ${(detailReport.evidenceRefs || []).join('; ')}.` : ''}
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {reportEvidence(detailReport).map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{doc.title} ({doc.fileName}) - v{doc.version || 1}</span>
                      <StatusBadge status={doc.verificationStatus} />
                    </li>
                  ))}
                </ul>
              )}
              {(detailReport.evidenceRefs || []).length > 0 && reportEvidence(detailReport).length > 0 && (
                <p className="mt-2 text-[10px] text-[#64748B]">Evidence references: {(detailReport.evidenceRefs || []).join('; ')}</p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { const r = detailReport; setDetailReport(null); setPreviewReport(r); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <FileText className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                type="button"
                onClick={() => openHistory(detailReport)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <History className="h-3.5 w-3.5" /> Version & Review History
              </button>
              <button
                type="button"
                disabled={downloading === `${detailReport.id}-pdf`}
                onClick={() => exportReport(detailReport, 'pdf')}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                disabled={downloading === `${detailReport.id}-xlsx`}
                onClick={() => exportReport(detailReport, 'xlsx')}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-[#16A36A] disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
              </button>
              {canEdit(detailReport) && (
                <button
                  type="button"
                  onClick={() => { const r = detailReport; setDetailReport(null); setEditingReport(r); }}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-[11px] font-semibold text-white hover:bg-sky-700"
                >
                  {detailReport.status === 'returned' ? <RotateCcw className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                  {detailReport.status === 'returned' ? 'Correct Returned' : 'Edit Draft'}
                </button>
              )}
              {canEdit(detailReport) && (
                <button
                  type="button"
                  onClick={() => openSubmit(detailReport)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
                >
                  <Send className="h-3.5 w-3.5" /> {detailReport.status === 'returned' ? 'Resubmit Report' : 'Submit Report'}
                </button>
              )}
              {detailReport.status === 'approved' && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-[#16A36A]">
                  <ShieldCheck className="h-3.5 w-3.5" /> View Approved Record (Read-only)
                </span>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        title={previewReport ? `Report Preview - ${previewReport.code}` : ''}
        subtitle={previewReport ? `${previewReport.orgUnitName} / ${previewReport.reportingPeriod}` : undefined}
        size="xl"
      >
        {previewReport && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1166A5]">Haramaya University / HU-SPMS</p>
                  <h3 className="text-base font-bold text-[#12324D]">{previewReport.title}</h3>
                  <p className="text-[11px] text-[#64748B]">
                    {previewReport.code} / {statusLabel(previewReport.reportType)} Report / {previewReport.reportingPeriod} / {previewReport.academicYear}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={previewReport.status} />
                  <p className="mt-1 text-[10px] text-[#64748B]">Version {previewReport.version || 1}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Department</p>
                  <p className="mt-0.5 font-semibold text-[#12324D]">{previewReport.orgUnitName}</p>
                  <p className="text-[#64748B]">Officer: {previewReport.reportingOfficer || previewReport.submittedBy}</p>
                  <p className="text-[#64748B]">Reporting date: {formatDate(previewReport.reportingDate || previewReport.submittedAt)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Objective & KPI</p>
                  <p className="mt-0.5 font-semibold text-[#12324D]">{objectiveLabel(previewReport.objectiveId)}</p>
                  <p className="text-[#64748B]">{kpiLabel(previewReport.kpiId)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Performance</p>
                  <p className="mt-0.5 font-semibold text-[#12324D]">{previewReport.actualAchievement} / {previewReport.plannedTarget} ({Number(previewReport.achievementPercent || 0).toFixed(2)}%)</p>
                  <p className="text-[#64748B]">
                    Status: {previewReport.performanceStatus ? statusLabel(previewReport.performanceStatus) : '-'} / Implementation: {previewReport.implementationProgress !== undefined ? `${previewReport.implementationProgress}%` : '-'}
                  </p>
                  <p className="text-[#64748B]">
                    Baseline: {previewReport.baselineValue ?? '-'} / Previous: {previewReport.previousAchievement !== undefined ? `${previewReport.previousAchievement}%` : '-'}
                  </p>
                </div>
              </div>
              <div className="mt-4 space-y-3 text-[11px]">
                <div><p className="font-bold text-[#12324D]">Activities Completed</p><p className="mt-0.5 text-[#475569]">{previewReport.activitiesCompleted || '-'}</p></div>
                <div><p className="font-bold text-[#12324D]">Challenges</p><p className="mt-0.5 text-[#475569]">{previewReport.challenges || '-'}</p></div>
                <div><p className="font-bold text-[#12324D]">Reasons for Performance Gaps</p><p className="mt-0.5 text-[#475569]">{previewReport.gapReasons || '-'}</p></div>
                <div><p className="font-bold text-[#12324D]">Corrective Measures</p><p className="mt-0.5 text-[#475569]">{previewReport.correctiveMeasures || '-'}</p></div>
                <div><p className="font-bold text-[#12324D]">Narrative Summary</p><p className="mt-0.5 text-[#475569]">{previewReport.narrativeSummary || '-'}</p></div>
                {previewReport.remarks && <div><p className="font-bold text-[#12324D]">Remarks</p><p className="mt-0.5 whitespace-pre-line text-[#475569]">{previewReport.remarks}</p></div>}
                {previewReport.reviewerComment && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3"><p className="font-bold text-[#DC4652]">Reviewer Comments</p><p className="mt-0.5 italic text-[#12324D]">"{previewReport.reviewerComment}"</p></div>
                )}
                <div>
                  <p className="font-bold text-[#12324D]">Supporting Evidence ({reportEvidence(previewReport).length})</p>
                  {reportEvidence(previewReport).length === 0 ? (
                    <p className="mt-0.5 text-[#64748B]">{(previewReport.evidenceRefs || []).join('; ') || 'No evidence linked.'}</p>
                  ) : (
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[#475569]">
                      {reportEvidence(previewReport).map((doc) => (
                        <li key={doc.id}>{doc.title} ({doc.fileName}, v{doc.version || 1}) - {statusLabel(doc.verificationStatus)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPreviewReport(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Close</button>
              <button
                type="button"
                disabled={downloading === `${previewReport.id}-pdf`}
                onClick={() => exportReport(previewReport, 'pdf')}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                disabled={downloading === `${previewReport.id}-xlsx`}
                onClick={() => exportReport(previewReport, 'xlsx')}
                className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit / Correct Modal */}
      <Modal
        open={Boolean(editingReport)}
        onClose={() => { if (!editingReport) return; setEditingReport(null); }}
        title={editingReport?.status === 'returned' ? 'Correct Returned Report' : 'Edit Draft Report'}
        subtitle={editingReport ? `${editingReport.code} / ${editingReport.reportingPeriod} / v${editingReport.version || 1}` : undefined}
        size="xl"
      >
        {editingReport && (
          <ReportEditor
            key={`${editingReport.id}-${editingReport.version}`}
            store={store}
            scope={scope}
            existing={editingReport}
            onCancel={() => setEditingReport(null)}
            onSaved={(saved, submitted) => {
              setEditingReport(null);
              refetch();
              if (submitted && saved) setDetailReport(saved);
            }}
          />
        )}
      </Modal>

      {/* Submit Confirmation Modal */}
      <Modal
        open={Boolean(submitTarget)}
        onClose={() => { if (!submitSaving) setSubmitTarget(null); }}
        title={submitTarget?.status === 'returned' ? 'Confirm Report Resubmission' : 'Confirm Report Submission'}
        subtitle={submitTarget ? `${submitTarget.code} / ${submitTarget.reportingPeriod} / v${submitTarget.version || 1}` : undefined}
        size="md"
      >
        {submitTarget && (
          <div className="space-y-4">
            <InfoNote tone="warning">
              {submitTarget.status === 'returned'
                ? 'Resubmitting sends the corrected report back to the College Dean / SPDO for review. A new version is recorded while all prior versions and reviewer comments are preserved.'
                : 'Submitting locks the report as read-only and sends it to the College Dean / Directorate Head, then SPDO and President / VP. You cannot edit or approve your own report while it is under review.'}
            </InfoNote>
            <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-[#12324D]">
              <p className="font-bold">{submitTarget.title}</p>
              <p className="mt-1 text-[#64748B]">Achievement: {Number(submitTarget.achievementPercent || 0).toFixed(2)}% ({submitTarget.actualAchievement} / {submitTarget.plannedTarget})</p>
              <p className="text-[#64748B]">Linked evidence: {reportEvidence(submitTarget).length} document(s), {(submitTarget.evidenceRefs || []).length} reference(s)</p>
              <p className="text-[#64748B]">Next reviewer: College Dean / Directorate Head, then SPDO</p>
            </div>
            {submitError && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{submitError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={submitSaving} onClick={() => setSubmitTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
              <button
                type="button"
                disabled={submitSaving}
                onClick={confirmSubmit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {submitSaving ? 'Submitting...' : submitTarget.status === 'returned' ? 'Confirm Resubmission' : 'Confirm Submission'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Version & Review History Modal */}
      <Modal
        open={Boolean(historyReport)}
        onClose={closeHistory}
        title={historyReport ? `Version & Review History - ${historyReport.code}` : ''}
        subtitle={historyReport ? `${historyReport.title} / current v${historyReport.version || 1}` : undefined}
        size="lg"
      >
        {historyReport && (
          <div className="space-y-4">
            {historyLoading ? (
              <p className="text-xs text-[#64748B]">Loading report version and review history...</p>
            ) : historyError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{historyError}</p>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                    <Layers className="h-3.5 w-3.5 text-[#1166A5]" /> Version History ({historyData?.versions.length || 0})
                  </p>
                  {!historyData || historyData.versions.length === 0 ? (
                    <p className="mt-1 text-[11px] text-[#64748B]">No version snapshots recorded yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-[11px]">
                      {historyData.versions.map((v) => (
                        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5">
                          <div>
                            <p className="font-bold text-[#12324D]">Version {v.versionNumber} - {statusLabel(v.status || 'draft')}</p>
                            <p className="text-[#64748B]">{v.changedBy || 'System'} / {formatDate(v.changedAt)}</p>
                          </div>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">v{v.versionNumber}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1166A5]" /> Reviewer Decisions & Comments ({historyData?.reviews.length || 0})
                  </p>
                  {!historyData || historyData.reviews.length === 0 ? (
                    <p className="mt-1 text-[11px] text-[#64748B]">No reviewer decisions recorded for this report yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-[11px]">
                      {historyData.reviews.map((review) => (
                        <li key={review.id} className="rounded-lg bg-slate-50 p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#12324D]">{statusLabel(review.decision)}</span>
                            <span className="text-[10px] text-[#64748B]">{formatDate(review.reviewedAt)}</span>
                          </div>
                          {review.comment && <p className="mt-1 italic text-[#475569]">"{review.comment}"</p>}
                          <p className="mt-1 text-[10px] font-semibold text-[#1166A5]">{review.reviewerName || 'Reviewer'}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {historyReport.reviewerComment && (
                  <InfoNote tone="warning">
                    Latest reviewer comment: "{historyReport.reviewerComment}"
                  </InfoNote>
                )}
              </>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={closeHistory} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
