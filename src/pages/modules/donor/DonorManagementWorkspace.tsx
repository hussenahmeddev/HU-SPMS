import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Eye,
  Globe,
  Handshake,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { DonorOrganization } from '@/types/domain';
import { formatMoney, useDonorScope } from './DonorShared';

type DonorMode = 'all' | 'add' | 'details';

interface DonorFormState {
  code: string;
  name: string;
  category: string;
  country: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  focusArea: string;
  agreementReference: string;
  agreementStartDate: string;
  agreementEndDate: string;
  reportingRequirements: string;
  communicationNotes: string;
  currency: string;
  totalCommittedEtb: string;
}

const EMPTY_FORM: DonorFormState = {
  code: '',
  name: '',
  category: 'Multilateral',
  country: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  website: '',
  focusArea: '',
  agreementReference: '',
  agreementStartDate: '',
  agreementEndDate: '',
  reportingRequirements: '',
  communicationNotes: '',
  currency: 'ETB',
  totalCommittedEtb: '25000000',
};

const DONOR_CATEGORIES = ['Multilateral', 'Bilateral Agency', 'Foundation', 'International NGO', 'Corporate Partner'];

export const DonorManagementWorkspace: React.FC<{ mode?: DonorMode }> = ({ mode = 'all' }) => {
  const { canCreate, canUpdate, canExport } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { store, scope, isLoading, error, refetch } = useDonorScope();

  const [selectedDonorId, setSelectedDonorId] = useState<string>(searchParams.get('donor') || '');
  const [modalOpen, setModalOpen] = useState(mode === 'add');
  const [editingDonor, setEditingDonor] = useState<DonorOrganization | null>(null);
  const [form, setForm] = useState<DonorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode === 'add') {
      setEditingDonor(null);
      setForm(EMPTY_FORM);
      setModalOpen(true);
    }
  }, [mode]);

  useEffect(() => {
    const paramDonor = searchParams.get('donor');
    if (paramDonor) setSelectedDonorId(paramDonor);
    else if (scope?.donors.length && !scope.donors.some((d) => d.id === selectedDonorId)) {
      setSelectedDonorId(scope.donors[0].id);
    }
  }, [searchParams, scope?.donors, selectedDonorId]);

  if (error) return <ErrorState message="Failed to load donor organizations." onRetry={() => refetch()} />;
  if (isLoading || !store || !scope) return <DashboardSkeleton />;

  const openCreateModal = () => {
    setEditingDonor(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (donor: DonorOrganization) => {
    setEditingDonor(donor);
    setForm({
      code: donor.code,
      name: donor.name,
      category: donor.category || 'Multilateral',
      country: donor.country,
      contactPerson: donor.contactPerson,
      email: donor.email,
      phone: donor.phone || '',
      address: donor.address || '',
      website: donor.website || '',
      focusArea: donor.focusArea,
      agreementReference: donor.agreementReference || '',
      agreementStartDate: donor.agreementStartDate || '',
      agreementEndDate: donor.agreementEndDate || '',
      reportingRequirements: donor.reportingRequirements || '',
      communicationNotes: donor.communicationNotes || '',
      currency: donor.currency || 'ETB',
      totalCommittedEtb: String(donor.totalCommittedEtb || 0),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      if (editingDonor) {
        await spmsService.updateDonor(editingDonor.id, {
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          category: form.category,
          country: form.country.trim(),
          contactPerson: form.contactPerson.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          address: form.address.trim() || undefined,
          website: form.website.trim() || undefined,
          focusArea: form.focusArea.trim(),
          agreementReference: form.agreementReference.trim() || undefined,
          agreementStartDate: form.agreementStartDate || undefined,
          agreementEndDate: form.agreementEndDate || undefined,
          reportingRequirements: form.reportingRequirements.trim() || undefined,
          communicationNotes: form.communicationNotes.trim() || undefined,
          currency: form.currency,
          totalCommittedEtb: Number(form.totalCommittedEtb || 0),
        });
        notify({ type: 'success', title: 'Donor Profile Updated', message: form.name });
      } else {
        const created = await spmsService.createDonor({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          category: form.category,
          country: form.country.trim() || 'International',
          contactPerson: form.contactPerson.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          address: form.address.trim() || undefined,
          website: form.website.trim() || undefined,
          focusArea: form.focusArea.trim() || 'Institutional Capacity & Research',
          agreementReference: form.agreementReference.trim() || undefined,
          agreementStartDate: form.agreementStartDate || undefined,
          agreementEndDate: form.agreementEndDate || undefined,
          reportingRequirements: form.reportingRequirements.trim() || undefined,
          communicationNotes: form.communicationNotes.trim() || undefined,
          currency: form.currency,
          totalCommittedEtb: Number(form.totalCommittedEtb || 0),
          activeProjectsCount: 0,
          status: 'active',
        });
        setSelectedDonorId(created.id);
        notify({ type: 'success', title: 'Donor Registered', message: `${created.code}: ${created.name}` });
      }
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      setModalOpen(false);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Save Donor',
        message: err instanceof Error ? err.message : 'Check donor fields for duplicates or invalid dates.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (donor: DonorOrganization) => {
    const next = donor.status === 'inactive' ? 'active' : 'inactive';
    try {
      await spmsService.setDonorStatus(donor.id, next);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: `Donor ${next === 'active' ? 'Activated' : 'Deactivated'}`,
        message: donor.name,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Status Change Blocked',
        message: err instanceof Error ? err.message : 'Unable to update donor status.',
      });
    }
  };

  const selectedDonor = scope.donors.find((d) => d.id === selectedDonorId) || scope.donors[0] || null;
  const donorProjects = selectedDonor
    ? scope.projects.filter((p) => p.donorId === selectedDonor.id)
    : [];
  const donorDocs = selectedDonor
    ? scope.documents.filter((d) => d.donorId === selectedDonor.id)
    : [];

  const columns: TableColumn<DonorOrganization>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'name',
      header: 'Donor Partner & Category',
      accessor: (r) => `${r.name} ${r.category || ''} ${r.country}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.name}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.category || 'Multilateral'} · {r.country}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Official Contact',
      accessor: (r) => `${r.contactPerson} ${r.email}`,
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-[#12324D]">{r.contactPerson}</p>
          <p className="text-[11px] text-[#64748B]">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'agreement',
      header: 'Agreement & Dates',
      accessor: (r) => r.agreementReference || '',
      render: (r) => (
        <div className="text-[11px] text-[#64748B]">
          <p className="font-semibold text-[#12324D]">{r.agreementReference || 'Standard MOU'}</p>
          <p>{r.agreementStartDate || '—'} → {r.agreementEndDate || '—'}</p>
        </div>
      ),
    },
    {
      key: 'committed',
      header: 'Committed Funding',
      accessor: (r) => r.totalCommittedEtb,
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[#1166A5]">
          {formatMoney(r.totalCommittedEtb, r.currency || 'ETB')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => r.status || 'active',
      render: (r) => <StatusBadge status={r.status || 'active'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedDonorId(r.id);
              navigate(`/donor/donors/details?donor=${r.id}`);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-200"
          >
            <Eye className="h-3 w-3" /> Profile
          </button>
          {canUpdate('donor_projects') && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openEditModal(r);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
              >
                <Pencil className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleStatus(r);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                  r.status === 'inactive'
                    ? 'bg-emerald-50 text-[#16A36A]'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                <Power className="h-3 w-3" /> {r.status === 'inactive' ? 'Activate' : 'Deactivate'}
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {mode === 'details' ? 'Donor Organization Profile & Agreements' : 'Donor Organizations & Funding Partners'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Maintain donor agreements, contact persons, reporting obligations, funding history, and active partner projects.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === 'details' && (
            <button
              type="button"
              onClick={() => navigate('/donor/donors')}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#12324D]"
            >
              All Donors
            </button>
          )}
          {canCreate('donor_projects') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Plus className="h-4 w-4" /> Register Donor
            </button>
          )}
        </div>
      </div>

      {mode !== 'details' ? (
        <DataTable
          data={scope.donors}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search donors by code, name, country, agreement..."
          exportFilename="hu-donor-organizations"
          canExportData={canExport('donor_projects')}
          onRowClick={(r) => {
            setSelectedDonorId(r.id);
            navigate(`/donor/donors/details?donor=${r.id}`);
          }}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <label className="text-xs font-semibold text-[#12324D]">Select Donor Profile:</label>
            <select
              value={selectedDonor?.id || ''}
              onChange={(e) => setSelectedDonorId(e.target.value)}
              className="min-w-72 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {scope.donors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          {selectedDonor ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-[#1166A5]">
                        {selectedDonor.code}
                      </span>
                      <StatusBadge status={selectedDonor.status || 'active'} />
                      <span className="text-xs text-[#64748B]">
                        {selectedDonor.category || 'Multilateral'} · {selectedDonor.country}
                      </span>
                    </div>
                    <h3 className="mt-2 text-xl font-bold text-[#12324D]">{selectedDonor.name}</h3>
                    <p className="mt-1 text-xs text-[#64748B]">{selectedDonor.focusArea}</p>
                  </div>
                  {canUpdate('donor_projects') && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedDonor)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#1166A5] px-3.5 py-2 text-xs font-semibold text-[#1166A5]"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit Donor
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(selectedDonor)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#12324D]"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {selectedDonor.status === 'inactive' ? 'Activate' : 'Deactivate'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#64748B]">Contact Details</p>
                    <p className="flex items-center gap-2 font-semibold text-[#12324D]">
                      <Handshake className="h-3.5 w-3.5 text-[#1166A5]" /> {selectedDonor.contactPerson}
                    </p>
                    <p className="flex items-center gap-2 text-[#64748B]">
                      <Mail className="h-3.5 w-3.5 text-[#1166A5]" /> {selectedDonor.email}
                    </p>
                    <p className="flex items-center gap-2 text-[#64748B]">
                      <Phone className="h-3.5 w-3.5 text-[#1166A5]" /> {selectedDonor.phone || 'Not recorded'}
                    </p>
                    <p className="flex items-center gap-2 text-[#64748B]">
                      <Building2 className="h-3.5 w-3.5 text-[#1166A5]" /> {selectedDonor.address || 'Not recorded'}
                    </p>
                    {selectedDonor.website && (
                      <p className="flex items-center gap-2 text-[#1166A5]">
                        <Globe className="h-3.5 w-3.5" /> {selectedDonor.website}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#64748B]">Funding Agreement</p>
                    <p>
                      <span className="text-[#64748B]">Agreement Ref:</span>{' '}
                      <strong className="text-[#12324D]">{selectedDonor.agreementReference || 'Not assigned'}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-[#64748B]">
                      <CalendarDays className="h-3.5 w-3.5 text-[#1166A5]" />
                      {selectedDonor.agreementStartDate || '—'} → {selectedDonor.agreementEndDate || '—'}
                    </p>
                    <p>
                      <span className="text-[#64748B]">Total Committed:</span>{' '}
                      <strong className="text-[#1166A5]">
                        {formatMoney(selectedDonor.totalCommittedEtb, selectedDonor.currency || 'ETB')}
                      </strong>
                    </p>
                    <p>
                      <span className="text-[#64748B]">Assigned Projects:</span>{' '}
                      <strong className="text-[#12324D]">{donorProjects.length}</strong>
                    </p>
                  </div>

                  <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#64748B]">Reporting & Communication</p>
                    <p className="text-[#12324D]">
                      <strong>Reporting Requirements:</strong>{' '}
                      {selectedDonor.reportingRequirements || 'Standard quarterly & annual reporting.'}
                    </p>
                    <p className="text-[#64748B]">
                      <strong>Communication Log:</strong>{' '}
                      {selectedDonor.communicationNotes || 'No recent communication notes recorded.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                  <h4 className="text-sm font-bold text-[#12324D]">
                    Associated Funded Projects ({donorProjects.length})
                  </h4>
                  <div className="mt-3 space-y-2.5">
                    {donorProjects.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No projects linked to this donor in your scope.</p>
                    ) : (
                      donorProjects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => navigate(`/donor/projects?project=${p.id}`)}
                          className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left text-xs hover:bg-slate-50"
                        >
                          <div>
                            <p className="font-bold text-[#12324D]">{p.code}: {p.title}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {p.orgUnitName} · Budget {formatMoney(p.approvedBudgetNative ?? p.approvedBudgetEtb, p.currency || 'ETB')} · Physical {p.physicalActualPercent}%
                            </p>
                          </div>
                          <StatusBadge status={p.status} />
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
                  <h4 className="text-sm font-bold text-[#12324D]">
                    Donor Agreements & Funding History ({donorDocs.length})
                  </h4>
                  <div className="mt-3 space-y-2.5">
                    {donorDocs.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No donor agreement documents uploaded yet.</p>
                    ) : (
                      donorDocs.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs">
                          <div>
                            <p className="font-bold text-[#12324D]">{doc.title}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {doc.category || 'Agreement'} · {doc.uploadedAt} · v{doc.version || 1}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A36A]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> {doc.verificationStatus}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-[#64748B]">
              No donor profiles found in your scope. Register a new donor partner to begin.
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Donor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDonor ? `Edit Donor — ${editingDonor.code}` : 'Register Donor Organization'}
        subtitle="Duplicate donor codes and organization names are prevented automatically"
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Donor Code *</label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. GIZ-ETH"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Donor Organization Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full institutional partner name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Category / Type</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {DONOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Country / Origin *</label>
              <input
                required
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                placeholder="e.g. Germany / Multilateral"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Preferred Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="ETB">ETB</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="NOK">NOK</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Official Contact Person *</label>
              <input
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Contact Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Telephone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Website</label>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Focus Area / Partnership Scope *</label>
              <input
                required
                value={form.focusArea}
                onChange={(e) => setForm({ ...form, focusArea: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Total Committed Amount</label>
              <input
                type="number"
                min={0}
                value={form.totalCommittedEtb}
                onChange={(e) => setForm({ ...form, totalCommittedEtb: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Agreement Reference</label>
              <input
                value={form.agreementReference}
                onChange={(e) => setForm({ ...form, agreementReference: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Agreement Start Date</label>
              <input
                type="date"
                value={form.agreementStartDate}
                onChange={(e) => setForm({ ...form, agreementStartDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Agreement End Date</label>
              <input
                type="date"
                value={form.agreementEndDate}
                onChange={(e) => setForm({ ...form, agreementEndDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Donor Reporting Requirements</label>
            <textarea
              rows={2}
              value={form.reportingRequirements}
              onChange={(e) => setForm({ ...form, reportingRequirements: e.target.value })}
              placeholder="Reporting cadence, template obligations, and audit requirements..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Communication & Arrangement Notes</label>
            <textarea
              rows={2}
              value={form.communicationNotes}
              onChange={(e) => setForm({ ...form, communicationNotes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingDonor ? 'Save Changes' : 'Register Donor'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
