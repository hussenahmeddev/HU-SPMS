import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Download,
  LucideIcon,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/utils/cn';

export interface BannerMetric {
  label: string;
  value: string | number;
  delta: string;
  icon: LucideIcon;
}

export const WelcomeBanner: React.FC<{
  title: string;
  subtitle: string;
  periodBadge: string;
  metrics: BannerMetric[];
  onExport?: () => void;
  onRefresh?: () => void;
}> = ({ title, subtitle, periodBadge, metrics, onExport, onRefresh }) => {
  return (
    <section className="rounded-2xl bg-gradient-to-r from-[#07518C] via-[#1166A5] to-[#1A7AC0] p-6 text-white shadow-banner">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight sm:text-[26px]">{title}</h2>
            <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-medium text-sky-50 backdrop-blur-sm">
              {periodBadge}
            </span>
          </div>
          <p className="mt-1 text-sm text-sky-100/90">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5">
          {onExport && (
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh dashboard"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm transition hover:bg-white/15"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="h-3.5 w-3.5 text-sky-100" />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-100/90">
                  {m.label}
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold tracking-tight text-white">{m.value}</p>
              <p className="mt-1 text-xs text-sky-100/80">{m.delta}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export interface StatCardItem {
  label: string;
  value: string | number;
  sublabel: string;
  trend?: string;
  trendPositive?: boolean;
  progressPercent: number;
  targetLabel: string;
  icon: LucideIcon;
  accent: 'blue' | 'emerald' | 'amber' | 'purple';
  onClick?: () => void;
}

const ACCENT_MAP = {
  blue: {
    iconBg: 'bg-sky-50 text-[#1166A5]',
    bar: 'bg-[#1166A5]',
  },
  emerald: {
    iconBg: 'bg-emerald-50 text-[#16A36A]',
    bar: 'bg-[#16A36A]',
  },
  amber: {
    iconBg: 'bg-amber-50 text-[#E99A21]',
    bar: 'bg-[#E99A21]',
  },
  purple: {
    iconBg: 'bg-purple-50 text-purple-600',
    bar: 'bg-purple-600',
  },
};

export const StatCard: React.FC<{ item: StatCardItem }> = ({ item }) => {
  const Icon = item.icon;
  const style = ACCENT_MAP[item.accent];
  const clamped = Math.max(0, Math.min(100, item.progressPercent));

  return (
    <div
      onClick={item.onClick}
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition',
        item.onClick && 'cursor-pointer hover:border-[#1166A5]/50 hover:shadow-md'
      )}
    >
      <div className="flex items-start justify-between">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', style.iconBg)}>
          <Icon className="h-5 w-5" />
        </div>
        {item.trend && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
              item.trendPositive !== false
                ? 'bg-emerald-50 text-[#16A36A]'
                : 'bg-rose-50 text-[#DC4652]'
            )}
          >
            <ArrowUpRight className="h-3 w-3" />
            {item.trend}
          </span>
        )}
      </div>

      <p className="mt-4 text-2xl font-bold tracking-tight text-[#12324D]">{item.value}</p>
      <p className="mt-0.5 text-sm font-semibold text-[#12324D]">{item.label}</p>
      <p className="text-xs text-[#64748B]">{item.sublabel}</p>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#64748B]">Progress</span>
          <span className="font-bold text-[#12324D]">{clamped}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn('h-full rounded-full transition-all duration-500', style.bar)}
            style={{ width: `${clamped}%` }}
          />
        </div>
        <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#64748B]">
          <span>Target Benchmark</span>
          <span className="font-semibold text-[#12324D]">{item.targetLabel}</span>
        </div>
      </div>
    </div>
  );
};

export interface AnalyticsBarRow {
  label: string;
  targetText: string;
  deltaText: string;
  actualText: string;
  percent: number;
}

export interface AnalyticsFooterTile {
  label: string;
  value: string | number;
  tone: 'blue' | 'emerald' | 'purple' | 'amber';
}

const TILE_TONE = {
  blue: 'bg-sky-50/80 text-[#1166A5]',
  emerald: 'bg-emerald-50/80 text-[#16A36A]',
  purple: 'bg-purple-50/80 text-purple-700',
  amber: 'bg-amber-50/80 text-amber-700',
};

