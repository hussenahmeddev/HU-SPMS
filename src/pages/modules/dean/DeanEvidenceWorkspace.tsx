import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FolderCheck,
  History,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn, TableFilterConfig } from '@/components/tables/DataTable';
import { DashboardSkeleton, EmptyState, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import type { EvidenceDocument } from '@/types/domain';
import {
  formatDate,
  InfoNote,
  MetricTile,
  ScopeEmpty,
  statusLabel,
  useDeanScope,
} from './DeanShared';

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'csv', 'txt'];
const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const fileExtension = (name: string): string => {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
};

const fileTypeLabel = (type: string): string => {
  const ext = fileExtension(type === '' ? '' : type);
  return ext ? ext.toUpperCase() : (type || 'FILE').slice(0, 12).toUpperCase();
};

export const DeanEvidenceWorkspace: React.FC<{ mode?: 'all' | 'pending' | 'verified' | 'rejected' | 'upload' }> = ({
  mode = 'all',
}) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { store, scope, isLoading, error, refetch } = useDeanScope();

  const [statusFilter] = useState<string>(mode === 'pending' || mode === 'verified' || mode === 'rejected' ? mode : 'all');
  const [detailDoc, setDetailDoc] = useState<EvidenceDocument | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    doc: EvidenceDocument;
    decision: 'verified' | 'rejected';
  } | null>(null);
  const [verifyComment, setVerifyComment] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifySaving, setVerifySaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(mode === 'upload');
  const [upTitle, setUpTitle] = useState('');
  const [upDescription, setUpDescription] = useState('');
  const [upNotes, setUpNotes] = useState('');
  const [upPeriod, setUpPeriod] = useState('');
  const [upUnitId, setUpUnitId] = useState('');
  const [upReportId, setUpReportId] = useState('');
  const [upObjectiveId, setUpObjectiveId] = useState('');
  const [upKpiId, setUpKpiId] = useState('');
  const [upActivityId, setUpActivityId] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upError, setUpError] = useState('');
  const [upSaving, setUpSaving] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const scopedEvidence = scope?.evidence || [];

  const docs = useMemo(() => {
    if (mode === 'pending') return scopedEvidence.filter((d) => d.verificationStatus === 'pending');
    if (mode === 'verified') return scopedEvidence.filter((d) => d.verificationStatus === 'verified');
    if (mode === 'rejected') return scopedEvidence.filter((d) => d.verificationStatus === 'rejected');
    return scopedEvidence;
  }, [mode, scopedEvidence]);

  if (isLoading || !store) return <DashboardSkeleton />;
  if (error) return <ErrorState message="Failed to load evidence and documents." onRetry={() => refetch()} />;
  if (!scope) return <ScopeEmpty />;

  const rootUnit = scope.root;
  const defaultUnitId = scope.rootId || scope.units[0]?.id || '';

  const unitName = (id: string) => store.orgUnits.find((u) => u.id === id)?.name || '—';
  const reportLabel = (id?: string) => {
    if (!id) return '';
    const report = store.reports.find((r) => r.id === id);
    return report ? `${report.code} · ${report.title}` : id;
  };
  const objectiveLabel = (id?: string) => {
    if (!id) return '';
    const objective = store.objectives.find((o) => o.id === id);
    return objective ? `${objective.code} · ${objective.title}` : id;
  };
  const kpiLabel = (id?: string) => {
    if (!id) return '';
    const kpi = store.kpis.find((k) => k.id === id);
    return kpi ? `${kpi.code} · ${kpi.title}` : id;
  };
  const activityLabel = (id?: string) => {
    if (!id) return '';
    const activity = scope.activities.find((a) => a.id === id);
    return activity ? activity.title : id;
  };

  const stat = useMemo(() => {
    const pending = scopedEvidence.filter((d) => d.verificationStatus === 'pending').length;
    const verified = scopedEvidence.filter((d) => d.verificationStatus === 'verified').length;
    const rejected = scopedEvidence.filter((d) => d.verificationStatus === 'rejected').length;
    return { pending, verified, rejected };
  }, [scopedEvidence]);

  const openVerify = (doc: EvidenceDocument, decision: 'verified' | 'rejected') => {
    setVerifyTarget({ doc, decision });
    setVerifyComment(doc.reviewComment || '');
    setVerifyError('');
  };

  const submitVerify = async () => {
    if (!verifyTarget || verifySaving) return;
    if (verifyTarget.decision === 'rejected' && verifyComment.trim().length < 5) {
      setVerifyError('A rejection comment (at least 5 characters) is required.');
      return;
    }
    setVerifySaving(true);
    setVerifyError('');
    try {
      await spmsService.verifyEvidence(
        verifyTarget.doc.id,
        verifyTarget.decision,
        user?.fullName || 'College Dean',
        verifyComment.trim() || undefined
      );
      notify({
        type: verifyTarget.decision === 'verified' ? 'success' : 'warning',
        title: verifyTarget.decision === 'verified' ? 'Evidence Verified' : 'Evidence Rejected',
        message:
          verifyTarget.decision === 'verified'
            ? `“${verifyTarget.doc.title}” was verified and accepted as supporting evidence.`
            : `“${verifyTarget.doc.title}” was rejected with comments and the department was notified.`,
      });
      if (detailDoc?.id === verifyTarget.doc.id) setDetailDoc(null);
      setVerifyTarget(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to record the verification decision.';
      setVerifyError(message);
      notify({ type: 'error', title: 'Verification Failed', message });
    } finally {
      setVerifySaving(false);
    }
  };

  const downloadDoc = async (doc: EvidenceDocument) => {
    setDownloadingId(doc.id);
    try {
      await spmsService.downloadEvidenceFile(doc.id);
      notify({
        type: 'success',
        title: 'Evidence Downloaded',
        message: `${doc.fileName} (v${doc.version || 1}) downloaded through secure access.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Download Failed',
        message: err instanceof Error ? err.message : 'Unable to download this document.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const openUpload = () => {
    setUpTitle('');
    setUpDescription('');
    setUpNotes('');
    setUpPeriod('');
    setUpUnitId(defaultUnitId);
    setUpReportId('');
    setUpObjectiveId('');
    setUpKpiId('');
    setUpActivityId('');
    setUpFile(null);
    setUpError('');
    setFileInputKey((k) => k + 1);
    setUploadOpen(true);
  };

  const handleFileChange = (file: File | null) => {
    setUpFile(file);
    if (!file) return;
    const ext = fileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setUpError(
        `Unsupported file type ".${ext || 'unknown'}". Allowed: ${ALLOWED_EXTENSIONS.join(', ').toUpperCase()}.`
      );
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUpError(`File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    setUpError('');
    if (!upTitle.trim()) setUpTitle(file.name.replace(/\.[^.]+$/, ''));
  };

  const submitUpload = async () => {
    if (upSaving) return;
    if (upTitle.trim().length < 3) {
      setUpError('Document title must be at least 3 characters.');
      return;
    }
    if (!scope.ids.has(upUnitId)) {
      setUpError('Select an organizational unit within your authorized scope.');
      return;
    }
    if (!upFile) {
      setUpError('Select a file to upload.');
      return;
    }
    const ext = fileExtension(upFile.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setUpError(`Unsupported file type ".${ext || 'unknown'}".`);
      return;
    }
    if (upFile.size > MAX_FILE_SIZE_BYTES) {
      setUpError(`File exceeds the ${MAX_FILE_SIZE_MB} MB size limit.`);
      return;
    }
    if (upReportId) {
      const report = store.reports.find((r) => r.id === upReportId);
      if (!report || !scope.ids.has(report.orgUnitId)) {
        setUpError('The linked performance report is outside your organizational scope.');
        return;
      }
    }
    if (upObjectiveId && !scope.objectives.some((o) => o.id === upObjectiveId)) {
      setUpError('The linked strategic objective is outside your organizational scope.');
      return;
    }
    if (upKpiId && !scope.kpis.some((k) => k.id === upKpiId)) {
      setUpError('The linked KPI is outside your organizational scope.');
      return;
    }
    if (upActivityId && !scope.activities.some((a) => a.id === upActivityId)) {
      setUpError('The linked activity is outside your organizational scope.');
      return;
    }
    setUpSaving(true);
    setUpError('');
    try {
      const created = await spmsService.uploadEvidence({
        title: upTitle.trim(),
        fileName: upFile.name,
        fileType: upFile.type || `${ext.toUpperCase()} document`,
        fileSizeKb: Math.max(1, Math.round(upFile.size / 1024)),
        orgUnitId: upUnitId,
        orgUnitName: unitName(upUnitId),
        reportId: upReportId || undefined,
        objectiveId: upObjectiveId || undefined,
        kpiId: upKpiId || undefined,
        activityId: upActivityId || undefined,
        periodLabel: upPeriod.trim() || undefined,
        description: upDescription.trim() || undefined,
        notes: upNotes.trim() || undefined,
        uploadedBy: user?.fullName || 'College Dean',
        file: upFile,
      });
      notify({
        type: 'success',
        title: 'Evidence Uploaded',
        message: `${created?.title || upTitle.trim()} was stored as version ${created?.version || 1} and is pending verification.`,
      });
      setUploadOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to upload the evidence document.';
      setUpError(message);
      notify({ type: 'error', title: 'Upload Failed', message });
    } finally {
      setUpSaving(false);
    }
  };

  const unitOptions = Array.from(new Set(docs.map((d) => d.orgUnitId))).map((id) => ({
    value: id,
    label: unitName(id),
  }));
  const periodOptions = Array.from(
    new Set(docs.map((d) => d.periodLabel).filter((p): p is string => Boolean(p)))
  ).map((p) => ({ value: p, label: p }));
  const statusOptions = Array.from(new Set(docs.map((d) => d.verificationStatus))).map((s) => ({
    value: s,
    label: statusLabel(s),
  }));

  const filters: TableFilterConfig<EvidenceDocument>[] = [
    {
      key: 'status',
      label: 'Verification Status',
      options: statusOptions,
      predicate: (d, v) => d.verificationStatus === v,
    },
    {
      key: 'unit',
      label: 'Organizational Unit',
      options: unitOptions,
      predicate: (d, v) => d.orgUnitId === v,
    },
    {
      key: 'period',
      label: 'Period',
      options: periodOptions,
      predicate: (d, v) => (d.periodLabel || '') === v,
    },
    {
      key: 'link',
      label: 'Linked Record Type',
      options: [
        { value: 'report', label: 'Performance Report' },
        { value: 'objective', label: 'Strategic Objective' },
        { value: 'kpi', label: 'KPI' },
        { value: 'activity', label: 'Activity' },
      ],
      predicate: (d, v) => {
        if (v === 'report') return Boolean(d.reportId);
        if (v === 'objective') return Boolean(d.objectiveId);
        if (v === 'kpi') return Boolean(d.kpiId);
        return Boolean(d.activityId);
      },
    },
  ];

  const columns: TableColumn<EvidenceDocument>[] = [
    {
      key: 'document',
      header: 'Document',
      accessor: (d) => `${d.title} ${d.fileName} ${d.uploadedBy}`,
      render: (d) => (
        <div>
          <p className="font-bold text-[#12324D]">{d.title}</p>
          <p className="text-[11px] text-[#64748B]">
            {d.fileName} · {d.fileSizeKb} KB · v{d.version || 1}
          </p>
          <p className="text-[10px] text-[#94A3B8]">
            {d.uploadedBy} · {formatDate(d.uploadedAt)}
          </p>
        </div>
      ),
    },
    {
      key: 'unit',
      header: 'Unit / Period',
      accessor: (d) => `${d.orgUnitName} ${d.periodLabel || ''}`,
      render: (d) => (
        <div className="text-[11px]">
          <p className="font-semibold text-[#12324D]">{unitName(d.orgUnitId) || d.orgUnitName}</p>
          <p className="text-[#64748B]">{d.periodLabel || 'No period specified'}</p>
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
              <li key={l} className="truncate" title={l}>• {l}</li>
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
          {d.verifiedBy && (
            <p className="mt-1 text-[10px] text-[#64748B]">
              {d.verifiedBy} · {formatDate(d.verifiedAt)}
            </p>
          )}
          {d.reviewComment && (
            <p className="mt-0.5 max-w-[180px] truncate text-[10px] italic text-[#64748B]" title={d.reviewComment}>
              “{d.reviewComment}”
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
        <div className="flex max-w-[240px] flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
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
          {d.verificationStatus !== 'verified' && d.verificationStatus !== 'missing' && (
            <>
              <button
                type="button"
                onClick={() => openVerify(d, 'verified')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3 w-3" /> Verify
              </button>
              <button
                type="button"
                onClick={() => openVerify(d, 'rejected')}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
              >
                <XCircle className="h-3 w-3" /> Reject
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const detailLinks = detailDoc
    ? [
        detailDoc.reportId ? `Performance Report: ${reportLabel(detailDoc.reportId)}` : '',
        detailDoc.objectiveId ? `Strategic Objective: ${objectiveLabel(detailDoc.objectiveId)}` : '',
        detailDoc.kpiId ? `KPI: ${kpiLabel(detailDoc.kpiId)}` : '',
        detailDoc.activityId ? `Activity: ${activityLabel(detailDoc.activityId)}` : '',
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            Evidence &amp; Documents —{' '}
            {mode === 'pending' && 'Pending Verification'}
            {mode === 'verified' && 'Verified Evidence'}
            {mode === 'rejected' && 'Rejected Evidence'}
            {(mode === 'all' || mode === 'upload') && 'Central Repository'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Centralized evidence for {scope.root?.name || 'your unit'} and subordinate units. Organize by objective,
            KPI, activity and period; verify or reject with comments; track versions and download securely.
          </p>
        </div>
        <button
          type="button"
          onClick={openUpload}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
        >
          <UploadCloud className="h-4 w-4" /> Upload Evidence
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Documents in Scope" value={scopedEvidence.length} tone="blue" />
        <MetricTile label="Pending Verification" value={stat.pending} tone="amber" />
        <MetricTile label="Verified" value={stat.verified} tone="emerald" />
        <MetricTile label="Rejected" value={stat.rejected} tone={stat.rejected ? 'rose' : 'purple'} />
      </div>

      <InfoNote>
        Access is restricted to your assigned college/directorate and authorized subordinate units. Documents outside
        your scope are never returned by the backend or shown here. Uploads are validated by type (PDF, Office, images,
        CSV, TXT) and size (maximum {MAX_FILE_SIZE_MB} MB). Re-uploading with the same title for the same unit and
        report creates a new version while preserving prior versions.
      </InfoNote>

      {docs.length === 0 ? (
        <EmptyState
          title="No evidence documents in this view"
          description={
            mode === 'pending'
              ? 'No evidence documents are awaiting verification.'
              : mode === 'verified'
                ? 'No verified evidence documents yet.'
                : mode === 'rejected'
                  ? 'No rejected evidence documents.'
                  : 'Upload supporting evidence to get started.'
          }
        />
      ) : (
        <DataTable
          data={docs}
          columns={columns}
          rowKey={(d) => d.id}
          filters={filters}
          searchPlaceholder="Search evidence by title, file name, owner, unit, period or linked record..."
          exportFilename={`dean-evidence-${statusFilter}`}
          pageSize={8}
          onRowClick={(d) => setDetailDoc(d)}
          emptyTitle="No matching evidence documents"
          emptyDescription="Try clearing your search or adjusting filter selections."
        />
      )}

      {/* ---------------- Detail Modal ---------------- */}
      <Modal
        open={Boolean(detailDoc)}
        onClose={() => setDetailDoc(null)}
        title={detailDoc ? detailDoc.title : ''}
        subtitle={detailDoc ? `${detailDoc.fileName} · Version ${detailDoc.version || 1} · ${unitName(detailDoc.orgUnitId)}` : undefined}
        size="lg"
      >
        {detailDoc && (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={detailDoc.verificationStatus} />
              <span className="text-[11px] text-[#64748B]">
                {detailDoc.fileType} · {detailDoc.fileSizeKb} KB · uploaded {formatDate(detailDoc.uploadedAt)} by{' '}
                {detailDoc.uploadedBy}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Organizational Unit</p>
                <p className="mt-1 font-bold text-[#12324D]">{unitName(detailDoc.orgUnitId) || detailDoc.orgUnitName}</p>
                <p className="mt-1 text-[#64748B]">Period: {detailDoc.periodLabel || 'Not specified'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="font-semibold text-[#64748B]">Verification Record</p>
                {detailDoc.verifiedBy ? (
                  <>
                    <p className="mt-1 text-[#12324D]">{detailDoc.verifiedBy} · {formatDate(detailDoc.verifiedAt)}</p>
                    <p className="italic text-[#475569]">{detailDoc.reviewComment ? `“${detailDoc.reviewComment}”` : 'No comment recorded.'}</p>
                  </>
                ) : (
                  <p className="mt-1 text-[#64748B]">Not yet verified.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 text-[11px]">
              <p className="font-semibold text-[#64748B]">Linked Records</p>
              {detailLinks.length ? (
                <ul className="mt-1.5 space-y-1 text-[#12324D]">
                  {detailLinks.map((l) => (
                    <li key={l}>• {l}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#64748B]">This document is not linked to a report, objective, KPI or activity.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-bold text-[#12324D]">Description</p>
              <p className="mt-1 whitespace-pre-wrap text-[11px] text-[#475569]">
                {detailDoc.description || 'No description provided.'}
              </p>
              {detailDoc.notes && (
                <>
                  <p className="mt-2 text-[11px] font-bold text-[#12324D]">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] text-[#475569]">{detailDoc.notes}</p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#12324D]">
                <History className="h-3.5 w-3.5" /> Version History ({1 + (detailDoc.versionHistory?.length || 0)})
              </p>
              <ul className="mt-2 space-y-1.5 text-[11px]">
                <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5">
                  <span className="font-semibold text-[#12324D]">
                    v{detailDoc.version || 1} (current) · {detailDoc.fileName}
                  </span>
                  <span className="text-[#64748B]">
                    {detailDoc.uploadedBy} · {formatDate(detailDoc.uploadedAt)}
                  </span>
                </li>
                {(detailDoc.versionHistory || [])
                  .slice()
                  .sort((a, b) => b.version - a.version)
                  .map((v) => (
                    <li
                      key={`${v.version}-${v.fileName}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                    >
                      <span className="text-[#12324D]">
                        v{v.version} · {v.fileName}
                      </span>
                      <span className="text-[#64748B]">
                        {v.uploadedBy} · {formatDate(v.uploadedAt)}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={downloadingId === detailDoc.id}
                onClick={() => downloadDoc(detailDoc)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-semibold disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" /> {downloadingId === detailDoc.id ? 'Downloading...' : 'Download File'}
              </button>
              {detailDoc.verificationStatus !== 'verified' && detailDoc.verificationStatus !== 'missing' && (
                <>
                  <button
                    type="button"
                    onClick={() => { const d = detailDoc; setDetailDoc(null); openVerify(d, 'rejected'); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => { const d = detailDoc; setDetailDoc(null); openVerify(d, 'verified'); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-3 py-2 text-[11px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify Document
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Verify / Reject Modal ---------------- */}
      <Modal
        open={Boolean(verifyTarget)}
        onClose={() => {
          if (!verifySaving) setVerifyTarget(null);
        }}
        title={verifyTarget?.decision === 'verified' ? 'Verify Evidence Document' : 'Reject Evidence Document'}
        subtitle={verifyTarget ? `${verifyTarget.doc.title} · ${unitName(verifyTarget.doc.orgUnitId)}` : undefined}
        size="md"
      >
        {verifyTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVerifyTarget({ ...verifyTarget, decision: 'verified' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  verifyTarget.decision === 'verified'
                    ? 'border-[#16A36A] bg-emerald-50 text-[#16A36A]'
                    : 'border-slate-200 text-[#64748B]'
                }`}
              >
                Verify
              </button>
              <button
                type="button"
                onClick={() => setVerifyTarget({ ...verifyTarget, decision: 'rejected' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  verifyTarget.decision === 'rejected'
                    ? 'border-[#DC4652] bg-rose-50 text-[#DC4652]'
                    : 'border-slate-200 text-[#64748B]'
                }`}
              >
                Reject
              </button>
            </div>
            <InfoNote tone={verifyTarget.decision === 'rejected' ? 'warning' : 'info'}>
              {verifyTarget.decision === 'verified'
                ? 'Verification records you as the verifier with a timestamp and accepts the document as valid supporting evidence.'
                : 'Rejection requires a clear comment explaining the deficiency; the department focal person is notified to correct and re-upload.'}
            </InfoNote>
            <div>
              <label htmlFor="dean-evidence-comment" className="mb-1 block text-xs font-semibold">
                {verifyTarget.decision === 'rejected' ? 'Rejection Comment *' : 'Verification Comment'}
              </label>
              <textarea
                id="dean-evidence-comment"
                rows={3}
                value={verifyComment}
                onChange={(e) => setVerifyComment(e.target.value)}
                placeholder={
                  verifyTarget.decision === 'rejected'
                    ? 'Describe the issue and what must be corrected (minimum 5 characters)...'
                    : 'Optional verification remarks...'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            {verifyError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
                {verifyError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={verifySaving}
                onClick={() => setVerifyTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifySaving}
                onClick={submitVerify}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  verifyTarget.decision === 'verified'
                    ? 'bg-[#16A36A] hover:bg-emerald-700'
                    : 'bg-[#DC4652] hover:bg-rose-700'
                }`}
              >
                {verifySaving ? 'Recording...' : verifyTarget.decision === 'verified' ? 'Verify Document' : 'Reject Document'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ---------------- Upload Modal ---------------- */}
      <Modal
        open={uploadOpen}
        onClose={() => {
          if (!upSaving) setUploadOpen(false);
        }}
        title="Upload Supporting Evidence"
        subtitle={`Stored under ${rootUnit?.name || 'your organizational unit'} and its authorized units`}
        size="lg"
      >
        <div className="max-h-[72vh] space-y-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="dean-ev-title" className="mb-1 block text-xs font-semibold">Document Title *</label>
              <input
                id="dean-ev-title"
                value={upTitle}
                onChange={(e) => setUpTitle(e.target.value)}
                placeholder="e.g. Q2 Software Engineering Lab Attendance Register"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="dean-ev-file" className="mb-1 block text-xs font-semibold">Select File *</label>
              <input
                key={fileInputKey}
                id="dean-ev-file"
                type="file"
                accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',')}
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Allowed: {ALLOWED_EXTENSIONS.join(', ').toUpperCase()} · maximum {MAX_FILE_SIZE_MB} MB.
                {upFile ? ` Selected: ${upFile.name} (${Math.max(1, Math.round(upFile.size / 1024))} KB)` : ''}
              </p>
            </div>
            <div>
              <label htmlFor="dean-ev-unit" className="mb-1 block text-xs font-semibold">Organizational Unit *</label>
              <select
                id="dean-ev-unit"
                value={upUnitId || defaultUnitId}
                onChange={(e) => setUpUnitId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                {scope.units.map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name} ({unit.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dean-ev-period" className="mb-1 block text-xs font-semibold">Reporting Period</label>
              <input
                id="dean-ev-period"
                value={upPeriod}
                onChange={(e) => setUpPeriod(e.target.value)}
                placeholder="e.g. FY 2026/27 Quarter 2"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="dean-ev-report" className="mb-1 block text-xs font-semibold">Link to Performance Report</label>
              <select
                id="dean-ev-report"
                value={upReportId}
                onChange={(e) => setUpReportId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.reports.map((r) => (
                  <option key={r.id} value={r.id}>{r.code} · {r.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dean-ev-objective" className="mb-1 block text-xs font-semibold">Link to Strategic Objective</label>
              <select
                id="dean-ev-objective"
                value={upObjectiveId}
                onChange={(e) => setUpObjectiveId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.objectives.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} · {o.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dean-ev-kpi" className="mb-1 block text-xs font-semibold">Link to KPI</label>
              <select
                id="dean-ev-kpi"
                value={upKpiId}
                onChange={(e) => setUpKpiId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.kpis.map((k) => (
                  <option key={k.id} value={k.id}>{k.code} · {k.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dean-ev-activity" className="mb-1 block text-xs font-semibold">Link to Activity</label>
              <select
                id="dean-ev-activity"
                value={upActivityId}
                onChange={(e) => setUpActivityId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.activities.map((a) => (
                  <option key={a.id} value={a.id}>{a.title} ({a.orgUnitName})</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="dean-ev-desc" className="mb-1 block text-xs font-semibold">Description</label>
              <textarea
                id="dean-ev-desc"
                rows={2}
                value={upDescription}
                onChange={(e) => setUpDescription(e.target.value)}
                placeholder="Describe what this evidence demonstrates and how it supports the linked objective/KPI/activity..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="dean-ev-notes" className="mb-1 block text-xs font-semibold">Notes</label>
              <input
                id="dean-ev-notes"
                value={upNotes}
                onChange={(e) => setUpNotes(e.target.value)}
                placeholder="Optional internal notes (owner, location, reference number)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {upError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
              {upError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={upSaving}
              onClick={() => setUploadOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={upSaving}
              onClick={submitUpload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              <FileText className="h-3.5 w-3.5" />
              {upSaving ? 'Uploading...' : 'Upload Evidence'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
