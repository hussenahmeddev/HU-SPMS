import React from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PerformanceReport } from '@/types/domain';
import { exportToCsv, exportToExcel } from '@/utils/export';
import huLogo from '@/assets/hu-logo.jpg';

export const ReportPreviewModal: React.FC<{
  report: PerformanceReport | null;
  onClose: () => void;
}> = ({ report, onClose }) => {
  if (!report) return null;

  const exportRows = [
    {
      Code: report.code,
      Title: report.title,
      Type: report.reportType,
      Period: report.reportingPeriod,
      AcademicYear: report.academicYear,
      OrganizationalUnit: report.orgUnitName,
      PlannedTarget: report.plannedTarget,
      ActualAchievement: report.actualAchievement,
      AchievementPercent: `${report.achievementPercent}%`,
      Status: report.status,
      SubmittedBy: report.submittedBy,
      ReviewedBy: report.reviewedBy || 'Pending',
    },
  ];

  return (
    <Modal
      open={Boolean(report)}
      onClose={onClose}
      title="University Performance Report Preview"
      subtitle={`Official HU-SPMS Document · ${report.code} (Version ${report.version})`}
      size="xl"
    >
      <div className="space-y-6">
        {/* Action bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-2">
            <StatusBadge status={report.status} />
            <span className="text-xs text-[#64748B]">
              Submitted by <strong className="text-[#12324D]">{report.submittedBy}</strong>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1166A5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={() => exportToExcel(report.code, 'Report', exportRows)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A36A]" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportToCsv(report.code, exportRows)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#12324D] hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-[#1166A5]" />
              CSV
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#1166A5] pb-4">
            <div className="flex items-center gap-4">
              <img
                src={huLogo}
                alt="Haramaya University Logo"
                className="h-14 w-14 rounded-full border border-slate-200 object-cover"
              />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#1166A5]">
                  Haramaya University
                </p>
                <h3 className="text-base font-bold text-[#12324D]">
                  Strategic Planning, Performance Monitoring & Evaluation System
                </h3>
                <p className="text-xs text-[#64748B]">
                  {report.orgUnitName} · {report.reportingPeriod} ({report.academicYear})
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-[#64748B]">
              <p>
                Report Code: <strong className="text-[#12324D]">{report.code}</strong>
              </p>
              <p>Generated: {new Date().toISOString().slice(0, 10)}</p>
            </div>
          </div>

          <h4 className="mt-5 text-lg font-bold text-[#12324D]">{report.title}</h4>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-[#64748B]">Planned Target</p>
              <p className="text-xl font-bold text-[#12324D]">{report.plannedTarget}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-[#64748B]">Actual Achievement</p>
              <p className="text-xl font-bold text-[#1166A5]">{report.actualAchievement}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-[11px] font-medium text-[#64748B]">Achievement Rate</p>
              <p className="text-xl font-bold text-[#16A36A]">{report.achievementPercent}%</p>
            </div>
          </div>

          <div className="mt-5 space-y-4 text-xs leading-relaxed text-[#12324D]">
            <div>
              <h5 className="font-bold uppercase tracking-wider text-[#64748B]">
                Activities Completed
              </h5>
              <p className="mt-1 rounded-xl bg-slate-50 p-3">{report.activitiesCompleted}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h5 className="font-bold uppercase tracking-wider text-[#64748B]">Challenges</h5>
                <p className="mt-1 rounded-xl bg-slate-50 p-3">{report.challenges}</p>
              </div>
              <div>
                <h5 className="font-bold uppercase tracking-wider text-[#64748B]">
                  Reasons for Performance Gaps
                </h5>
                <p className="mt-1 rounded-xl bg-slate-50 p-3">{report.gapReasons}</p>
              </div>
            </div>
            <div>
              <h5 className="font-bold uppercase tracking-wider text-[#64748B]">
                Corrective Measures & Next Steps
              </h5>
              <p className="mt-1 rounded-xl bg-slate-50 p-3">{report.correctiveMeasures}</p>
            </div>
            <div>
              <h5 className="font-bold uppercase tracking-wider text-[#64748B]">
                Executive Narrative Summary
              </h5>
              <p className="mt-1 rounded-xl bg-slate-50 p-3">{report.narrativeSummary}</p>
            </div>
            {report.reviewerComment && (
              <div>
                <h5 className="font-bold uppercase tracking-wider text-[#DC4652]">
                  Reviewer Remarks
                </h5>
                <p className="mt-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[#12324D]">
                  {report.reviewerComment}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 text-xs text-[#64748B]">
            <div>
              <p>Prepared / Submitted By:</p>
              <p className="font-bold text-[#12324D]">{report.submittedBy}</p>
            </div>
            <div>
              <p>Reviewed / Approved By:</p>
              <p className="font-bold text-[#12324D]">
                {report.reviewedBy || 'Awaiting Authorized Review'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