export const HorizontalAnalyticsCard: React.FC<{
  title: string;
  subtitle: string;
  quarterRows: AnalyticsBarRow[];
  yearRows: AnalyticsBarRow[];
  footerTiles: AnalyticsFooterTile[];
}> = ({ title, subtitle, quarterRows, yearRows, footerTiles }) => {
  const [mode, setMode] = useState<'quarter' | 'year'>('quarter');
  const rows = mode === 'quarter' ? quarterRows : yearRows;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#12324D]">{title}</h3>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setMode('quarter')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              mode === 'quarter' ? 'bg-[#1166A5] text-white shadow-sm' : 'text-[#64748B] hover:text-[#12324D]'
            )}
          >
            This Quarter
          </button>
          <button
            type="button"
            onClick={() => setMode('year')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              mode === 'year' ? 'bg-[#1166A5] text-white shadow-sm' : 'text-[#64748B] hover:text-[#12324D]'
            )}
          >
            This Year
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-5">
        {rows.map((row) => {
          const pct = Math.max(8, Math.min(100, row.percent));
          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#12324D]">{row.label}</span>
                  <span className="text-[#64748B]">· {row.targetText}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#16A36A]">{row.deltaText}</span>
                  <span className="font-bold text-[#12324D]">{row.actualText}</span>
                </div>
              </div>
              <div className="h-7 w-full overflow-hidden rounded-xl bg-[#EAF1F8]">
                <div
                  className="flex h-full items-center justify-end rounded-xl bg-gradient-to-r from-[#07518C] to-[#1166A5] px-3 text-[11px] font-bold text-white transition-all duration-500"
                  style={{ width: `${pct}%` }}
                >
                  {row.percent}%
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {footerTiles.map((tile) => (
          <div
            key={tile.label}
            className={cn('rounded-xl p-3.5 text-center', TILE_TONE[tile.tone])}
          >
            <p className="text-lg font-bold text-[#12324D]">{tile.value}</p>
            <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">{tile.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface ActivityFeedItem {
  id: string;
  actor: string;
  action: string;
  badgeText?: string;
  timeLabel: string;
  icon: LucideIcon;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose';
}

export const ActivityFeedCard: React.FC<{
  title?: string;
  subtitle?: string;
  items: ActivityFeedItem[];
  onViewAll?: () => void;
}> = ({
  title = 'Institutional Activity',
  subtitle = 'Real-time updates',
  items,
  onViewAll,
}) => {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
      <div>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#12324D]">{title}</h3>
            <p className="text-xs text-[#64748B]">{subtitle}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A36A]">
            <span className="h-2 w-2 rounded-full bg-[#16A36A]" />
            Live
          </span>
        </div>

        <div className="mt-5 space-y-4">
          {items.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const bg =
              item.tone === 'emerald'
                ? 'bg-emerald-50 text-[#16A36A]'
                : item.tone === 'amber'
                  ? 'bg-amber-50 text-[#E99A21]'
                  : item.tone === 'rose'
                    ? 'bg-rose-50 text-[#DC4652]'
                    : 'bg-sky-50 text-[#1166A5]';

            return (
              <div key={item.id} className="flex items-start gap-3">
                <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', bg)}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-[#12324D]">
                    <span className="font-bold">{item.actor}</span> {item.action}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {item.badgeText && (
                      <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1166A5]">
                        {item.badgeText}
                      </span>
                    )}
                    <span className="text-[11px] text-[#64748B]">{item.timeLabel}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {onViewAll && (
        <button
          type="button"
          onClick={onViewAll}
          className="mt-5 w-full rounded-xl border border-slate-200 py-2 text-center text-xs font-semibold text-[#1166A5] transition hover:bg-sky-50"
        >
          View all activities
        </button>
      )}
    </div>
  );
};

export interface QuickActionItem {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  color: 'blue' | 'emerald' | 'orange' | 'purple';
  onClick: () => void;
}

const ACTION_COLORS = {
  blue: 'bg-gradient-to-br from-[#0F65A7] to-[#1166A5]',
  emerald: 'bg-gradient-to-br from-[#0FA968] to-[#16A36A]',
  orange: 'bg-gradient-to-br from-[#F97316] to-[#EA580C]',
  purple: 'bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED]',
};

export const QuickActionsCard: React.FC<{
  title?: string;
  subtitle?: string;
  actions: QuickActionItem[];
}> = ({
  title = 'Strategic Management Actions',
  subtitle = 'Frequently used institutional tools',
  actions,
}) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
    <div>
      <h3 className="text-base font-bold text-[#12324D]">{title}</h3>
      <p className="text-xs text-[#64748B]">{subtitle}</p>
    </div>

    <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.title}
            type="button"
            onClick={act.onClick}
            className={cn(
              'flex flex-col items-center justify-center rounded-xl p-5 text-center text-white shadow-sm transition hover:scale-[1.01] hover:shadow-md',
              ACTION_COLORS[act.color]
            )}
          >
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
              <Icon className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold">{act.title}</span>
            <span className="mt-0.5 text-[11px] text-white/85">{act.subtitle}</span>
          </button>
        );
      })}
    </div>
  </div>
);

