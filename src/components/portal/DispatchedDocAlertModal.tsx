'use client';

import React from 'react';
import { DocumentRecord } from '@/types';
import {
  FileWarning,
  ArrowRight,
  Clock,
  DollarSign,
  AlertTriangle,
  Inbox,
  CheckCircle2,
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
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0b1120]/85 backdrop-blur-sm animate-fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatched-doc-alert-title"
    >
      <div
        className="relative w-full max-w-xl rounded-2xl border border-amber-500/35 bg-[#0f172a]/95 text-slate-100 shadow-2xl shadow-emerald-950/60 overflow-hidden animate-slide-up my-6"
        style={{ backdropFilter: 'blur(12px)' }}
      >
        {/* Top amber-to-emerald accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-[#10b981] to-emerald-400" />

        <div className="p-6 sm:p-7 space-y-5">
          {/* Header: Icon + Official Action Required Badge */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Inbox className="w-5 h-5" />
              </div>
              <div className="space-y-1">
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
                <div className="text-[11px] text-slate-400">
                  Applicant: <span className="text-slate-200 font-semibold">{candidateName}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Heading & Intro */}
          <div className="space-y-1.5">
            <h2
              id="dispatched-doc-alert-title"
              className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-snug"
            >
              Coordinator Document Submission Pending
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Your coordinator has dispatched official document request(s) requiring your download, signature, and upload before your file can advance.
            </p>
          </div>

          {/* Pending Documents List */}
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {pendingDocs.map((doc) => {
              const isRejected = doc.status === 'rejected' || doc.workflowStatus === 'rejected';
              const numericAmount = doc.workflowMeta?.numericAmount ?? 0;
              const hasPayment = Boolean(doc.paymentAmount) || numericAmount > 0;

              return (
                <div
                  key={doc.id}
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    isRejected
                      ? 'bg-rose-500/10 border-rose-500/35'
                      : 'bg-[#0b1120]/80 border-emerald-500/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="text-sm font-bold text-white leading-snug">
                      {doc.title}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isRejected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Re-upload Requested</span>
                        </span>
                      )}
                      {hasPayment && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          <DollarSign className="w-3 h-3" />
                          <span>Payment Required: {doc.paymentAmount || `${doc.workflowMeta?.currency || 'EUR'} ${numericAmount}`}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 leading-relaxed">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#10b981] block mb-0.5">
                      Purpose &amp; Coordinator Instructions
                    </span>
                    {doc.purpose || doc.body}
                  </div>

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
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 flex items-center gap-2 text-[11px] text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
            <span>
              This reminder clears automatically once you submit your signed document{pendingDocs.some((d) => Boolean(d.paymentAmount)) ? ' and required payment receipt' : ''}.
            </span>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onRemindLater}
              className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0b1120]/90 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-bold transition-colors text-center"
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
    </div>
  );
};
