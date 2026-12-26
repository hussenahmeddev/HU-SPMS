import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/feedback/ToastContext';
import { DashboardSkeleton, ErrorState } from '@/components/ui/FeedbackStates';
import { SPMS_QUERY_KEY } from '@/hooks/useSpmsData';
import { spmsService } from '@/services/spmsService';
import type { NotificationPreferences } from '@/types/domain';

const DEFAULT_PREFS: NotificationPreferences = {
  deadlineAlerts: true,
  reportSubmissions: true,
  securityAlerts: true,
  systemEvents: true,
  emailDigest: false,
};

export const StudentProfileWorkspace: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const { data: profile, isLoading, error, refetch } = useQuery({
    queryKey: ['student-profile', user?.id],
    queryFn: () => spmsService.getStudentProfile(),
    enabled: Boolean(user),
  });

  const { data: activity = [] } = useQuery({
    queryKey: ['my-account-activity', user?.id],
    queryFn: () => spmsService.getMyActivity(),
    enabled: Boolean(user),
  });

  const { data: loadedPrefs } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () => spmsService.getNotificationPreferences(),
    enabled: Boolean(user),
  });

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
      setBio(profile.academicProfile.bio || '');
      setEmergencyContact(profile.academicProfile.emergencyContact || '');
      setProfileImage(profile.profileImage || '');
    }
  }, [profile]);

  useEffect(() => {
    if (loadedPrefs) setPrefs({ ...DEFAULT_PREFS, ...loadedPrefs });
  }, [loadedPrefs]);

  if (isLoading) return <DashboardSkeleton />;
  if (error || !profile) {
    return <ErrorState message="Unable to load your student profile." onRetry={() => refetch()} />;
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 500 * 1024) {
      notify({ type: 'error', title: 'Image Too Large', message: 'Profile pictures must be 500 KB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfileImage(reader.result);
        notify({ type: 'success', title: 'Picture Loaded', message: 'Click "Save Contact Info" to persist.' });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-5xl space-y-6">
      {/* Identity Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="flex items-center gap-4">
          {profileImage ? (
            <img
              src={profileImage}
              alt={profile.fullName}
              className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1166A5] text-xl font-bold text-white">
              {user?.avatarInitials || 'ST'}
            </div>
          )}
          <div>
            <h2 className="text-lg font-bold text-[#12324D]">{profile.fullName}</h2>
            <p className="text-xs text-[#64748B]">
              {profile.email} · Student ID: <strong className="text-[#12324D]">{profile.studentId || 'N/A'}</strong>
            </p>
            <span className="mt-2 inline-block rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
              Student Workspace · {profile.academicYear}
            </span>
          </div>
        </div>
        <div className="text-right text-xs text-[#64748B]">
          <p>
            Account Status: <strong className="uppercase text-[#16A36A]">{profile.status}</strong>
          </p>
          <p className="mt-1">
            Last Login: {profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleString() : 'Active Session'}
          </p>
        </div>
      </div>

      {/* Institutional Academic Record (Read-Only) */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Authorized Academic & Institutional Information</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-[#64748B]">
            <ShieldCheck className="h-3 w-3 text-[#1166A5]" /> Managed by Registrar / System Admin
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Student ID', profile.studentId || 'Not assigned'],
            ['College / School', profile.collegeName || 'Haramaya University'],
            ['Department', profile.departmentName || profile.orgUnitName],
            ['Academic Program', profile.academicProfile.program || 'Registered Programme'],
            ['Degree Level & Mode', [profile.academicProfile.degreeLevel, profile.academicProfile.studyMode].filter(Boolean).join(' · ') || 'Regular'],
            ['Year & Semester', [profile.academicProfile.yearOfStudy ? `Year ${profile.academicProfile.yearOfStudy}` : null, profile.academicProfile.semester].filter(Boolean).join(' · ') || profile.academicYear],
            ['Academic Standing', profile.academicProfile.academicStanding || 'Active'],
            ['Campus & Advisor', [profile.academicProfile.campus, profile.academicProfile.advisorName].filter(Boolean).join(' · ') || 'Main Campus'],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-[#64748B]">{label}</p>
              <p className="mt-0.5 font-semibold text-[#12324D]">{val}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Editable Contact & Personal Info */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingProfile) return;
            setSavingProfile(true);
            try {
              await spmsService.updateStudentProfile({
                fullName: fullName.trim(),
                phone: phone.trim(),
                bio: bio.trim(),
                emergencyContact: emergencyContact.trim(),
                profileImage: profileImage.trim(),
              });
              await refreshUser();
              await refetch();
              await queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
              notify({ type: 'success', title: 'Profile Updated', message: 'Your contact details were saved.' });
            } catch (err) {
              notify({
                type: 'error',
                title: 'Update Failed',
                message: err instanceof Error ? err.message : 'Unable to save profile.',
              });
            } finally {
              setSavingProfile(false);
            }
          }}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-2">
            <UserCircle className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Personal & Contact Settings</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Phone Number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Emergency Contact</label>
                <input
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Phone or contact name"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Student Bio / Interests</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Profile Picture</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-[#12324D] hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" /> Upload Picture
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
                {profileImage && (
                  <button
                    type="button"
                    onClick={() => setProfileImage('')}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#64748B]"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#07518C] disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Contact Info'}
            </button>
          </div>
        </form>

        {/* Password & Security */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (changingPassword) return;
            if (newPassword.length < 8) {
              notify({ type: 'error', title: 'Password Too Short', message: 'Password must be at least 8 characters.' });
              return;
            }
            if (newPassword !== confirmPassword) {
              notify({ type: 'error', title: 'Mismatch', message: 'New password and confirmation do not match.' });
              return;
            }
            setChangingPassword(true);
            try {
              await spmsService.changePassword(currentPassword, newPassword);
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              notify({ type: 'success', title: 'Password Updated', message: 'Your password was changed securely.' });
            } catch (err) {
              notify({
                type: 'error',
                title: 'Password Change Failed',
                message: err instanceof Error ? err.message : 'Current password verification failed.',
              });
            } finally {
              setChangingPassword(false);
            }
          }}
          className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Account Security & Password</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Current Password *</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">New Password (min 8 chars) *</label>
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
              <label className="mb-1 block text-xs font-semibold">Confirm New Password *</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={changingPassword}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#07518C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#12324D] disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {changingPassword ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Notification Preferences */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (savingPrefs) return;
            setSavingPrefs(true);
            try {
              await spmsService.updateNotificationPreferences(prefs);
              await queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
              notify({ type: 'success', title: 'Preferences Saved' });
            } catch (err) {
              notify({
                type: 'error',
                title: 'Save Failed',
                message: err instanceof Error ? err.message : 'Unable to save preferences.',
              });
            } finally {
              setSavingPrefs(false);
            }
          }}
          className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Notification Preferences</h3>
          </div>
          {(
            [
              ['deadlineAlerts', 'Survey deadlines & consultation registration reminders'],
              ['reportSubmissions', 'Suggestion status updates & official responses'],
              ['securityAlerts', 'Account security & password change alerts'],
              ['systemEvents', 'New strategic plan publications & public announcements'],
              ['emailDigest', 'Receive periodic summary alerts'],
            ] as Array<[keyof NotificationPreferences, string]>
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2.5 text-xs text-[#12324D]">
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={(e) => setPrefs((prev) => ({ ...prev, [k]: e.target.checked }))}
              />
              {label}
            </label>
          ))}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPrefs}
              className="rounded-xl bg-[#1166A5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>

        {/* Recent Login / Security Activity */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#1166A5]" />
            <h3 className="text-sm font-bold text-[#12324D]">Account Security Activity</h3>
          </div>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {activity.length === 0 ? (
              <p className="py-4 text-[#64748B]">No recent security events recorded.</p>
            ) : (
              activity.slice(0, 6).map((act) => (
                <div key={act.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold text-[#12324D]">{act.action}</p>
                    <p className="text-[11px] text-[#64748B]">{act.summary}</p>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {act.timestamp ? act.timestamp.slice(0, 16).replace('T', ' ') : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
