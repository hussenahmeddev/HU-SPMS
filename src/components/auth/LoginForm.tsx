import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().email('Enter a valid Haramaya University email address'),
  password: z.string().min(4, 'Password must be at least 4 characters'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

interface PasswordInputProps {
  id: string;
  error?: string;
  registerProps: ReturnType<ReturnType<typeof useForm<LoginFormValues>>['register']>;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({ id, error, registerProps }) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-semibold text-[#0B3657]">
          Password
        </label>
        <Link
          to="/forgot-password"
          className="text-[11px] font-semibold text-[#116FA8] transition hover:text-[#075B91] hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          {...registerProps}
          className={`w-full rounded-xl border bg-[#F3F7FA]/70 py-2 pl-9 pr-10 text-xs sm:text-sm text-[#0B3657] outline-none transition focus:bg-white focus:ring-2 ${
            error
              ? 'border-[#DC4652] focus:border-[#DC4652] focus:ring-rose-200'
              : 'border-slate-200 focus:border-[#116FA8] focus:ring-[#116FA8]/15'
          }`}
          placeholder="Enter your password"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2 top-1.5 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[#075B91]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="mt-1 text-[11px] font-medium text-[#DC4652]">{error}</p>}
    </div>
  );
};

interface LoginFormProps {
  authError: string | null;
  onSubmitCredentials: (values: LoginFormValues) => Promise<void>;
}

export const LoginForm: React.FC<LoginFormProps> = ({ authError, onSubmitCredentials }) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  return (
    <div className="mt-4">
      {authError && (
        <div
          role="alert"
          className="mb-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-[#DC4652]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmitCredentials)} className="space-y-3" noValidate>
        <div>
          <label htmlFor="email" className="mb-1 block text-xs font-semibold text-[#0B3657]">
            University Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className={`w-full rounded-xl border bg-[#F3F7FA]/70 py-2 pl-9 pr-3.5 text-xs sm:text-sm text-[#0B3657] outline-none transition focus:bg-white focus:ring-2 ${
                errors.email
                  ? 'border-[#DC4652] focus:border-[#DC4652] focus:ring-rose-200'
                  : 'border-slate-200 focus:border-[#116FA8] focus:ring-[#116FA8]/15'
              }`}
              placeholder="name@haramaya.edu.et"
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-[11px] font-medium text-[#DC4652]">{errors.email.message}</p>
          )}
        </div>

        <PasswordInput
          id="password"
          error={errors.password?.message}
          registerProps={register('password')}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#075B91] to-[#116FA8] px-4 py-2.5 text-xs sm:text-sm font-bold tracking-wide text-white shadow-md shadow-[#075B91]/25 transition hover:from-[#0B3657] hover:to-[#075B91] focus:outline-none focus:ring-2 focus:ring-[#116FA8] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              AUTHENTICATING...
            </>
          ) : (
            <>
              SIGN IN
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>
    </div>
  );
};
