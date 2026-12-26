import React, { useEffect, useState } from 'react';
import { Bell, FolderKanban, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import { ProfileWorkspace } from '@/pages/modules/DonorAuditDecisionModules';
import type { NotificationPreferences } from '@/types/domain';
import { formatExactMoney, useDonorScope } from './DonorShared';

export const DonorProfileWorkspace: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { scope } = useDonorScope();
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    deadlineAlerts: true,
    reportSubmissions: true,
    securityAlerts: true,
    systemEvents: true,
    emailDigest: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    spmsService
      .getNotificationPreferences()
      .then((loaded) => setPrefs(loaded))
      .catch(() => undefined);
  }, []);

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    try {
      await spmsService.updateNotificationPreferences(prefs);
      notify({
        type: 'success',
        title: 'Preferences Saved',
        message: 'Notification preferences updated.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update Failed',
        message: (err as Error).message || 'Failed to update preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-6">
      <ProfileWorkspace />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Assigned Donor Projects */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <FolderKanban className="h-4 w-4 text-[#1166A5]" />
            Assigned Donor Projects ({scope?.projects.length || 0})
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Authorized project scope for {user?.fullName || 'Donor Project Coordinator'} ({user?.orgUnitName || 'Research & Extension Directorate'}).
          </p>
          <div className="mt-3 space-y-2">
            {(scope?.projects || []).map((proj) => (
              <div
                key={proj.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[#12324D]">
                    {proj.code} — {proj.title}
                  </p>
                  <p className="text-[#64748B]">
                    {proj.donorName} ·{' '}
                    {formatExactMoney(
                      proj.currency === 'ETB' || !proj.currency
                        ? proj.approvedBudgetEtb
                        : proj.approvedBudgetNative || proj.approvedBudgetEtb,
                      proj.currency || 'ETB'
                    )}
                  </p>
                </div>
                <StatusBadge status={proj.status} />
              </div>
            ))}
          </div>
        </div>

        {/* Notification Preferences & Account Security */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Bell className="h-4 w-4 text-[#1166A5]" /> Notification Preferences
            </h3>
            <div className="mt-3 space-y-2 text-xs text-[#12324D]">
              {(
                [
                  ['emailDigest', 'Institutional email digest for donor project portfolio updates'],
                  ['deadlineAlerts', 'Upcoming project, milestone, and report deadline alerts'],
                  ['reportSubmissions', 'Project report submission, return, and approval updates'],
                  ['securityAlerts', 'Confidential financial verification & account security alerts'],
                  ['systemEvents', 'System announcements and reporting period openings'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[key]}
                    onChange={(e) => setPrefs((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSavePrefs}
              disabled={savingPrefs}
              className="mt-3 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D4D82] disabled:opacity-60"
            >
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card text-xs">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Account Security & Authorization Scope
            </h3>
            <div className="mt-2 space-y-1.5 text-[#64748B]">
              <p>
                Assigned Role: <strong className="text-[#12324D]">Donor Project Coordinator</strong>
              </p>
              <p>
                Organizational Unit: <strong className="text-[#12324D]">{user?.orgUnitName || 'Grants Directorate'}</strong>
              </p>
              <p>
                Access Governance: Coordinator access is strictly restricted to assigned donor and project records. Project approvals, budget approvals/revisions, expenditure verifications, and project closures require authorized institutional review (SPDO / President / Internal Auditor).
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