export interface TopUnitItem {
  code: string;
  name: string;
  meta: string;
  delta: string;
  score: string;
  statusLabel: string;
  tone: 'amber' | 'slate' | 'orange' | 'blue';
}

const UNIT_BADGE = {
  amber: 'bg-amber-400 text-white',
  slate: 'bg-slate-400 text-white',
  orange: 'bg-orange-500 text-white',
  blue: 'bg-[#1166A5] text-white',
};

export const TopUnitsCard: React.FC<{
  title?: string;
  subtitle?: string;
  units: TopUnitItem[];
  onViewAll?: () => void;
}> = ({
  title = 'Top Performing Units',
  subtitle = 'Current reporting period leaders',
  units,
  onViewAll,
}) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
    <div className="flex items-center justify-between">
      <div>
        <h3 className="text-base font-bold text-[#12324D]">{title}</h3>
        <p className="text-xs text-[#64748B]">{subtitle}</p>
      </div>
      {onViewAll && (
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1166A5] hover:underline"
        >
          View all <ChevronRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>

    <div className="mt-4 space-y-3">
      {units.map((unit) => (
        <div
          key={unit.name}
          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:bg-slate-50"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold',
                UNIT_BADGE[unit.tone]
              )}
            >
              {unit.code}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#12324D]">{unit.name}</p>
              <p className="text-xs text-[#64748B]">
                {unit.meta} · <span className="font-semibold text-[#16A36A]">{unit.delta}</span>
              </p>
            </div>
          </div>
          <div className="pl-2 text-right">
            <p className="text-sm font-bold text-[#12324D]">{unit.score}</p>
            <p className="text-[11px] text-[#64748B]">{unit.statusLabel}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export interface PendingActionCardItem {
  title: string;
  description: string;
  count: number;
  buttonLabel: string;
  tone: 'amber' | 'blue' | 'rose';
  icon: LucideIcon;
  onClick: () => void;
}

const PENDING_TONE = {
  amber: {
    box: 'border-amber-200/80 bg-amber-50/60',
    iconBg: 'bg-amber-500 text-white',
    badge: 'bg-amber-500 text-white',
    btn: 'bg-amber-500 hover:bg-amber-600 text-white',
  },
  blue: {
    box: 'border-sky-200/80 bg-sky-50/60',
    iconBg: 'bg-[#1166A5] text-white',
    badge: 'bg-[#1166A5] text-white',
    btn: 'bg-[#1166A5] hover:bg-[#07518C] text-white',
  },
  rose: {
    box: 'border-rose-200/80 bg-rose-50/60',
    iconBg: 'bg-[#DC4652] text-white',
    badge: 'bg-[#DC4652] text-white',
    btn: 'bg-[#DC4652] hover:bg-rose-700 text-white',
  },
};

export const PendingActionsCard: React.FC<{
  title?: string;
  subtitle?: string;
  items: PendingActionCardItem[];
}> = ({
  title = 'Pending Reports and Approvals',
  subtitle = 'Items requiring your immediate attention',
  items,
}) => {
  const totalPending = items.reduce((acc, i) => acc + i.count, 0);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#12324D]">{title}</h3>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-[#DC4652] border border-rose-200">
          <span className="h-1.5 w-1.5 rounded-full bg-[#DC4652]" />
          {totalPending} Pending
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const style = PENDING_TONE[item.tone];
          return (
            <div
              key={item.title}
              className={cn('flex flex-col justify-between rounded-2xl border p-4', style.box)}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className={cn('flex h-9 w-9 items-center justify-center rounded-xl', style.iconBg)}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={cn(
                      'flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-bold',
                      style.badge
                    )}
                  >
                    {item.count}
                  </span>
                </div>
                <h4 className="mt-4 text-sm font-bold text-[#12324D]">{item.title}</h4>
                <p className="mt-1 text-xs text-[#64748B]">{item.description}</p>
              </div>
              <button
                type="button"
                onClick={item.onClick}
                className={cn(
                  'mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition',
                  style.btn
                )}
              >
                {item.buttonLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
