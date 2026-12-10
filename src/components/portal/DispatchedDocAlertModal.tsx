'use client';

import React from 'react';
import { DocumentRecord } from '@/types';
import { formatProcessingFeeBadge } from '@/utils/globalValidation';
import {
  FileWarning,
  ArrowRight,
  Clock,
  DollarSign,
  AlertTriangle,
  Inbox,
  CheckCircle2,
  FileText,
} from 'lucide-react';

interface DispatchedDocAlertModalProps {
  isOpen: boolean;
  candidateName: string;
  pendingDocs: DocumentRecord[];
  onReviewAndSubmit: () => void;
  onRemindLater: () => void;
}

export const DispatchedDocAlertModal: React.FC<DispatchedDocAlertModalProps> = ({
  isOpen,
  candidateName,
  pendingDocs,
  onReviewAndSubmit,
  onRemindLater,
}) => {
  if (!isOpen || pendingDocs.length === 0) return null;

  const docCountLabel =
    pendingDocs.length === 1
      ? '1 Pending Document'
      : `${pendingDocs.length} Pending Documents`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-[#0b1120]/85 backdrop-blur-sm animate-fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatched-doc-alert-title"
    >
      <div
        className="relative w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl border border-amber-500/35 bg-[#0f172a]/95 text-slate-100 shadow-2xl shadow-emerald-950/60 overflow-hidden animate-slide-up my-auto"
        style={{ backdropFilter: 'blur(12px)' }}
      >
        {/* Top amber-to-emerald accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-[#10b981] to-emerald-400 shrink-0" />

        <div className="p-5 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto flex-1">
          {/* Header: Icon + Official Action Required Badge */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Inbox className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase tracking-wider bg-amber-500/15 text-amber-300 border-amber-500/35">
                    <FileWarning className="w-3 h-3" />
                    <span>Official Action Required</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-emerald-500/15 text-[#10b981] border-emerald-500/35">
                    <Clock className="w-3 h-3" />
                    <span>{docCountLabel}</span>
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Applicant: <span className="text-slate-200 font-semibold">{candidateName}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Heading & Intro */}
          <div className="space-y-1.5">
            <h2
              id="dispatched-doc-alert-title"
              className="text-base sm:text-xl font-extrabold text-white tracking-tight leading-snug"
            >
              Coordinator Document Submission Pending
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Your coordinator has dispatched official document request(s) requiring your download, signature, and upload before your file can advance.
            </p>
          </div>

          {/* Pending Documents List */}
          <div className="space-y-3 max-h-[38vh] overflow-y-auto pr-1">
            {pendingDocs.map((doc) => {
              const isRejected = doc.status === 'rejected' || doc.workflowStatus === 'rejected';
              const feeBadge = formatProcessingFeeBadge(
                doc.paymentAmount,
                doc.workflowMeta?.numericAmount,
                doc.workflowMeta?.currency
              );

              return (
                <div
                  key={doc.id}
                  className={`p-3.5 sm:p-4 rounded-xl border space-y-2.5 ${
                    isRejected
                      ? 'bg-rose-500/10 border-rose-500/35'
                      : 'bg-[#0b1120]/80 border-emerald-500/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                      {doc.title}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isRejected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Re-upload Requested</span>
                        </span>
                      )}
                      {feeBadge && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          <DollarSign className="w-3 h-3" />
                          <span>{feeBadge}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 leading-relaxed">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#10b981] block mb-0.5">
                      Official Case Notice
                    </span>
                    {doc.purpose || doc.body}
                  </div>

                  {doc.officialFiles && doc.officialFiles.length > 1 && (
                    <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-[#10b981] border border-emerald-500/30">
                        <FileText className="w-3 h-3" />
                        <span>{doc.officialFiles.length} Official Files Attached:</span>
                      </span>
                      {doc.officialFiles.map((att, idx) => (
                        <span
                          key={`${att.storagePath}-${idx}`}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800/80 text-slate-200 border border-white/10 truncate max-w-[200px]"
                        >
                          {idx + 1}. {att.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {isRejected && doc.rejectionReason && (
                    <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/30 text-[11px] text-rose-200 leading-relaxed">
                      <strong className="text-rose-300">Correction Feedback:</strong> {doc.rejectionReason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Info Note */}
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
            <span>
              This reminder clears automatically once you submit your signed document{pendingDocs.some((d) => Boolean(d.paymentAmount)) ? ' and required processing fee receipt' : ''}.
            </span>
          </div>
        </div>

        {/* Sticky Responsive Actions Footer */}
        <div className="px-5 sm:px-7 py-4 bg-[#0b1120]/90 border-t border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRemindLater}
            className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-bold transition-colors text-center"
          >
            Remind Me Later
          </button>
          <button
            type="button"
            onClick={onReviewAndSubmit}
            className="px-5 py-2.5 rounded-xl bg-[#10b981] hover:bg-emerald-400 text-[#0b1120] text-xs font-extrabold shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-1.5 transition-all"
          >
            <span>Review &amp; Submit Now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
