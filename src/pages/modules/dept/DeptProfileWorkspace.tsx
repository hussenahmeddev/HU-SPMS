import React, { useEffect, useState } from 'react';
import { Bell, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { ProfileWorkspace } from '@/pages/modules/DonorAuditDecisionModules';
import { spmsService } from '@/services/spmsService';
import type { NotificationPreferences } from '@/types/domain';
import { InfoNote } from './DeptShared';

const DEFAULT_PREFS: NotificationPreferences = {
  deadlineAlerts: true,
  reportSubmissions: true,
  securityAlerts: true,
  systemEvents: true,
  emailDigest: false,
};

const PREFERENCE_FIELDS: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}> = [
  {
    key: 'deadlineAlerts',
    label: 'Deadline Alerts',
    description: 'Upcoming reporting deadlines, overdue activities and overdue milestones for your department.',
  },
  {
    key: 'reportSubmissions',
    label: 'Report Workflow Updates',
    description: 'Report returned for correction, reviewer comments, resubmission outcomes and approval decisions.',
  },
  {
    key: 'securityAlerts',
    label: 'Security Alerts',
    description: 'Account security events such as password changes and new sign-ins.',
  },
  {
    key: 'systemEvents',
    label: 'System & Assignment Notifications',
    description: 'New objective, KPI or action-plan assignments, evidence verification updates and institutional announcements.',
  },
  {
    key: 'emailDigest',
    label: 'Email Digest',
    description: 'Receive a periodic summary of department performance notifications by email.',
  },
];

export const DeptProfileWorkspace: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [prefsError, setPrefsError] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingPrefs(true);
      setPrefsError('');
      try {
        const loaded = await spmsService.getNotificationPreferences();
        if (active) setPrefs({ ...DEFAULT_PREFS, ...loaded });
      } catch (err) {
        if (active) setPrefsError(err instanceof Error ? err.message : 'Unable to load notification preferences.');
      } finally {
        if (active) setLoadingPrefs(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const togglePref = (key: keyof NotificationPreferences) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    setPrefsError('');
  };

  const savePrefs = async () => {
    if (savingPrefs) return;
    setSavingPrefs(true);
    setPrefsError('');
    try {
      const saved = await spmsService.updateNotificationPreferences(prefs);
      setPrefs({ ...DEFAULT_PREFS, ...saved });
      notify({
        type: 'success',
        title: 'Notification Preferences Saved',
        message: 'Your department notification delivery settings have been updated.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update notification preferences.';
      setPrefsError(message);
      notify({ type: 'error', title: 'Save Failed', message });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-[#12324D]">My Profile</h2>
        <p className="text-xs text-[#64748B]">
          Manage your personal and contact information, account password, notification preferences and review your
          department assignment and recent account activity. Role, department and permission assignments can only be
          changed by the System Administrator.
        </p>
      </div>

      <ProfileWorkspace />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Notification Preferences</h3>
          </div>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Choose which HU-SPMS notifications are delivered to your account for department work and reporting deadlines.
          </p>
          {loadingPrefs ? (
            <p className="mt-4 text-xs text-[#64748B]">Loading notification preferences...</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {PREFERENCE_FIELDS.map((field) => (
                <label
                  key={field.key}
                  htmlFor={`dept-pref-${field.key}`}
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#12324D]">{field.label}</span>
                    <span className="mt-0.5 block text-[11px] text-[#64748B]">{field.description}</span>
                  </span>
                  <input
                    id={`dept-pref-${field.key}`}
                    type="checkbox"
                    checked={Boolean(prefs[field.key])}
                    onChange={() => togglePref(field.key)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#1166A5]"
                  />
                </label>
              ))}
              {prefsError && (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-[#DC4652]">
                  {prefsError}
                </p>
              )}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={savePrefs}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {savingPrefs ? 'Saving...' : 'Save Notification Preferences'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Account Security &amp; Session Information</h3>
          </div>
          <div className="mt-3 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Sign-in email</span>
              <span className="font-semibold text-[#12324D]">{user?.email || '-'}</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Account status</span>
              <span className="font-semibold capitalize text-[#16A36A]">{user?.status || 'active'}</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Last login</span>
              <span className="font-semibold text-[#12324D]">
                {user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Active session'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Department</span>
              <span className="font-semibold text-[#12324D]">{user?.orgUnitName || 'Not assigned'}</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Role</span>
              <span className="font-semibold text-[#12324D]">Department Head / Performance Focal Person</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className="text-[#64748B]">Password policy</span>
              <span className="font-semibold text-[#12324D]">Minimum 8 characters with mixed case and numbers</span>
            </div>
          </div>
          <div className="mt-4">
            <InfoNote>
              Your HU-SPMS access is limited to the department assigned to your account. Role and department changes are
              performed by the System Administrator and recorded in the audit trail. Use &quot;Change Account Password&quot;
              above to update your credentials.
            </InfoNote>
          </div>
        </div>
      </div>
    </div>
  );
};
