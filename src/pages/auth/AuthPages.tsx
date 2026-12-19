import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, KeyRound, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { ActorWorkspaceSelector } from '@/components/auth/ActorWorkspaceSelector';
import { LoginForm, LoginFormValues } from '@/components/auth/LoginForm';
import { UniversityBackgroundCarousel } from '@/components/auth/UniversityBackgroundCarousel';
import { LoginFooter, UniversityBranding } from '@/components/auth/UniversityBranding';
import { ACTOR_ROLES } from '@/constants/roles';
import { spmsService } from '@/services/spmsService';
import { ActorRole } from '@/types/domain';

export const LoginPage: React.FC = () => {
  const { login, loginAsRole } = useAuth();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState<string | null>(null);
  const [busyRole, setBusyRole] = useState<ActorRole | null>(null);

  const extractErrorMessage = (err: unknown, fallback: string) => {
    if (err instanceof Error) return err.message;
    if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
      return (err as { message: string }).message;
    }
    return fallback;
  };

  const handleCredentialLogin = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      const signedIn = await login(values.email, values.password);
      if (signedIn.status === 'pending') navigate('/account-pending', { replace: true });
      else if (signedIn.status === 'suspended') navigate('/account-suspended', { replace: true });
      else navigate(ACTOR_ROLES[signedIn.role].basePath, { replace: true });
    } catch (err) {
      setAuthError(extractErrorMessage(err, 'Authentication failed.'));
    }
  };

  const handleQuickRole = async (role: ActorRole) => {
    setAuthError(null);
    setBusyRole(role);
    try {
      const signedIn = await loginAsRole(role);
      navigate(ACTOR_ROLES[signedIn.role].basePath, { replace: true });
    } catch (err) {
      setAuthError(extractErrorMessage(err, 'Unable to switch role.'));
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-x-hidden px-4 py-6 sm:px-6 sm:py-8">
      {/* Full-Screen Animated Haramaya University Campus Photography */}
      <UniversityBackgroundCarousel />

      {/* Compact Central White Authentication Panel */}
      <main className="animate-hu-fade-up relative z-10 w-full max-w-[520px] rounded-2xl border border-white/75 bg-white/95 p-5 shadow-2xl backdrop-blur-md sm:p-6">
        <UniversityBranding />

        <LoginForm authError={authError} onSubmitCredentials={handleCredentialLogin} />

        <ActorWorkspaceSelector busyRole={busyRole} onSelectRole={handleQuickRole} />

        <LoginFooter />
      </main>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await spmsService.requestPasswordReset(email);
      setStatusMsg(res.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-[#1166A5]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#12324D]">Forgot Password</h1>
            <p className="text-xs text-[#64748B]">HU-SPMS Account Recovery</p>
          </div>
        </div>
        {statusMsg ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
              {statusMsg}
            </p>
            <Link
              to="/reset-password"
              className="block w-full rounded-xl bg-[#1166A5] py-2.5 text-center text-sm font-semibold text-white hover:bg-[#07518C]"
            >
              Proceed to Reset Password
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#12324D]">
                Registered University Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@haramaya.edu.et"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#1166A5]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#1166A5] py-2.5 text-sm font-semibold text-white hover:bg-[#07518C]"
            >
              {busy ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}
        <div className="mt-5 text-center">
          <Link to="/login" className="text-xs font-medium text-[#1166A5] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6 || password !== confirm) return;
    setDone(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
        <h1 className="text-lg font-bold text-[#12324D]">Reset Password</h1>
        <p className="mt-1 text-xs text-[#64748B]">Set a new password for your HU-SPMS account.</p>
        {done ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
              Password updated in session workflow. You may now sign in.
            </div>
            <Link
              to="/login"
              className="block w-full rounded-xl bg-[#1166A5] py-2.5 text-center text-sm font-semibold text-white"
            >
              Go to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-[#12324D]">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#12324D]">Confirm Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              {confirm && password !== confirm && (
                <p className="mt-1 text-xs text-[#DC4652]">Passwords do not match.</p>
              )}
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#1166A5] py-2.5 text-sm font-semibold text-white hover:bg-[#07518C]"
            >
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

interface StatusPageProps {
  title: string;
  description: string;
  icon: 'unauthorized' | 'pending' | 'suspended' | 'not_found';
}

const StatusNoticePage: React.FC<StatusPageProps> = ({ title, description, icon }) => {
  const { user, logout, getHomePath } = useAuth();
  const IconComp =
    icon === 'pending' ? Clock : icon === 'suspended' ? ShieldAlert : AlertTriangle;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#DC4652]">
          <IconComp className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-[#12324D]">{title}</h1>
        <p className="mt-2 text-sm text-[#64748B]">{description}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {user && user.status === 'active' ? (
            <Link
              to={getHomePath()}
              className="rounded-xl bg-[#1166A5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#07518C]"
            >
              Return to My Dashboard
            </Link>
          ) : (
            <Link
              to="/login"
              className="rounded-xl bg-[#1166A5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#07518C]"
            >
              Back to Sign In
            </Link>
          )}
          {user && (
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-[#12324D] hover:bg-slate-50"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const UnauthorizedPage: React.FC = () => (
  <StatusNoticePage
    icon="unauthorized"
    title="403 — Unauthorized Workspace Access"
    description="Your current Haramaya University role does not have permission to access this route. Contact the System Administrator if you believe this is an error."
  />
);

export const AccountPendingPage: React.FC = () => (
  <StatusNoticePage
    icon="pending"
    title="Account Pending Approval"
    description="Your HU-SPMS account has been registered and is awaiting verification by the System Administrator."
  />
);

export const AccountSuspendedPage: React.FC = () => (
  <StatusNoticePage
    icon="suspended"
    title="Account Suspended"
    description="Your access to HU-SPMS is currently suspended. Please contact the ICT Directorate or System Administrator."
  />
);

export const NotFoundPage: React.FC = () => (
  <StatusNoticePage
    icon="not_found"
    title="404 — Page Not Found"
    description="The requested HU-SPMS page does not exist or has moved."
  />
);
