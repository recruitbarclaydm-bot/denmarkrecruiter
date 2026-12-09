'use client';

import React from 'react';
import {
  ShieldCheck,
  Sparkles,
  Clock,
  AlertTriangle,
  ArrowRight,
  X,
  CheckCircle2,
} from 'lucide-react';

export type WelcomeKycModalMode = 'register' | 'required' | 'under_review' | 'rejected';

interface WelcomeKycModalProps {
  isOpen: boolean;
  mode: WelcomeKycModalMode;
  candidateName: string;
  candidateEmail: string;
  kycNote?: string;
  onGoToKyc: () => void;
  onClose: () => void;
}

const MODAL_CONTENT: Record<
  WelcomeKycModalMode,
  {
    badge: string;
    badgeClass: string;
    iconBgClass: string;
    title: string;
    message: string;
    ctaLabel: string;
    Icon: React.ElementType;
  }
> = {
  register: {
    badge: 'Registration Complete',
    badgeClass: 'bg-emerald-500/15 text-[#10b981] border-emerald-500/35',
    iconBgClass: 'bg-emerald-500/15 text-[#10b981] border-emerald-500/30',
    title: 'Welcome to Denmark Seasonal Recruitment Schemes',
    message:
      'Your candidate account is active. Please verify your KYC dossier now to complete your eligibility profile.',
    ctaLabel: 'Verify Your KYC →',
    Icon: Sparkles,
  },
  required: {
    badge: 'KYC Required',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    iconBgClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    title: 'Complete Your KYC Profile',
    message:
      'Your candidate account is active, but your KYC dossier is incomplete. Please enter your personal details, passport info, biometric photo, and signature.',
    ctaLabel: 'Verify Your KYC →',
    Icon: ShieldCheck,
  },
  under_review: {
    badge: 'KYC Under Review',
    badgeClass: 'bg-emerald-500/15 text-[#10b981] border-emerald-500/35',
    iconBgClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    title: 'KYC Submission — Under Coordinator Review',
    message:
      'Your KYC details have been submitted and are under coordinator verification. You can review or update your KYC profile at any time.',
    ctaLabel: 'View KYC Profile →',
    Icon: Clock,
  },
  rejected: {
    badge: 'KYC Attention Needed',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    iconBgClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    title: 'KYC Verification Requires Correction',
    message:
      'Your coordinator requested updates to your KYC dossier. Please review the feedback and submit corrected details.',
    ctaLabel: 'Verify Your KYC →',
    Icon: AlertTriangle,
  },
};

export const WelcomeKycModal: React.FC<WelcomeKycModalProps> = ({
  isOpen,
  mode,
  candidateName,
  candidateEmail,
  kycNote,
  onGoToKyc,
  onClose,
}) => {
  if (!isOpen) return null;

  const config = MODAL_CONTENT[mode];
  const StatusIcon = config.Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b1120]/80 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-kyc-modal-title"
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-emerald-500/25 bg-[#0f172a]/90 text-slate-100 shadow-2xl shadow-emerald-950/60 overflow-hidden animate-slide-up"
        style={{ backdropFilter: 'blur(10px)' }}
      >
        {/* Top emerald accent line */}
        <div className="h-1 w-full bg-gradient-to-r from-[#10b981] via-emerald-400 to-teal-500" />

        {/* Close × button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 sm:p-7 space-y-5">
          {/* Icon + Status Badge */}
          <div className="flex items-center gap-3 pr-8">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${config.iconBgClass}`}
            >
              <StatusIcon className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase tracking-wider ${config.badgeClass}`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>{config.badge}</span>
              </span>
              <div className="text-[11px] text-slate-400 truncate">
                {candidateName} &middot; <span className="font-mono">{candidateEmail}</span>
              </div>
            </div>
          </div>

          {/* Title & Body */}
          <div className="space-y-2.5">
            <h2
              id="welcome-kyc-modal-title"
              className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-snug"
            >
              {config.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {config.message}
            </p>

            {mode === 'rejected' && kycNote && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
                <strong className="text-rose-300 uppercase text-[10px] tracking-wider block mb-0.5">
                  Coordinator Note:
                </strong>
                {kycNote}
              </div>
            )}
          </div>

          {/* Highlighted Info Strip */}
          <div className="rounded-xl bg-[#0b1120]/80 border border-white/10 px-4 py-3 flex items-center gap-2.5 text-[11px] text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#10b981] shrink-0" />
            <span>
              Complete your Passport, Citizenship, Biometric Photo, and Digital Signature inside the{' '}
              <strong className="text-white">Edit KYC Profile</strong> tab.
            </span>
          </div>

          {/* Bottom Controls */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0b1120]/90 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-bold transition-colors text-center"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onGoToKyc}
              className="px-5 py-2.5 rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#0b1120] text-xs font-extrabold shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-1.5 transition-all"
            >
              <span>{config.ctaLabel.replace(' →', '')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
