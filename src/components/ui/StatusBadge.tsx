import React from 'react';
import { cn } from '@/utils/cn';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  approved: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  published: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  completed: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  verified: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  resolved: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  exceeding: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  on_track: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  success: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  connected: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  implemented: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  decided: 'bg-emerald-50 text-[#16A36A] border-emerald-200',

  open: 'bg-sky-50 text-[#1166A5] border-sky-200',
  submitted: 'bg-sky-50 text-[#1166A5] border-sky-200',
  under_review: 'bg-sky-50 text-[#1166A5] border-sky-200',
  in_progress: 'bg-sky-50 text-[#1166A5] border-sky-200',
  in_execution: 'bg-sky-50 text-[#1166A5] border-sky-200',
  responded: 'bg-sky-50 text-[#1166A5] border-sky-200',

  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_review: 'bg-amber-50 text-amber-700 border-amber-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  at_risk: 'bg-amber-50 text-amber-700 border-amber-200',
  upcoming: 'bg-amber-50 text-amber-700 border-amber-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',

  returned: 'bg-rose-50 text-[#DC4652] border-rose-200',
  returned_for_action: 'bg-rose-50 text-[#DC4652] border-rose-200',
  returned_for_correction: 'bg-rose-50 text-[#DC4652] border-rose-200',
  additional_evidence_required: 'bg-amber-50 text-amber-700 border-amber-200',
  submitted_for_verification: 'bg-sky-50 text-[#1166A5] border-sky-200',
  submitted_for_review: 'bg-sky-50 text-[#1166A5] border-sky-200',
  assigned: 'bg-sky-50 text-[#1166A5] border-sky-200',
  issued: 'bg-amber-50 text-amber-700 border-amber-200',
  management_response_pending: 'bg-amber-50 text-amber-700 border-amber-200',
  corrective_action_pending: 'bg-amber-50 text-amber-700 border-amber-200',
  planned: 'bg-slate-100 text-slate-700 border-slate-200',
  verified_complete: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  requires_further_review: 'bg-amber-50 text-amber-700 border-amber-200',
  inconsistent_data: 'bg-rose-50 text-[#DC4652] border-rose-200',
  insufficient_evidence: 'bg-rose-50 text-[#DC4652] border-rose-200',
  exemplary: 'bg-emerald-50 text-[#16A36A] border-emerald-200',
  satisfactory: 'bg-sky-50 text-[#1166A5] border-sky-200',
  needs_improvement: 'bg-amber-50 text-amber-700 border-amber-200',
  unsatisfactory: 'bg-rose-50 text-[#DC4652] border-rose-200',
  inconsistent: 'bg-rose-50 text-[#DC4652] border-rose-200',
  suspended: 'bg-rose-50 text-[#DC4652] border-rose-200',
  overdue: 'bg-rose-50 text-[#DC4652] border-rose-200',
  delayed: 'bg-rose-50 text-[#DC4652] border-rose-200',
  critical: 'bg-rose-50 text-[#DC4652] border-rose-200',
  rejected: 'bg-rose-50 text-[#DC4652] border-rose-200',
  missing: 'bg-rose-50 text-[#DC4652] border-rose-200',
  failed: 'bg-rose-50 text-[#DC4652] border-rose-200',
  sync_error: 'bg-rose-50 text-[#DC4652] border-rose-200',

  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  not_configured: 'bg-slate-100 text-slate-600 border-slate-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({
  status,
  className,
}) => {
  const normalized = status.toLowerCase();
  const style = STATUS_STYLES[normalized] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        style,
        className
      )}
    >
      {label}
    </span>
  );
};
