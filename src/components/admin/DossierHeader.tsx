'use client';

import React from 'react';
import { CandidateRecord } from '@/types';
import { findCountryByNameOrNationality } from '@/data/countryDialCodes';
import { getKycBadge, getDocBadge } from '@/lib/statusBadges';
import {
  Send,
  ArrowRight,
  PenTool,
  MessageCircle,
  Package,
  Printer,
  Copy,
  RefreshCw,
  Star,
  FileCheck,
} from 'lucide-react';

export interface DossierHeaderProps {
  candidate: CandidateRecord;
  passportAlert: { text: string; badgeClass: string } | null;
  slaAlert: { text: string; badgeClass: string } | null;
  isExportingZip: boolean;
  isPreparingPack?: boolean;
  onPrepareAndDispatch?: () => void;
  onOpenDispatchModal: () => void;
  onAdvanceStage: () => void;
  onOpenContractGenerator: () => void;
  onSendWhatsAppAlert: () => void;
  onDownloadZip: () => void;
  onCopyCard: () => void;
  onOpenScorecardTab: () => void;
}

export const DossierHeader: React.FC<DossierHeaderProps> = ({
  candidate,
  passportAlert,
  slaAlert,
  isExportingZip,
  isPreparingPack = false,
  onPrepareAndDispatch,
  onOpenDispatchModal,
  onAdvanceStage,
  onOpenContractGenerator,
  onSendWhatsAppAlert,
  onDownloadZip,
  onCopyCard,
  onOpenScorecardTab,
}) => {
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  const kycBadge = getKycBadge(candidate);
  const docBadge = getDocBadge(candidate);
  const countryMatch =
    candidate.nationality && candidate.nationality.toLowerCase() !== 'pending'
      ? findCountryByNameOrNationality(candidate.nationality)
      : undefined;

  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
      {/* Left: Avatar, Name, Stage + KYC + Doc Badges, Single Metadata Row */}
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
          {candidate.avatarUrl ? (
            <img
              src={candidate.avatarUrl}
              alt={`${candidate.name} profile avatar`}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-300">
              {candidate.name.split(' ').map((p) => p[0]).join('').slice(0, 2)}
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white truncate">
              {candidate.name}
            </h1>

            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
              Stage {candidate.currentStage}/6
            </span>

            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${kycBadge.badgeClass}`}>
              {kycBadge.label}
            </span>

            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${docBadge.badgeClass}`}>
              {docBadge.label}
            </span>

            {candidate.nationality && candidate.nationality.toLowerCase() !== 'pending' && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1">
                <span aria-hidden="true">{countryMatch?.flag || '🌐'}</span>
                <span>{candidate.nationality}</span>
              </span>
            )}

            {passportAlert && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${passportAlert.badgeClass}`}>
                {passportAlert.text}
              </span>
            )}

            {slaAlert && (
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${slaAlert.badgeClass}`}>
                {slaAlert.text}
              </span>
            )}

            {candidate.processMeta?.evaluation ? (
              <button
                type="button"
                onClick={onOpenScorecardTab}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1 ${focusRing}`}
              >
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>
                  {candidate.processMeta.evaluation.totalScore ??
                    candidate.processMeta.evaluation.communicationRating +
                      candidate.processMeta.evaluation.experienceRating +
                      candidate.processMeta.evaluation.documentAuthenticityRating +
                      (candidate.processMeta.evaluation.overallReadinessRating ??
                        candidate.processMeta.evaluation.employerReadinessRating ??
                        0)}
                  /20
                </span>
              </button>
            ) : null}
          </div>

          {/* Passport / Sponsor / Phone / Case ID in one clean row */}
          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            <span>
              Passport:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {candidate.passportNumber || 'Not Provided'}
              </strong>
            </span>
            <span aria-hidden="true">&bull;</span>
            <span>
              Sponsor:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                #{String(candidate.employer?.sponsorCode || '944135').replace(/^#+/, '')}
              </strong>
            </span>
            <span aria-hidden="true">&bull;</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {candidate.phone || 'No Phone'}
            </span>
            <span aria-hidden="true">&bull;</span>
            <span>
              Case:{' '}
              <code className="font-mono text-slate-700 dark:text-slate-300">
                {candidate.siriCaseOrder?.caseOrderId || 'Pending'}
              </code>
            </span>
          </div>
        </div>
      </div>

      {/* Right: Primary Solid CTAs + Outlined Secondary Controls */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {onPrepareAndDispatch &&
          ['submitted', 'verified', 'approved'].includes(String(candidate.kycStatus || '').trim().toLowerCase()) && (
            <button
              type="button"
              disabled={isPreparingPack}
              onClick={onPrepareAndDispatch}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusRing}`}
            >
              {isPreparingPack ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileCheck className="w-3.5 h-3.5" />
              )}
              <span>{isPreparingPack ? 'Preparing PDFs...' : 'Prepare & Dispatch'}</span>
            </button>
          )}

        <button
          type="button"
          onClick={onOpenDispatchModal}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm flex items-center gap-1.5 transition-colors ${focusRing}`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>+ Dispatch Doc</span>
        </button>

        <button
          type="button"
          onClick={onAdvanceStage}
          disabled={candidate.currentStage >= 6}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-40 ${focusRing}`}
        >
          <span>Advance Stage</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenContractGenerator}
          className={`px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors ${focusRing}`}
        >
          <PenTool className="w-3.5 h-3.5 text-indigo-500" />
          <span>Generate Doc</span>
        </button>

        <button
          type="button"
          onClick={onSendWhatsAppAlert}
          aria-label="Send WhatsApp Alert"
          title="WhatsApp Alert"
          className={`px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors ${focusRing}`}
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
          <span className="hidden sm:inline">WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={onDownloadZip}
          disabled={isExportingZip}
          aria-label="Download Full Candidate Dossier ZIP"
          title="Download ZIP"
          className={`px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusRing}`}
        >
          {isExportingZip ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
          ) : (
            <Package className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
          )}
          <span className="hidden sm:inline">ZIP</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          aria-label="Print Candidate Dossier"
          title="Print Dossier"
          className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusRing}`}
        >
          <Printer className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onCopyCard}
          aria-label="Copy Welcome Card"
          title="Copy Welcome Card"
          className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusRing}`}
        >
          <Copy className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
