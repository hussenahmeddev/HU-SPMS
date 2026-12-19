import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/ui/FeedbackStates';

const PALETTE = ['#1166A5', '#16A36A', '#E99A21', '#7C3AED', '#DC4652', '#0EA5E9'];

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  unit?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, unit, rightSlot, children }) => (
  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-[#12324D]">{title}</h3>
          {unit && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
              {unit}
            </span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {rightSlot}
    </div>
    {children}
  </div>
);

export const ComparisonBarChart: React.FC<{
  data: Record<string, string | number>[];
  xKey: string;
  bars: { key: string; name: string; color?: string }[];
  height?: number;
}> = ({ data, xKey, bars, height = 260 }) => {
  if (!data.length) {
    return <EmptyState title="No chart data" description="Adjust filters to view chart metrics." />;
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#64748B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
        <Tooltip
          contentStyle={{
            borderRadius: 12,
            borderColor: '#E2E8F0',
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {bars.map((b, i) => (
          <Bar
            key={b.key}
            dataKey={b.key}
            name={b.name}
            fill={b.color || PALETTE[i % PALETTE.length]}
            radius={[6, 6, 0, 0]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
};

export const TrendLineChart: React.FC<{
  data: Record<string, string | number>[];
  xKey: string;
  lines: { key: string; name: string; color?: string }[];
  height?: number;
}> = ({ data, xKey, lines, height = 260 }) => {
  if (!data.length) {
    return <EmptyState title="No trend data" description="No measurements recorded for this filter." />;
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
        <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#64748B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
        <Tooltip
          contentStyle={{
            borderRadius: 12,
            borderColor: '#E2E8F0',
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {lines.map((l, i) => (
          <Line
            key={l.key}
            type="monotone"
            dataKey={l.key}
            name={l.name}
            stroke={l.color || PALETTE[i % PALETTE.length]}
            strokeWidth={2.5}
            dot={{ r: 4 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
};

export const DistributionPieChart: React.FC<{
  data: { name: string; value: number }[];
  height?: number;
}> = ({ data, height = 240 }) => {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <EmptyState title="No distribution data" description="Nothing to chart yet." />;
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={52}
          outerRadius={82}
          paddingAngle={3}
        >
          {data.map((entry, idx) => (
            <Cell key={entry.name} fill={PALETTE[idx % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E2E8F0', fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
};
