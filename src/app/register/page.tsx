'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Header } from '@/components/shared/Header';
import { supabase } from '@/lib/supabase';
import { COUNTRY_DIAL_CODES } from '@/data/countryDialCodes';
import { SchemeType } from '@/types';
import {
  User,
  Mail,
  Lock,
  Phone,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';

export default function CandidateRegisterPage() {
  const router = useRouter();
  const portalStore = usePortalStore();
  const { refreshAuthUser } = useAuth();
  const { showToast } = useToast();

  // Registration Form State
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dialCode, setDialCode] = useState('+977');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [scheme, setScheme] = useState<SchemeType>('seasonal_agriculture');

  // OTP State
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);

  // Submission State
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // 60-second OTP resend countdown timer
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCountdown]);

  const handleSendOtp = async () => {
    setErrorMessage('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      showToast('Please enter a valid email address first.', 'error');
      return;
    }

    setIsSendingOtp(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;

      setOtpSentTo(normalizedEmail);
      setResendCountdown(60);
      showToast(`6-digit OTP sent to ${normalizedEmail}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send verification OTP.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const normalizedEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanPhoneNum = phoneNumber.trim();
    const combinedPhone = `${dialCode}-${cleanPhoneNum}`;

    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      showToast('Enter a valid email address.', 'error');
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      showToast('Enter the 6-digit verification code sent to your email.', 'error');
      return;
    }
    if (!cleanFirst || !cleanLast) {
      showToast('First Name and Last Name are required.', 'error');
      return;
    }
    if (!cleanPhoneNum) {
      showToast('Mobile Number is required.', 'error');
      return;
    }
    if (password.length < 6) {
      showToast('Password must be at least 6 characters long.', 'error');
      return;
    }

    setIsCreatingAccount(true);
    try {
      // Step 1: Verify 6-digit email OTP
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanOtp,
        type: 'email',
      });
      if (error || !data?.user) {
        throw new Error(error?.message || 'Invalid or expired 6-digit verification code.');
      }

      // Step 2: Save user's password and profile metadata
      const { error: updateErr } = await supabase.auth.updateUser({
        password,
        data: {
          first_name: cleanFirst,
          last_name: cleanLast,
          phone: combinedPhone,
        },
      });
      if (updateErr) throw updateErr;

      // Step 3: Upsert candidate record with immediate portal access (account_status: 'approved', kyc_status: 'pending')
      await portalStore.completeOtpRegistration({
        userId: data.user.id,
        email: normalizedEmail,
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: combinedPhone,
        scheme,
      });

      // Step 4: Set registration welcome mode flag, refresh auth profile & redirect to /portal
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('dmrec_welcome_mode', 'register');
      }
      await refreshAuthUser();
      showToast('Account verified! Welcome to your Candidate Portal — complete your KYC profile next.', 'success');
      router.push('/portal');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account. Please verify your OTP and try again.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsCreatingAccount(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 transition-colors">
      <Header hidePrint />

      <main className="flex-1 max-w-xl w-full mx-auto p-4 sm:p-6 my-auto">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shadow-inner mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              Create Candidate Portal Account
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Verify your email with a 6-digit OTP for immediate access to complete your KYC dossier.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-xs font-medium leading-relaxed">
              {errorMessage}
            </div>
          )}

          {otpSentTo && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>6-digit OTP sent to {otpSentTo}</span>
            </div>
          )}

          <form onSubmit={handleCreateAccount} className="space-y-4">
            {/* Email Address + Send OTP */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Email Address *
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={isSendingOtp || resendCountdown > 0}
                  className="px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm shrink-0 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSendingOtp && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSendingOtp
                      ? 'Sending...'
                      : resendCountdown > 0
                      ? `Resend in ${resendCountdown}s`
                      : otpSentTo
                      ? 'Resend OTP'
                      : 'Send OTP'}
                  </span>
                </button>
              </div>
            </div>

            {/* 6-Digit Email OTP */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                6-Digit Verification OTP *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP from email"
                  required
                  className="w-full pl-9 pr-3 py-2.5 text-xs font-mono tracking-widest rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {/* First Name & Last Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  First Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Last Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>

            {/* Country Code + Mobile Number */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Country Code &amp; Mobile Number *
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="w-full sm:w-52 px-2.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={`${c.country}-${c.code}`} value={c.code}>
                      {c.flag} {c.country} ({c.code})
                    </option>
                  ))}
                </select>
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 9801234567"
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Security Password (min. 6 characters) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create security password"
                  required
                  minLength={6}
                  className="w-full pl-9 pr-10 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Work Scheme */}
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Target Work &amp; Residence Scheme
              </label>
              <select
                value={scheme}
                onChange={(e) => setScheme(e.target.value as SchemeType)}
                className="w-full px-3 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="seasonal_agriculture">Denmark Seasonal Agricultural Scheme</option>
                <option value="siri_herdsman">Herdsmen &amp; Farm Managers (§9a)</option>
              </select>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isCreatingAccount}
              className="w-full py-3 px-6 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isCreatingAccount && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>{isCreatingAccount ? 'Verifying OTP & Creating Account...' : 'Create Account'}</span>
              {!isCreatingAccount && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-center">
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
              Already registered? Sign in to Candidate Portal &rarr;
            </Link>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-400 dark:text-slate-600 border-t border-slate-200 dark:border-slate-800">
        &copy; {new Date().getFullYear()} Danish Immigration &amp; Candidate Portal &middot; Private Recruitment Agency Desk.
      </footer>
    </div>
  );
}
