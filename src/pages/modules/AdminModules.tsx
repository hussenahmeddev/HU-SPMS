import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  Edit3,
  Eye,
  GitBranch,
  HardDrive,
  History,
  KeyRound,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DataTable, TableColumn } from '@/components/tables/DataTable';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ACTOR_ROLES, ROLE_LIST } from '@/constants/roles';
import { SPMS_QUERY_KEY, useSpmsData } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import {
  AcademicYear,
  ActorRole,
  OrgUnit,
  PermissionAction,
  ReportingCycle,
  ResourceType,
  StrategicPeriod,
  SystemSettings,
  UserAccount,
} from '@/types/domain';

const ROLE_ENUM = z.enum([
  'SYSTEM_ADMIN',
  'PRESIDENT',
  'SPDO',
  'DEAN',
  'DEPARTMENT_HEAD',
  'DONOR_COORDINATOR',
  'AUDITOR',
  'STUDENT',
]);

const userCreateSchema = z.object({
  fullName: z.string().min(3, 'Full name must be at least 3 characters'),
  email: z.string().email('Valid institutional email is required'),
  employeeOrStudentId: z.string().optional(),
  password: z
    .string()
    .optional()
    .refine((value) => !value || value.length >= 8, 'Password must be at least 8 characters'),
  role: ROLE_ENUM,
  orgUnitId: z.string().min(1, 'Organizational unit is required'),
  title: z.string().min(2, 'Job title is required'),
  phone: z.string().min(6, 'Phone number is required'),
  status: z.enum(['active', 'pending']),
});

type UserFormValues = z.infer<typeof userCreateSchema>;

