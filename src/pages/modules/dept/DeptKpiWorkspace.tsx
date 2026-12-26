import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Eye,
  FolderCheck,
  Gauge,
  History,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ChartCard, ComparisonBarChart, TrendLineChart } from '@/components/charts/PerformanceCharts';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { KPIDefinition, KPIMeasurement } from '@/types/domain';
import {
  average,
  findActiveReportingCycle,
  formatDate,
  InfoNote,
  MetricTile,
  normalizePeriod,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeptScope,
} from './DeptShared';

type KpiMode = 'assigned' | 'targets' | 'actuals' | 'achievement' | 'history';

const directionLabel = (kpi: KPIDefinition): string =>
  (kpi.direction || 'higher_is_better') === 'lower_is_better' ? 'Lower is better' : 'Higher is better';

/** Variance is favourable when actual meets/beats target according to indicator direction. */
const varianceFor = (kpi: KPIDefinition, actual: number, target: number): { value: number; favourable: boolean } => {
  const lowerBetter = (kpi.direction || 'higher_is_better') === 'lower_is_better';
  if (lowerBetter) {
    return { value: Number((target - actual).toFixed(2)), favourable: actual <= target };
  }
  return { value: Number((actual - target).toFixed(2)), favourable: actual >= target };
};

const quarterlyTargetFor = (kpi: KPIDefinition, periodLabel: string): number => {
  const label = String(periodLabel || '').toLowerCase();
  if (/quarter\s*1|\bq1\b/.test(label)) return kpi.q1Target || kpi.annualTarget;
  if (/quarter\s*2|\bq2\b/.test(label)) return kpi.q2Target || kpi.annualTarget;
  if (/quarter\s*3|\bq3\b/.test(label)) return kpi.q3Target || kpi.annualTarget;
  if (/quarter\s*4|\bq4\b/.test(label)) return kpi.q4Target || kpi.annualTarget;
  return kpi.annualTarget;
};

