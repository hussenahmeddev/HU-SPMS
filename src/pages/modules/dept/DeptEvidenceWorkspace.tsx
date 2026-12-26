import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  FileText,
  FolderCheck,
  History,
  Replace,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { MockStoreState } from '@/adapters/mockDatabase';
import type { EvidenceDocument } from '@/types/domain';
import {
  findActiveReportingCycle,
  formatDate,
  InfoNote,
  MetricTile,
  ScopeEmpty,
  statusLabel,
  useDeptScope,
  type DeptScope,
} from './DeptShared';

type EvidenceMode = 'upload' | 'documents' | 'submitted';

const ALLOWED_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'jpg', 'jpeg', 'png'];
const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const ACCEPT_ATTR = '.pdf,.docx,.xlsx,.jpg,.jpeg,.png';

const fileExtension = (name: string): string => {
  const parts = String(name || '').toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
};

/* -------------------------------------------------------------------------- */
/*  Upload / New Version Form                                                 */
/* -------------------------------------------------------------------------- */
const EvidenceUploadForm: React.FC<{
  store: MockStoreState;
  scope: DeptScope;
  prefill?: EvidenceDocument | null;
  onDone: () => void;
  onCancel?: () => void;
}> = ({ store, scope, prefill, onDone, onCancel }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const activeCycle = findActiveReportingCycle(store);

  const [title, setTitle] = useState(prefill?.title || '');
  const [reportId, setReportId] = useState(prefill?.reportId || '');
  const [objectiveId, setObjectiveId] = useState(prefill?.objectiveId || '');
  const [kpiId, setKpiId] = useState(prefill?.kpiId || '');
  const [activityId, setActivityId] = useState(prefill?.activityId || '');
  const [milestone, setMilestone] = useState(prefill?.milestone || '');
  const [periodLabel, setPeriodLabel] = useState(prefill?.periodLabel || activeCycle?.name || '');
  const [description, setDescription] = useState(prefill?.description || '');
  const [notes, setNotes] = useState(prefill?.notes || '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0] || null;
    setFile(chosen);
    setError('');
    if (!chosen) return;
    const ext = fileExtension(chosen.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type ".${ext || 'unknown'}". Allowed: ${ALLOWED_EXTENSIONS.join(', ').toUpperCase()}.`);
      return;
    }
    if (chosen.size > MAX_FILE_SIZE_BYTES) {
      setError(`File is too large (${(chosen.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    if (!title.trim()) setTitle(chosen.name.replace(/\.[^.]+$/, ''));
  };

  const submit = async () => {
    if (saving) return;
    if (title.trim().length < 3) {
      setError('Document title must be at least 3 characters.');
      return;
    }
    if (!file) {
      setError('Select a file to upload (PDF, DOCX, XLSX, JPG or PNG).');
      return;
    }
    const ext = fileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type ".${ext || 'unknown'}". Allowed: ${ALLOWED_EXTENSIONS.join(', ').toUpperCase()}.`);
      return;
    }
    if (file.size <= 0) {
      setError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`File exceeds the ${MAX_FILE_SIZE_MB} MB size limit.`);
      return;
    }
    if (reportId && !scope.reports.some((r) => r.id === reportId)) {
      setError('The linked performance report must belong to your department.');
      return;
    }
    if (objectiveId && !scope.objectives.some((o) => o.id === objectiveId)) {
      setError('The linked strategic objective must belong to your department.');
      return;
    }
    if (kpiId && !scope.kpis.some((k) => k.id === kpiId)) {
      setError('The linked KPI must belong to your department.');
      return;
    }
    if (activityId && !scope.activities.some((a) => a.id === activityId)) {
      setError('The linked activity must belong to your department.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await spmsService.uploadEvidence({
        title: title.trim(),
        fileName: file.name,
        fileType: file.type || `${ext.toUpperCase()} document`,
        fileSizeKb: Math.max(1, Math.ceil(file.size / 1024)),
        orgUnitId: scope.unitId,
        orgUnitName: scope.root?.name || '',
        reportId: reportId || undefined,
        objectiveId: objectiveId || undefined,
        kpiId: kpiId || undefined,
        activityId: activityId || undefined,
        milestone: milestone.trim() || undefined,
        periodLabel: periodLabel.trim() || undefined,
        description: description.trim() || undefined,
        notes: notes.trim() || undefined,
        uploadedBy: user?.fullName || 'Department Head',
        file,
      });
      notify({
        type: 'success',
        title: prefill ? 'New Evidence Version Uploaded' : 'Evidence Uploaded',
        message: `${created?.title || title.trim()} was stored as version ${created?.version || 1} and is pending verification.${
          prefill ? ' Prior versions are preserved in the version history.' : ''
        }`,
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFile(null);
      onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to upload the evidence document.';
      setError(message);
      notify({ type: 'error', title: 'Upload Failed', message });
    } finally {
      setSaving(false);
    }
  };

  const linkedReport = reportId ? scope.reports.find((r) => r.id === reportId) || null : null;

  return (
    <div className="space-y-4">
      {prefill ? (
        <InfoNote tone="warning">
          Uploading a replacement with the same title and linked report creates <strong>version {(prefill.version || 1) + 1}</strong>{' '}
          of "{prefill.title}" and preserves version {prefill.version || 1} and all earlier versions in the document
          history. Select the replacement file; metadata is pre-filled from the existing record.
        </InfoNote>
      ) : (
        <InfoNote>
          Upload supporting evidence for {scope.root?.name || 'your department'} linked to a KPI, activity, milestone, strategic objective or
          report. Allowed formats: PDF, DOCX, XLSX, JPG, PNG (maximum {MAX_FILE_SIZE_MB} MB). Uploads are stored securely
          and start as "Pending Verification"; department staff cannot verify their own uploads.
        </InfoNote>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="dept-ev-title" className="mb-1 block text-xs font-semibold">Document Title *</label>
          <input
            id="dept-ev-title"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setError(''); }}
            placeholder="e.g. Industry Capstone Evaluation Rubrics"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          {prefill && (
            <p className="mt-1 text-[10px] text-[#64748B]">Keep the same title and linked report to create a new version.</p>
          )}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dept-ev-file" className="mb-1 block text-xs font-semibold">File * (PDF, DOCX, XLSX, JPG, PNG up to {MAX_FILE_SIZE_MB} MB)</label>
          <input
            ref={fileInputRef}
            id="dept-ev-file"
            type="file"
            accept={ACCEPT_ATTR}
            onChange={onFileChange}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#1166A5]/10 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-[#1166A5]"
          />
          {file && (
            <p className="mt-1 text-[10px] text-[#64748B]">
              Selected: {file.name} ({Math.max(1, Math.ceil(file.size / 1024))} KB) - {file.type || `${fileExtension(file.name).toUpperCase()} document`}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="dept-ev-report" className="mb-1 block text-xs font-semibold">Link to Performance Report</label>
          <select
            id="dept-ev-report"
            value={reportId}
            onChange={(e) => setReportId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Not linked to a report</option>
            {scope.reports.map((r) => (
              <option key={r.id} value={r.id}>{r.code} - {r.title} ({statusLabel(r.status)})</option>
            ))}
          </select>
          {linkedReport && (
            <p className="mt-1 text-[10px] text-[#64748B]">
              This document will support {linkedReport.code} ({linkedReport.reportingPeriod}).
            </p>
          )}
        </div>
        <div>
          <label htmlFor="dept-ev-objective" className="mb-1 block text-xs font-semibold">Link to Strategic Objective</label>
          <select
            id="dept-ev-objective"
            value={objectiveId}
            onChange={(e) => setObjectiveId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Not linked to an objective</option>
            {scope.objectives.map((o) => (
              <option key={o.id} value={o.id}>{o.code} - {o.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dept-ev-kpi" className="mb-1 block text-xs font-semibold">Link to KPI</label>
          <select
            id="dept-ev-kpi"
            value={kpiId}
            onChange={(e) => setKpiId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Not linked to a KPI</option>
            {scope.kpis.map((k) => (
              <option key={k.id} value={k.id}>{k.code} - {k.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dept-ev-activity" className="mb-1 block text-xs font-semibold">Link to Activity</label>
          <select
            id="dept-ev-activity"
            value={activityId}
            onChange={(e) => setActivityId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Not linked to an activity</option>
            {scope.activities.map((a) => (
              <option key={a.id} value={a.id}>{a.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dept-ev-milestone" className="mb-1 block text-xs font-semibold">Milestone</label>
          <input
            id="dept-ev-milestone"
            value={milestone}
            onChange={(e) => setMilestone(e.target.value)}
            placeholder="e.g. 28 capstone teams evaluated"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label htmlFor="dept-ev-period" className="mb-1 block text-xs font-semibold">Reporting Period</label>
          <input
            id="dept-ev-period"
            list="dept-ev-period-options"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder="e.g. FY 2026/27 Quarter 2"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <datalist id="dept-ev-period-options">
            {store.reportingCycles.filter((c) => c.periodType !== 'strategic').map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dept-ev-description" className="mb-1 block text-xs font-semibold">Description</label>
          <textarea
            id="dept-ev-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what this evidence demonstrates and how it supports the linked KPI / activity / report..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dept-ev-notes" className="mb-1 block text-xs font-semibold">Notes</label>
          <input
            id="dept-ev-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Signed by Exam Committee Chair."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">{error}</p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button type="button" disabled={saving} onClick={onCancel} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60">
            Cancel
          </button>
        )}
        {prefill && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setTitle('');
              setFile(null);
              setError('');
              onDone();
            }}
            className="hidden rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
          >
            Clear
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={submit}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          {saving ? 'Uploading...' : prefill ? `Upload Version ${(prefill.version || 1) + 1}` : 'Upload Evidence'}
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Evidence Workspace                                                        */
/* -------------------------------------------------------------------------- */
export const DeptEvidenceWorkspace: React.FC<{ mode?: EvidenceMode }> = ({ mode = 'documents' }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { store, scope, isLoading, error, refetch } = useDeptScope();

  const [detailDoc, setDetailDoc] = useState<EvidenceDocument | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [versionOf, setVersionOf] = useState<EvidenceDocument | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [uploadKey, setUploadKey] = useState(0);

  const docs = scope?.evidence || [];
  const submittedDocs = useMemo(
    () =>
      docs.filter(
        (d) =>
          ['verified', 'rejected', 'missing'].includes(d.verificationStatus) ||
          (d.reportId &&
            (scope?.reports || []).some((r) => r.id === d.reportId && r.status !== 'draft'))
      ),
    [docs, scope]
  );
  const visibleDocs = mode === 'submitted' ? submittedDocs : docs;

  const stats = useMemo(
    () => ({
      total: docs.length,
      pending: docs.filter((d) => d.verificationStatus === 'pending').length,
      verified: docs.filter((d) => d.verificationStatus === 'verified').length,
      rejected: docs.filter((d) => d.verificationStatus === 'rejected').length,
      versioned: docs.filter((d) => Number(d.version || 1) > 1).length,
    }),
    [docs]
  );

  useEffect(() => {
    if (!uploadOpen && !versionOf) return;
    setUploadKey((k) => k + 1);
  }, [uploadOpen, versionOf]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load evidence management data." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;
  if (!scope.root) {
    return (
      <ScopeEmpty message="Your account is not linked to a department, so evidence documents cannot be shown. Contact the system administrator." />
    );
  }

  const reportLabel = (id?: string) => {
    if (!id) return '';
    const r = scope.reports.find((x) => x.id === id);
    return r ? `${r.code} - ${r.title}` : id;
  };
  const objectiveLabel = (id?: string) => {
    if (!id) return '';
    const o = scope.objectives.find((x) => x.id === id);
    return o ? `${o.code} - ${o.title}` : id;
  };
  const kpiLabel = (id?: string) => {
    if (!id) return '';
    const k = scope.kpis.find((x) => x.id === id);
    return k ? `${k.code} - ${k.title}` : id;
  };
  const activityLabel = (id?: string) => {
    if (!id) return '';
    const a = scope.activities.find((x) => x.id === id);
    return a ? a.title : id;
  };

  const downloadDoc = async (doc: EvidenceDocument) => {
    if (downloadingId) return;
    setDownloadingId(doc.id);
    try {
      await spmsService.downloadEvidenceFile(doc.id);
      notify({
        type: 'success',
        title: 'Download Started',
        message: `${doc.title} (v${doc.version || 1}) is being downloaded. Download activity is audit-logged.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Unable to download the evidence document.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const canReplace = (doc: EvidenceDocument) => {
    if (doc.reportId) {
      const report = scope.reports.find((r) => r.id === doc.reportId);
      if (report && report.status === 'approved') return false;
    }
    return true;
  };

  const openNewVersion = (doc: EvidenceDocument) => {
    if (!canReplace(doc)) {
      notify({
        type: 'warning',
        title: 'Record Locked',
        message: 'This evidence supports an approved report and cannot be replaced. Upload a new document if additional evidence is required.',
      });
      return;
    }
    setDetailDoc(null);
    setVersionOf(doc);
    setUploadOpen(true);
  };

  const filters: TableFilterConfig<EvidenceDocument>[] = [
    {
      key: 'status',
      label: 'Verification Status',
      options: Array.from(new Set(docs.map((d) => d.verificationStatus))).map((s) => ({ value: s, label: statusLabel(s) })),
      predicate: (d, v) => d.verificationStatus === v,
    },
    {
      key: 'link',
      label: 'Linked Record Type',
      options: [
        { value: 'report', label: 'Performance Report' },
        { value: 'objective', label: 'Strategic Objective' },
        { value: 'kpi', label: 'KPI' },
        { value: 'activity', label: 'Activity' },
        { value: 'none', label: 'Unlinked' },
      ],
      predicate: (d, v) => {
        if (v === 'report') return Boolean(d.reportId);
        if (v === 'objective') return Boolean(d.objectiveId);
        if (v === 'kpi') return Boolean(d.kpiId);
        if (v === 'activity') return Boolean(d.activityId);
        return !d.reportId && !d.objectiveId && !d.kpiId && !d.activityId;
      },
    },
    {
      key: 'period',
      label: 'Reporting Period',
      options: Array.from(new Set(docs.map((d) => d.periodLabel).filter((p): p is string => Boolean(p)))).map((p) => ({ value: p, label: p })),
      predicate: (d, v) => (d.periodLabel || '') === v,
    },
  ];

  const columns: TableColumn<EvidenceDocument>[] = [
    {
      key: 'document',
      header: 'Document',
      accessor: (d) => `${d.title} ${d.fileName} ${d.uploadedBy}`,
      render: (d) => (
        <div className="max-w-[260px]">
          <p className="font-bold text-[#12324D]">{d.title}</p>
          <p className="text-[11px] text-[#64748B]">{d.fileName} / {d.fileSizeKb} KB / v{d.version || 1}</p>
          <p className="text-[10px] text-[#94A3B8]">{d.uploadedBy} / {formatDate(d.uploadedAt)}</p>
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Period / Milestone',
      accessor: (d) => `${d.periodLabel || ''} ${d.milestone || ''}`,
      render: (d) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{d.periodLabel || 'No period specified'}</p>
          <p className="text-[#64748B]">{d.milestone || d.description || 'No milestone recorded'}</p>
        </div>
      ),
    },
    {
      key: 'linked',
      header: 'Linked To',
      accessor: (d) => `${d.reportId || ''} ${d.objectiveId || ''} ${d.kpiId || ''} ${d.activityId || ''}`,
      render: (d) => {
        const links: string[] = [];
        if (d.reportId) links.push(`Report: ${reportLabel(d.reportId)}`);
        if (d.objectiveId) links.push(`Objective: ${objectiveLabel(d.objectiveId)}`);
        if (d.kpiId) links.push(`KPI: ${kpiLabel(d.kpiId)}`);
        if (d.activityId) links.push(`Activity: ${activityLabel(d.activityId)}`);
        return links.length ? (
          <ul className="max-w-[220px] space-y-0.5 text-[10px] text-[#475569]">
            {links.map((l) => (
              <li key={l} className="truncate" title={l}>- {l}</li>
            ))}
          </ul>
        ) : (
          <span className="text-[11px] text-[#64748B]">Unlinked</span>
        );
      },
    },
    {
      key: 'verification',
      header: 'Verification',
      accessor: (d) => d.verificationStatus,
      render: (d) => (
        <div className="text-[11px]">
          <StatusBadge status={d.verificationStatus} />
          {d.verifiedBy && <p className="mt-1 text-[10px] text-[#64748B]">{d.verifiedBy} / {formatDate(d.verifiedAt)}</p>}
          {d.reviewComment && (
            <p className="mt-0.5 max-w-[180px] truncate text-[10px] italic text-[#64748B]" title={d.reviewComment}>
              "{d.reviewComment}"
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (d) => d.id,
      render: (d) => (
        <div className="flex max-w-[260px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailDoc(d)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            disabled={downloadingId === d.id}
            onClick={() => downloadDoc(d)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100 disabled:opacity-60"
          >
            <Download className="h-3 w-3" /> {downloadingId === d.id ? '...' : 'Download'}
          </button>
          <button
            type="button"
            onClick={() => openNewVersion(d)}
            className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100"
          >
            <Replace className="h-3 w-3" /> New Version
          </button>
        </div>
      ),
    },
  ];

  const heading: Record<EvidenceMode, string> = {
    upload: 'Evidence Management - Upload Evidence',
    documents: 'Evidence Management - My Documents',
    submitted: 'Evidence Management - Submitted Evidence',
  };

  const detailLinks = detailDoc
    ? [
        detailDoc.reportId ? `Performance Report: ${reportLabel(detailDoc.reportId)}` : '',
        detailDoc.objectiveId ? `Strategic Objective: ${objectiveLabel(detailDoc.objectiveId)}` : '',
        detailDoc.kpiId ? `KPI: ${kpiLabel(detailDoc.kpiId)}` : '',
        detailDoc.activityId ? `Activity: ${activityLabel(detailDoc.activityId)}` : '',
        detailDoc.milestone ? `Milestone: ${detailDoc.milestone}` : '',
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading[mode]}</h2>
          <p className="text-xs text-[#64748B]">
            Secure evidence repository for {scope.root.name}. Upload supporting documents, attach them to KPIs,
            activities, milestones, objectives and reports, track verification and replace documents with new versions.
          </p>
        </div>
        {mode !== 'upload' && (
          <button
            type="button"
            onClick={() => { setVersionOf(null); setUploadOpen(true); }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <UploadCloud className="h-4 w-4" /> Upload Evidence
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricTile label="Documents in Scope" value={docs.length} tone="blue" />
        <MetricTile label="Pending Verification" value={stats.pending} tone="amber" />
        <MetricTile label="Verified" value={stats.verified} tone="emerald" />
        <MetricTile label="Rejected" value={stats.rejected} tone={stats.rejected ? 'rose' : 'purple'} />
        <MetricTile label="Versioned Documents" value={stats.versioned} hint="With previous versions" tone="purple" />
      </div>

      <InfoNote>
        Access is restricted to evidence uploaded to {scope.root.name}. Documents outside your department are never
        returned by the backend or shown here. Files are validated by type (PDF, DOCX, XLSX, JPG, PNG) and size (maximum{' '}
        {MAX_FILE_SIZE_MB} MB). Verification and rejection are performed by the College Dean / SPDO / Auditor; you cannot
        verify evidence you uploaded. Internal storage locations are never exposed.
      </InfoNote>

      {mode === 'upload' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <UploadCloud className="h-4 w-4 text-[#1166A5]" /> Upload New Evidence Document
            </h3>
            <EvidenceUploadForm
              key={`inline-${uploadKey}`}
              store={store}
              scope={scope}
              onDone={() => refetch()}
            />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#12324D]">Recently Uploaded Evidence</h3>
                <p className="text-[11px] text-[#64748B]">Latest documents uploaded to {scope.root.name}.</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/department/evidence/documents')}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
              >
                Open My Documents
              </button>
            </div>
            {docs.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-[#64748B]">No evidence documents uploaded yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {docs.slice(0, 4).map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-[11px]">
                    <div>
                      <p className="font-bold text-[#12324D]">{d.title}</p>
                      <p className="text-[#64748B]">{d.fileName} / v{d.version || 1} / {formatDate(d.uploadedAt)}</p>
                    </div>
                    <StatusBadge status={d.verificationStatus} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : visibleDocs.length === 0 ? (
        <EmptyState
          title={mode === 'submitted' ? 'No submitted evidence yet' : 'No evidence documents uploaded'}
          description={
            mode === 'submitted'
              ? 'Evidence linked to submitted reports or already processed for verification will appear here.'
              : 'Use "Upload Evidence" to upload the first supporting document for your department.'
          }
        />
      ) : (
        <DataTable
          data={visibleDocs}
          columns={columns}
          rowKey={(d) => d.id}
          filters={filters}
          searchPlaceholder="Search evidence by title, file name, uploader, milestone, period or linked record..."
          exportFilename={`department-evidence-${mode}`}
          onRowClick={(d) => setDetailDoc(d)}
          emptyTitle="No evidence documents in this view"
          emptyDescription="Adjust the search or filters, or upload a new document."
        />
      )}

      {/* Upload / New Version Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => { setUploadOpen(false); setVersionOf(null); }}
        title={versionOf ? `Upload New Version - ${versionOf.title}` : 'Upload Evidence Document'}
        subtitle={scope.root.name}
        size="lg"
      >
        <EvidenceUploadForm
          key={`modal-${uploadKey}-${versionOf?.id || 'new'}`}
          store={store}
          scope={scope}
          prefill={versionOf}
          onCancel={() => { setUploadOpen(false); setVersionOf(null); }}
          onDone={() => {
            setUploadOpen(false);
            setVersionOf(null);
            refetch();
          }}
        />
      </Modal>

      {/* Evidence Detail Modal */}
      <Modal
        open={Boolean(detailDoc)}
        onClose={() => setDetailDoc(null)}
        title={detailDoc ? detailDoc.title : ''}
        subtitle={detailDoc ? `${detailDoc.fileName} / v${detailDoc.version || 1} / ${detailDoc.orgUnitName}` : undefined}
        size="lg"
      >
        {detailDoc && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detailDoc.verificationStatus} />
              <span className="text-[11px] font-semibold text-[#1166A5]">
                Version {detailDoc.version || 1} / {detailDoc.fileType || 'Document'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">File Name: </span><strong>{detailDoc.fileName}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">File Size: </span><strong>{detailDoc.fileSizeKb} KB</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">File Type: </span><strong>{detailDoc.fileType || '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Period: </span><strong>{detailDoc.periodLabel || '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Milestone: </span><strong>{detailDoc.milestone || '-'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Version: </span><strong>v{detailDoc.version || 1}</strong></p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p><span className="text-[#64748B]">Uploaded By: </span><strong>{detailDoc.uploadedBy}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Uploaded At: </span><strong>{formatDate(detailDoc.uploadedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified By: </span><strong>{detailDoc.verifiedBy || 'Pending verification'}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Verified At: </span><strong>{formatDate(detailDoc.verifiedAt)}</strong></p>
                <p className="mt-1"><span className="text-[#64748B]">Review Comment: </span><strong>{detailDoc.reviewComment || '-'}</strong></p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
              <p><span className="text-[#64748B]">Description: </span>{detailDoc.description || '-'}</p>
              <p className="mt-1"><span className="text-[#64748B]">Notes: </span>{detailDoc.notes || '-'}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-bold text-[#12324D]">Linked Records</p>
              {detailLinks.length === 0 ? (
                <p className="mt-1 text-[11px] text-[#64748B]">This document is not linked to any report, objective, KPI or activity yet.</p>
              ) : (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[11px] text-[#12324D]">
                  {detailLinks.map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                <History className="h-3.5 w-3.5 text-[#1166A5]" /> Version History
              </p>
              {(!detailDoc.versionHistory || detailDoc.versionHistory.length === 0) ? (
                <p className="mt-1 text-[11px] text-[#64748B]">This is the first version of this document. No earlier versions exist.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-[11px]">
                  {(detailDoc.versionHistory || []).map((v) => (
                    <li key={`${v.version}-${v.uploadedAt}`} className="rounded-lg bg-slate-50 p-2.5">
                      <p className="font-semibold text-[#12324D]">Version {v.version} - {v.fileName}</p>
                      <p className="text-[#64748B]">{v.uploadedBy} / {formatDate(v.uploadedAt)}{v.notes ? ` / ${v.notes}` : ''}</p>
                    </li>
                  ))}
                  <li className="rounded-lg bg-sky-50 p-2.5">
                    <p className="font-semibold text-[#1166A5]">Current Version {detailDoc.version || 1} - {detailDoc.fileName}</p>
                    <p className="text-[#64748B]">{detailDoc.uploadedBy} / {formatDate(detailDoc.uploadedAt)}</p>
                  </li>
                </ul>
              )}
            </div>
            {detailDoc.verificationStatus === 'rejected' && (
              <InfoNote tone="warning">
                This evidence was rejected{detailDoc.reviewComment ? `: "${detailDoc.reviewComment}"` : ''}. Rejected
                documents cannot be linked to activities, KPI measurements or report submissions; upload a corrected
                document as a new file or new version.
              </InfoNote>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={downloadingId === detailDoc.id}
                onClick={() => downloadDoc(detailDoc)}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-semibold text-[#1166A5] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> {downloadingId === detailDoc.id ? 'Downloading...' : 'Download'}
              </button>
              <button
                type="button"
                onClick={() => openNewVersion(detailDoc)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
              >
                <Replace className="h-3.5 w-3.5" /> New Version
              </button>
              <button
                type="button"
                onClick={() => { setDetailDoc(null); navigate('/department/evidence/upload'); }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1166A5] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#07518C]"
              >
                <UploadCloud className="h-3.5 w-3.5" /> Upload Another Document
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
