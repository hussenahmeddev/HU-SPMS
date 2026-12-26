import React, { useEffect, useState } from 'react';
import { Bell, CalendarCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { spmsService } from '@/services/spmsService';
import { ProfileWorkspace } from '@/pages/modules/DonorAuditDecisionModules';
import type { NotificationPreferences } from '@/types/domain';
import { useAuditorScope } from '@/pages/modules/auditor/AuditorShared';

export const AuditorProfileWorkspace: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { scope } = useAuditorScope();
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
        message: 'Auditor notification preferences updated.',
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
        {/* Authorized Audit Assignments & Organizational Access Scope */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
            <CalendarCheck className="h-4 w-4 text-[#1166A5]" />
            Assigned Audit Engagements ({scope?.assignments.length || 0})
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Authorized audit assignments & organizational access scope ({scope?.orgUnits.length || 0} units) for {user?.fullName || 'Internal Auditor'}.
          </p>
          <div className="mt-3 space-y-2">
            {(scope?.assignments || []).map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[#12324D]">
                    {a.code} — {a.title}
                  </p>
                  <p className="text-[#64748B]">
                    {a.orgUnitName} · Due {a.dueDate} · {a.progressPercent}% complete
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="mb-2 text-xs font-bold text-[#12324D]">Organizational Units in Scope</p>
            <div className="flex flex-wrap gap-1.5">
              {(scope?.orgUnits || []).map((u) => (
                <span key={u.id} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-[#12324D]">
                  {u.code}: {u.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Notification Preferences & Audit Independence */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#12324D]">
              <Bell className="h-4 w-4 text-[#1166A5]" /> Notification Preferences
            </h3>
            <div className="mt-3 space-y-2 text-xs text-[#12324D]">
              {(
                [
                  ['deadlineAlerts', 'Corrective action due dates & upcoming audit schedules'],
                  ['reportSubmissions', 'New reports awaiting inspection & evidence pending verification'],
                  ['securityAlerts', 'Critical findings, audit trail alerts & confidential access events'],
                  ['systemEvents', 'Audit report review decisions & institutional announcements'],
                  ['emailDigest', 'Daily institutional audit summary digest'],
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
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Audit Governance & Segregation of Duties
            </h3>
            <div className="mt-2 space-y-1.5 text-[#64748B]">
              <p>Assigned Role: <strong className="text-[#12324D]">Internal Auditor / Evaluator</strong></p>
              <p>Organizational Unit: <strong className="text-[#12324D]">{user?.orgUnitName || 'Internal Audit Directorate'}</strong></p>
              <p>Confidential Financial Access: <strong className="text-[#12324D]">{scope?.allowConfidential ? 'Authorized via Active Assignment' : 'Standard Scope Only'}</strong></p>
              <p>
                Independence Controls: Auditors have read-only access to institutional strategic plans, KPIs, and submitted reports, cannot record management responses or implement unit corrective actions, and require authorized executive review for formal audit report approval.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
