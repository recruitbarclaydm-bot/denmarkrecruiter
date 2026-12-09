'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Header } from '@/components/shared/Header';
import { supabase } from '@/lib/supabase';
import { validateEmailWithTypoCheck, formatAuthErrorMessage } from '@/utils/globalValidation';
import {
  Mail,
  Lock,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { refreshAuthUser } = useAuth();
  const { showToast } = useToast();

  // Step 1: Request OTP | Step 2: Verify OTP & Set New Password
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Field-level errors & typo warning
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [emailTypoSuggestion, setEmailTypoSuggestion] = useState<string | null>(null);

  // Request / Resend / Submit states
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // 60-second resend cooldown timer
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCountdown]);

  const sendRecoveryOtp = async (targetEmail: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail);
    if (error) throw error;
    setResendCountdown(60);
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const emailCheck = validateEmailWithTypoCheck(email);
    setEmailTypoSuggestion(emailCheck.typoSuggestion || null);

    if (!emailCheck.valid) {
      const msg = emailCheck.error || 'Please enter a valid email address.';
      setFieldErrors({ email: msg });
      setErrorMessage(msg);
      showToast(msg, 'error');
      return;
    }

    setFieldErrors({});
    setEmail(emailCheck.normalized);
    setIsSendingOtp(true);
    try {
      await sendRecoveryOtp(emailCheck.normalized);
      setStep(2);
      showToast(`6-digit recovery OTP sent to ${emailCheck.normalized}`, 'success');
    } catch (err) {
      const msg = formatAuthErrorMessage(err, 'reset');
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (isSendingOtp || resendCountdown > 0) return;
    setErrorMessage('');
    const emailCheck = validateEmailWithTypoCheck(email);
    if (!emailCheck.valid) {
      setStep(1);
      return;
    }

    setIsSendingOtp(true);
    try {
      await sendRecoveryOtp(emailCheck.normalized);
      showToast(`New 6-digit recovery OTP sent to ${emailCheck.normalized}`, 'success');
    } catch (err) {
      const msg = formatAuthErrorMessage(err, 'reset');
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const normalizedEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    const errs: Record<string, string> = {};

    if (!/^\d{6}$/.test(cleanOtp)) {
      errs.otp = 'Enter the 6-digit OTP code sent to your email.';
    }
    if (newPassword.length < 6) {
      errs.newPassword = 'New password must be at least 6 characters long.';
    }
    if (newPassword !== confirmPassword) {
      errs.confirmPassword = 'New password and confirmation password do not match.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      const first = Object.values(errs)[0];
      setErrorMessage(first);
      showToast(first, 'error');
      return;
    }

    setFieldErrors({});
    setIsUpdatingPassword(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanOtp,
        type: 'recovery',
      });
      if (verifyError || !data?.user) {
        throw verifyError || new Error('Invalid or expired 6-digit recovery OTP.');
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        throw updateError;
      }

      await refreshAuthUser();
      const okMsg = 'Password reset complete! Redirecting you to your Candidate Portal...';
      setSuccessMessage(okMsg);
      showToast('Password updated successfully!', 'success');

      setTimeout(() => {
        router.push('/portal');
      }, 1200);
    } catch (err) {
      const msg = formatAuthErrorMessage(err, 'reset');
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1120] text-slate-100 transition-colors">
      <Header hidePrint />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto relative overflow-hidden">
        {/* Subtle ambient emerald glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[28rem] h-[28rem] rounded-full bg-emerald-500/10 blur-3xl"
        />

        <div
          className="relative w-full max-w-md rounded-2xl border border-emerald-500/25 bg-[#0f172a]/85 shadow-2xl shadow-emerald-950/50 overflow-hidden animate-slide-up"
          style={{ backdropFilter: 'blur(12px)' }}
        >
          {/* Top emerald accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-[#10b981] via-emerald-400 to-teal-500" />

          <div className="p-6 sm:p-8 space-y-6">
            {/* Header & Step Indicator */}
            <div className="text-center space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-[#10b981] flex items-center justify-center shadow-inner">
                <ShieldCheck className="w-6 h-6" />
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-bold uppercase tracking-wider text-[#10b981]">
                <span>Step {step} of 2</span>
                <span>&middot;</span>
                <span>{step === 1 ? 'Request Recovery OTP' : 'Verify & Set Password'}</span>
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {step === 1 ? 'Reset Portal Password' : 'Create New Password'}
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
                {step === 1
                  ? 'Enter your registered candidate email address to receive a 6-digit password recovery code.'
                  : 'Enter the 6-digit recovery code sent to your email and choose a new password.'}
              </p>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs font-medium flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Success Confirmation Banner */}
            {successMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2.5 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleRequestOtp} noValidate className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEmail(val);
                        const check = validateEmailWithTypoCheck(val);
                        setEmailTypoSuggestion(check.typoSuggestion || null);
                        if (fieldErrors.email && check.valid) setFieldErrors((p) => ({ ...p, email: '' }));
                      }}
                      onBlur={() => setEmail((prev) => prev.trim().toLowerCase())}
                      placeholder="candidate@example.com"
                      required
                      autoComplete="email"
                      className={`w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border bg-[#0b1120]/80 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all ${
                        fieldErrors.email ? 'border-rose-500' : 'border-slate-700/80'
                      }`}
                    />
                  </div>
                  {fieldErrors.email && <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.email}</p>}
                  {emailTypoSuggestion && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(emailTypoSuggestion);
                        setEmailTypoSuggestion(null);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 hover:underline"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Did you mean <strong>{emailTypoSuggestion}</strong>? Click to fix</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="w-full py-3 px-4 rounded-xl bg-[#10b981] hover:bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                >
                  {isSendingOtp ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sending Reset OTP...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Reset OTP</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} noValidate className="space-y-4">
                {/* Active Email Pill & Resend OTP Row */}
                <div className="p-3 rounded-xl bg-[#0b1120]/70 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      OTP Sent To
                    </div>
                    <div className="text-xs font-mono text-emerald-300 truncate">{email}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setErrorMessage('');
                      }}
                      disabled={isUpdatingPassword || Boolean(successMessage)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-white underline disabled:opacity-40"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={isSendingOtp || resendCountdown > 0 || isUpdatingPassword || Boolean(successMessage)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[#10b981] font-bold text-[11px] transition-colors disabled:opacity-50 flex items-center gap-1"
                    >
                      {isSendingOtp && <RefreshCw className="w-3 h-3 animate-spin" />}
                      <span>
                        {isSendingOtp
                          ? 'Sending...'
                          : resendCountdown > 0
                          ? `Resend in ${resendCountdown}s`
                          : 'Resend OTP'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 6-Digit OTP Input */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    6-Digit Recovery OTP Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: '' }));
                      }}
                      placeholder="123456"
                      required
                      disabled={Boolean(successMessage)}
                      className={`w-full pl-9 pr-3 py-2.5 text-sm font-mono tracking-[0.25em] rounded-xl border bg-[#0b1120]/80 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all disabled:opacity-60 ${
                        fieldErrors.otp ? 'border-rose-500' : 'border-slate-700/80'
                      }`}
                    />
                  </div>
                  {fieldErrors.otp && <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.otp}</p>}
                </div>

                {/* New Password */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (fieldErrors.newPassword && e.target.value.length >= 6) {
                          setFieldErrors((p) => ({ ...p, newPassword: '' }));
                        }
                      }}
                      placeholder="Minimum 6 characters"
                      minLength={6}
                      required
                      autoComplete="new-password"
                      disabled={Boolean(successMessage)}
                      className={`w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border bg-[#0b1120]/80 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all disabled:opacity-60 ${
                        fieldErrors.newPassword ? 'border-rose-500' : 'border-slate-700/80'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {fieldErrors.newPassword && <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.newPassword}</p>}
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (fieldErrors.confirmPassword && e.target.value === newPassword) {
                          setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                        }
                      }}
                      placeholder="Re-enter your new password"
                      minLength={6}
                      required
                      autoComplete="new-password"
                      disabled={Boolean(successMessage)}
                      className={`w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border bg-[#0b1120]/80 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#10b981] focus:border-transparent transition-all disabled:opacity-60 ${
                        fieldErrors.confirmPassword ? 'border-rose-500' : 'border-slate-700/80'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1 text-[11px] text-rose-400">{fieldErrors.confirmPassword}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isUpdatingPassword || Boolean(successMessage)}
                  className="w-full py-3 px-4 rounded-xl bg-[#10b981] hover:bg-emerald-500 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                >
                  {isUpdatingPassword ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying &amp; Updating Password...</span>
                    </>
                  ) : successMessage ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Redirecting to Portal...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify OTP &amp; Update Password</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Footer Navigation */}
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs">
              <Link
                href="/"
                className="font-semibold text-slate-400 hover:text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </Link>
              <Link
                href="/register"
                className="font-bold text-[#10b981] hover:text-emerald-400 hover:underline transition-colors"
              >
                Register Account &rarr;
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 border-t border-slate-800/80">
        &copy; {new Date().getFullYear()} Danish Immigration &amp; Global Candidate Portal &middot; Private Recruitment Agency Desk.
      </footer>
    </div>
  );
}