// =========================================================================
// 1. USER MANAGEMENT WORKSPACE
// =========================================================================
export const UsersWorkspace: React.FC<{
  filterMode?: 'all' | 'add' | 'pending' | 'active' | 'suspended';
}> = ({ filterMode = 'all' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { user: currentUser, canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(filterMode === 'add');
  const [editTarget, setEditTarget] = useState<UserAccount | null>(null);
  const [detailTarget, setDetailTarget] = useState<UserAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<UserAccount | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const [confirmStatus, setConfirmStatus] = useState<{
    user: UserAccount;
    nextStatus: UserAccount['status'];
    label: string;
    action: 'approve' | 'reject' | 'status';
  } | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Edit form local state
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    employeeOrStudentId: '',
    role: 'DEPARTMENT_HEAD' as ActorRole,
    orgUnitId: '',
    title: '',
    phone: '',
  });
  const [editBusy, setEditBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: {
      role: 'DEPARTMENT_HEAD',
      orgUnitId: '',
      status: 'active',
    },
  });

  useEffect(() => {
    if (store?.orgUnits.length) {
      setValue('orgUnitId', store.orgUnits[0].id);
    }
  }, [store?.orgUnits, setValue]);

  useEffect(() => {
    setCreateOpen(filterMode === 'add');
  }, [filterMode]);

  useEffect(() => {
    if (editTarget) {
      setEditForm({
        fullName: editTarget.fullName,
        email: editTarget.email,
        employeeOrStudentId: editTarget.employeeOrStudentId || '',
        role: editTarget.role,
        orgUnitId: editTarget.orgUnitId || store?.orgUnits[0]?.id || '',
        title: editTarget.title || '',
        phone: editTarget.phone || '',
      });
    }
  }, [editTarget, store?.orgUnits]);

  if (error) return <ErrorState message="Unable to load user directory." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  const users = store.users.filter((u) => {
    if (filterMode === 'pending') return u.status === 'pending';
    if (filterMode === 'active') return u.status === 'active';
    if (filterMode === 'suspended') return u.status === 'suspended' || u.status === 'inactive';
    return true;
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });

  const onCreateSubmit = async (values: UserFormValues) => {
    try {
      const unit = store.orgUnits.find((o) => o.id === values.orgUnitId);
      await spmsService.createUser({
        ...values,
        orgUnitName: unit?.name || 'Haramaya University',
      });
      await invalidate();
      notify({
        type: 'success',
        title: 'User Account Created',
        message: `${values.fullName} registered as ${ACTOR_ROLES[values.role].label}.`,
      });
      reset({
        role: 'DEPARTMENT_HEAD',
        orgUnitId: store.orgUnits[0]?.id || '',
        status: 'active',
      });
      setCreateOpen(false);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Unable to Create User',
        message: err instanceof Error ? err.message : 'Check fields and try again.',
      });
    }
  };

  const onEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditBusy(true);
    try {
      const unit = store.orgUnits.find((o) => o.id === editForm.orgUnitId);
      await spmsService.updateUser(editTarget.id, {
        ...editForm,
        orgUnitName: unit?.name || editTarget.orgUnitName,
      });
      await invalidate();
      notify({ type: 'success', title: 'User Updated', message: `Saved changes for ${editForm.fullName}.` });
      setEditTarget(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Could not update user.',
      });
    } finally {
      setEditBusy(false);
    }
  };

  const onResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      notify({ type: 'error', title: 'Weak Password', message: 'Password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify({ type: 'error', title: 'Mismatch', message: 'Passwords do not match.' });
      return;
    }
    setResetBusy(true);
    try {
      await spmsService.resetUserPassword(resetTarget.id, newPassword);
      await invalidate();
      notify({
        type: 'success',
        title: 'Password Reset',
        message: `New credentials issued for ${resetTarget.email}.`,
      });
      setNewPassword('');
      setConfirmPassword('');
      setResetTarget(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Password Reset Failed',
        message: err instanceof Error ? err.message : 'Error resetting credentials.',
      });
    } finally {
      setResetBusy(false);
    }
  };

  const columns: TableColumn<UserAccount>[] = [
    {
      key: 'fullName',
      header: 'User & ID',
      accessor: (r) => `${r.fullName} ${r.email} ${r.employeeOrStudentId || ''}`,
      render: (r) => (
        <div>
          <p className="font-bold text-[#12324D]">{r.fullName}</p>
          <p className="text-[11px] text-[#64748B]">
            {r.email}
            {r.employeeOrStudentId ? ` · ID: ${r.employeeOrStudentId}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Actor Role',
      accessor: (r) => ACTOR_ROLES[r.role].label,
      render: (r) => (
        <span className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]">
          {ACTOR_ROLES[r.role].shortLabel}
        </span>
      ),
    },
    { key: 'orgUnitName', header: 'Organizational Unit', accessor: (r) => r.orgUnitName },
    { key: 'title', header: 'Title', accessor: (r) => r.title || '—' },
    {
      key: 'status',
      header: 'Status',
      accessor: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailTarget(r)}
            title="View User Details"
            className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {canUpdate('users') && (
            <>
              <button
                type="button"
                onClick={() => setEditTarget(r)}
                title="Edit User & Role"
                className="rounded-lg bg-sky-50 p-1.5 text-[#1166A5] hover:bg-sky-100"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTarget(r);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                title="Reset Password"
                className="rounded-lg bg-amber-50 p-1.5 text-[#E99A21] hover:bg-amber-100"
              >
                <KeyRound className="h-3.5 w-3.5" />
              </button>
              {r.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmStatus({
                        user: r,
                        nextStatus: 'active',
                        label: 'Approve Account',
                        action: 'approve',
                      })
                    }
                    className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmStatus({
                        user: r,
                        nextStatus: 'inactive',
                        label: 'Reject Request',
                        action: 'reject',
                      })
                    }
                    className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                  >
                    Reject
                  </button>
                </>
              )}
              {(r.status === 'suspended' || r.status === 'inactive') && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmStatus({
                      user: r,
                      nextStatus: 'active',
                      label: 'Reactivate Account',
                      action: 'status',
                    })
                  }
                  className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] hover:bg-emerald-100"
                >
                  Reactivate
                </button>
              )}
              {r.status === 'active' && r.id !== currentUser?.id && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmStatus({
                        user: r,
                        nextStatus: 'inactive',
                        label: 'Deactivate Account',
                        action: 'status',
                      })
                    }
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    Deactivate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmStatus({
                        user: r,
                        nextStatus: 'suspended',
                        label: 'Suspend Account',
                        action: 'status',
                      })
                    }
                    className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-[#DC4652] hover:bg-rose-100"
                  >
                    Suspend
                  </button>
                </>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            {filterMode === 'pending'
              ? 'Pending Account Approvals'
              : filterMode === 'active'
                ? 'Active Institutional Users'
                : filterMode === 'suspended'
                  ? 'Suspended & Inactive Accounts'
                  : 'User Account Directory'}
          </h2>
          <p className="text-xs text-[#64748B]">
            Search by name, email, or employee/student ID. Edit profiles, assign roles, reset passwords & verify registrations.
          </p>
        </div>
        {canCreate('users') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </button>
        )}
      </div>

      <DataTable
        data={users}
        columns={columns}
        rowKey={(r) => r.id}
        searchPlaceholder="Search name, email, or employee/student ID..."
        exportFilename={`hu-spms-users-${filterMode}`}
        onRowClick={(r) => setDetailTarget(r)}
        filters={[
          {
            key: 'role',
            label: 'Role',
            options: ROLE_LIST.map((r) => ({ label: r.shortLabel, value: r.role })),
            predicate: (row, val) => row.role === val,
          },
          {
            key: 'orgUnit',
            label: 'Department / Unit',
            options: store.orgUnits.map((o) => ({ label: o.name, value: o.id })),
            predicate: (row, val) => row.orgUnitId === val,
          },
          {
            key: 'status',
            label: 'Status',
            options: [
              { label: 'Active', value: 'active' },
              { label: 'Pending', value: 'pending' },
              { label: 'Inactive', value: 'inactive' },
              { label: 'Suspended', value: 'suspended' },
            ],
            predicate: (row, val) => row.status === val,
          },
        ]}
      />

      {/* Register User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New HU-SPMS User"
        subtitle="Assign core actor role, organizational unit & initial account status"
      >
        <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Full Name *</label>
              <input
                {...register('fullName')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="Dr. Abebe Kebede"
              />
              {errors.fullName && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.fullName.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">University Email *</label>
              <input
                {...register('email')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="abebe.kebede@haramaya.edu.et"
              />
              {errors.email && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.email.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Employee / Student ID</label>
              <input
                {...register('employeeOrStudentId')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="HU-EMP-2041 or 2481/16"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Initial Password</label>
              <input
                type="password"
                {...register('password')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="Min 8 chars (optional temp default)"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Core Actor Role *</label>
              <select {...register('role')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {ROLE_LIST.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Organizational Unit *</label>
              <select {...register('orgUnitId')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                {store.orgUnits.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Official Title *</label>
              <input
                {...register('title')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="Department Head"
              />
              {errors.title && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.title.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Phone *</label>
              <input
                {...register('phone')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="+251 25 553 0000"
              />
              {errors.phone && <p className="mt-1 text-[11px] text-[#DC4652]">{errors.phone.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Initial Account Status</label>
              <select {...register('status')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="active">Active</option>
                <option value="pending">Pending Approval</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                reset();
                setCreateOpen(false);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {isSubmitting ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit User — ${editTarget?.fullName}`}
        subtitle="Update account profile, role & organizational assignment"
      >
        <form onSubmit={onEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Full Name *</label>
              <input
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">University Email *</label>
              <input
                required
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Employee / Student ID</label>
              <input
                value={editForm.employeeOrStudentId}
                onChange={(e) => setEditForm({ ...editForm, employeeOrStudentId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Core Actor Role</label>
              <select
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value as ActorRole })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {ROLE_LIST.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Organizational Unit</label>
              <select
                value={editForm.orgUnitId}
                onChange={(e) => setEditForm({ ...editForm, orgUnitId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {store.orgUnits.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Title</label>
              <input
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#12324D]">Phone</label>
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editBusy}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {editBusy ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* User Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.fullName || 'User Details'}
        subtitle={detailTarget ? ACTOR_ROLES[detailTarget.role].label : ''}
        size="md"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <span className="text-[#64748B]">Email</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.email}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Account Status</span>
                <div className="mt-0.5">
                  <StatusBadge status={detailTarget.status} />
                </div>
              </div>
              <div>
                <span className="text-[#64748B]">Employee / Student ID</span>
                <p className="font-semibold text-[#12324D]">
                  {detailTarget.employeeOrStudentId || 'Not assigned'}
                </p>
              </div>
              <div>
                <span className="text-[#64748B]">Organizational Unit</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.orgUnitName}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Title</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.title || '—'}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Phone</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.phone || '—'}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Last Login</span>
                <p className="font-semibold text-[#12324D]">
                  {detailTarget.lastLoginAt ? new Date(detailTarget.lastLoginAt).toLocaleString() : 'Never'}
                </p>
              </div>
              <div>
                <span className="text-[#64748B]">Created At</span>
                <p className="font-semibold text-[#12324D]">
                  {detailTarget.createdAt ? detailTarget.createdAt.slice(0, 10) : '—'}
                </p>
              </div>
            </div>
            {canUpdate('users') && (
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDetailTarget(null);
                    setEditTarget(detailTarget);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-[#12324D] hover:bg-slate-50"
                >
                  Edit Profile & Role
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailTarget(null);
                    setResetTarget(detailTarget);
                  }}
                  className="rounded-xl bg-amber-50 px-3 py-1.5 font-semibold text-[#E99A21] hover:bg-amber-100"
                >
                  Reset Password
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Admin Password Reset Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Administrative Password Reset"
        subtitle={resetTarget ? `Issue new credentials for ${resetTarget.email}` : ''}
        size="md"
      >
        <form onSubmit={onResetPassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">New Password (min 8 chars) *</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#12324D]">Confirm New Password *</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resetBusy}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {resetBusy ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
        title={confirmStatus?.label || 'Confirm Account Change'}
        message={`Confirm changing status of ${confirmStatus?.user.fullName} (${confirmStatus?.user.email}) to "${confirmStatus?.nextStatus}"? This action is recorded in the audit trail.`}
        variant={
          confirmStatus?.nextStatus === 'suspended' || confirmStatus?.nextStatus === 'inactive'
            ? 'danger'
            : 'primary'
        }
        busy={statusBusy}
        onConfirm={async () => {
          if (!confirmStatus) return;
          setStatusBusy(true);
          try {
            if (confirmStatus.action === 'approve') {
              await spmsService.approveUser(confirmStatus.user.id);
            } else if (confirmStatus.action === 'reject') {
              await spmsService.rejectUser(confirmStatus.user.id);
            } else {
              await spmsService.updateUserStatus(confirmStatus.user.id, confirmStatus.nextStatus);
            }
            await invalidate();
            const outcome =
              confirmStatus.action === 'approve'
                ? 'approved and activated'
                : confirmStatus.action === 'reject'
                  ? 'rejected'
                  : `now ${confirmStatus.nextStatus}`;
            notify({
              type: 'success',
              title:
                confirmStatus.action === 'approve'
                  ? 'Account Approved'
                  : confirmStatus.action === 'reject'
                    ? 'Request Rejected'
                    : 'Account Status Updated',
              message: `${confirmStatus.user.fullName} was ${outcome}.`,
            });
            setConfirmStatus(null);
          } catch (err) {
            notify({
              type: 'error',
              title: 'Action Blocked',
              message: err instanceof Error ? err.message : 'Unable to update status.',
            });
          } finally {
            setStatusBusy(false);
          }
        }}
      />
    </div>
  );
};

// =========================================================================
// 2. ROLE & PERMISSION MANAGEMENT WORKSPACE
// =========================================================================
const MATRIX_RESOURCES: ResourceType[] = [
  'users',
  'roles',
  'org_units',
  'reporting_cycles',
  'system_config',
  'audit_logs',
  'monitoring',
  'strategic_plans',
  'pillars',
  'objectives',
  'action_plans',
  'kpis',
  'reports',
  'donor_projects',
  'audit_findings',
  'corrective_actions',
  'evidence',
  'decision_support',
  'integrations',
  'surveys',
  'suggestions',
  'notifications',
];

const MATRIX_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'update',
  'delete',
  'submit',
  'review',
  'approve',
  'export',
];

const ACTION_INITIALS: Record<PermissionAction, string> = {
  view: 'V',
  create: 'C',
  update: 'U',
  delete: 'D',
  submit: 'S',
  review: 'R',
  approve: 'A',
  export: 'E',
};

function formatResourceLabel(resource: string): string {
  return resource.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const RolesPermissionsWorkspace: React.FC<{
  mode?: 'roles' | 'permissions' | 'matrix';
}> = ({ mode = 'matrix' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canUpdate } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const initialRole = (location.state as { role?: ActorRole } | null)?.role;
  const [selectedRole, setSelectedRole] = useState<ActorRole>(initialRole || 'SPDO');
  const [resourceFilter, setResourceFilter] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const canEdit = canUpdate('roles');

  const {
    data: roleHistory = [],
    isLoading: historyLoading,
    isError: historyError,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['role-change-history'],
    queryFn: () => spmsService.getRoleChangeHistory(),
  });

  useEffect(() => {
    if (initialRole) setSelectedRole(initialRole);
  }, [initialRole]);

  if (error) {
    return <ErrorState message="Unable to load role & permission policy." onRetry={() => refetch()} />;
  }
  if (isLoading || !store) return <DashboardSkeleton />;

  const resourceQuery = resourceFilter.trim().toLowerCase();
  const filteredResources = MATRIX_RESOURCES.filter((r) =>
    resourceQuery ? formatResourceLabel(r).toLowerCase().includes(resourceQuery) : true
  );
  const roleMeta = ACTOR_ROLES[selectedRole];
  const selectedPerms = store.rolePermissions[selectedRole] || {};
  const selectedPermTotal = Object.values(selectedPerms).reduce((sum, list) => sum + list.length, 0);
  const selectedRoleUsers = store.users.filter((u) => u.role === selectedRole).length;

  const handleToggle = async (role: ActorRole, res: ResourceType, action: PermissionAction) => {
    const key = `${role}:${res}:${action}`;
    if (!canEdit || busyKey) return;
    setBusyKey(key);
    try {
      await spmsService.toggleRolePermission(role, res, action);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      await refetchHistory();
      notify({
        type: 'success',
        title: 'Permission Updated',
        message: `Updated ${res}:${action} for ${ACTOR_ROLES[role].shortLabel}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Security Guardrail Enforced',
        message: err instanceof Error ? err.message : 'Cannot modify protected administrative permission.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([refetch(), refetchHistory()]);
      notify({ type: 'info', title: 'Policy Refreshed', message: 'Reloaded role permissions and change history.' });
    } finally {
      setRefreshing(false);
    }
  };

  const heading =
    mode === 'roles'
      ? 'Eight Core Institutional Roles'
      : mode === 'permissions'
        ? 'Role Permission Assignment'
        : 'RBAC Permission Matrix';
  const subtitle =
    mode === 'roles'
      ? 'Inspect the eight core institutional roles, their membership, permission coverage, and recent role changes.'
      : mode === 'permissions'
        ? `Toggle resource/action rights for ${roleMeta.label}. Core System Administrator recovery permissions are locked against self-revocation.`
        : 'Read-only cross-role overview of every resource/action permission granted across the eight institutional roles.';

  const historySection = (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#1166A5]" />
          <h3 className="text-sm font-bold text-[#12324D]">Role & Permission Change History</h3>
        </div>
        <button
          type="button"
          onClick={() => refetchHistory()}
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] hover:bg-slate-50"
        >
          Reload History
        </button>
      </div>
      {historyError ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-[#DC4652]">
          <span>Unable to load role change history.</span>
          <button type="button" onClick={() => refetchHistory()} className="font-semibold underline">
            Retry
          </button>
        </div>
      ) : historyLoading ? (
        <p className="text-xs text-[#64748B]">Loading role change history...</p>
      ) : roleHistory.length === 0 ? (
        <p className="text-xs text-[#64748B]">No role or permission modifications recorded yet.</p>
      ) : (
        <div className="divide-y divide-slate-100 text-xs">
          {roleHistory.slice(0, 12).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <span className="font-semibold text-[#12324D]">{item.actorName}</span>{' '}
                <span className="text-[#64748B]">— {item.summary}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={item.action} />
                <span className="text-[11px] text-slate-400">
                  {item.timestamp ? item.timestamp.slice(0, 16).replace('T', ' ') : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">{heading}</h2>
          <p className="text-xs text-[#64748B]">{subtitle}</p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D] hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Policy
        </button>
      </div>

      {mode === 'roles' && (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {ROLE_LIST.map((r) => {
              const userCount = store.users.filter((u) => u.role === r.role).length;
              const rolePerms = store.rolePermissions[r.role] || {};
              const permCount = Object.values(rolePerms).reduce((sum, list) => sum + list.length, 0);
              return (
                <div key={r.role} className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between">
                    <ShieldCheck className="h-5 w-5 text-[#1166A5]" />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#64748B]">
                      {userCount} users · {permCount} perms
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-[#12324D]">{r.label}</h3>
                  <p className="mt-1 flex-1 text-xs text-[#64748B]">{r.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {MATRIX_ACTIONS.map((action) => {
                      const count = Object.values(rolePerms).filter((list) => list.includes(action)).length;
                      if (!count) return null;
                      return (
                        <span
                          key={action}
                          title={`${count} resources with ${action} permission`}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]"
                        >
                          {ACTION_INITIALS[action]} {count}
                        </span>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/roles/permissions', { state: { role: r.role } })}
                    className="mt-4 rounded-xl bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
                  >
                    {canEdit ? 'Manage Permissions' : 'View Permissions'}
                  </button>
                </div>
              );
            })}
          </div>
          {historySection}
        </>
      )}

      {mode === 'permissions' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
            <div>
              <p className="text-sm font-bold text-[#12324D]">{roleMeta.label}</p>
              <p className="text-xs text-[#64748B]">{roleMeta.description}</p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#64748B]">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">{selectedRoleUsers} users</span>
              <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[#1166A5]">{selectedPermTotal} permissions</span>
            </div>
          </div>
          {!canEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-[#9A5B00]">
              Read-only: your role does not include permission to modify role policies.
            </div>
          )}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#12324D]">
                  Permissions for: <span className="text-[#1166A5]">{roleMeta.label}</span>
                </h3>
                <p className="text-xs text-[#64748B]">
                  Toggle resource/action rights below. Core System Administrator recovery permissions are locked against self-revocation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={resourceFilter}
                  onChange={(e) => setResourceFilter(e.target.value)}
                  placeholder="Filter resources..."
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as ActorRole)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D]"
                >
                  {ROLE_LIST.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase text-[#64748B]">
                    <th className="px-3 py-2.5">Resource</th>
                    {MATRIX_ACTIONS.map((a) => (
                      <th key={a} className="px-3 py-2.5 text-center">
                        {a}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredResources.length === 0 && (
                    <tr>
                      <td colSpan={MATRIX_ACTIONS.length + 1} className="px-3 py-6 text-center text-xs text-[#64748B]">
                        No resources match "{resourceFilter}".
                      </td>
                    </tr>
                  )}
                  {filteredResources.map((res) => {
                    const perms = store.rolePermissions[selectedRole]?.[res] || [];
                    return (
                      <tr key={res} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-[#12324D]">{formatResourceLabel(res)}</td>
                        {MATRIX_ACTIONS.map((action) => {
                          const active = perms.includes(action);
                          const cellKey = `${selectedRole}:${res}:${action}`;
                          const cellBusy = busyKey === cellKey;
                          const isProtected =
                            selectedRole === 'SYSTEM_ADMIN' &&
                            active &&
                            ['users:view', 'users:update', 'roles:view', 'roles:update'].includes(`${res}:${action}`);
                          return (
                            <td key={action} className="px-3 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleToggle(selectedRole, res, action)}
                                disabled={!canEdit || Boolean(busyKey)}
                                aria-label={`${selectedRole} ${res} ${action}`}
                                title={
                                  isProtected
                                    ? 'Protected core admin permission'
                                    : `Toggle ${res}:${action}`
                                }
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                  active
                                    ? isProtected
                                      ? 'border-[#07518C] bg-[#07518C] text-white'
                                      : 'border-[#1166A5] bg-[#1166A5] text-white'
                                    : 'border-slate-200 bg-white text-transparent hover:border-slate-300'
                                }`}
                              >
                                {cellBusy ? (
                                  <RefreshCw className="h-3 w-3 animate-spin text-white" />
                                ) : isProtected ? (
                                  <Lock className="h-3 w-3" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {mode === 'matrix' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#12324D]">Institutional RBAC Permission Matrix</h3>
              <p className="text-xs text-[#64748B]">
                Read-only cross-role view. Select a role to edit its permissions in Role Permissions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={resourceFilter}
                onChange={(e) => setResourceFilter(e.target.value)}
                placeholder="Filter resources..."
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as ActorRole)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#12324D]"
              >
                {ROLE_LIST.map((r) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => navigate('/admin/roles/permissions', { state: { role: selectedRole } })}
                className="rounded-xl bg-[#1166A5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
              >
                {canEdit ? 'Edit' : 'View'} {roleMeta.shortLabel} Permissions
              </button>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap gap-2 text-[10px] font-semibold text-[#64748B]">
            {MATRIX_ACTIONS.map((a) => (
              <span key={a} className="rounded bg-slate-100 px-2 py-1">
                {ACTION_INITIALS[a]} = {a}
              </span>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <th className="px-3 py-2.5">Resource</th>
                  {ROLE_LIST.map((r) => (
                    <th key={r.role} className="px-3 py-2.5 text-center" title={r.label}>
                      {r.shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResources.length === 0 && (
                  <tr>
                    <td colSpan={ROLE_LIST.length + 1} className="px-3 py-6 text-center text-xs text-[#64748B]">
                      No resources match "{resourceFilter}".
                    </td>
                  </tr>
                )}
                {filteredResources.map((res) => (
                  <tr key={res} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-[#12324D]">{formatResourceLabel(res)}</td>
                    {ROLE_LIST.map((r) => {
                      const perms = store.rolePermissions[r.role]?.[res] || [];
                      return (
                        <td key={r.role} className="px-3 py-2.5 text-center">
                          {perms.length === 0 ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <div className="flex flex-wrap justify-center gap-1">
                              {perms.map((p) => (
                                <span
                                  key={p}
                                  title={`${r.label}: ${res}:${p}`}
                                  className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-[#1166A5]"
                                >
                                  {ACTION_INITIALS[p] || p.slice(0, 1).toUpperCase()}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. ORGANIZATIONAL STRUCTURE WORKSPACE
// =========================================================================
const ORG_UNIT_LABELS: Record<OrgUnit['type'], { singular: string; plural: string }> = {
  university: { singular: 'University', plural: 'University' },
  college: { singular: 'College', plural: 'Colleges' },
  directorate: { singular: 'Directorate', plural: 'Directorates' },
  department: { singular: 'Department', plural: 'Departments' },
  office: { singular: 'Office', plural: 'Offices' },
};

// Valid parent -> child placement rules used by the UI and mirrored by the backend.
const VALID_ORG_PARENT_TYPES: Record<OrgUnit['type'], OrgUnit['type'][]> = {
  university: [],
  college: ['university'],
  directorate: ['university'],
  department: ['college', 'directorate'],
  office: ['university', 'college', 'directorate', 'department'],
};

function collectOrgDescendantIds(units: OrgUnit[], rootId: string): Set<string> {
  const childrenByParent = new Map<string, OrgUnit[]>();
  units.forEach((unit) => {
    if (!unit.parentId) return;
    const list = childrenByParent.get(unit.parentId) || [];
    list.push(unit);
    childrenByParent.set(unit.parentId, list);
  });
  const descendants = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) || [])];
  while (stack.length) {
    const node = stack.pop() as OrgUnit;
    if (descendants.has(node.id)) continue;
    descendants.add(node.id);
    stack.push(...(childrenByParent.get(node.id) || []));
  }
  return descendants;
}

function validateOrgUnitPlacement(
  input: { code: string; name: string; type: OrgUnit['type']; parentId: string | null },
  units: OrgUnit[],
  editingId?: string
): string | null {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code) return 'Unit code is required.';
  if (!name) return 'Unit name is required.';
  if (units.some((u) => u.id !== editingId && u.code.toUpperCase() === code)) {
    return `Organizational unit code ${code} already exists.`;
  }

  if (input.type === 'university') {
    if (units.some((u) => u.id !== editingId && u.type === 'university')) {
      return 'A university root already exists. Only one university root is allowed.';
    }
    if (input.parentId) return 'The university is the root unit and cannot have a parent.';
    return null;
  }

  if (editingId && input.parentId === editingId) {
    return 'An organizational unit cannot be its own parent.';
  }

  const allowedParents = VALID_ORG_PARENT_TYPES[input.type]
    .map((t) => ORG_UNIT_LABELS[t].singular.toLowerCase())
    .join(' or ');
  if (!input.parentId) {
    return `Select a parent unit (${allowedParents}) for this ${ORG_UNIT_LABELS[input.type].singular.toLowerCase()}.`;
  }
  const parent = units.find((u) => u.id === input.parentId);
  if (!parent) return 'Selected parent unit no longer exists.';
  if (editingId && collectOrgDescendantIds(units, editingId).has(parent.id)) {
    return 'Cannot move a unit under one of its own descendant units.';
  }
  if (!VALID_ORG_PARENT_TYPES[input.type].includes(parent.type)) {
    return `A ${ORG_UNIT_LABELS[input.type].singular.toLowerCase()} cannot be placed under a ${ORG_UNIT_LABELS[parent.type].singular.toLowerCase()}. Allowed parents: ${allowedParents}.`;
  }
  return null;
}

export const OrgStructureWorkspace: React.FC<{
  unitType?: OrgUnit['type'] | 'all';
}> = ({ unitType = 'all' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const isUniversityScope = unitType === 'university' || unitType === 'all';
  const isTypeLocked = unitType !== 'university' && unitType !== 'all';
  const defaultCreateType: OrgUnit['type'] = isTypeLocked ? (unitType as OrgUnit['type']) : 'college';

  const [viewMode, setViewMode] = useState<'table' | 'tree'>(isUniversityScope ? 'tree' : 'table');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<OrgUnit | null>(null);
  const [detailTarget, setDetailTarget] = useState<OrgUnit | null>(null);
  const [toggleTarget, setToggleTarget] = useState<OrgUnit | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [treeStatus, setTreeStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [formBusy, setFormBusy] = useState(false);
  const [toggleBusy, setToggleBusy] = useState(false);

  const [formState, setFormState] = useState({
    code: '',
    name: '',
    type: defaultCreateType as OrgUnit['type'],
    parentId: '',
    headName: '',
    staffCount: 25,
  });

  const allUnits = store?.orgUnits ?? [];

  useEffect(() => {
    setViewMode(isUniversityScope ? 'tree' : 'table');
    setSearchQuery('');
    setTreeStatus('all');
    setCreateOpen(false);
    setEditTarget(null);
    setDetailTarget(null);
    setToggleTarget(null);
    setFormState((prev) => ({
      ...prev,
      type: isTypeLocked ? (unitType as OrgUnit['type']) : 'college',
      parentId: '',
    }));
  }, [unitType, isUniversityScope, isTypeLocked]);

  useEffect(() => {
    if (editTarget) {
      setFormState({
        code: editTarget.code,
        name: editTarget.name,
        type: editTarget.type,
        parentId: editTarget.parentId || '',
        headName: editTarget.headName || '',
        staffCount: editTarget.staffCount,
      });
    }
  }, [editTarget]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, OrgUnit[]>();
    allUnits.forEach((unit) => {
      const key = unit.parentId || '__root__';
      const list = map.get(key) || [];
      list.push(unit);
      map.set(key, list);
    });
    return map;
  }, [allUnits]);

  const parentOptions = useMemo(() => {
    const blocked = editTarget ? collectOrgDescendantIds(allUnits, editTarget.id) : new Set<string>();
    return allUnits.filter(
      (unit) =>
        VALID_ORG_PARENT_TYPES[formState.type].includes(unit.type) &&
        unit.id !== editTarget?.id &&
        !blocked.has(unit.id)
    );
  }, [allUnits, formState.type, editTarget]);

  if (error) return <ErrorState message="Unable to load organizational structure." onRetry={() => refetch()} />;
  if (isLoading || !store) return <DashboardSkeleton />;

  const query = searchQuery.trim().toLowerCase();
  const units = store.orgUnits.filter((u) => {
    if (unitType !== 'all' && u.type !== unitType) return false;
    if (query) {
      return (
        u.name.toLowerCase().includes(query) ||
        u.code.toLowerCase().includes(query) ||
        (u.headName || '').toLowerCase().includes(query)
      );
    }
    return true;
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });

  const defaultParentFor = (type: OrgUnit['type']): string => {
    const allowed = VALID_ORG_PARENT_TYPES[type];
    if (!allowed.length) return '';
    for (const parentType of allowed) {
      const match = allUnits.find((u) => u.type === parentType && u.status === 'active');
      if (match) return match.id;
    }
    return '';
  };

  const handleFormTypeChange = (nextType: OrgUnit['type']) => {
    setFormState((prev) => {
      const currentParent = allUnits.find((u) => u.id === prev.parentId);
      const parentStillValid =
        currentParent && VALID_ORG_PARENT_TYPES[nextType].includes(currentParent.type);
      return {
        ...prev,
        type: nextType,
        parentId: parentStillValid ? prev.parentId : defaultParentFor(nextType),
      };
    });
  };

  const openCreateModal = () => {
    const createType: OrgUnit['type'] =
      isUniversityScope && !allUnits.some((u) => u.type === 'university')
        ? 'university'
        : defaultCreateType;
    setFormState({
      code: '',
      name: '',
      type: createType,
      parentId: defaultParentFor(createType),
      headName: '',
      staffCount: 20,
    });
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formBusy) return;
    const validationError = validateOrgUnitPlacement(
      {
        code: formState.code,
        name: formState.name,
        type: formState.type,
        parentId: formState.parentId || null,
      },
      store.orgUnits
    );
    if (validationError) {
      notify({ type: 'error', title: 'Creation Blocked', message: validationError });
      return;
    }
    setFormBusy(true);
    try {
      await spmsService.createOrgUnit({
        code: formState.code.trim(),
        name: formState.name.trim(),
        type: formState.type,
        parentId: formState.parentId || null,
        headName: formState.headName.trim() || 'Unassigned',
        staffCount: formState.staffCount,
      });
      await invalidate();
      notify({
        type: 'success',
        title: 'Organizational Unit Created',
        message: `${formState.name.trim()} was added to the hierarchy.`,
      });
      setCreateOpen(false);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Creation Blocked',
        message: err instanceof Error ? err.message : 'Unable to create unit.',
      });
    } finally {
      setFormBusy(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || formBusy) return;
    const validationError = validateOrgUnitPlacement(
      {
        code: formState.code,
        name: formState.name,
        type: formState.type,
        parentId: formState.parentId || null,
      },
      store.orgUnits,
      editTarget.id
    );
    if (validationError) {
      notify({ type: 'error', title: 'Update Blocked', message: validationError });
      return;
    }
    setFormBusy(true);
    try {
      await spmsService.updateOrgUnit(editTarget.id, {
        code: formState.code.trim(),
        name: formState.name.trim(),
        type: formState.type,
        parentId: formState.parentId || null,
        headName: formState.headName.trim(),
        staffCount: formState.staffCount,
      });
      await invalidate();
      notify({ type: 'success', title: 'Unit Updated', message: `Saved changes for ${formState.name.trim()}.` });
      setEditTarget(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update Blocked',
        message: err instanceof Error ? err.message : 'Invalid unit configuration or circular hierarchy.',
      });
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!toggleTarget || toggleBusy) return;
    const next = toggleTarget.status === 'active' ? 'inactive' : 'active';
    setToggleBusy(true);
    try {
      await spmsService.updateOrgUnit(toggleTarget.id, { status: next });
      await invalidate();
      notify({
        type: 'success',
        title: 'Unit Updated',
        message: `${toggleTarget.name} is now ${next}. Historical records remain linked to this unit.`,
      });
      setToggleTarget(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Status Change Blocked',
        message: err instanceof Error ? err.message : 'Unable to change unit status.',
      });
    } finally {
      setToggleBusy(false);
    }
  };

  const unitById = new Map(store.orgUnits.map((u) => [u.id, u]));

  const hierarchyPath = (unit: OrgUnit): string => {
    const names: string[] = [];
    const seen = new Set<string>();
    let cursor: OrgUnit | undefined = unit;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      names.unshift(cursor.name);
      cursor = cursor.parentId ? unitById.get(cursor.parentId) : undefined;
    }
    return names.join(' → ');
  };

  const matchesTreeFilters = (node: OrgUnit): boolean => {
    if (treeStatus !== 'all' && node.status !== treeStatus) return false;
    if (!query) return true;
    return (
      node.name.toLowerCase().includes(query) ||
      node.code.toLowerCase().includes(query) ||
      (node.headName || '').toLowerCase().includes(query)
    );
  };

  const subtreeHasMatch = (node: OrgUnit): boolean => {
    if (matchesTreeFilters(node)) return true;
    return (childrenByParent.get(node.id) || []).some((child) => subtreeHasMatch(child));
  };

  const treeRoots =
    unitType === 'all'
      ? store.orgUnits.filter((u) => !u.parentId)
      : store.orgUnits.filter((u) => u.type === unitType);

  const renderTree = (roots: OrgUnit[], depth = 0): React.ReactNode => {
    if (!roots.length) return null;
    return (
      <div className={depth > 0 ? 'ml-5 mt-2 space-y-2 border-l border-slate-200 pl-4' : 'space-y-3'}>
        {roots.map((node) => {
          if (!subtreeHasMatch(node)) return null;
          const isDirectMatch = matchesTreeFilters(node);
          const childNodes = childrenByParent.get(node.id) || [];
          return (
            <div key={node.id}>
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs ${
                  isDirectMatch ? '' : 'opacity-60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <GitBranch className="h-4 w-4 text-[#1166A5]" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#12324D]">
                        {node.code}
                      </span>
                      <span className="text-sm font-bold text-[#12324D]">{node.name}</span>
                      <StatusBadge status={node.type} />
                      <StatusBadge status={node.status} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Head: {node.headName || 'Unassigned'} · {node.staffCount} staff
                      {childNodes.length > 0
                        ? ` · ${childNodes.length} direct sub-unit${childNodes.length === 1 ? '' : 's'}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailTarget(node)}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Details
                  </button>
                  {canUpdate('org_units') && (
                    <button
                      type="button"
                      onClick={() => setEditTarget(node)}
                      className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#1166A5] hover:bg-sky-100"
                    >
                      Edit / Move
                    </button>
                  )}
                </div>
              </div>
              {renderTree(childNodes, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  const columns: TableColumn<OrgUnit>[] = [
    { key: 'code', header: 'Code', accessor: (r) => r.code },
    {
      key: 'name',
      header: 'Unit Name',
      accessor: (r) => r.name,
      render: (r) => <span className="font-bold text-[#12324D]">{r.name}</span>,
    },
    { key: 'type', header: 'Type', accessor: (r) => r.type, render: (r) => <StatusBadge status={r.type} /> },
    {
      key: 'parent',
      header: 'Parent Unit',
      accessor: (r) => (r.parentId ? unitById.get(r.parentId)?.name || '—' : 'Top Level'),
    },
    { key: 'headName', header: 'Unit Head', accessor: (r) => r.headName || '—' },
    { key: 'staffCount', header: 'Staff', accessor: (r) => r.staffCount, align: 'right' },
    { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      accessor: (r) => r.id,
      render: (r) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailTarget(r)}
            className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200"
            title="View Unit Details"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {canUpdate('org_units') && (
            <>
              <button
                type="button"
                onClick={() => setEditTarget(r)}
                className="rounded-lg bg-sky-50 p-1.5 text-[#1166A5] hover:bg-sky-100"
                title="Edit / Reassign Parent"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              {r.type !== 'university' && (
                <button
                  type="button"
                  onClick={() => setToggleTarget(r)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                    r.status === 'active'
                      ? 'bg-rose-50 text-[#DC4652] hover:bg-rose-100'
                      : 'bg-emerald-50 text-[#16A36A] hover:bg-emerald-100'
                  }`}
                >
                  {r.status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            Organizational Hierarchy —{' '}
            {isUniversityScope ? 'University Structure' : ORG_UNIT_LABELS[unitType as OrgUnit['type']].plural}
          </h2>
          <p className="text-xs text-[#64748B]">
            {isUniversityScope
              ? 'Complete university hierarchy — University, Colleges, Directorates, Departments & Offices with parent-child validation.'
              : `Manage ${ORG_UNIT_LABELS[unitType as OrgUnit['type']].plural.toLowerCase()} only. Parent units and subordinate units are shown inside the hierarchy tree for context.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg px-3 py-1.5 ${viewMode === 'table' ? 'bg-[#1166A5] text-white' : 'text-[#64748B]'}`}
            >
              Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`rounded-lg px-3 py-1.5 ${viewMode === 'tree' ? 'bg-[#1166A5] text-white' : 'text-[#64748B]'}`}
            >
              Hierarchy Tree
            </button>
          </div>
          {canCreate('org_units') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
            >
              <Plus className="h-4 w-4" />
              Add Organizational Unit
            </button>
          )}
        </div>
      </div>

      {viewMode === 'tree' ? (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter organizational tree by name, code, or unit head..."
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs"
            />
            <div className="flex items-center gap-2">
              <select
                value={treeStatus}
                onChange={(e) => setTreeStatus(e.target.value as 'all' | 'active' | 'inactive')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#12324D]"
                aria-label="Filter tree by status"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
              <span className="text-xs font-semibold text-[#64748B]">
                {isUniversityScope
                  ? `${store.orgUnits.length} total units`
                  : `${units.length} ${ORG_UNIT_LABELS[unitType as OrgUnit['type']].plural.toLowerCase()}`}
              </span>
            </div>
          </div>
          {treeRoots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-[#64748B]">
              No {isUniversityScope ? 'organizational units' : ORG_UNIT_LABELS[unitType as OrgUnit['type']].plural.toLowerCase()} have been configured yet. Use “Add Organizational Unit” to create the first one.
            </div>
          ) : (
            renderTree(treeRoots)
          )}
        </div>
      ) : (
        <DataTable
          data={units}
          columns={columns}
          rowKey={(r) => r.id}
          exportFilename={`hu-org-${unitType}`}
          onRowClick={(r) => setDetailTarget(r)}
          filters={[
            {
              key: 'status',
              label: 'Status',
              options: [
                { label: 'Active', value: 'active' },
                { label: 'Inactive', value: 'inactive' },
              ],
              predicate: (r, val) => r.status === val,
            },
          ]}
        />
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={createOpen || Boolean(editTarget)}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Unit — ${editTarget.name}` : 'Create Organizational Unit'}
        subtitle="Validate unique unit code and valid parent-child hierarchy"
      >
        <form onSubmit={editTarget ? handleEdit : handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Unit Code *</label>
              <input
                required
                value={formState.code}
                onChange={(e) => setFormState({ ...formState, code: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="COL-ENG"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Unit Type *</label>
              <select
                value={formState.type}
                disabled={isTypeLocked || Boolean(editTarget)}
                onChange={(e) => handleFormTypeChange(e.target.value as OrgUnit['type'])}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="university" disabled={store.orgUnits.some((u) => u.type === 'university')}>
                  University
                </option>
                <option value="college">College</option>
                <option value="directorate">Directorate</option>
                <option value="department">Department</option>
                <option value="office">Office</option>
              </select>
              <p className="mt-1 text-[10px] text-[#64748B]">
                {isTypeLocked
                  ? `Creating ${ORG_UNIT_LABELS[formState.type].plural.toLowerCase()} from this submenu.`
                  : editTarget
                    ? 'Unit type is fixed after creation to protect reporting history.'
                    : 'Choose the level of the new unit.'}
              </p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Unit Name *</label>
            <input
              required
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              placeholder="Haramaya Institute of Technology"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              Parent Organizational Unit {formState.type !== 'university' ? '*' : ''}
            </label>
            <select
              value={formState.parentId}
              required={formState.type !== 'university'}
              onChange={(e) => setFormState({ ...formState, parentId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              {formState.type === 'university' ? (
                <option value="">None (University root)</option>
              ) : (
                <>
                  {!formState.parentId && <option value="">Select a valid parent unit...</option>}
                  {parentOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      [{ORG_UNIT_LABELS[u.type].singular}] {u.code} — {u.name}
                      {u.status === 'inactive' ? ' (inactive)' : ''}
                    </option>
                  ))}
                </>
              )}
            </select>
            <p className="mt-1 text-[10px] text-[#64748B]">
              {formState.type === 'university'
                ? 'The university is the root unit and cannot have a parent.'
                : `Allowed parent type: ${VALID_ORG_PARENT_TYPES[formState.type]
                    .map((t) => ORG_UNIT_LABELS[t].singular)
                    .join(' or ')}. A unit cannot be moved under itself or one of its own descendants.`}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Unit Head</label>
              <input
                list="org-unit-head-options"
                value={formState.headName}
                onChange={(e) => setFormState({ ...formState, headName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                placeholder="Dr. / Ato Name"
              />
              <datalist id="org-unit-head-options">
                {store.users.map((u) => (
                  <option key={u.id} value={u.fullName}>
                    {u.title || ACTOR_ROLES[u.role].label} · {u.email}
                  </option>
                ))}
              </datalist>
              <p className="mt-1 text-[10px] text-[#64748B]">
                Choose an existing account or type the name of the responsible head.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Staff Count</label>
              <input
                type="number"
                min={0}
                value={formState.staffCount}
                onChange={(e) => setFormState({ ...formState, staffCount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={formBusy}
              onClick={() => {
                setCreateOpen(false);
                setEditTarget(null);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {formBusy ? 'Saving...' : editTarget ? 'Save Changes' : 'Save Unit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Unit Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.name || 'Unit Details'}
        subtitle={detailTarget ? `${detailTarget.code} · ${detailTarget.type.toUpperCase()}` : ''}
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div className="col-span-2">
                <span className="text-[#64748B]">Hierarchy Path</span>
                <p className="mt-0.5 font-semibold text-[#12324D]">{hierarchyPath(detailTarget)}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Unit Type</span>
                <div className="mt-0.5">
                  <StatusBadge status={detailTarget.type} />
                </div>
              </div>
              <div>
                <span className="text-[#64748B]">Parent Unit</span>
                <p className="font-semibold text-[#12324D]">
                  {detailTarget.parentId ? unitById.get(detailTarget.parentId)?.name || '—' : 'Top-Level University'}
                </p>
              </div>
              <div>
                <span className="text-[#64748B]">Unit Head</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.headName || 'Unassigned'}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Staff Count</span>
                <p className="font-semibold text-[#12324D]">{detailTarget.staffCount}</p>
              </div>
              <div>
                <span className="text-[#64748B]">Status</span>
                <div className="mt-0.5">
                  <StatusBadge status={detailTarget.status} />
                </div>
              </div>
            </div>
            <div>
              <h4 className="mb-2 font-bold text-[#12324D]">Direct Subordinate Units</h4>
              {store.orgUnits.filter((u) => u.parentId === detailTarget.id).length === 0 ? (
                <p className="text-[#64748B]">No child units assigned.</p>
              ) : (
                <div className="space-y-1.5">
                  {store.orgUnits
                    .filter((u) => u.parentId === detailTarget.id)
                    .map((c) => (
                      <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                        <span className="font-semibold text-[#12324D]">
                          <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-[#64748B]">
                            {c.code}
                          </span>
                          {c.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={c.type} />
                          <StatusBadge status={c.status} />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="mb-2 font-bold text-[#12324D]">Assigned Accounts</h4>
              {store.users.filter((u) => u.orgUnitId === detailTarget.id).length === 0 ? (
                <p className="text-[#64748B]">No user accounts directly assigned to this unit.</p>
              ) : (
                <div className="space-y-1.5">
                  {store.users
                    .filter((u) => u.orgUnitId === detailTarget.id)
                    .map((u) => (
                      <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                        <span>
                          <strong className="text-[#12324D]">{u.fullName}</strong> ({u.email})
                        </span>
                        <span className="text-[11px] font-semibold text-[#1166A5]">{ACTOR_ROLES[u.role].shortLabel}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
            {canUpdate('org_units') && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                {detailTarget.type !== 'university' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTarget(null);
                      setToggleTarget(detailTarget);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      detailTarget.status === 'active'
                        ? 'bg-rose-50 text-[#DC4652] hover:bg-rose-100'
                        : 'bg-emerald-50 text-[#16A36A] hover:bg-emerald-100'
                    }`}
                  >
                    {detailTarget.status === 'active' ? 'Deactivate Unit' : 'Activate Unit'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDetailTarget(null);
                    setEditTarget(detailTarget);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit / Move Unit
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.status === 'active' ? 'Deactivate Organizational Unit' : 'Activate Organizational Unit'}
        message={`Confirm ${toggleTarget?.status === 'active' ? 'deactivating' : 'activating'} ${toggleTarget?.name}? The unit and its historical reporting references are preserved.`}
        variant={toggleTarget?.status === 'active' ? 'danger' : 'primary'}
        busy={toggleBusy}
        onConfirm={handleToggleStatus}
      />
    </div>
  );
};

// =========================================================================
// 4. ACADEMIC & REPORTING CONFIGURATION WORKSPACE
// =========================================================================
export const ReportingCyclesWorkspace: React.FC<{
  filterType?: ReportingCycle['periodType'] | 'all';
  viewMode?: 'academic_years' | 'strategic_periods' | 'cycles' | 'deadlines' | 'progress';
}> = ({ filterType = 'all', viewMode }) => {
  const inferredTab: 'academic_years' | 'strategic_periods' | 'cycles' | 'deadlines' | 'progress' =
    viewMode || (filterType === 'strategic' ? 'strategic_periods' : 'cycles');

  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canCreate, canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState(inferredTab);
  useEffect(() => {
    setActiveTab(inferredTab);
  }, [inferredTab]);

  // Academic Year modal state
  const [ayOpen, setAyOpen] = useState(false);
  const [ayEdit, setAyEdit] = useState<AcademicYear | null>(null);
  const [aySaving, setAySaving] = useState(false);
  const [ayForm, setAyForm] = useState({ label: '', startDate: '2027-07-01', endDate: '2028-06-30', isCurrent: false });

  // Strategic Period modal state
  const [spOpen, setSpOpen] = useState(false);
  const [spEdit, setSpEdit] = useState<StrategicPeriod | null>(null);
  const [spSaving, setSpSaving] = useState(false);
  const [spForm, setSpForm] = useState({ name: '', startYear: 2031, endYear: 2035, status: 'open' as StrategicPeriod['status'] });

  // Reporting Cycle modal state
  const [cycleOpen, setCycleOpen] = useState(false);
  const [cycleEdit, setCycleEdit] = useState<ReportingCycle | null>(null);
  const [cycleSaving, setCycleSaving] = useState(false);
  const [cycleForm, setCycleForm] = useState({
    name: '',
    academicYear: '2026/27 (2019 E.C.)',
    periodType: (filterType === 'all' ? 'quarterly' : filterType) as ReportingCycle['periodType'],
    startDate: '2027-01-01',
    endDate: '2027-03-31',
    submissionDeadline: '2027-04-15',
    status: 'open' as ReportingCycle['status'],
  });

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'academic' | 'strategic' | 'cycle'; id: string; name: string } | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [extensionTarget, setExtensionTarget] = useState<ReportingCycle | null>(null);
  const [extensionDate, setExtensionDate] = useState('');
  const [extensionBusy, setExtensionBusy] = useState(false);

  if (error) {
    return <ErrorState message="Unable to load academic and reporting configuration." onRetry={() => refetch()} />;
  }
  if (isLoading || !store) return <DashboardSkeleton />;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });

  const cycles = store.reportingCycles.filter((c) => (filterType === 'all' ? true : c.periodType === filterType));
  const displayedCycles =
    activeTab === 'deadlines'
      ? [...cycles].sort((a, b) => a.submissionDeadline.localeCompare(b.submissionDeadline))
      : cycles;
  const academicYearLabels = store.academicYears.map((a) => a.label).filter(Boolean);
  const cycleAcademicOptions = Array.from(new Set([...academicYearLabels, cycleForm.academicYear])).filter(Boolean);

  const todayIso = new Date().toISOString().slice(0, 10);
  const daysUntil = (date: string): number => {
    const start = new Date(`${todayIso}T00:00:00Z`).getTime();
    const end = new Date(`${date}T00:00:00Z`).getTime();
    if (Number.isNaN(end)) return 0;
    return Math.round((end - start) / 86400000);
  };
  const deadlineLabel = (date: string): { text: string; tone: string } => {
    const diff = daysUntil(date);
    if (diff < 0) return { text: `${Math.abs(diff)} day(s) overdue`, tone: 'text-[#DC4652]' };
    if (diff === 0) return { text: 'Due today', tone: 'text-amber-600' };
    if (diff <= 14) return { text: `${diff} day(s) left`, tone: 'text-amber-600' };
    return { text: `${diff} day(s) left`, tone: 'text-[#64748B]' };
  };
  const expectedUnits = store.orgUnits.filter((u) => u.type === 'college' || u.type === 'directorate' || u.type === 'department');
  const progressRows = cycles.map((cycle) => {
    const matchingReports = store.reports.filter(
      (r) =>
        r.reportingPeriod === cycle.name ||
        cycle.name.includes(r.reportingPeriod) ||
        r.reportingPeriod.includes(cycle.name)
    );
    const submittedUnitIds = new Set(matchingReports.map((r) => r.orgUnitId));
    const approved = matchingReports.filter((r) => r.status === 'approved').length;
    const pendingReview = matchingReports.filter((r) =>
      ['submitted', 'under_review', 'returned'].includes(r.status)
    ).length;
    const expected = Math.max(expectedUnits.length, submittedUnitIds.size, 1);
    const completion = Math.min(100, Math.round((submittedUnitIds.size / expected) * 100));
    const missingUnits = expectedUnits.filter((u) => !submittedUnitIds.has(u.id));
    return {
      cycle,
      reports: matchingReports,
      submittedUnits: submittedUnitIds.size,
      expectedUnits: expected,
      approved,
      pendingReview,
      completion,
      missingUnits,
    };
  });

  const handleSendReminder = async (cycle: ReportingCycle) => {
    if (busyKey) return;
    setBusyKey(`cycle-remind-${cycle.id}`);
    try {
      await spmsService.sendReportingCycleReminder(cycle.id);
      await invalidate();
      notify({
        type: 'success',
        title: 'Reminder Sent',
        message: `Submission reminder for ${cycle.name} was sent to deans, directorate heads and department focal persons.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Reminder Failed',
        message: err instanceof Error ? err.message : 'Unable to send reminder.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleExtendDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extensionTarget || extensionBusy) return;
    if (!extensionDate || Number.isNaN(new Date(extensionDate).getTime())) {
      notify({ type: 'error', title: 'Invalid Deadline', message: 'Select a valid extension date.' });
      return;
    }
    if (extensionDate <= extensionTarget.submissionDeadline) {
      notify({
        type: 'error',
        title: 'Invalid Extension',
        message: `The new deadline must be later than the current deadline (${extensionTarget.submissionDeadline}).`,
      });
      return;
    }
    if (extensionDate < extensionTarget.startDate) {
      notify({
        type: 'error',
        title: 'Invalid Extension',
        message: 'The deadline cannot precede the reporting period start date.',
      });
      return;
    }
    setExtensionBusy(true);
    try {
      await spmsService.updateReportingCycle(extensionTarget.id, { submissionDeadline: extensionDate });
      await invalidate();
      notify({
        type: 'success',
        title: 'Deadline Extended',
        message: `${extensionTarget.name} submission deadline is now ${extensionDate}.`,
      });
      setExtensionTarget(null);
      setExtensionDate('');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Extension Failed',
        message: err instanceof Error ? err.message : 'Unable to extend deadline.',
      });
    } finally {
      setExtensionBusy(false);
    }
  };

  const runRowAction = async (key: string, action: () => Promise<void>) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await action();
      await invalidate();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Action Failed',
        message: err instanceof Error ? err.message : 'Unable to complete the requested change.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      if (deleteTarget.kind === 'academic') {
        await spmsService.deleteAcademicYear(deleteTarget.id);
        notify({ type: 'info', title: 'Academic Year Removed', message: deleteTarget.name });
      } else if (deleteTarget.kind === 'strategic') {
        const result = (await spmsService.deleteStrategicPeriod(deleteTarget.id)) as
          | { archived?: boolean }
          | undefined;
        if (result?.archived) {
          notify({
            type: 'info',
            title: 'Strategic Period Archived',
            message: `${deleteTarget.name} is referenced by reporting periods and was closed instead of deleted.`,
          });
        } else {
          notify({ type: 'info', title: 'Strategic Period Removed', message: deleteTarget.name });
        }
      } else {
        await spmsService.deleteReportingCycle(deleteTarget.id);
        notify({
          type: 'info',
          title: 'Reporting Period Closed & Archived',
          message: `${deleteTarget.name} has been closed and preserved for reporting history.`,
        });
      }
      await invalidate();
      setDeleteTarget(null);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Cannot Delete',
        message: err instanceof Error ? err.message : 'Unable to complete deletion.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">Academic & Reporting Configuration</h2>
          <p className="text-xs text-[#64748B]">
            Configure academic years, 5-year strategic periods, quarterly/midterm/annual windows & deadlines.
          </p>
        </div>
        {canCreate('reporting_cycles') && (
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'academic_years') {
                setAyEdit(null);
                setAyForm({ label: '', startDate: '2027-07-01', endDate: '2028-06-30', isCurrent: false });
                setAyOpen(true);
              } else if (activeTab === 'strategic_periods') {
                setSpEdit(null);
                setSpForm({ name: '', startYear: 2031, endYear: 2035, status: 'open' });
                setSpOpen(true);
              } else {
                setCycleEdit(null);
                setCycleForm({
                  name: '',
                  academicYear:
                    store.academicYears.find((a) => a.isCurrent)?.label ||
                    store.academicYears[0]?.label ||
                    store.settings.currentAcademicYear,
                  periodType: filterType === 'all' ? 'quarterly' : filterType,
                  startDate: '2027-01-01',
                  endDate: '2027-03-31',
                  submissionDeadline: '2027-04-15',
                  status: 'open',
                });
                setCycleOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C]"
          >
            <Plus className="h-4 w-4" />
            {activeTab === 'academic_years'
              ? 'Add Academic Year'
              : activeTab === 'strategic_periods'
                ? 'Add Strategic Period'
                : 'Configure Reporting Period'}
          </button>
        )}
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-xs font-semibold">
        {[
          { key: 'academic_years', label: 'Academic Years' },
          { key: 'strategic_periods', label: 'Strategic Periods' },
          { key: 'cycles', label: 'Reporting Periods' },
          { key: 'deadlines', label: 'Submission Deadlines' },
          { key: 'progress', label: 'Submission Progress' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key as typeof activeTab)}
            className={`rounded-xl px-3.5 py-2 transition ${
              activeTab === t.key ? 'bg-[#1166A5] text-white' : 'bg-white text-[#64748B] hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'academic_years' && (
        <DataTable<AcademicYear>
          data={store.academicYears}
          rowKey={(r) => r.id}
          exportFilename="hu-academic-years"
          columns={[
            { key: 'label', header: 'Academic Year', accessor: (r) => r.label, render: (r) => <span className="font-bold text-[#12324D]">{r.label}</span> },
            { key: 'startDate', header: 'Start Date', accessor: (r) => r.startDate },
            { key: 'endDate', header: 'End Date', accessor: (r) => r.endDate },
            {
              key: 'isCurrent',
              header: 'Current',
              accessor: (r) => (r.isCurrent ? 'Active' : 'Inactive'),
              render: (r) => <StatusBadge status={r.isCurrent ? 'active' : 'closed'} />,
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              accessor: (r) => r.id,
              render: (r) =>
                canUpdate('reporting_cycles') ? (
                  <div className="flex gap-1.5">
                    {!r.isCurrent && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() =>
                          runRowAction(`ay-current-${r.id}`, async () => {
                            await spmsService.updateAcademicYear(r.id, { isCurrent: true });
                            notify({ type: 'success', title: 'Academic Year Activated', message: r.label });
                          })
                        }
                        className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#16A36A] disabled:opacity-50"
                      >
                        {busyKey === `ay-current-${r.id}` ? 'Activating...' : 'Set Current'}
                      </button>
                    )}
                    <button
                      type="button"
                      title="Edit Academic Year"
                      onClick={() => {
                        setAyEdit(r);
                        setAyForm({ label: r.label, startDate: r.startDate, endDate: r.endDate, isCurrent: r.isCurrent });
                        setAyOpen(true);
                      }}
                      className="rounded-lg bg-sky-50 p-1.5 text-[#1166A5]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {!r.isCurrent && (
                      <button
                        type="button"
                        title="Delete Unused Academic Year"
                        disabled={Boolean(busyKey)}
                        onClick={() => setDeleteTarget({ kind: 'academic', id: r.id, name: r.label })}
                        className="rounded-lg bg-rose-50 p-1.5 text-[#DC4652] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : null,
            },
          ]}
        />
      )}

      {activeTab === 'strategic_periods' && (
        <DataTable<StrategicPeriod>
          data={store.strategicPeriods}
          rowKey={(r) => r.id}
          exportFilename="hu-strategic-periods"
          columns={[
            { key: 'name', header: 'Strategic Period', accessor: (r) => r.name, render: (r) => <span className="font-bold text-[#12324D]">{r.name}</span> },
            { key: 'horizon', header: 'Horizon', accessor: (r) => `${r.startYear}–${r.endYear}` },
            { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              accessor: (r) => r.id,
              render: (r) =>
                canUpdate('reporting_cycles') ? (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      title="Edit Strategic Period"
                      onClick={() => {
                        setSpEdit(r);
                        setSpForm({ name: r.name, startYear: r.startYear, endYear: r.endYear, status: r.status });
                        setSpOpen(true);
                      }}
                      className="rounded-lg bg-sky-50 p-1.5 text-[#1166A5]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runRowAction(`sp-toggle-${r.id}`, async () => {
                          const next = r.status === 'open' ? 'closed' : 'open';
                          await spmsService.updateStrategicPeriod(r.id, { status: next });
                          notify({ type: 'success', title: 'Period Updated', message: `${r.name} is now ${next}.` });
                        })
                      }
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] disabled:opacity-50"
                    >
                      {busyKey === `sp-toggle-${r.id}` ? 'Updating...' : r.status === 'open' ? 'Close' : 'Open'}
                    </button>
                    <button
                      type="button"
                      title="Delete or Archive Strategic Period"
                      disabled={Boolean(busyKey)}
                      onClick={() => setDeleteTarget({ kind: 'strategic', id: r.id, name: r.name })}
                      className="rounded-lg bg-rose-50 p-1.5 text-[#DC4652] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null,
            },
          ]}
        />
      )}

      {activeTab === 'progress' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Reporting Periods</p>
              <p className="mt-1 text-2xl font-bold text-[#12324D]">{progressRows.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1166A5]">Open Periods</p>
              <p className="mt-1 text-2xl font-bold text-[#1166A5]">
                {progressRows.filter((r) => r.cycle.status === 'open').length}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16A36A]">Approved Reports</p>
              <p className="mt-1 text-2xl font-bold text-[#16A36A]">
                {progressRows.reduce((sum, r) => sum + r.approved, 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-card">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DC4652]">Overdue Periods</p>
              <p className="mt-1 text-2xl font-bold text-[#DC4652]">
                {progressRows.filter((r) => r.cycle.status === 'open' && daysUntil(r.cycle.submissionDeadline) < 0).length}
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="mb-3 text-sm font-bold text-[#12324D]">Submission Progress by Reporting Period</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Reporting Period</th>
                    <th className="px-3 py-2">Frequency</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Deadline</th>
                    <th className="px-3 py-2 text-right">Units Submitted</th>
                    <th className="px-3 py-2 text-right">Approved</th>
                    <th className="px-3 py-2 text-right">In Review</th>
                    <th className="px-3 py-2">Completion</th>
                    <th className="px-3 py-2">Outstanding Units</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {progressRows.map((row) => {
                    const countdown = deadlineLabel(row.cycle.submissionDeadline);
                    return (
                      <tr key={row.cycle.id} className="border-t border-slate-100 align-top">
                        <td className="px-3 py-2 font-semibold text-[#12324D]">{row.cycle.name}</td>
                        <td className="px-3 py-2"><StatusBadge status={row.cycle.periodType} /></td>
                        <td className="px-3 py-2"><StatusBadge status={row.cycle.status} /></td>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#12324D]">{row.cycle.submissionDeadline}</p>
                          <p className={`text-[10px] font-semibold ${countdown.tone}`}>{countdown.text}</p>
                        </td>
                        <td className="px-3 py-2 text-right">{row.submittedUnits} / {row.expectedUnits}</td>
                        <td className="px-3 py-2 text-right font-semibold text-[#16A36A]">{row.approved}</td>
                        <td className="px-3 py-2 text-right font-semibold text-amber-600">{row.pendingReview}</td>
                        <td className="px-3 py-2">
                          <div className="min-w-28">
                            <p className="font-bold text-[#1166A5]">{row.completion}%</p>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${row.completion >= 80 ? 'bg-[#16A36A]' : row.completion >= 50 ? 'bg-amber-500' : 'bg-[#DC4652]'}`}
                                style={{ width: `${row.completion}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {row.missingUnits.length === 0 ? (
                            <span className="text-[11px] font-semibold text-[#16A36A]">All units submitted</span>
                          ) : (
                            <span className="text-[11px] text-[#64748B]">
                              {row.missingUnits.slice(0, 3).map((u) => u.code).join(', ')}
                              {row.missingUnits.length > 3 ? ` +${row.missingUnits.length - 3} more` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {canUpdate('reporting_cycles') && row.cycle.status === 'open' ? (
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={Boolean(busyKey)}
                                onClick={() => void handleSendReminder(row.cycle)}
                                className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 disabled:opacity-50"
                              >
                                {busyKey === `cycle-remind-${row.cycle.id}` ? 'Sending...' : 'Send Reminder'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setExtensionTarget(row.cycle);
                                  setExtensionDate(row.cycle.submissionDeadline);
                                }}
                                className="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-[#1166A5]"
                              >
                                Extend
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#64748B]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {(activeTab === 'cycles' || activeTab === 'deadlines') && (
        <DataTable<ReportingCycle>
          data={displayedCycles}
          rowKey={(r) => r.id}
          exportFilename={`hu-reporting-${activeTab}`}
          columns={[
            { key: 'name', header: 'Reporting Period', accessor: (r) => r.name, render: (r) => <span className="font-bold text-[#12324D]">{r.name}</span> },
            { key: 'academicYear', header: 'Academic Year', accessor: (r) => r.academicYear },
            { key: 'periodType', header: 'Frequency', accessor: (r) => r.periodType, render: (r) => <StatusBadge status={r.periodType} /> },
            { key: 'window', header: 'Period Dates', accessor: (r) => `${r.startDate} → ${r.endDate}` },
            {
              key: 'submissionDeadline',
              header: 'Submission Deadline',
              accessor: (r) => r.submissionDeadline,
              render: (r) => {
                const countdown = deadlineLabel(r.submissionDeadline);
                return (
                  <div>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#12324D]">
                      <Calendar className="h-3.5 w-3.5 text-[#E99A21]" />
                      {r.submissionDeadline}
                    </span>
                    <p className={`text-[10px] font-semibold ${countdown.tone}`}>{countdown.text}</p>
                  </div>
                );
              },
            },
            { key: 'status', header: 'Status', accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions',
              header: 'Controls',
              sortable: false,
              accessor: (r) => r.id,
              render: (r) =>
                canUpdate('reporting_cycles') ? (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCycleEdit(r);
                        setCycleForm({
                          name: r.name,
                          academicYear: r.academicYear,
                          periodType: r.periodType,
                          startDate: r.startDate,
                          endDate: r.endDate,
                          submissionDeadline: r.submissionDeadline,
                          status: r.status,
                        });
                        setCycleOpen(true);
                      }}
                      className="rounded-lg bg-sky-50 p-1.5 text-[#1166A5]"
                      title="Edit Period & Deadline"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {r.status === 'open' && (
                      <button
                        type="button"
                        title="Send Submission Reminder"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleSendReminder(r)}
                        className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 disabled:opacity-50"
                      >
                        {busyKey === `cycle-remind-${r.id}` ? 'Sending...' : 'Remind'}
                      </button>
                    )}
                    <button
                      type="button"
                      title="Extend Submission Deadline"
                      onClick={() => {
                        setExtensionTarget(r);
                        setExtensionDate(r.submissionDeadline);
                      }}
                      className="rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700"
                    >
                      Extend
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runRowAction(`cycle-toggle-${r.id}`, async () => {
                          const next = r.status === 'open' ? 'closed' : 'open';
                          await spmsService.updateCycleStatus(r.id, next);
                          notify({ type: 'success', title: 'Cycle Updated', message: `${r.name} is now ${next}.` });
                        })
                      }
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#12324D] disabled:opacity-50"
                    >
                      {busyKey === `cycle-toggle-${r.id}` ? 'Updating...' : r.status === 'open' ? 'Close' : 'Open'}
                    </button>
                    <button
                      type="button"
                      title="Archive / Close Reporting Period"
                      disabled={Boolean(busyKey)}
                      onClick={() => setDeleteTarget({ kind: 'cycle', id: r.id, name: r.name })}
                      className="rounded-lg bg-rose-50 p-1.5 text-[#DC4652] disabled:opacity-50"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null,
            },
          ]}
        />
      )}

      <Modal
        open={Boolean(extensionTarget)}
        onClose={() => {
          if (!extensionBusy) {
            setExtensionTarget(null);
            setExtensionDate('');
          }
        }}
        title="Extend Submission Deadline"
        subtitle={extensionTarget ? `${extensionTarget.name} · Current deadline: ${extensionTarget.submissionDeadline}` : undefined}
      >
        <form onSubmit={handleExtendDeadline} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">New Submission Deadline *</label>
            <input
              type="date"
              required
              min={extensionTarget?.submissionDeadline || undefined}
              value={extensionDate}
              onChange={(e) => setExtensionDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <p className="mt-1 text-[11px] text-[#64748B]">
              The new deadline must be later than the current deadline. An updated deadline notification is sent to reporting units.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={extensionBusy}
              onClick={() => {
                setExtensionTarget(null);
                setExtensionDate('');
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={extensionBusy}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {extensionBusy ? 'Extending...' : 'Extend Deadline'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Academic Year Modal */}
      <Modal
        open={ayOpen}
        onClose={() => setAyOpen(false)}
        title={ayEdit ? 'Edit Academic Year' : 'Configure Academic Year'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (aySaving) return;
            setAySaving(true);
            try {
              if (ayEdit) {
                await spmsService.updateAcademicYear(ayEdit.id, ayForm);
              } else {
                await spmsService.createAcademicYear(ayForm);
              }
              await invalidate();
              notify({ type: 'success', title: 'Academic Year Saved', message: ayForm.label });
              setAyOpen(false);
            } catch (err) {
              notify({ type: 'error', title: 'Validation Failed', message: err instanceof Error ? err.message : 'Check dates' });
            } finally {
              setAySaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Academic Year Label *</label>
            <input required value={ayForm.label} onChange={(e) => setAyForm({ ...ayForm, label: e.target.value })} placeholder="2027/28 (2020 E.C.)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Date *</label>
              <input type="date" required value={ayForm.startDate} onChange={(e) => setAyForm({ ...ayForm, startDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Date *</label>
              <input type="date" required value={ayForm.endDate} onChange={(e) => setAyForm({ ...ayForm, endDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#12324D]">
            <input type="checkbox" checked={ayForm.isCurrent} onChange={(e) => setAyForm({ ...ayForm, isCurrent: e.target.checked })} />
            Set as active current academic year
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAyOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={aySaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {aySaving ? 'Saving...' : 'Save Academic Year'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Strategic Period Modal */}
      <Modal
        open={spOpen}
        onClose={() => setSpOpen(false)}
        title={spEdit ? 'Edit Strategic Period' : 'Configure Strategic Period'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (spSaving) return;
            setSpSaving(true);
            try {
              if (spEdit) {
                await spmsService.updateStrategicPeriod(spEdit.id, spForm);
              } else {
                await spmsService.createStrategicPeriod(spForm);
              }
              await invalidate();
              notify({ type: 'success', title: 'Strategic Period Saved', message: spForm.name });
              setSpOpen(false);
            } catch (err) {
              notify({ type: 'error', title: 'Validation Failed', message: err instanceof Error ? err.message : 'Check years' });
            } finally {
              setSpSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Strategic Period Name *</label>
            <input required value={spForm.name} onChange={(e) => setSpForm({ ...spForm, name: e.target.value })} placeholder="HU 2025-2030 Strategic Period" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Year *</label>
              <input type="number" required min={1900} max={2200} step={1} value={spForm.startYear} onChange={(e) => setSpForm({ ...spForm, startYear: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Year *</label>
              <input type="number" required min={1900} max={2200} step={1} value={spForm.endYear} onChange={(e) => setSpForm({ ...spForm, endYear: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select value={spForm.status} onChange={(e) => setSpForm({ ...spForm, status: e.target.value as StrategicPeriod['status'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="open">Open</option>
                <option value="upcoming">Upcoming</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSpOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={spSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {spSaving ? 'Saving...' : 'Save Strategic Period'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reporting Cycle Modal */}
      <Modal
        open={cycleOpen}
        onClose={() => setCycleOpen(false)}
        title={cycleEdit ? 'Edit Reporting Cycle & Deadline' : 'Configure Reporting Cycle'}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (cycleSaving) return;
            setCycleSaving(true);
            try {
              if (cycleEdit) {
                await spmsService.updateReportingCycle(cycleEdit.id, cycleForm);
              } else {
                await spmsService.createReportingCycle({ ...cycleForm, completionRate: 0 });
              }
              await invalidate();
              notify({ type: 'success', title: 'Reporting Cycle Saved', message: `${cycleForm.name} configured.` });
              setCycleOpen(false);
            } catch (err) {
              notify({ type: 'error', title: 'Cycle Validation Failed', message: err instanceof Error ? err.message : 'Check period dates' });
            } finally {
              setCycleSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold">Cycle Name *</label>
            <input required value={cycleForm.name} onChange={(e) => setCycleForm({ ...cycleForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="FY 2026/27 Quarter 3" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Academic Year</label>
              <select
                value={cycleForm.academicYear}
                onChange={(e) => setCycleForm({ ...cycleForm, academicYear: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {cycleAcademicOptions.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Period Type</label>
              <select value={cycleForm.periodType} onChange={(e) => setCycleForm({ ...cycleForm, periodType: e.target.value as ReportingCycle['periodType'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="quarterly">Quarterly</option>
                <option value="midterm">Midterm</option>
                <option value="annual">Annual</option>
                <option value="strategic">Strategic</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select value={cycleForm.status} onChange={(e) => setCycleForm({ ...cycleForm, status: e.target.value as ReportingCycle['status'] })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                <option value="open">Open</option>
                <option value="upcoming">Upcoming</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Date *</label>
              <input type="date" required value={cycleForm.startDate} onChange={(e) => setCycleForm({ ...cycleForm, startDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Date *</label>
              <input type="date" required value={cycleForm.endDate} onChange={(e) => setCycleForm({ ...cycleForm, endDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Submission Deadline *</label>
              <input type="date" required value={cycleForm.submissionDeadline} onChange={(e) => setCycleForm({ ...cycleForm, submissionDeadline: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCycleOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={cycleSaving} className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
              {cycleSaving ? 'Saving...' : 'Save Cycle'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.kind === 'academic'
            ? 'Delete Academic Year'
            : deleteTarget?.kind === 'strategic'
              ? 'Delete or Archive Strategic Period'
              : 'Close & Archive Reporting Period'
        }
        message={
          deleteTarget?.kind === 'academic'
            ? `Delete academic year "${deleteTarget.name}"? This is only allowed when no reporting periods reference it.`
            : deleteTarget?.kind === 'strategic'
              ? `Delete strategic period "${deleteTarget.name}"? If any reporting period references it, the period is closed/archived instead of deleted to preserve reporting history.`
              : `Close and archive reporting period "${deleteTarget?.name}"? The period is marked Closed and retained for audit and reporting history.`
        }
        confirmLabel={
          deleteTarget?.kind === 'cycle' ? 'Close & Archive' : deleteTarget?.kind === 'strategic' ? 'Delete / Archive' : 'Delete'
        }
        variant="danger"
        busy={deleteBusy}
        onConfirm={confirmDelete}
      />
    </div>
  );
};

// =========================================================================
// 5. SYSTEM CONFIGURATION WORKSPACE (SECTION-SPECIFIC)
// =========================================================================
const SETTINGS_SECTION_KEYS: Record<
  'general' | 'profile' | 'branding' | 'notifications' | 'security',
  Array<keyof SystemSettings>
> = {
  general: [
    'shortName',
    'currentAcademicYear',
    'currentQuarter',
    'requireEvidenceOnSubmit',
    'autoLockAfterDeadline',
  ],
  profile: ['universityName', 'universityCode', 'motto', 'address', 'website', 'contactEmail', 'contactPhone'],
  branding: ['logoUrl', 'primaryColor', 'accentColor', 'footerText'],
  notifications: ['emailNotificationsEnabled', 'deadlineReminderDays', 'digestFrequency'],
  security: [
    'sessionTimeoutMinutes',
    'passwordMinLength',
    'maxFailedLoginAttempts',
    'auditRetentionDays',
    'requireMfaForAdmins',
  ],
};

export const SystemConfigWorkspace: React.FC<{
  section?: 'general' | 'profile' | 'branding' | 'notifications' | 'security';
}> = ({ section = 'general' }) => {
  const { data: store, isLoading, error, refetch } = useSpmsData();
  const { canUpdate } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [formState, setFormState] = useState<SystemSettings | undefined>(store?.settings);
  const [saving, setSaving] = useState(false);
  const canEdit = canUpdate('system_config');

  useEffect(() => {
    if (store?.settings) {
      setFormState(store.settings);
    }
  }, [store?.settings, section]);

  if (error) {
    return <ErrorState message="Unable to load system configuration." onRetry={() => refetch()} />;
  }
  if (isLoading || !store || !formState) return <DashboardSkeleton />;

  const academicYearOptions = Array.from(
    new Set(
      [...store.academicYears.map((a) => a.label), formState.currentAcademicYear].filter(
        (label): label is string => Boolean(label && label.trim())
      )
    )
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    setSaving(true);
    try {
      const patch: Partial<SystemSettings> = {};
      for (const key of SETTINGS_SECTION_KEYS[section]) {
        (patch as Record<string, unknown>)[key] = formState[key];
      }
      await spmsService.updateSystemSettings(patch);
      await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      notify({
        type: 'success',
        title: 'Configuration Saved',
        message: `${section.toUpperCase()} settings persisted successfully.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Save Failed',
        message: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">
          System Configuration —{' '}
          {section === 'profile'
            ? 'University Profile'
            : section === 'branding'
              ? 'Institutional Branding'
              : section === 'notifications'
                ? 'Notification Policy'
                : section === 'security'
                  ? 'Security & Session Policy'
                  : 'General Settings'}
        </h2>
        <p className="text-xs text-[#64748B]">
          Persisted institutional governance, branding, alert & security policies. Sensitive secrets are never exposed to the browser.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-[#9A5B00]">
          Read-only: your role does not include permission to modify system configuration.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <fieldset disabled={!canEdit || saving} className="space-y-4 disabled:opacity-80">
        {section === 'general' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Platform Short Name</label>
                <input
                  required
                  value={formState.shortName}
                  onChange={(e) => setFormState({ ...formState, shortName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Current Academic Year</label>
                <select
                  required
                  value={formState.currentAcademicYear}
                  onChange={(e) => setFormState({ ...formState, currentAcademicYear: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {academicYearOptions.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Active Reporting Quarter</label>
                <select
                  value={formState.currentQuarter}
                  onChange={(e) =>
                    setFormState({ ...formState, currentQuarter: e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4' })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="Q1">Q1</option>
                  <option value="Q2">Q2</option>
                  <option value="Q3">Q3</option>
                  <option value="Q4">Q4</option>
                </select>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <label className="flex items-center gap-2 text-xs text-[#12324D]">
                <input
                  type="checkbox"
                  checked={formState.requireEvidenceOnSubmit}
                  onChange={(e) => setFormState({ ...formState, requireEvidenceOnSubmit: e.target.checked })}
                />
                Require supporting evidence attachment on performance report submission
              </label>
              <label className="flex items-center gap-2 text-xs text-[#12324D]">
                <input
                  type="checkbox"
                  checked={formState.autoLockAfterDeadline}
                  onChange={(e) => setFormState({ ...formState, autoLockAfterDeadline: e.target.checked })}
                />
                Automatically lock submissions after reporting cycle deadline
              </label>
            </div>
          </>
        )}

        {section === 'profile' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">University Name *</label>
              <input
                required
                value={formState.universityName}
                onChange={(e) => setFormState({ ...formState, universityName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Institutional Code</label>
              <input
                value={formState.universityCode || ''}
                onChange={(e) => setFormState({ ...formState, universityCode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Official University Motto *</label>
              <input
                required
                value={formState.motto}
                onChange={(e) => setFormState({ ...formState, motto: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Campus Address</label>
              <input
                value={formState.address || ''}
                onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Official Website</label>
              <input
                value={formState.website || ''}
                onChange={(e) => setFormState({ ...formState, website: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">SPDO Contact Email</label>
              <input
                type="email"
                value={formState.contactEmail || ''}
                onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">SPDO Contact Phone</label>
              <input
                value={formState.contactPhone || ''}
                onChange={(e) => setFormState({ ...formState, contactPhone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {section === 'branding' && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <img
                src={formState.logoUrl || '/hu-logo.jpg'}
                alt="Haramaya University Logo"
                className="h-14 w-14 rounded-full border border-slate-200 bg-white object-contain p-1"
              />
              <div>
                <p className="text-xs font-bold text-[#12324D]">{formState.universityName}</p>
                <p className="text-[11px] text-[#64748B]">{formState.motto}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Institutional Logo Path / URL</label>
                <input
                  value={formState.logoUrl || '/hu-logo.jpg'}
                  onChange={(e) => setFormState({ ...formState, logoUrl: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-[#1166A5]" />
                  Primary Brand Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={formState.primaryColor}
                    onChange={(e) => setFormState({ ...formState, primaryColor: e.target.value })}
                    className="h-9 w-12 rounded-lg border border-slate-200"
                  />
                  <input
                    value={formState.primaryColor}
                    onChange={(e) => setFormState({ ...formState, primaryColor: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-[#1166A5]" />
                  Accent Brand Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={formState.accentColor || '#E99A21'}
                    onChange={(e) => setFormState({ ...formState, accentColor: e.target.value })}
                    className="h-9 w-12 rounded-lg border border-slate-200"
                  />
                  <input
                    value={formState.accentColor || '#E99A21'}
                    onChange={(e) => setFormState({ ...formState, accentColor: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Report & Portal Footer Caption</label>
              <input
                value={formState.footerText || ''}
                onChange={(e) => setFormState({ ...formState, footerText: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {section === 'notifications' && (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-xs text-[#12324D]">
              <input
                type="checkbox"
                checked={formState.emailNotificationsEnabled}
                onChange={(e) =>
                  setFormState({ ...formState, emailNotificationsEnabled: e.target.checked })
                }
              />
              Enable automated alerts for reporting deadlines, approvals & returned submissions
            </label>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Deadline Reminder Lead Days</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={30}
                  step={1}
                  value={formState.deadlineReminderDays ?? 7}
                  onChange={(e) =>
                    setFormState({ ...formState, deadlineReminderDays: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Digest Cadence</label>
                <select
                  value={formState.digestFrequency || 'daily'}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      digestFrequency: e.target.value as 'immediate' | 'daily' | 'weekly',
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="immediate">Immediate</option>
                  <option value="daily">Daily Summary</option>
                  <option value="weekly">Weekly Executive Digest</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {section === 'security' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Session Timeout (Minutes)</label>
                <input
                  type="number"
                  required
                  min={5}
                  max={480}
                  step={1}
                  value={formState.sessionTimeoutMinutes}
                  onChange={(e) =>
                    setFormState({ ...formState, sessionTimeoutMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Minimum Password Length</label>
                <input
                  type="number"
                  required
                  min={8}
                  max={64}
                  step={1}
                  value={formState.passwordMinLength ?? 8}
                  onChange={(e) =>
                    setFormState({ ...formState, passwordMinLength: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Max Failed Login Attempts</label>
                <input
                  type="number"
                  required
                  min={3}
                  max={20}
                  step={1}
                  value={formState.maxFailedLoginAttempts ?? 5}
                  onChange={(e) =>
                    setFormState({ ...formState, maxFailedLoginAttempts: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Audit Log Retention (Days)</label>
                <input
                  type="number"
                  required
                  min={90}
                  max={3650}
                  step={1}
                  value={formState.auditRetentionDays ?? 365}
                  onChange={(e) =>
                    setFormState({ ...formState, auditRetentionDays: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#12324D]">
              <input
                type="checkbox"
                checked={Boolean(formState.requireMfaForAdmins)}
                onChange={(e) => setFormState({ ...formState, requireMfaForAdmins: e.target.checked })}
              />
              Enforce multi-factor verification policy for System Administrator accounts
            </label>
          </div>
        )}

        </fieldset>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={!canEdit || saving}
            onClick={() => setFormState(store.settings)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#12324D] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="submit"
            disabled={!canEdit || saving}
            className="rounded-xl bg-[#1166A5] px-5 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
};

// =========================================================================
// 6. SYSTEM MONITORING WORKSPACE (REAL TELEMETRY)
// =========================================================================
export const SystemMonitoringWorkspace: React.FC<{ focus?: 'api' | 'database' | 'storage' | 'errors' }> = ({
  focus = 'api',
}) => {
  const { notify } = useToast();
  const {
    data: health,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['admin-system-health'],
    queryFn: () => spmsService.getSystemMonitoring(),
  });

  if (isLoading) return <DashboardSkeleton />;
  if (error || !health) {
    return <ErrorState message="Failed to query live system health telemetry." onRetry={() => refetch()} />;
  }

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const panels = [
    {
      key: 'api',
      title: 'Backend REST API Status',
      status: health.api.status === 'UP' ? 'active' : 'critical',
      icon: Server,
      summary: `Status ${health.api.status} · Latency ${health.api.responseLatencyMs} ms · Uptime ${Math.floor(
        health.api.uptimeSeconds / 60
      )}m`,
      metrics: [
        ['Runtime', health.api.nodeVersion],
        ['Environment', health.api.environment],
        ['Heap / RSS', `${health.api.heapUsedMb} MB / ${health.api.rssMemoryMb} MB`],
        ['Host Free Memory', `${health.api.hostFreeMemMb} / ${health.api.hostTotalMemMb} MB`],
      ],
    },
    {
      key: 'database',
      title: 'TiDB Cloud MySQL Database Status',
      status: health.database.status === 'CONNECTED' ? 'connected' : 'critical',
      icon: Database,
      summary:
        health.database.status === 'CONNECTED'
          ? `Connected to ${health.database.databaseName} (${health.database.latencyMs} ms SELECT VERSION())`
          : health.database.error || 'Connection error',
      metrics: [
        ['Engine', health.database.engine],
        ['Version', health.database.version],
        ['Transport Security', health.database.sslMode],
        ['Query Latency', `${health.database.latencyMs} ms`],
      ],
    },
    {
      key: 'storage',
      title: 'Document & Evidence Storage',
      status: health.storage.directoryReady ? 'active' : 'warning',
      icon: HardDrive,
      summary: `${health.storage.registeredDocumentsCount} registered evidence files (${formatBytes(
        health.storage.registeredDocumentBytes
      )})`,
      metrics: [
        ['Provider', health.storage.provider.toUpperCase()],
        ['Upload Directory', health.storage.directoryReady ? 'Ready & Writable' : 'Unavailable'],
        ['Physical Files', String(health.storage.physicalFileCount)],
        ['Physical Bytes Used', formatBytes(health.storage.physicalBytesUsed)],
      ],
    },
    {
      key: 'errors',
      title: 'Error & Failure Monitoring',
      status:
        health.errors.failedLoginCount + health.errors.failedSyncCount > 0 ? 'warning' : 'active',
      icon: AlertTriangle,
      summary: `${health.errors.failedLoginCount} failed login(s) · ${health.errors.failedSyncCount} failed integration sync(s)`,
      metrics: [
        ['Failed Sign-ins', String(health.errors.failedLoginCount)],
        ['Failed Sync Jobs', String(health.errors.failedSyncCount)],
        ['Recent Failures Logged', String(health.errors.recentFailures.length)],
        ['Last Checked', new Date(health.checkedAt).toLocaleTimeString()],
      ],
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#12324D]">
            System Health & Infrastructure Monitoring ({focus.toUpperCase()})
          </h2>
          <p className="text-xs text-[#64748B]">
            Real-time API, TiDB Cloud MySQL, storage & failure telemetry · Last checked:{' '}
            {new Date(health.checkedAt).toLocaleString()}
          </p>
        </div>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => {
            refetch();
            notify({ type: 'info', title: 'Telemetry Refreshed' });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Health Check
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {panels.map((p) => {
          const Icon = p.icon;
          const focused = p.key === focus;
          return (
            <div
              key={p.key}
              className={`rounded-2xl border bg-white p-5 shadow-card ${
                focused ? 'border-[#1166A5] ring-2 ring-[#1166A5]/15' : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#1166A5]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-bold text-[#12324D]">{p.title}</h3>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <p className="mt-3 text-xs font-medium text-[#12324D]">{p.summary}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[11px]">
                {p.metrics.map(([k, v]) => (
                  <div key={k}>
                    <span className="text-[#64748B]">{k}</span>
                    <p className="font-semibold text-[#12324D]">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
        <h3 className="text-sm font-bold text-[#12324D]">Recorded System & Authentication Failures</h3>
        {health.errors.recentFailures.length === 0 ? (
          <div className="mt-3 flex items-center gap-2 text-xs text-[#16A36A]">
            <CheckCircle2 className="h-4 w-4" />
            Zero recent errors or integration failures recorded.
          </div>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {health.errors.recentFailures.map((err) => (
              <div key={err.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-[#DC4652]" />
                  <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#DC4652]">
                    {err.source}
                  </span>
                  <span className="text-[#12324D]">{err.message}</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {err.timestamp ? new Date(err.timestamp).toLocaleString() : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