export const DeptKpiWorkspace: React.FC<{ mode?: KpiMode }> = ({ mode = 'assigned' }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

  const [detailKpi, setDetailKpi] = useState<KPIDefinition | null>(null);
  const [historyKpiId, setHistoryKpiId] = useState('');
  const [filterKpiId, setFilterKpiId] = useState('');

  // Record / correct measurement modal state
  const [recordOpen, setRecordOpen] = useState(false);
  const [recordKpiId, setRecordKpiId] = useState('');
  const [recordPeriod, setRecordPeriod] = useState('');
  const [recordValue, setRecordValue] = useState('');
  const [recordTarget, setRecordTarget] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [recordEvidenceId, setRecordEvidenceId] = useState('');
  const [correctionOfId, setCorrectionOfId] = useState('');
  const [recordError, setRecordError] = useState('');
  const [recordSaving, setRecordSaving] = useState(false);

  const kpis = scope?.kpis || [];
  const measurements = scope?.measurements || [];
  const cycles = useMemo(
    () => (store ? store.reportingCycles.filter((cycle) => cycle.periodType !== 'strategic') : []),
    [store]
  );

  const stats = useMemo(() => {
    const avg = average(kpis.map((k) => Number(k.achievementPercent || 0)));
    const exceeding = kpis.filter((k) => k.status === 'exceeding').length;
    const onTrack = kpis.filter((k) => k.status === 'on_track').length;
    const critical = kpis.filter((k) => k.achievementPercent < 60);
    const warning = kpis.filter((k) => k.achievementPercent >= 60 && k.achievementPercent < 80);
    const pending = measurements.filter((m) => (m.verificationStatus || 'pending') === 'pending');
    const returned = measurements.filter(
      (m) => m.verificationStatus === 'returned' && !measurements.some((x) => x.supersedesId === m.id)
    );
    const validated = measurements.filter((m) => m.verificationStatus === 'validated');
    return { avg, exceeding, onTrack, critical, warning, pending, returned, validated };
  }, [kpis, measurements]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load KPI management data." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so no KPIs can be shown. Contact the system administrator." />
    );
  }

  const kpiById = (id: string) => kpis.find((k) => k.id === id);
  const measurementsFor = (kpiId: string) =>
    measurements
      .filter((m) => m.kpiId === kpiId)
      .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
  const isSuperseded = (m: KPIMeasurement) => measurements.some((x) => x.supersedesId === m.id);
  const objectiveText = (id: string) => {
    const obj = store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} - ${obj.title}` : '-';
  };
  const evidenceFor = (kpiId: string) => scope.evidence.filter((e) => e.kpiId === kpiId || measurementsFor(kpiId).some((m) => m.evidenceId === e.id));
  const evidenceLabel = (id?: string) => {
    if (!id) return '';
    const doc = scope.evidence.find((e) => e.id === id);
    return doc ? `${doc.title} (${doc.fileName})` : id;
  };

  const selectableEvidence = scope.evidence.filter(
    (doc) => doc.verificationStatus !== 'rejected' && (!doc.reportId)
  );

  const selectedRecordKpi = kpiById(recordKpiId) || null;
  const samePeriodExisting = selectedRecordKpi
    ? measurements.filter(
        (m) => m.kpiId === selectedRecordKpi.id && normalizePeriod(m.periodLabel) === normalizePeriod(recordPeriod)
      )
    : [];
  const returnedCorrectionCandidate = samePeriodExisting.find(
    (m) => m.verificationStatus === 'returned' && !isSuperseded(m)
  );
  const correctionSource = correctionOfId ? measurements.find((m) => m.id === correctionOfId) || null : null;
  const activeCorrection = correctionSource || returnedCorrectionCandidate || null;
  const duplicateBlocked =
    samePeriodExisting.length > 0 && !activeCorrection && normalizePeriod(recordPeriod).length > 0;
  const correctionAlreadyDone =
    Boolean(returnedCorrectionCandidate) &&
    Boolean(activeCorrection) &&
    isSuperseded(activeCorrection as KPIMeasurement);

  const resetRecordForm = () => {
    setRecordKpiId('');
    setRecordPeriod('');
    setRecordValue('');
    setRecordTarget('');
    setRecordNotes('');
    setRecordEvidenceId('');
    setCorrectionOfId('');
    setRecordError('');
  };

  const openRecord = (kpi?: KPIDefinition, periodLabel?: string, correction?: KPIMeasurement) => {
    const chosenKpi = kpi || correction ? kpiById((correction?.kpiId || kpi?.id) as string) : null;
    const targetKpi = (chosenKpi || kpis[0]) as KPIDefinition | undefined;
    const cycle = findActiveReportingCycle(store);
    const period = correction?.periodLabel || periodLabel || cycle?.name || cycles[0]?.name || '';
    resetRecordForm();
    setRecordKpiId(targetKpi?.id || '');
    setRecordPeriod(period);
    if (targetKpi) setRecordTarget(String(quarterlyTargetFor(targetKpi, period)));
    if (correction) {
      setCorrectionOfId(correction.id);
      setRecordValue(String(correction.recordedValue));
      setRecordTarget(String(correction.targetValue));
      setRecordNotes(correction.notes || '');
      setRecordEvidenceId(correction.evidenceId || '');
    }
    setRecordOpen(true);
  };

  const submitMeasurement = async () => {
    if (recordSaving) return;
    const kpi = selectedRecordKpi;
    if (!kpi) {
      setRecordError('Select a KPI assigned to your department.');
      return;
    }
    if (activeCorrection) {
      // locked correction target must match selected kpi + period
      if (activeCorrection.kpiId !== kpi.id) {
        setRecordError('A correction must target the same KPI and reporting period as the returned measurement.');
        return;
      }
    }
    if (!recordPeriod) {
      setRecordError('Select the reporting period for this measurement.');
      return;
    }
    if (correctionOfId) {
      const source = measurements.find((m) => m.id === correctionOfId);
      if (!source) {
        setRecordError('The measurement being corrected no longer exists.');
        return;
      }
      if (normalizePeriod(source.periodLabel) !== normalizePeriod(recordPeriod) || source.kpiId !== kpi.id) {
        setRecordError('A correction must reference the same KPI and reporting period as the returned measurement.');
        return;
      }
      if (source.verificationStatus !== 'returned') {
        setRecordError('Only a measurement returned for correction can be revised.');
        return;
      }
      if (isSuperseded(source)) {
        setRecordError('A correction for this returned measurement has already been recorded.');
        return;
      }
    }
    if (duplicateBlocked) {
      setRecordError(
        `A measurement for ${kpi.code} in "${recordPeriod}" already exists. Only a returned measurement can be corrected for the same period.`
      );
      return;
    }
    const value = Number(recordValue);
    if (recordValue.trim() === '' || !Number.isFinite(value) || value < 0) {
      setRecordError('Recorded actual value must be a non-negative number.');
      return;
    }
    const target = Number(recordTarget);
    if (recordTarget.trim() === '' || !Number.isFinite(target) || target < 0) {
      setRecordError('Target value must be a non-negative number.');
      return;
    }
    if (target === 0 && kpi.unitType !== 'binary') {
      setRecordError('Target value must be greater than zero for this KPI type.');
      return;
    }
    if (recordEvidenceId) {
      const doc = scope.evidence.find((e) => e.id === recordEvidenceId);
      if (!doc || doc.orgUnitId !== scope.unitId) {
        setRecordError('Supporting evidence must belong to your department.');
        return;
      }
      if (doc.verificationStatus === 'rejected') {
        setRecordError('Rejected evidence cannot be attached to a KPI measurement.');
        return;
      }
    }
    setRecordSaving(true);
    setRecordError('');
    try {
      const effectiveCorrectionId = correctionOfId || activeCorrection?.id || undefined;
      await spmsService.recordKPIMeasurement(kpi.id, {
        periodLabel: recordPeriod,
        recordedValue: value,
        targetValue: target,
        notes: recordNotes.trim(),
        recordedBy: user?.fullName || 'Department Head',
        verificationStatus: 'pending',
        evidenceId: recordEvidenceId || undefined,
        correctionOfId: effectiveCorrectionId,
      });
      notify({
        type: 'success',
        title: effectiveCorrectionId ? 'Corrected Actual Recorded' : 'KPI Actual Recorded',
        message: `${kpi.code} for ${recordPeriod}: ${value} ${kpi.unitLabel} recorded and submitted for validation.${
          effectiveCorrectionId ? ' The revised measurement supersedes the returned actual.' : ''
        }`,
      });
      setRecordOpen(false);
      refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to record the KPI measurement.';
      setRecordError(message);
      notify({ type: 'error', title: 'Measurement Failed', message });
    } finally {
      setRecordSaving(false);
    }
  };

  // ---------------- Table filters / columns ----------------
  const kpiFilters: TableFilterConfig<KPIDefinition>[] = [
    {
      key: 'status',
      label: 'Status',
      options: Array.from(new Set(kpis.map((k) => k.status))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (k, v) => k.status === v,
    },
    {
      key: 'direction',
      label: 'Direction',
      options: [
        { value: 'higher_is_better', label: 'Higher is better' },
        { value: 'lower_is_better', label: 'Lower is better' },
      ],
      predicate: (k, v) => (k.direction || 'higher_is_better') === v,
    },
  ];

  const kpiColumns: TableColumn<KPIDefinition>[] = [
    {
      key: 'kpi',
      header: 'KPI',
      accessor: (k) => `${k.code} ${k.title} ${k.orgUnitName}`,
      render: (k) => (
        <div>
          <p className="font-bold text-[#12324D]">{k.code} - {k.title}</p>
          <p className="text-[11px] text-[#64748B]">{k.orgUnitName} / {k.unitLabel || k.unitType}</p>
        </div>
      ),
    },
    {
      key: 'objective',
      header: 'Linked Objective',
      accessor: (k) => objectiveText(k.objectiveId),
      render: (k) => <span className="text-[11px] text-[#12324D]">{objectiveText(k.objectiveId)}</span>,
    },
    {
      key: 'direction',
      header: 'Direction & Method',
      accessor: (k) => directionLabel(k),
      render: (k) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{directionLabel(k)}</p>
          <p className="text-[#64748B]">{k.measurementMethod || statusLabel(k.unitType)}</p>
        </div>
      ),
    },
    {
      key: 'targets',
      header: 'Annual Target',
      accessor: (k) => k.annualTarget,
      align: 'right',
      render: (k) => <span className="text-[11px] font-semibold text-[#12324D]">{k.annualTarget} {k.unitLabel}</span>,
    },
    {
      key: 'actual',
      header: 'Current Actual',
      accessor: (k) => k.currentActual,
      align: 'right',
      render: (k) => {
        const v = varianceFor(k, k.currentActual, k.annualTarget);
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{k.currentActual} {k.unitLabel}</p>
            <p className={v.favourable ? 'text-[#16A36A]' : 'text-[#DC4652]'}>
              Variance {v.value > 0 ? '+' : ''}{v.value}
            </p>
          </div>
        );
      },
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (k) => Number(k.achievementPercent || 0),
      render: (k) => <ProgressBar value={Number(k.achievementPercent || 0)} />,
    },
    { key: 'status', header: 'Status', accessor: (k) => k.status, render: (k) => <StatusBadge status={k.status} /> },
    {
      key: 'pending',
      header: 'Pending / Returned',
      accessor: (k) => measurementsFor(k.id).filter((m) => (m.verificationStatus || 'pending') === 'pending').length,
      align: 'right',
      render: (k) => {
        const pending = measurementsFor(k.id).filter((m) => (m.verificationStatus || 'pending') === 'pending').length;
        const returned = measurementsFor(k.id).filter(
          (m) => m.verificationStatus === 'returned' && !isSuperseded(m)
        ).length;
        return (
          <span className="text-[11px] font-semibold">
            <span className={pending ? 'text-amber-700' : 'text-[#64748B]'}>{pending} pending</span>
            {returned > 0 && <span className="ml-1 text-[#DC4652]">/ {returned} returned</span>}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (k) => k.id,
      render: (k) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailKpi(k)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() => openRecord(k)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
          >
            <Plus className="h-3 w-3" /> Record Actual
          </button>
        </div>
      ),
    },
  ];

  const targetColumns: TableColumn<KPIDefinition>[] = [
    kpiColumns[0],
    { ...kpiColumns[2], header: 'Method & Direction' },
    { key: 'baseline', header: 'Baseline', accessor: (k) => k.baselineValue, align: 'right', render: (k) => <span className="text-[11px] text-[#12324D]">{k.baselineValue} {k.unitLabel}</span> },
    { key: 'annual', header: 'Annual Target', accessor: (k) => k.annualTarget, align: 'right', render: (k) => <span className="text-[11px] font-semibold text-[#12324D]">{k.annualTarget} {k.unitLabel}</span> },
    { key: 'q1', header: 'Q1 Target', accessor: (k) => k.q1Target, align: 'right' },
    { key: 'q2', header: 'Q2 Target', accessor: (k) => k.q2Target, align: 'right' },
    { key: 'q3', header: 'Q3 Target', accessor: (k) => k.q3Target, align: 'right' },
    { key: 'q4', header: 'Q4 Target', accessor: (k) => k.q4Target, align: 'right' },
    {
      key: 'actual',
      header: 'Actual vs Annual',
      accessor: (k) => k.currentActual,
      render: (k) => {
        const v = varianceFor(k, k.currentActual, k.annualTarget);
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{k.currentActual} / {k.annualTarget} {k.unitLabel}</p>
            <p className={v.favourable ? 'font-semibold text-[#16A36A]' : 'font-semibold text-[#DC4652]'}>
              {v.value > 0 ? '+' : ''}{v.value} variance ({v.favourable ? 'favourable' : 'unfavourable'})
            </p>
          </div>
        );
      },
    },
    kpiColumns[5],
  ];

  const measurementColumns: TableColumn<KPIMeasurement>[] = [
    {
      key: 'kpi',
      header: 'KPI',
      accessor: (m) => {
        const k = kpiById(m.kpiId);
        return `${k?.code || ''} ${k?.title || ''} ${k?.orgUnitName || ''}`;
      },
      render: (m) => {
        const k = kpiById(m.kpiId);
        return (
          <div>
            <p className="font-bold text-[#12324D]">{k?.code || 'KPI'} - {k?.title || 'Unknown KPI'}</p>
            <p className="text-[11px] text-[#64748B]">{k?.orgUnitName || '-'} / {directionLabel(k || ({} as KPIDefinition))}</p>
          </div>
        );
      },
    },
    { key: 'period', header: 'Reporting Period', accessor: (m) => m.periodLabel },
    {
      key: 'values',
      header: 'Actual vs Target',
      accessor: (m) => `${m.recordedValue} ${m.targetValue}`,
      render: (m) => {
        const k = kpiById(m.kpiId);
        const v = k
          ? varianceFor(k, m.recordedValue, m.targetValue)
          : { value: m.recordedValue - m.targetValue, favourable: m.recordedValue >= m.targetValue };
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{m.recordedValue} / {m.targetValue} {k?.unitLabel || ''}</p>
            <p className={v.favourable ? 'text-[#16A36A]' : 'text-[#DC4652]'}>
              Variance {v.value > 0 ? '+' : ''}{v.value}
            </p>
          </div>
        );
      },
    },
    {
      key: 'achievement',
      header: 'Achievement',
      accessor: (m) => m.achievementPercent,
      render: (m) => <ProgressBar value={Number(m.achievementPercent || 0)} />,
    },
    {
      key: 'recorded',
      header: 'Recorded By',
      accessor: (m) => `${m.recordedBy} ${m.recordedAt}`,
      render: (m) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{m.recordedBy}</p>
          <p className="text-[#64748B]">{formatDate(m.recordedAt)}</p>
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Verification',
      accessor: (m) => m.verificationStatus || 'pending',
      render: (m) => (
        <div className="text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <StatusBadge status={m.verificationStatus || 'pending'} />
            {isSuperseded(m) && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">Superseded</span>}
            {m.supersedesId && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-[#1166A5]">Correction</span>}
          </div>
          {m.verifiedBy && <p className="mt-0.5 text-[10px] text-[#64748B]">{m.verifiedBy} / {formatDate(m.verifiedAt)}</p>}
          {m.reviewComment && (
            <p className="mt-0.5 max-w-[190px] truncate text-[10px] italic text-[#64748B]" title={m.reviewComment}>
              "{m.reviewComment}"
            </p>
          )}
          {m.supersedesId && <p className="mt-0.5 text-[10px] text-[#64748B]">Supersedes {m.supersedesId}</p>}
        </div>
      ),
    },
    {
      key: 'evidence',
      header: 'Notes & Evidence',
      accessor: (m) => `${m.notes || ''} ${m.evidenceId || ''}`,
      render: (m) => (
        <div className="max-w-[190px] text-[11px]">
          <p className="truncate text-[#12324D]" title={m.notes}>{m.notes || '-'}</p>
          {m.evidenceId && <p className="truncate text-[10px] text-[#1166A5]" title={evidenceLabel(m.evidenceId)}>Evidence: {evidenceLabel(m.evidenceId)}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (m) => m.id,
      render: (m) => {
        const kpi = kpiById(m.kpiId);
        const canCorrect = m.verificationStatus === 'returned' && !isSuperseded(m);
        if (!canCorrect) {
          return kpi ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setDetailKpi(kpi); }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
            >
              <Eye className="h-3 w-3" /> View
            </button>
          ) : (
            <span className="text-[11px] text-[#64748B]">-</span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => openRecord(kpi, m.periodLabel, m)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
            >
              <RotateCcw className="h-3 w-3" /> Correct Returned
            </button>
          </div>
        );
      },
    },
  ];

  const measurementFilters: TableFilterConfig<KPIMeasurement>[] = [
    {
      key: 'kpi',
      label: 'KPI',
      options: kpis.map((k) => ({ value: k.id, label: `${k.code} - ${k.title}` })),
      predicate: (m, v) => m.kpiId === v,
    },
    {
      key: 'period',
      label: 'Reporting Period',
      options: Array.from(new Set(measurements.map((m) => m.periodLabel)))
        .sort()
        .map((p) => ({ value: p, label: p })),
      predicate: (m, v) => m.periodLabel === v,
    },
    {
      key: 'verification',
      label: 'Verification Status',
      options: ['pending', 'validated', 'returned'].map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (m, v) => (m.verificationStatus || 'pending') === v,
    },
  ];

  const achievementChart = kpis.map((k) => ({
    name: k.code,
    achievement: Number(k.achievementPercent || 0),
    target: 100,
  }));

  const effectiveHistoryKpiId = historyKpiId || kpis[0]?.id || '';
  const historyKpi = kpiById(effectiveHistoryKpiId) || kpis[0] || null;
  const historyMeasurements = historyKpi
    ? measurements
        .filter((m) => m.kpiId === historyKpi.id)
        .slice()
        .sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)))
    : [];
  const historySeries = historyMeasurements.map((m) => ({
    period: m.periodLabel.replace('FY 2026/27 ', '').replace('FY 2025/26 ', ''),
    achievement: Number(m.achievementPercent || 0),
    target: 100,
  }));

  const effectiveFilterKpiId = filterKpiId || kpis[0]?.id || '';
  const achievementKpi = kpiById(effectiveFilterKpiId) || kpis[0] || null;

  const detailMeasurements = detailKpi ? measurementsFor(detailKpi.id) : [];
  const detailEvidence = detailKpi ? evidenceFor(detailKpi.id) : [];

  const returnedForKpi = (kpiId: string) =>
    measurementsFor(kpiId).filter((m) => m.verificationStatus === 'returned' && !isSuperseded(m));

  const heading =
    mode === 'assigned'
      ? 'KPI Management - Assigned KPIs'
      : mode === 'targets'
        ? 'KPI Management - KPI Targets'
        : mode === 'actuals'
          ? 'KPI Management - Actual Measurements'
          : mode === 'achievement'
            ? 'KPI Management - KPI Achievement'
            : 'KPI Management - KPI History';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading}</h2>
          <p className="text-xs text-[#64748B]">
            KPIs assigned to {scope.root.name}. Achievement is calculated with the direction-aware method used by the
            SPDO. Definitions, units, baselines and targets are centrally approved and read-only here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openRecord()}
          disabled={kpis.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white shadow-card hover:bg-[#07518C] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Record Actual Measurement
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Assigned KPIs" value={kpis.length} tone="blue" />
        <MetricTile label="Average Achievement" value={`${stats.avg}%`} tone="emerald" />
        <MetricTile label="Exceeding / On Track" value={`${stats.exceeding} / ${stats.onTrack}`} tone="purple" />
        <MetricTile label="Warning / Critical" value={`${stats.warning} / ${stats.critical.length}`} tone="amber" />
        <MetricTile
          label="Returned for Correction"
          value={stats.returned.length}
          hint={`${stats.pending.length} pending validation`}
          tone={stats.returned.length ? 'rose' : 'emerald'}
        />
      </div>

      {stats.returned.length > 0 && (
        <InfoNote tone="warning">
          {stats.returned.length} KPI measurement(s) were returned for correction with reviewer comments. Use
          "Correct Returned" on the returned measurement to record a revised actual; duplicates for the same KPI and
          reporting period are blocked unless they correct a returned measurement.
        </InfoNote>
      )}

      {kpis.length === 0 ? (
        <EmptyState
          title="No KPIs assigned"
          description="No KPIs are currently assigned to your department. Contact the SPDO for KPI assignment."
        />
      ) : mode === 'assigned' ? (
        <>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ChartCard title="KPI Achievement by Indicator" subtitle="Current achievement against the 100% target" unit="%">
                <ComparisonBarChart
                  data={achievementChart}
                  xKey="name"
                  bars={[
                    { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                    { key: 'target', name: 'Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
            </div>
            <div className="lg:col-span-4">
              <div className="h-full rounded-2xl border border-rose-200 bg-rose-50/50 p-5 shadow-card">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Underperforming KPIs
                </h3>
                {stats.critical.length === 0 && stats.warning.length === 0 ? (
                  <p className="mt-3 text-xs text-[#64748B]">All assigned KPIs are on track or exceeding target.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {[...stats.critical, ...stats.warning].map((k) => (
                      <li key={k.id} className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#12324D]">{k.code}</span>
                          <span className="font-bold text-[#DC4652]">{k.achievementPercent}%</span>
                        </div>
                        <p className="mt-0.5 text-[#64748B]">{k.title}</p>
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => openRecord(k)}
                            className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-[#DC4652] hover:bg-rose-100"
                          >
                            Record Actual
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
          <DataTable
            data={kpis}
            columns={kpiColumns}
            rowKey={(k) => k.id}
            filters={kpiFilters}
            searchPlaceholder="Search KPIs by code, title, unit or objective..."
            exportFilename="department-kpis"
            onRowClick={(k) => setDetailKpi(k)}
          />
        </>
      ) : mode === 'targets' ? (
        <div className="space-y-4">
          <InfoNote>
            KPI definitions, units, baselines, quarterly targets and annual targets are centrally approved by the SPDO.
            Departments cannot edit these values directly; use the KPI Actuals view to record measurements against them.
          </InfoNote>
          <DataTable
            data={kpis}
            columns={targetColumns}
            rowKey={(k) => `${k.id}-targets`}
            filters={kpiFilters}
            searchPlaceholder="Search KPI targets by code, title, objective or direction..."
            exportFilename="department-kpi-targets"
            onRowClick={(k) => setDetailKpi(k)}
          />
        </div>
      ) : mode === 'actuals' ? (
        <div className="space-y-4">
          <InfoNote>
            Record one actual measurement per KPI and reporting period. Measurements are submitted for validation by the
            College Dean / SPDO. If a measurement is returned with comments, record a corrected value using "Correct
            Returned" so the revision is version-linked to the original.
          </InfoNote>
          <DataTable
            data={measurements}
            columns={measurementColumns}
            rowKey={(m) => m.id}
            filters={measurementFilters}
            searchPlaceholder="Search actual measurements by KPI, period, recorder, status or notes..."
            exportFilename="department-kpi-actuals"
            emptyTitle="No actual measurements recorded"
            emptyDescription="Use 'Record Actual Measurement' to submit the first KPI actual for your department."
            pageSize={10}
          />
        </div>
      ) : mode === 'achievement' ? (
        <div className="space-y-5">
          {achievementKpi && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <label htmlFor="dept-kpi-achievement-select" className="text-xs font-semibold text-[#12324D]">
                Select KPI
              </label>
              <select
                id="dept-kpi-achievement-select"
                value={effectiveFilterKpiId}
                onChange={(e) => setFilterKpiId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D]"
              >
                {kpis.map((k) => (
                  <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
                ))}
              </select>
              <div className="flex flex-wrap gap-3 text-[11px] text-[#64748B]">
                <span>Baseline: <strong className="text-[#12324D]">{achievementKpi.baselineValue} {achievementKpi.unitLabel}</strong></span>
                <span>Annual target: <strong className="text-[#12324D]">{achievementKpi.annualTarget} {achievementKpi.unitLabel}</strong></span>
                <span>Current actual: <strong className="text-[#12324D]">{achievementKpi.currentActual} {achievementKpi.unitLabel}</strong></span>
                <span>Achievement: <strong className="text-[#1166A5]">{Number(achievementKpi.achievementPercent || 0).toFixed(1)}%</strong></span>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ChartCard title="KPI Achievement vs Target" subtitle="Recorded achievement for each assigned KPI" unit="%">
                <ComparisonBarChart
                  data={achievementChart}
                  xKey="name"
                  bars={[
                    { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                    { key: 'target', name: 'Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
            </div>
            <div className="lg:col-span-5">
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
                  <Gauge className="h-4 w-4 text-[#1166A5]" /> Achievement Detail
                </h3>
                {achievementKpi ? (
                  <div className="mt-3 space-y-3 text-[11px]">
                    <div>
                      <p className="mb-1 font-semibold text-[#64748B]">Achievement progress</p>
                      <ProgressBar value={Number(achievementKpi.achievementPercent || 0)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[10px] text-[#64748B]">Achievement</p>
                        <p className="text-base font-bold text-[#1166A5]">{Number(achievementKpi.achievementPercent || 0).toFixed(1)}%</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[10px] text-[#64748B]">Variance vs annual target</p>
                        {(() => {
                          const v = varianceFor(achievementKpi, achievementKpi.currentActual, achievementKpi.annualTarget);
                          return (
                            <p className={`inline-flex items-center gap-1 text-base font-bold ${v.favourable ? 'text-[#16A36A]' : 'text-[#DC4652]'}`}>
                              {v.favourable ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                              {v.value > 0 ? '+' : ''}{v.value}
                            </p>
                          );
                        })()}
                      </div>
                    </div>
                    <p className="text-[#64748B]">Direction: <strong className="text-[#12324D]">{directionLabel(achievementKpi)}</strong></p>
                    <p className="text-[#64748B]">Last measured: <strong className="text-[#12324D]">{formatDate(achievementKpi.lastMeasuredAt)}</strong></p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openRecord(achievementKpi)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 font-semibold text-white hover:bg-[#07518C]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Record Actual
                      </button>
                      <button
                        type="button"
                        onClick={() => { setHistoryKpiId(achievementKpi.id); navigate('/department/kpis/history'); }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-[#12324D] hover:bg-slate-50"
                      >
                        <History className="h-3.5 w-3.5" /> View History
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-[#64748B]">Select a KPI to view achievement detail.</p>
                )}
                {returnedForKpi(effectiveFilterKpiId).length > 0 && (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] text-[#DC4652]">
                    {returnedForKpi(effectiveFilterKpiId).length} returned measurement(s) require correction in KPI
                    Actuals.
                  </div>
                )}
              </div>
            </div>
          </div>
          <DataTable
            data={kpis}
            columns={kpiColumns}
            rowKey={(k) => `${k.id}-achievement`}
            filters={kpiFilters}
            searchPlaceholder="Search KPI achievement..."
            exportFilename="department-kpi-achievement"
            onRowClick={(k) => setDetailKpi(k)}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <label htmlFor="dept-kpi-history-select" className="text-xs font-semibold text-[#12324D]">Select KPI</label>
            <select
              id="dept-kpi-history-select"
              value={effectiveHistoryKpiId}
              onChange={(e) => setHistoryKpiId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D]"
            >
              {kpis.map((k) => (
                <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
              ))}
            </select>
            {historyKpi && (
              <div className="flex flex-wrap gap-3 text-[11px] text-[#64748B]">
                <span>Direction: <strong className="text-[#12324D]">{directionLabel(historyKpi)}</strong></span>
                <span>Annual target: <strong className="text-[#12324D]">{historyKpi.annualTarget} {historyKpi.unitLabel}</strong></span>
                <span>Current actual: <strong className="text-[#12324D]">{historyKpi.currentActual} {historyKpi.unitLabel}</strong></span>
                <span>Achievement: <strong className="text-[#1166A5]">{historyKpi.achievementPercent}%</strong></span>
              </div>
            )}
          </div>
          {historyKpi && (
            <>
              <ChartCard title={`${historyKpi.code} - Achievement Trend`} subtitle="Achievement across recorded measurement periods" unit="%">
                <TrendLineChart
                  data={historySeries}
                  xKey="period"
                  lines={[
                    { key: 'achievement', name: 'Achievement (%)', color: '#1166A5' },
                    { key: 'target', name: 'Target (%)', color: '#16A36A' },
                  ]}
                />
              </ChartCard>
              <DataTable
                data={measurementsFor(historyKpi.id)}
                columns={measurementColumns}
                rowKey={(m) => `${m.id}-history`}
                filters={measurementFilters.filter((f) => f.key !== 'kpi')}
                searchPlaceholder="Search measurement history by period, recorder, status or notes..."
                exportFilename={`department-kpi-history-${historyKpi.code}`}
                emptyTitle="No measurements recorded"
                emptyDescription="No actual values have been recorded for this KPI yet."
              />
              {historyKpi.description && (
                <InfoNote>
                  <strong>Definition:</strong> {historyKpi.description}
                  {historyKpi.measurementMethod ? ` - Method: ${historyKpi.measurementMethod}` : ''}
                </InfoNote>
              )}
            </>
          )}
        </div>
      )}

      {/* KPI Detail Modal */}
      <Modal
        open={Boolean(detailKpi)}
        onClose={() => setDetailKpi(null)}
        title={detailKpi ? `${detailKpi.code} - ${detailKpi.title}` : ''}
        subtitle={detailKpi ? `${detailKpi.orgUnitName} / ${directionLabel(detailKpi)}` : undefined}
        size="lg"
      >
        {detailKpi && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detailKpi.status} />
              <span className="text-xs font-semibold text-[#1166A5]">{detailKpi.achievementPercent}% achievement</span>
            </div>
            <ProgressBar value={Number(detailKpi.achievementPercent || 0)} />
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Definition: </span>{detailKpi.description || '-'}</p>
                <p className="mt-1"><span className="text-[#64748B]">Measurement unit: </span><strong>{detailKpi.unitLabel} ({detailKpi.unitType})</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Method: </span><strong>{detailKpi.measurementMethod || statusLabel(detailKpi.unitType)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Direction: </span><strong>{directionLabel(detailKpi)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Frequency: </span><strong>Per reporting period (quarterly / midterm / annual)</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Baseline: </span><strong>{detailKpi.baselineValue} {detailKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Annual target: </span><strong>{detailKpi.annualTarget} {detailKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Quarterly targets: </span><strong>Q1 {detailKpi.q1Target} / Q2 {detailKpi.q2Target} / Q3 {detailKpi.q3Target} / Q4 {detailKpi.q4Target}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Current actual: </span><strong>{detailKpi.currentActual} {detailKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Last measured: </span><strong>{formatDate(detailKpi.lastMeasuredAt)}</strong></p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Linked Objective</p>
              <p className="mt-1 text-[11px] text-[#64748B]">{objectiveText(detailKpi.objectiveId)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Measurement History ({detailMeasurements.length})</p>
              {detailMeasurements.length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No actual values recorded yet.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {detailMeasurements.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                      <div>
                        <p className="font-semibold text-[#12324D]">
                          {m.periodLabel} - {m.recordedValue} / {m.targetValue} {detailKpi.unitLabel} ({m.achievementPercent}%)
                        </p>
                        <p className="text-[#64748B]">
                          Recorded by {m.recordedBy} on {formatDate(m.recordedAt)} / {statusLabel(m.verificationStatus || 'pending')}
                        </p>
                        {m.reviewComment && <p className="italic text-[#64748B]">Reviewer: {m.reviewComment}</p>}
                        {m.notes && <p className="text-[#64748B]">Notes: {m.notes}</p>}
                        {m.evidenceId && <p className="text-[#1166A5]">Evidence: {evidenceLabel(m.evidenceId)}</p>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={m.verificationStatus || 'pending'} />
                        {m.verificationStatus === 'returned' && !isSuperseded(m) && (
                          <button
                            type="button"
                            onClick={() => { setDetailKpi(null); openRecord(detailKpi, m.periodLabel, m); }}
                            className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-[#DC4652] hover:bg-rose-100"
                          >
                            Correct Returned
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {detailEvidence.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-bold text-[#12324D]">Supporting Evidence ({detailEvidence.length})</p>
                <ul className="mt-2 space-y-1.5 text-[11px]">
                  {detailEvidence.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="text-[#12324D]">{doc.title} ({doc.fileName})</span>
                      <StatusBadge status={doc.verificationStatus} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDetailKpi(null); navigate('/department/evidence/documents'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <FolderCheck className="h-3.5 w-3.5" /> Evidence Documents
              </button>
              <button
                type="button"
                onClick={() => { setHistoryKpiId(detailKpi.id); setDetailKpi(null); navigate('/department/kpis/history'); }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold"
              >
                <History className="h-3.5 w-3.5" /> Full History & Trend
              </button>
              <button
                type="button"
                onClick={() => { const k = detailKpi; setDetailKpi(null); openRecord(k); }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                <Pencil className="h-3.5 w-3.5" /> Record Actual
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record / Correct Measurement Modal */}
      <Modal
        open={recordOpen}
        onClose={() => { if (!recordSaving) setRecordOpen(false); }}
        title={correctionOfId ? 'Record Corrected KPI Actual' : 'Record KPI Actual Measurement'}
        subtitle={selectedRecordKpi ? `${selectedRecordKpi.code} - ${selectedRecordKpi.title}` : scope.root.name}
        size="lg"
      >
        <div className="space-y-4">
          {correctionOfId && correctionSource && (
            <InfoNote tone="warning">
              You are correcting a measurement returned for revision: <strong>{correctionSource.periodLabel}</strong> -
              previously recorded {correctionSource.recordedValue} / {correctionSource.targetValue}{' '}
              {selectedRecordKpi?.unitLabel}. {correctionSource.reviewComment ? `Reviewer comment: "${correctionSource.reviewComment}". ` : ''}
              The new measurement will be linked as a revision that supersedes the returned actual, preserving history.
            </InfoNote>
          )}
          {!correctionOfId && (
            <InfoNote>
              Record the actual value for the correct reporting period. One measurement per KPI and reporting period is
              allowed; if a measurement is returned for correction, use "Correct Returned" from the measurements list.
              Supporting evidence is optional at recording time and can be attached from the verified document
              repository.
            </InfoNote>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="dept-kpi-record-kpi" className="mb-1 block text-xs font-semibold">KPI *</label>
              <select
                id="dept-kpi-record-kpi"
                value={recordKpiId}
                disabled={Boolean(correctionOfId)}
                onChange={(e) => {
                  const next = kpiById(e.target.value) || null;
                  setRecordKpiId(e.target.value);
                  if (next) setRecordTarget(String(quarterlyTargetFor(next, recordPeriod)));
                  setRecordError('');
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
              >
                <option value="">Select a KPI</option>
                {kpis.map((k) => (
                  <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dept-kpi-record-period" className="mb-1 block text-xs font-semibold">Reporting Period *</label>
              <select
                id="dept-kpi-record-period"
                value={recordPeriod}
                disabled={Boolean(correctionOfId)}
                onChange={(e) => {
                  const nextPeriod = e.target.value;
                  setRecordPeriod(nextPeriod);
                  if (selectedRecordKpi) setRecordTarget(String(quarterlyTargetFor(selectedRecordKpi, nextPeriod)));
                  setRecordError('');
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
              >
                <option value="">Select a reporting period</option>
                {cycles.map((cycle) => (
                  <option key={cycle.id} value={cycle.name}>{cycle.name} ({statusLabel(cycle.status)})</option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-[#64748B]">
                Periods come from configured reporting cycles maintained by the SPDO.
              </p>
            </div>
            <div>
              <label htmlFor="dept-kpi-record-value" className="mb-1 block text-xs font-semibold">
                Recorded Actual Value {selectedRecordKpi ? `(${selectedRecordKpi.unitLabel})` : ''} *
              </label>
              <input
                id="dept-kpi-record-value"
                type="number"
                min={0}
                step="0.01"
                value={recordValue}
                onChange={(e) => setRecordValue(e.target.value)}
                placeholder="e.g. 91.5"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dept-kpi-record-target" className="mb-1 block text-xs font-semibold">
                Target Value for Period {selectedRecordKpi ? `(${selectedRecordKpi.unitLabel})` : ''} *
              </label>
              <input
                id="dept-kpi-record-target"
                type="number"
                min={0}
                step="0.01"
                value={recordTarget}
                onChange={(e) => setRecordTarget(e.target.value)}
                placeholder="e.g. 85"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                {selectedRecordKpi
                  ? `Baseline ${selectedRecordKpi.baselineValue} / Annual target ${selectedRecordKpi.annualTarget} ${selectedRecordKpi.unitLabel}. The quarter target is pre-filled from the approved KPI target table.`
                  : 'Select a KPI to pre-fill the approved target.'}
              </p>
            </div>
          </div>

          {selectedRecordKpi && recordPeriod && duplicateBlocked && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] font-semibold text-[#DC4652]">
              Duplicate guard: a measurement for {selectedRecordKpi.code} in "{recordPeriod}" already exists
              ({samePeriodExisting.map((m) => `${statusLabel(m.verificationStatus || 'pending')}`).join(', ')}).
              Only a measurement returned for correction can be revised for the same period; use "Correct Returned" on
              that measurement.
            </div>
          )}
          {selectedRecordKpi && recordPeriod && !duplicateBlocked && returnedCorrectionCandidate && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
              A measurement for this KPI and period was returned for correction
              {returnedCorrectionCandidate.reviewComment ? `: "${returnedCorrectionCandidate.reviewComment}"` : '.'} Saving
              this measurement will record it as a revision superseding {returnedCorrectionCandidate.id}.
            </div>
          )}
          {selectedRecordKpi && recordPeriod && samePeriodExisting.length > 0 && !returnedCorrectionCandidate && !correctionOfId && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] font-semibold text-[#DC4652]">
              Duplicate guard: a measurement for {selectedRecordKpi.code} in "{recordPeriod}" already exists and has not
              been returned for correction. Revise it only through the correction workflow after the reviewer returns it.
            </div>
          )}
          {correctionAlreadyDone && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] font-semibold text-[#DC4652]">
              A correction for this returned measurement has already been recorded.
            </div>
          )}

          <div>
            <label htmlFor="dept-kpi-record-evidence" className="mb-1 block text-xs font-semibold">Supporting Evidence (optional)</label>
            <select
              id="dept-kpi-record-evidence"
              value={recordEvidenceId}
              onChange={(e) => setRecordEvidenceId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">No evidence attached</option>
              {selectableEvidence.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} - {doc.fileName} ({statusLabel(doc.verificationStatus)})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-[#64748B]">
              Only documents uploaded to {scope.root.name} that are not rejected or reserved for a report are listed.
            </p>
          </div>
          <div>
            <label htmlFor="dept-kpi-record-notes" className="mb-1 block text-xs font-semibold">Measurement Notes / Data Source</label>
            <textarea
              id="dept-kpi-record-notes"
              rows={3}
              value={recordNotes}
              onChange={(e) => setRecordNotes(e.target.value)}
              placeholder="Describe the data source, verification method and any variance explanations..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          {recordError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {recordError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={recordSaving}
              onClick={() => setRecordOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={recordSaving || duplicateBlocked || correctionAlreadyDone}
              onClick={submitMeasurement}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {recordSaving ? 'Recording...' : activeCorrection ? 'Submit Corrected Actual' : 'Submit Actual for Validation'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
