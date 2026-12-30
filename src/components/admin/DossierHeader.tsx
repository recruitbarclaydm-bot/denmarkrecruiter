'use client';

import React, { useState } from 'react';
import { CandidateRecord, DocumentRecord } from '@/types';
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
  CheckCircle2,
  FileText,
  Receipt,
  ExternalLink,
  X,
  Briefcase,
  Sparkles,
} from 'lucide-react';

export interface DossierHeaderProps {
  candidate: CandidateRecord;
  passportAlert: { text: string; badgeClass: string } | null;
  slaAlert: { text: string; badgeClass: string } | null;
  isExportingZip: boolean;
  isPreparingPack?: boolean;
  pendingSignedPackDoc?: DocumentRecord | null;
  onApproveSignedPack?: (candidateId: string, docId: string) => void;
  onOpenStorageFile?: (storagePath: string) => void;
  onPrepareAndDispatch?: () => void;
  onPrepareAndDispatchCvOnly?: () => void;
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
  pendingSignedPackDoc,
  onApproveSignedPack,
  onOpenStorageFile,
  onPrepareAndDispatch,
  onPrepareAndDispatchCvOnly,
  onOpenDispatchModal,
  onAdvanceStage,
  onOpenContractGenerator,
  onSendWhatsAppAlert,
  onDownloadZip,
  onCopyCard,
  onOpenScorecardTab,
}) => {
  const [isCvPreviewOpen, setIsCvPreviewOpen] = useState(false);

  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400';
  const kycBadge = getKycBadge(candidate);
  const docBadge = getDocBadge(candidate);
  const countryMatch =
    candidate.nationality && candidate.nationality.toLowerCase() !== 'pending'
      ? findCountryByNameOrNationality(candidate.nationality)
      : undefined;

  const cvApp = candidate.processMeta?.cvApplicationData;
  const hasCvApplication = candidate.processMeta?.cvApplicationStatus === 'submitted' && Boolean(cvApp);
  const headerAvatarSrc = candidate.avatarUrl || candidate.cvPhotoUrl;

  return (
    <>
      <div className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col gap-4 text-slate-100 shadow-lg">
        {/* ROW 1 — Candidate Identity */}
        <div className="flex items-start gap-4 min-w-0">
          <div className="h-14 w-14 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-slate-800 flex items-center justify-center">
            {headerAvatarSrc ? (
              <img
                src={headerAvatarSrc}
                alt={`${candidate.name} profile avatar`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-sm font-bold text-slate-300">
                {candidate.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 flex flex-col gap-2">
            {/* Name line + inline stage pill */}
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <h1 className="text-xl font-bold text-white truncate">{candidate.name}</h1>
              <span className="whitespace-nowrap text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">
                Stage {candidate.currentStage}/6
              </span>
            </div>

            {/* Status pills line */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full border font-semibold ${kycBadge.badgeClass}`}>
                {kycBadge.label}
              </span>

              <span className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full border font-semibold ${docBadge.badgeClass}`}>
                {docBadge.label}
              </span>

              {candidate.nationality && candidate.nationality.toLowerCase() !== 'pending' && (
                <span className="whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full bg-slate-800/80 text-slate-200 border border-white/10 inline-flex items-center gap-1.5 font-medium">
                  <span aria-hidden="true">{countryMatch?.flag || '🌐'}</span>
                  <span>{candidate.nationality}</span>
                </span>
              )}

              {hasCvApplication && (
                <button
                  type="button"
                  onClick={() => setIsCvPreviewOpen(true)}
                  className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 font-bold inline-flex items-center gap-1.5 transition-colors ${focusRing}`}
                  title="Preview submitted Europass CV & Cover Letter details"
                >
                  <Sparkles className="w-3 h-3 text-emerald-300 shrink-0" />
                  <span>CV Details Ready</span>
                </button>
              )}

              {passportAlert && (
                <span className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full font-semibold ${passportAlert.badgeClass}`}>
                  {passportAlert.text}
                </span>
              )}

              {slaAlert && (
                <span className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full font-semibold ${slaAlert.badgeClass}`}>
                  {slaAlert.text}
                </span>
              )}

              {candidate.processMeta?.evaluation ? (
                <button
                  type="button"
                  onClick={onOpenScorecardTab}
                  className={`whitespace-nowrap text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40 font-bold inline-flex items-center gap-1 ${focusRing}`}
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

            {/* Metadata bar */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span className="whitespace-nowrap">
                Passport:{' '}
                <strong className="font-mono text-slate-100">
                  {candidate.passportNumber || 'Not Provided'}
                </strong>
              </span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span className="whitespace-nowrap">
                Sponsor:{' '}
                <strong className="font-mono text-slate-100">
                  #{String(candidate.employer?.sponsorCode || '944135').replace(/^#+/, '')}
                </strong>
              </span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span className="whitespace-nowrap font-mono text-slate-200">
                {candidate.phone || 'No Phone'}
              </span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span className="whitespace-nowrap">
                Case ID:{' '}
                <code className="font-mono text-slate-200">
                  {candidate.siriCaseOrder?.caseOrderId || 'Pending'}
                </code>
              </span>
            </div>
          </div>
        </div>

        {/* Review Signed Docs & Payment Receipt Strip (when awaiting approval) */}
        {pendingSignedPackDoc && onApproveSignedPack && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-emerald-200 mr-1">Submitted for Approval:</span>
              {pendingSignedPackDoc.signedFiles &&
                pendingSignedPackDoc.signedFiles.map((sf, idx) => {
                  const slotLabels = [
                    'Signed Europass CV',
                    'Signed Cover Letter',
                    'Signed Sponsor Letter',
                  ];
                  return onOpenStorageFile ? (
                    <button
                      key={`${sf.storagePath}-${idx}`}
                      type="button"
                      onClick={() => onOpenStorageFile(sf.storagePath)}
                      className={`whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-indigo-400/35 bg-slate-900/80 text-indigo-200 hover:bg-slate-800 ${focusRing}`}
                    >
                      <FileText className="w-3 h-3 shrink-0" />
                      <span>{slotLabels[idx] || sf.name}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </button>
                  ) : null;
                })}
              {pendingSignedPackDoc.externalSignedStoragePath && onOpenStorageFile && (
                <button
                  type="button"
                  onClick={() => onOpenStorageFile(pendingSignedPackDoc.externalSignedStoragePath || '')}
                  className={`whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800 ${focusRing}`}
                >
                  <FileText className="w-3 h-3" />
                  <span>External PDF</span>
                </button>
              )}
              {pendingSignedPackDoc.receiptStoragePath && onOpenStorageFile && (
                <button
                  type="button"
                  onClick={() => onOpenStorageFile(pendingSignedPackDoc.receiptStoragePath || '')}
                  className={`whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border border-amber-400/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 ${focusRing}`}
                >
                  <Receipt className="w-3 h-3" />
                  <span>€15 Payment Receipt</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onApproveSignedPack(candidate.id, pendingSignedPackDoc.id)}
              className={`whitespace-nowrap px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-colors ${focusRing}`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve</span>
            </button>
          </div>
        )}

        {/* ROW 2 — Horizontal Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onOpenDispatchModal}
            className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm flex items-center gap-1.5 transition-colors ${focusRing}`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>+ Dispatch Doc</span>
          </button>

          {onPrepareAndDispatch && (
            <button
              type="button"
              disabled={isPreparingPack}
              onClick={onPrepareAndDispatch}
              title="Dispatch Europass CV, Cover Letter & Official Sponsorship Letter"
              className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusRing}`}
            >
              {isPreparingPack ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <FileCheck className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isPreparingPack ? 'Preparing PDFs...' : 'Dispatch 3-Pack'}</span>
            </button>
          )}

          {onPrepareAndDispatchCvOnly && (
            <button
              type="button"
              disabled={isPreparingPack}
              onClick={onPrepareAndDispatchCvOnly}
              title="Dispatch Europass CV & Cover Letter separately"
              className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-400/40 flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusRing}`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Dispatch CV &amp; Cover Letter</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAdvanceStage}
            disabled={candidate.currentStage >= 6}
            className={`whitespace-nowrap px-3.5 py-2 text-xs font-bold rounded-lg bg-sky-600 hover:bg-sky-500 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-40 ${focusRing}`}
          >
            <span>Advance Stage</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenContractGenerator}
            className={`whitespace-nowrap px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800/70 border border-white/10 hover:bg-slate-700/70 text-slate-200 flex items-center gap-1.5 transition-colors ${focusRing}`}
          >
            <PenTool className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span>Generate Doc</span>
          </button>

          <button
            type="button"
            onClick={onSendWhatsAppAlert}
            aria-label="Send WhatsApp Alert"
            title="WhatsApp Alert"
            className={`whitespace-nowrap px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800/70 border border-white/10 hover:bg-slate-700/70 text-slate-200 flex items-center gap-1.5 transition-colors ${focusRing}`}
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={onDownloadZip}
            disabled={isExportingZip}
            aria-label="Download Full Candidate Dossier ZIP"
            title="Download Full Candidate Dossier ZIP"
            className={`whitespace-nowrap px-3 py-2 text-xs font-semibold rounded-lg bg-slate-800/70 border border-white/10 hover:bg-slate-700/70 text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusRing}`}
          >
            {isExportingZip ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-300 shrink-0" />
            ) : (
              <Package className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            )}
            <span>ZIP</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Print Candidate Dossier"
            title="Print Dossier"
            className={`p-2 rounded-lg bg-slate-800/70 border border-white/10 hover:bg-slate-700/70 text-slate-200 transition-colors ${focusRing}`}
          >
            <Printer className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCopyCard}
            aria-label="Copy Welcome Card"
            title="Copy Welcome Card"
            className={`p-2 rounded-lg bg-slate-800/70 border border-white/10 hover:bg-slate-700/70 text-slate-200 transition-colors ${focusRing}`}
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Preview Modal for Candidate Submitted CV & Cover Letter Details */}
      {isCvPreviewOpen && cvApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cv-preview-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-900/95 backdrop-blur-xl text-slate-100 shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <Briefcase className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 id="cv-preview-modal-title" className="text-base font-bold text-white">
                    Submitted Europass CV &amp; Cover Letter Details
                  </h2>
                  <p className="text-xs text-slate-400">
                    Submitted {new Date(cvApp.submittedAt).toLocaleString('en-GB')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCvPreviewOpen(false)}
                aria-label="Close submitted CV details preview"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
              <div className="flex items-start gap-4 p-3.5 rounded-xl bg-slate-950/60 border border-white/10">
                <div className="h-16 w-16 rounded-xl overflow-hidden border border-white/15 bg-slate-800 shrink-0">
                  {candidate.cvPhotoUrl || candidate.avatarUrl ? (
                    <img
                      src={candidate.cvPhotoUrl || candidate.avatarUrl}
                      alt={cvApp.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 flex-1">
                  <div>
                    <span className="text-slate-400">Full Name:</span>{' '}
                    <strong className="text-white">{cvApp.fullName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Target Role:</span>{' '}
                    <strong className="text-emerald-300">{cvApp.targetJobRole}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Passport:</span>{' '}
                    <strong className="font-mono text-white">{cvApp.passportNumber}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">DOB / Sex / Nat:</span>{' '}
                    <span className="text-slate-200">
                      {cvApp.dob || '-'} &bull; {cvApp.gender} &bull; {cvApp.nationality}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Email:</span>{' '}
                    <span className="text-slate-200">{cvApp.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Phone:</span>{' '}
                    <span className="text-slate-200">{cvApp.phone}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-400">Address:</span>{' '}
                    <span className="text-slate-200">{cvApp.address}</span>
                  </div>
                </div>
              </div>

              {cvApp.summary && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Summary / About Me
                  </div>
                  <p className="p-3 rounded-xl bg-slate-950/60 border border-white/10 text-slate-200 leading-relaxed">
                    {cvApp.summary}
                  </p>
                </div>
              )}

              {cvApp.workExperience && cvApp.workExperience.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Work Experience ({cvApp.workExperience.length})
                  </div>
                  <div className="space-y-2">
                    {cvApp.workExperience.map((exp) => (
                      <div key={exp.id} className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
                        <div className="font-bold text-white">
                          {[exp.role, exp.employer, exp.dates].filter(Boolean).join(' — ')}
                        </div>
                        {exp.duties && (
                          <p className="text-slate-300 mt-1 whitespace-pre-line">{exp.duties}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">Education</div>
                  <p className="text-slate-200 whitespace-pre-line">{cvApp.education || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">Languages</div>
                  <p className="text-slate-200">{cvApp.languages || '-'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1">Skills</div>
                  <p className="text-slate-200 whitespace-pre-line">{cvApp.skills || '-'}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-white/10 bg-slate-950/60">
              <button
                type="button"
                onClick={() => setIsCvPreviewOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200"
              >
                Close
              </button>
              {onPrepareAndDispatchCvOnly && (
                <button
                  type="button"
                  disabled={isPreparingPack}
                  onClick={() => {
                    setIsCvPreviewOpen(false);
                    onPrepareAndDispatchCvOnly();
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Dispatch CV &amp; Cover Letter</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
