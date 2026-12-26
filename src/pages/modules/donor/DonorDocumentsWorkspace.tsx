import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { EvidenceDocument } from '@/types/domain';
import { useDonorScope } from './DonorShared';

export const DONOR_DOCUMENT_CATEGORIES = [
  'Donor Agreements',
  'Funding Agreements',
  'Project Proposals',
  'Approved Project Plans',
  'Approved Budgets',
  'Budget Revisions',
  'Financial Documents',
  'Procurement Documents',
  'Invoices and Receipts',
  'Progress Reports',
  'Deliverables',
  'Monitoring and Evaluation Documents',
  'Completion and Closure Reports',
  'Other Supporting Evidence',
] as const;

export const DonorDocumentsWorkspace: React.FC = () => {
  const { user, canCreate, canReview, canExport } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [projectFilter, setProjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confidentialFilter, setConfidentialFilter] = useState('all');
  const [uploadModal, setUploadModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<EvidenceDocument | null>(null);
  const [reuploadTarget, setReuploadTarget] = useState<EvidenceDocument | null>(null);
  const [saving, setSaving] = useState(false);

  // Upload form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(DONOR_DOCUMENT_CATEGORIES[0]);
  const [projectId, setProjectId] = useState('');
  const [donorId, setDonorId] = useState('');
  const [activityId, setActivityId] = useState('');
  const [milestone, setMilestone] = useState('');
  const [reportId, setReportId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('2026-Q2');
  const [isConfidential, setIsConfidential] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fallbackFileName, setFallbackFileName] = useState('');
  const [fallbackFileSizeKb, setFallbackFileSizeKb] = useState('420');

  useEffect(() => {
    if (scope?.projects.length && !projectId) {
      setProjectId(scope.projects[0].id);
      setDonorId(scope.projects[0].donorId);
    }
  }, [scope?.projects, projectId]);

  if (error) return <ErrorState message="Failed to load project documents." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const isCoordinator = user?.role === 'DONOR_COORDINATOR';
  const filteredDocs = scope.documents.filter((doc) => {
    if (projectFilter !== 'all' && doc.projectId !== projectFilter) return false;
    if (categoryFilter !== 'all' && (doc.category || 'Other Supporting Evidence') !== categoryFilter) {
      return false;
    }
    if (statusFilter !== 'all' && doc.verificationStatus !== statusFilter) return false;
    if (confidentialFilter === 'confidential' && !doc.isConfidential) return false;
    if (confidentialFilter === 'standard' && doc.isConfidential) return false;
    return true;
  });

  const projectCode = (pid?: string) =>
    scope.projects.find((p) => p.id === pid)?.code || (pid ? pid : 'Portfolio');
  const donorName = (did?: string) =>
    scope.donors.find((d) => d.id === did)?.name || '';

  const openNewUpload = (baseDoc?: EvidenceDocument) => {
    if (baseDoc) {
      setReuploadTarget(baseDoc);
      setTitle(baseDoc.title);
      setCategory(baseDoc.category || 'Other Supporting Evidence');
      setProjectId(baseDoc.projectId || scope.projects[0]?.id || '');
      setDonorId(baseDoc.donorId || '');
      setActivityId(baseDoc.activityId || '');
      setMilestone(baseDoc.milestone || '');
      setReportId(baseDoc.reportId || '');
      setPeriodLabel(baseDoc.periodLabel || '2026-Q2');
      setIsConfidential(Boolean(baseDoc.isConfidential));
      setNotes(`Updated version v${(baseDoc.version || 1) + 1}`);
    } else {
      setReuploadTarget(null);
      setTitle('');
      setCategory(DONOR_DOCUMENT_CATEGORIES[0]);
      setProjectId(scope.projects[0]?.id || '');
      setDonorId(scope.projects[0]?.donorId || '');
      setActivityId('');
      setMilestone('');
      setReportId('');
      setPeriodLabel('2026-Q2');
      setIsConfidential(false);
      setNotes('');
    }
    setSelectedFile(null);
    setFallbackFileName('');
    setFallbackFileSizeKb('420');
    setUploadModal(true);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = scope.projects.find((p) => p.id === projectId);
    const effectiveName = selectedFile?.name || fallbackFileName.trim();
    if (!effectiveName) {
      notify({
        type: 'error',
        title: 'File Required',
        message: 'Select a file or provide a valid document filename (.pdf, .docx, .xlsx, .png, .jpg).',
      });
      return;
    }
    const ext = effectiveName.split('.').pop()?.toUpperCase() || 'PDF';
    const nextVersion = reuploadTarget ? (reuploadTarget.version || 1) + 1 : 1;
    const versionHistory = reuploadTarget
      ? [
          ...(reuploadTarget.versionHistory || [
            {
              version: reuploadTarget.version || 1,
              fileName: reuploadTarget.fileName,
              uploadedAt: reuploadTarget.uploadedAt,
              uploadedBy: reuploadTarget.uploadedBy,
              notes: reuploadTarget.notes,
            },
          ]),
          {
            version: nextVersion,
            fileName: effectiveName,
            uploadedAt: new Date().toISOString().slice(0, 10),
            uploadedBy: user?.fullName || 'Coordinator',
            notes: notes.trim() || undefined,
          },
        ]
      : undefined;

    setSaving(true);
    try {
      await spmsService.uploadEvidence({
        title: title.trim(),
        fileName: effectiveName,
        fileType: ext,
        fileSizeKb: selectedFile ? Math.max(1, Math.ceil(selectedFile.size / 1024)) : Number(fallbackFileSizeKb || 300),
        orgUnitId: project?.orgUnitId || user?.orgUnitId || 'org-grants',
        orgUnitName: project?.orgUnitName || 'Research & Extension Directorate',
        projectId: projectId || undefined,
        donorId: donorId || project?.donorId || undefined,
        category,
        isConfidential,
        activityId: activityId || undefined,
        milestone: milestone.trim() || undefined,
        reportId: reportId || undefined,
        periodLabel: periodLabel.trim() || undefined,
        notes: notes.trim() || undefined,
        uploadedBy: user?.fullName || 'Donor Project Coordinator',
        version: nextVersion,
        versionHistory,
        file: selectedFile || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: 'Document Saved',
        message: reuploadTarget ? `Uploaded document version v${nextVersion}.` : 'Document uploaded to secure repository.',
      });
      setUploadModal(false);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Upload Failed',
        message: (err as Error).message || 'Failed to upload document.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (doc: EvidenceDocument) => {
    try {
      await spmsService.downloadEvidenceFile(doc.id);
      notify({ type: 'success', title: 'Download Prepared', message: `Prepared download for ${doc.fileName}.` });
    } catch (err) {
      notify({ type: 'error', title: 'Download Failed', message: (err as Error).message || 'Unable to download document.' });
    }
  };

  const handleVerify = async (doc: EvidenceDocument, status: 'verified' | 'rejected') => {
    try {
      await spmsService.verifyEvidence(
        doc.id,
        status,
        status === 'verified' ? 'Verified in institutional repository.' : 'Returned for replacement.'
      );
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({ type: 'success', title: 'Verification Updated', message: `Document marked ${status}.` });
    } catch (err) {
      notify({ type: 'error', title: 'Verification Failed', message: (err as Error).message || 'Verification failed.' });
    }
  };

  const columns: TableColumn<EvidenceDocument>[] = [
    {
      key: 'title',
      header: 'Document Title & Category',
      accessor: (r) => `${r.title} ${r.category || ''} ${r.fileName}`,
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5">
            {r.isConfidential && (
              <span title="Confidential Agreement / Financial Document">
                <Lock className="h-3.5 w-3.5 text-amber-600" />
              </span>
            )}
            <p className="font-bold text-[#12324D]">{r.title}</p>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
              v{r.version || 1}
            </span>
          </div>
          <p className="text-[11px] text-[#64748B]">
            {r.category || 'Other Supporting Evidence'} · {r.fileName} ({r.fileType}, {r.fileSizeKb} KB)
          </p>
        </div>
      ),
    },
    {
      key: 'linkage',
      header: 'Project / Donor Link',
      accessor: (r) => `${projectCode(r.projectId)} ${donorName(r.donorId)}`,
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-[#12324D]">{projectCode(r.projectId)}</p>
          <p className="text-[11px] text-[#64748B]">
            {donorName(r.donorId) || r.orgUnitName}
            {r.milestone ? ` · ${r.milestone}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'uploaded',
      header: 'Uploaded By',
      accessor: (r) => `${r.uploadedBy} ${r.uploadedAt}`,
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-[#12324D]">{r.uploadedBy}</p>
          <p className="text-[11px] text-[#64748B]">{r.uploadedAt}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Verification',
      accessor: (r) => r.verificationStatus,
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPreviewDoc(r)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
          >
            <Eye className="h-3 w-3" /> Preview
          </button>
          <button
            type="button"
            onClick={() => handleDownload(r)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-blue-50"
          >
            <Download className="h-3 w-3" /> Download
          </button>
          {canCreate('evidence') && (
            <button
              type="button"
              onClick={() => openNewUpload(r)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" /> New Version
            </button>
          )}
          {!isCoordinator && canReview('evidence') && r.verificationStatus === 'pending' && (
            <button
              type="button"
              onClick={() => handleVerify(r, 'verified')}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3 w-3" /> Verify
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1166A5]">
            Project Documents · Secure Repository
          </span>
          <h2 className="mt-1 text-xl font-bold text-[#12324D]">
            Donor Agreements, Financial Vouchers & Supporting Evidence
          </h2>
          <p className="text-xs text-[#64748B]">
            Role-scoped repository across 14 institutional document categories with version tracking, confidentiality controls, and verification status.
          </p>
        </div>
        {canCreate('evidence') && (
          <button
            type="button"
            onClick={() => openNewUpload()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82]"
          >
            <Plus className="h-4 w-4" /> Upload Document
          </button>
        )}
      </div>

      {/* Category & Project Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-[#12324D]"
        >
          <option value="all">All Authorized Projects ({scope.projects.length})</option>
          {scope.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.title}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-[#12324D]"
        >
          <option value="all">All 14 Document Categories</option>
          {DONOR_DOCUMENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by verification status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-[#12324D]"
        >
          <option value="all">All Verification Statuses</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending Verification</option>
          <option value="rejected">Rejected / Returned</option>
        </select>

        <select
          aria-label="Filter by confidentiality"
          value={confidentialFilter}
          onChange={(e) => setConfidentialFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-[#12324D]"
        >
          <option value="all">All Access Tiers</option>
          <option value="confidential">Confidential Only</option>
          <option value="standard">Standard Project Documents</option>
        </select>
      </div>

      {/* Category Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Total Documents</p>
          <p className="mt-1 text-xl font-bold text-[#12324D]">{filteredDocs.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-emerald-700">Verified</p>
          <p className="mt-1 text-xl font-bold text-[#12324D]">
            {filteredDocs.filter((d) => d.verificationStatus === 'verified').length}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-amber-700">Pending Review</p>
          <p className="mt-1 text-xl font-bold text-[#12324D]">
            {filteredDocs.filter((d) => d.verificationStatus === 'pending').length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 shadow-card">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">Confidential Files</p>
          <p className="mt-1 text-xl font-bold text-[#12324D]">
            {filteredDocs.filter((d) => d.isConfidential).length}
          </p>
        </div>
      </div>

      <DataTable
        data={filteredDocs}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Search document title, file name, category, uploader..."
        exportFilename="donor-project-documents"
        canExportData={canExport('evidence')}
      />

      {/* Upload / Version Modal */}
      <Modal
        open={uploadModal}
        onClose={() => setUploadModal(false)}
        title={reuploadTarget ? `Upload New Version (${reuploadTarget.title})` : 'Upload Project Document'}
        subtitle="Allowed formats: PDF, DOCX, XLSX, CSV, PNG, JPG (max 25 MB)"
        size="lg"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Document Title *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., USAID Q2 Verified Financial Voucher Bundle"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Document Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {DONOR_DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Linked Project *</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  const found = scope.projects.find((p) => p.id === e.target.value);
                  if (found) setDonorId(found.donorId);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {scope.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Linked Donor Partner</label>
              <select
                value={donorId}
                onChange={(e) => setDonorId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Auto from project</option>
                {scope.donors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Linked Activity (optional)</label>
              <select
                value={activityId}
                onChange={(e) => setActivityId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.activities
                  .filter((a) => !projectId || a.projectId === projectId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Linked Report (optional)</label>
              <select
                value={reportId}
                onChange={(e) => setReportId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {scope.reports
                  .filter((r) => !projectId || r.projectId === projectId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.title}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Milestone Reference</label>
              <input
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                placeholder="e.g., Lab Commissioning Milestone 3"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Reporting Period</label>
              <input
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">
              Select File to Upload
            </label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setSelectedFile(file);
                if (file) setFallbackFileName(file.name);
              }}
              className="block w-full text-xs text-slate-600"
            />
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={fallbackFileName}
                onChange={(e) => setFallbackFileName(e.target.value)}
                placeholder="Or enter validated file name (e.g., agreement-v2.pdf)"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={1}
                value={fallbackFileSizeKb}
                onChange={(e) => setFallbackFileSizeKb(e.target.value)}
                placeholder="Size in KB"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs font-medium text-amber-900">
            <input
              type="checkbox"
              checked={isConfidential}
              onChange={(e) => setIsConfidential(e.target.checked)}
            />
            Mark as Confidential (restricts access to authorized project coordinator, executive leadership, SPDO, and internal auditors)
          </label>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Document Notes / Description</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {saving ? 'Uploading...' : 'Save Document'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview & Version History Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || 'Document Preview'}
        subtitle={`${previewDoc?.category || 'Document'} · Version v${previewDoc?.version || 1}`}
        size="lg"
      >
        {previewDoc && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <span className="text-[#64748B]">File Name:</span>{' '}
                <strong className="text-[#12324D]">{previewDoc.fileName}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">Type & Size:</span>{' '}
                <strong className="text-[#12324D]">
                  {previewDoc.fileType} · {previewDoc.fileSizeKb} KB
                </strong>
              </div>
              <div>
                <span className="text-[#64748B]">Project:</span>{' '}
                <strong className="text-[#12324D]">{projectCode(previewDoc.projectId)}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">Donor:</span>{' '}
                <strong className="text-[#12324D]">{donorName(previewDoc.donorId) || 'N/A'}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">Uploaded By:</span>{' '}
                <strong className="text-[#12324D]">
                  {previewDoc.uploadedBy} ({previewDoc.uploadedAt})
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#64748B]">Status:</span>
                <StatusBadge status={previewDoc.verificationStatus} />
                {previewDoc.isConfidential && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    <ShieldCheck className="h-3 w-3" /> Confidential
                  </span>
                )}
              </div>
            </div>

            {previewDoc.notes && (
              <div className="rounded-xl border border-slate-200 p-3 text-xs text-[#12324D]">
                <p className="font-semibold text-[#64748B]">Notes</p>
                <p className="mt-1">{previewDoc.notes}</p>
              </div>
            )}

            {previewDoc.reviewComment && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-[#12324D]">
                <p className="font-semibold text-emerald-800">Reviewer Verification Notes</p>
                <p className="mt-1">{previewDoc.reviewComment}</p>
              </div>
            )}

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#12324D]">
                <FileText className="h-3.5 w-3.5 text-[#1166A5]" /> Document Version History
              </h4>
              <div className="space-y-1.5">
                {(
                  previewDoc.versionHistory || [
                    {
                      version: previewDoc.version || 1,
                      fileName: previewDoc.fileName,
                      uploadedAt: previewDoc.uploadedAt,
                      uploadedBy: previewDoc.uploadedBy,
                      notes: previewDoc.notes,
                    },
                  ]
                ).map((vh) => (
                  <div
                    key={`${vh.version}-${vh.fileName}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#1166A5]">v{vh.version}</span>{' '}
                      <span className="font-semibold text-[#12324D]">{vh.fileName}</span>
                      {vh.notes && <span className="text-[#64748B]"> · {vh.notes}</span>}
                    </div>
                    <span className="text-[11px] text-[#64748B]">
                      {vh.uploadedBy} · {vh.uploadedAt}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownload(previewDoc)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82]"
              >
                <Download className="h-3.5 w-3.5" /> Download Authorized Copy
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
