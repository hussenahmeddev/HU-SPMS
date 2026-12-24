import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, FolderCheck, Gauge, History, RotateCcw } from 'lucide-react';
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
  formatDate,
  InfoNote,
  MetricTile,
  ProgressBar,
  ScopeEmpty,
  statusLabel,
  useDeanScope,
} from './DeanShared';

type KpiMode = 'assigned' | 'targets' | 'actuals' | 'history';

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

export const DeanKpiWorkspace: React.FC<{ mode?: KpiMode }> = ({ mode = 'assigned' }) => {
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [detailKpi, setDetailKpi] = useState<KPIDefinition | null>(null);
  const [validateTarget, setValidateTarget] = useState<KPIMeasurement | null>(null);
  const [decision, setDecision] = useState<'validated' | 'returned'>('validated');
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [historyKpiId, setHistoryKpiId] = useState('');

  const kpis = scope?.kpis || [];
  const measurements = scope?.measurements || [];
  const pendingMeasurements = measurements.filter(
    (m) => (m.verificationStatus || 'pending') === 'pending'
  );

  const stats = useMemo(() => {
    const avg = average(kpis.map((k) => Number(k.achievementPercent || 0)));
    const exceeding = kpis.filter((k) => k.status === 'exceeding').length;
    const onTrack = kpis.filter((k) => k.status === 'on_track').length;
    const critical = kpis.filter((k) => k.achievementPercent < 60);
    const warning = kpis.filter((k) => k.achievementPercent >= 60 && k.achievementPercent < 80);
    return { avg, exceeding, onTrack, critical, warning };
  }, [kpis]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load KPI monitoring data." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const kpiById = (id: string) => kpis.find((k) => k.id === id);
  const measurementsFor = (kpiId: string) =>
    measurements
      .filter((m) => m.kpiId === kpiId)
      .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
  const evidenceFor = (kpiId: string) => scope.evidence.filter((e) => e.kpiId === kpiId);
  const objectiveText = (id: string) => {
    const obj = store.objectives.find((o) => o.id === id);
    return obj ? `${obj.code} · ${obj.title}` : '—';
  };

  const openValidate = (measurement: KPIMeasurement, next: 'validated' | 'returned' = 'validated') => {
    setValidateTarget(measurement);
    setDecision(next);
    setComment(measurement.reviewComment || '');
    setFormError('');
  };

  const submitValidation = async () => {
    if (!validateTarget || saving) return;
    if (decision === 'returned' && comment.trim().length < 5) {
      setFormError('A correction comment (at least 5 characters) is required when returning a KPI actual.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const kpi = kpiById(validateTarget.kpiId);
      await spmsService.validateKpiMeasurement(kpi?.id || validateTarget.kpiId, decision, comment.trim() || undefined, validateTarget.id);
      notify({
        type: decision === 'validated' ? 'success' : 'warning',
        title: decision === 'validated' ? 'KPI Actual Validated' : 'KPI Actual Returned for Correction',
        message: `${kpi?.code || 'KPI'} · ${validateTarget.periodLabel} ${decision === 'validated' ? 'validated as the authoritative actual.' : 'returned to the department for correction.'}`,
      });
      setValidateTarget(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to record KPI validation.';
      setFormError(message);
      notify({ type: 'error', title: 'Validation Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const unitOptions = Array.from(new Set(kpis.map((k) => k.orgUnitId))).map((id) => ({
    value: id,
    label: store.orgUnits.find((u) => u.id === id)?.name || id,
  }));
  const kpiFilters: TableFilterConfig<KPIDefinition>[] = [
    { key: 'unit', label: 'Organizational Unit', options: unitOptions, predicate: (k, v) => k.orgUnitId === v },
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
          <p className="font-bold text-[#12324D]">{k.code} · {k.title}</p>
          <p className="text-[11px] text-[#64748B]">{k.orgUnitName} · {k.unitLabel || k.unitType}</p>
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
      header: 'Pending Actuals',
      accessor: (k) => measurementsFor(k.id).filter((m) => (m.verificationStatus || 'pending') === 'pending').length,
      align: 'right',
      render: (k) => {
        const count = measurementsFor(k.id).filter((m) => (m.verificationStatus || 'pending') === 'pending').length;
        return <span className={`text-[11px] font-bold ${count ? 'text-amber-700' : 'text-[#64748B]'}`}>{count}</span>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (k) => k.id,
      render: (k) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => setDetailKpi(k)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200">
            <Eye className="h-3 w-3" /> View / Validate
          </button>
        </div>
      ),
    },
  ];

  const targetColumns: TableColumn<KPIDefinition>[] = [
    kpiColumns[0],
    { ...kpiColumns[2], header: 'Measurement & Direction' },
    { key: 'baseline', header: 'Baseline', accessor: (k) => k.baselineValue, align: 'right' },
    { key: 'annual', header: 'Annual Target', accessor: (k) => k.annualTarget, align: 'right' },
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
    kpiColumns[7],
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
            <p className="font-bold text-[#12324D]">{k?.code || 'KPI'} · {k?.title || 'Unknown KPI'}</p>
            <p className="text-[11px] text-[#64748B]">{k?.orgUnitName || '—'} · {directionLabel(k || ({} as KPIDefinition))}</p>
          </div>
        );
      },
    },
    { key: 'period', header: 'Period', accessor: (m) => m.periodLabel },
    {
      key: 'values',
      header: 'Actual vs Target',
      accessor: (m) => `${m.recordedValue} ${m.targetValue}`,
      render: (m) => {
        const k = kpiById(m.kpiId);
        const v = k ? varianceFor(k, m.recordedValue, m.targetValue) : { value: m.recordedValue - m.targetValue, favourable: m.recordedValue >= m.targetValue };
        return (
          <div className="text-[11px]">
            <p className="font-semibold text-[#12324D]">{m.recordedValue} / {m.targetValue} {k?.unitLabel || ''}</p>
            <p className={v.favourable ? 'text-[#16A36A]' : 'text-[#DC4652]'}>Variance {v.value > 0 ? '+' : ''}{v.value}</p>
          </div>
        );
      },
    },
    { key: 'achievement', header: 'Achievement', accessor: (m) => m.achievementPercent, render: (m) => <ProgressBar value={Number(m.achievementPercent || 0)} /> },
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
      header: 'Validation Status',
      accessor: (m) => m.verificationStatus || 'pending',
      render: (m) => (
        <div className="text-[11px]">
          <StatusBadge status={m.verificationStatus || 'pending'} />
          {m.verifiedBy && <p className="mt-0.5 text-[10px] text-[#64748B]">{m.verifiedBy} · {formatDate(m.verifiedAt)}</p>}
          {m.reviewComment && <p className="mt-0.5 max-w-[170px] truncate text-[10px] text-[#64748B]" title={m.reviewComment}>{m.reviewComment}</p>}
        </div>
      ),
    },
    { key: 'evidence', header: 'Evidence', accessor: (m) => m.evidenceId || '', render: (m) => <span className="text-[11px] text-[#64748B]">{m.evidenceId ? 'Attached' : m.notes || '—'}</span> },
    {
      key: 'actions',
      header: 'Validation Actions',
      sortable: false,
      accessor: (m) => m.id,
      render: (m) =>
        (m.verificationStatus || 'pending') === 'pending' ? (
          <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => openValidate(m, 'validated')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100">
              <CheckCircle2 className="h-3 w-3" /> Validate
            </button>
            <button type="button" onClick={() => openValidate(m, 'returned')} className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100">
              <RotateCcw className="h-3 w-3" /> Return
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-[#64748B]">{m.verificationStatus === 'validated' ? 'Validated' : 'Returned to department'}</span>
        ),
    },
  ];

  const measurementFilters: TableFilterConfig<KPIMeasurement>[] = [
    {
      key: 'kpi',
      label: 'KPI',
      options: kpis.map((k) => ({ value: k.id, label: `${k.code} · ${k.title}` })),
      predicate: (m, v) => m.kpiId === v,
    },
    {
      key: 'unit',
      label: 'Organizational Unit',
      options: unitOptions,
      predicate: (m, v) => kpiById(m.kpiId)?.orgUnitId === v,
    },
    {
      key: 'verification',
      label: 'Validation Status',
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
  const historyMeasurements = historyKpi ? [...measurementsFor(historyKpi.id)].reverse() : [];
  const historySeries = historyMeasurements.map((m) => ({
    period: m.periodLabel,
    achievement: Number(m.achievementPercent || 0),
    target: 100,
  }));

  const detailMeasurements = detailKpi ? measurementsFor(detailKpi.id) : [];
  const detailEvidence = detailKpi ? evidenceFor(detailKpi.id) : [];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          {mode === 'assigned' && 'KPI Monitoring — Assigned KPIs'}
          {mode === 'targets' && 'KPI Monitoring — KPI Targets & Variance'}
          {mode === 'actuals' && 'KPI Monitoring — KPI Actuals & Validation'}
          {mode === 'history' && 'KPI Monitoring — KPI History & Trends'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Assigned KPIs for {scope.root?.name || 'your unit'} and departments. Achievement calculations are
          direction-aware and consistent with SPDO definitions.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Assigned KPIs" value={kpis.length} tone="blue" />
        <MetricTile label="Average Achievement" value={`${stats.avg}%`} tone="emerald" />
        <MetricTile label="Exceeding / On Track" value={`${stats.exceeding} / ${stats.onTrack}`} tone="purple" />
        <MetricTile label="Warning / Critical" value={`${stats.warning} / ${stats.critical.length}`} tone="amber" />
        <MetricTile label="Actuals Pending Validation" value={pendingMeasurements.length} tone={pendingMeasurements.length ? 'rose' : 'emerald'} />
      </div>

      {pendingMeasurements.length > 0 && (
        <InfoNote tone="warning">
          {pendingMeasurements.length} department KPI actual submission(s) await your validation or correction request.
          Open the KPI Actuals view to validate, return with comments, or inspect the supporting evidence.
        </InfoNote>
      )}

      {kpis.length === 0 ? (
        <EmptyState title="No KPIs assigned" description="No KPIs are defined for your college, directorate or subordinate departments." />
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
                  <AlertTriangle className="h-4 w-4 text-[#DC4652]" /> Critical KPI Deviations
                </h3>
                {stats.critical.length === 0 ? (
                  <p className="mt-3 text-xs text-[#64748B]">No KPI is currently below the 60% critical threshold.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {stats.critical.map((k) => (
                      <li key={k.id} className="rounded-xl border border-rose-200 bg-white p-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#12324D]">{k.code}</span>
                          <span className="font-bold text-[#DC4652]">{k.achievementPercent}%</span>
                        </div>
                        <p className="mt-0.5 text-[#64748B]">{k.title} · {k.orgUnitName}</p>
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
            exportFilename="dean-kpis"
            onRowClick={(k) => setDetailKpi(k)}
          />
        </>
      ) : mode === 'targets' ? (
        <DataTable
          data={kpis}
          columns={targetColumns}
          rowKey={(k) => `${k.id}-targets`}
          filters={kpiFilters}
          searchPlaceholder="Search KPI targets..."
          exportFilename="dean-kpi-targets"
          onRowClick={(k) => setDetailKpi(k)}
        />
      ) : mode === 'actuals' ? (
        <DataTable
          data={measurements}
          columns={measurementColumns}
          rowKey={(m) => m.id}
          filters={measurementFilters}
          searchPlaceholder="Search KPI actuals by KPI, period, unit or status..."
          exportFilename="dean-kpi-actuals"
          emptyTitle="No KPI actuals recorded"
          emptyDescription="Department KPI measurements will appear here for validation."
          pageSize={10}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <label htmlFor="dean-kpi-history-select" className="text-xs font-semibold text-[#12324D]">Select KPI</label>
            <select
              id="dean-kpi-history-select"
              value={effectiveHistoryKpiId}
              onChange={(e) => setHistoryKpiId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D]"
            >
              {kpis.map((k) => (
                <option key={k.id} value={k.id}>{k.code} · {k.title} ({k.orgUnitName})</option>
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
              <ChartCard title={`${historyKpi.code} — Achievement Trend`} subtitle="Achievement across recorded measurement periods" unit="%">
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
                searchPlaceholder="Search measurement history..."
                exportFilename={`dean-kpi-history-${historyKpi.code}`}
                emptyTitle="No measurements recorded"
                emptyDescription="No actual values have been recorded for this KPI yet."
              />
              {historyKpi.description && (
                <InfoNote>
                  <strong>Definition:</strong> {historyKpi.description}
                  {historyKpi.measurementMethod ? ` · Method: ${historyKpi.measurementMethod}` : ''}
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
        title={detailKpi ? `${detailKpi.code} · ${detailKpi.title}` : ''}
        subtitle={detailKpi ? `${detailKpi.orgUnitName} · ${directionLabel(detailKpi)}` : undefined}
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
                <p><span className="text-[#64748B]">Definition: </span>{detailKpi.description || '—'}</p>
                <p className="mt-1"><span className="text-[#64748B]">Measurement unit: </span><strong>{detailKpi.unitLabel} ({detailKpi.unitType})</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Method: </span><strong>{detailKpi.measurementMethod || statusLabel(detailKpi.unitType)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Direction: </span><strong>{directionLabel(detailKpi)}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
                <p><span className="text-[#64748B]">Baseline: </span><strong>{detailKpi.baselineValue} {detailKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Annual target: </span><strong>{detailKpi.annualTarget} {detailKpi.unitLabel}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Quarterly targets: </span><strong>Q1 {detailKpi.q1Target} · Q2 {detailKpi.q2Target} · Q3 {detailKpi.q3Target} · Q4 {detailKpi.q4Target}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Current actual: </span><strong>{detailKpi.currentActual} {detailKpi.unitLabel}</strong></p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Linked Objective</p>
              <p className="mt-1 text-[11px] text-[#64748B]">{objectiveText(detailKpi.objectiveId)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Actual Submissions ({detailMeasurements.length})</p>
              {detailMeasurements.length === 0 ? (
                <p className="mt-2 text-[11px] text-[#64748B]">No actual values recorded yet.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {detailMeasurements.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                      <div>
                        <p className="font-semibold text-[#12324D]">{m.periodLabel} · {m.recordedValue} / {m.targetValue} {detailKpi.unitLabel} ({m.achievementPercent}%)</p>
                        <p className="text-[#64748B]">Recorded by {m.recordedBy} on {formatDate(m.recordedAt)} · {statusLabel(m.verificationStatus || 'pending')}</p>
                        {m.reviewComment && <p className="text-[#64748B]">Review: {m.reviewComment}</p>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={m.verificationStatus || 'pending'} />
                        {(m.verificationStatus || 'pending') === 'pending' && (
                          <>
                            <button type="button" onClick={() => { setDetailKpi(null); openValidate(m, 'validated'); }} className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-[#16A36A]">Validate</button>
                            <button type="button" onClick={() => { setDetailKpi(null); openValidate(m, 'returned'); }} className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-[#DC4652]">Return</button>
                          </>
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
              <button type="button" onClick={() => { setDetailKpi(null); navigate('/dean/evidence'); }} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold">
                <FolderCheck className="h-3.5 w-3.5" /> Evidence Repository
              </button>
              <button type="button" onClick={() => { setHistoryKpiId(detailKpi.id); setDetailKpi(null); navigate('/dean/kpis/history'); }} className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white">
                <History className="h-3.5 w-3.5" /> Full History & Trend
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* KPI Validation Modal */}
      <Modal
        open={Boolean(validateTarget)}
        onClose={() => { if (!saving) setValidateTarget(null); }}
        title={decision === 'validated' ? 'Validate Department KPI Actual' : 'Return KPI Actual for Correction'}
        subtitle={validateTarget ? `${kpiById(validateTarget.kpiId)?.code || 'KPI'} · ${validateTarget.periodLabel} · ${validateTarget.recordedValue} / ${validateTarget.targetValue}` : undefined}
        size="md"
      >
        {validateTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setDecision('validated')} className={`rounded-xl border px-3 py-2 text-xs font-semibold ${decision === 'validated' ? 'border-[#16A36A] bg-emerald-50 text-[#16A36A]' : 'border-slate-200 text-[#64748B]'}`}>
                Validate Actual
              </button>
              <button type="button" onClick={() => setDecision('returned')} className={`rounded-xl border px-3 py-2 text-xs font-semibold ${decision === 'returned' ? 'border-[#DC4652] bg-rose-50 text-[#DC4652]' : 'border-slate-200 text-[#64748B]'}`}>
                Return for Correction
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">
              <p>Recorded value: <strong className="text-[#12324D]">{validateTarget.recordedValue}</strong></p>
              <p>Target: <strong className="text-[#12324D]">{validateTarget.targetValue}</strong></p>
              <p>Computed achievement: <strong className="text-[#12324D]">{validateTarget.achievementPercent}%</strong></p>
              <p>Recorded by: <strong className="text-[#12324D]">{validateTarget.recordedBy}</strong></p>
            </div>
            <InfoNote tone={decision === 'returned' ? 'warning' : 'info'}>
              {decision === 'validated'
                ? 'Validated measurements become the authoritative current actual for this KPI and feed dashboards, analytics and reports.'
                : 'Returning the actual notifies the department focal person to submit a corrected value with supporting evidence.'}
            </InfoNote>
            <div>
              <label htmlFor="dean-kpi-review-comment" className="mb-1 block text-xs font-semibold">
                {decision === 'returned' ? 'Correction Comment *' : 'Validation Comment'}
              </label>
              <textarea
                id="dean-kpi-review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={decision === 'returned' ? 'Describe the discrepancy and required correction...' : 'Optional validation remarks...'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {formError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{formError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setValidateTarget(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">Cancel</button>
              <button
                type="button"
                disabled={saving}
                onClick={submitValidation}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${decision === 'validated' ? 'bg-[#16A36A] hover:bg-emerald-700' : 'bg-[#DC4652] hover:bg-rose-700'}`}
              >
                {saving ? 'Recording...' : decision === 'validated' ? 'Validate KPI Actual' : 'Return for Correction'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
