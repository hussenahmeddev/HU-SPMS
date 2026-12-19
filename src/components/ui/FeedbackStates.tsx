import React from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-[#1166A5]">
      <Inbox className="h-6 w-6" />
    </div>
    <h3 className="text-sm font-bold text-[#12324D]">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-[#64748B]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to Load Institutional Data', message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/50 px-6 py-10 text-center">
    <AlertTriangle className="mb-3 h-8 w-8 text-[#DC4652]" />
    <h3 className="text-sm font-bold text-[#12324D]">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-[#64748B]">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#DC4652] px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Retry Request
      </button>
    )}
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="animate-pulse space-y-6">
    <div className="h-48 rounded-2xl bg-slate-200/80" />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-36 rounded-2xl bg-white p-5 shadow-card">
          <div className="h-8 w-8 rounded-lg bg-slate-200" />
          <div className="mt-4 h-7 w-24 rounded bg-slate-200" />
          <div className="mt-3 h-2 w-full rounded bg-slate-100" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="h-80 rounded-2xl bg-white lg:col-span-8" />
      <div className="h-80 rounded-2xl bg-white lg:col-span-4" />
    </div>
  </div>
);
