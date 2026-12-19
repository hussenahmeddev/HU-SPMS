import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import { OrgUnit } from '@/types/domain';

export interface DashboardFilters {
  academicYear: string;
  periodType: string;
  orgUnitId: string;
}

export const DashboardFilterBar: React.FC<{
  filters: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
  orgUnits: OrgUnit[];
  hideOrgFilter?: boolean;
}> = ({ filters, onChange, orgUnits, hideOrgFilter }) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-card">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#12324D]">
        <Filter className="h-4 w-4 text-[#1166A5]" />
        <span>Dynamic Dashboard Filters</span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Filter by academic year"
          value={filters.academicYear}
          onChange={(e) => onChange({ ...filters, academicYear: e.target.value })}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D] outline-none focus:border-[#1166A5]"
        >
          <option value="all">All Academic Years</option>
          <option value="2026/27 (2019 E.C.)">2026/27 (2019 E.C.)</option>
          <option value="2025/26 (2018 E.C.)">2025/26 (2018 E.C.)</option>
        </select>

        <select
          aria-label="Filter by reporting period"
          value={filters.periodType}
          onChange={(e) => onChange({ ...filters, periodType: e.target.value })}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D] outline-none focus:border-[#1166A5]"
        >
          <option value="all">All Periods</option>
          <option value="quarterly">Quarterly</option>
          <option value="midterm">Midterm</option>
          <option value="annual">Annual</option>
        </select>

        {!hideOrgFilter && (
          <select
            aria-label="Filter by organizational unit"
            value={filters.orgUnitId}
            onChange={(e) => onChange({ ...filters, orgUnitId: e.target.value })}
            className="max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#12324D] outline-none focus:border-[#1166A5]"
          >
            <option value="all">All Organizational Units</option>
            {orgUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => onChange({ academicYear: 'all', periodType: 'all', orgUnitId: 'all' })}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-slate-50 hover:text-[#12324D]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>
    </div>
  );
};
