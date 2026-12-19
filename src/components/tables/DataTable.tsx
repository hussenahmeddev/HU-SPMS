import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileSpreadsheet,
  Search,
} from 'lucide-react';
import { EmptyState } from '@/components/ui/FeedbackStates';
import { exportToCsv, exportToExcel } from '@/utils/export';
import { cn } from '@/utils/cn';

export interface TableColumn<T> {
  key: string;
  header: string;
  accessor: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
  sortable?: boolean;
  defaultHidden?: boolean;
  align?: 'left' | 'right' | 'center';
}

export interface TableFilterOption {
  label: string;
  value: string;
}

export interface TableFilterConfig<T> {
  key: string;
  label: string;
  options: TableFilterOption[];
  predicate: (row: T, value: string) => boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  filters?: TableFilterConfig<T>[];
  exportFilename?: string;
  canExportData?: boolean;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  toolbarExtra?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchPlaceholder = 'Search records...',
  filters = [],
  exportFilename = 'hu-spms-export',
  canExportData = true,
  pageSize = 8,
  emptyTitle = 'No matching records found',
  emptyDescription = 'Try clearing your search or adjusting filter selections.',
  onRowClick,
  toolbarExtra,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    columns.forEach((c) => {
      if (c.defaultHidden) init[c.key] = true;
    });
    return init;
  });
  const [showColMenu, setShowColMenu] = useState(false);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols[c.key]),
    [columns, hiddenCols]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((row) => {
      for (const f of filters) {
        const val = filterValues[f.key];
        if (val && val !== 'all' && !f.predicate(row, val)) {
          return false;
        }
      }
      if (!q) return true;
      return columns.some((col) =>
        String(col.accessor(row) ?? '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [columns, data, filterValues, filters, search]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filtered;
    return [...filtered].sort((a, b) => {
      const av = col.accessor(a);
      const bv = col.accessor(b);
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [columns, filtered, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [pageSize, safePage, sorted]
  );

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const buildExportRows = () =>
    sorted.map((row) => {
      const out: Record<string, unknown> = {};
      visibleColumns.forEach((col) => {
        out[col.header] = col.accessor(row);
      });
      return out;
    });

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-56 rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-[#12324D] outline-none transition focus:border-[#1166A5] focus:bg-white sm:w-64"
            />
          </div>

          {filters.map((f) => (
            <select
              key={f.key}
              aria-label={f.label}
              value={filterValues[f.key] || 'all'}
              onChange={(e) => {
                setFilterValues((prev) => ({ ...prev, [f.key]: e.target.value }));
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#12324D] outline-none focus:border-[#1166A5]"
            >
              <option value="all">{f.label}: All</option>
              {f.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toolbarExtra}

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#12324D] hover:bg-slate-50"
            >
              <Columns3 className="h-3.5 w-3.5 text-slate-500" />
              Columns
            </button>
            {showColMenu && (
              <div className="absolute right-0 z-20 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                {columns.map((c) => (
                  <label
                    key={c.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-[#12324D] hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenCols[c.key]}
                      onChange={() =>
                        setHiddenCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))
                      }
                      className="rounded border-slate-300 text-[#1166A5]"
                    />
                    <span className="truncate">{c.header}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {canExportData && sorted.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => exportToCsv(exportFilename, buildExportRows())}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#12324D] hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#1166A5]" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => exportToExcel(exportFilename, 'HU-SPMS', buildExportRows())}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#12324D] hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A36A]" />
                Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      {paged.length === 0 ? (
        <div className="p-6">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      'px-4 py-3 whitespace-nowrap',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center'
                    )}
                  >
                    {col.sortable !== false ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[#12324D]"
                      >
                        {col.header}
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    'transition-colors hover:bg-sky-50/35',
                    onRowClick && 'cursor-pointer'
                  )}
                >
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 py-3.5 text-xs text-[#12324D]',
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center'
                      )}
                    >
                      {col.render ? col.render(row) : col.accessor(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-[#64748B]">
        <span>
          Showing {sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
          {Math.min(safePage * pageSize, sorted.length)} of {sorted.length} records
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-[#12324D] hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="px-2 font-medium text-[#12324D]">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-[#12324D] hover:bg-slate-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
