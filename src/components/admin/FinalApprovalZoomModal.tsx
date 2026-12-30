'use client';

import React, { useEffect, useState } from 'react';
import { CandidateRecord, DocumentRecord } from '@/types';
import { getSignedDocumentUrl } from '@/lib/supabase';
import {
  CheckCircle2,
  Video,
  Calendar,
  ExternalLink,
  Receipt,
  FileText,
  X,
  RefreshCw,
} from 'lucide-react';

export function calculateDefaultZoomSchedule(approvedAt = new Date()): Date {
  const target = new Date(approvedAt.getTime() + 2 * 60 * 60 * 1000);
  if (target.getMinutes() > 0 || target.getSeconds() > 0 || target.getMilliseconds() > 0) {
    target.setHours(target.getHours() + 1);
  }
  target.setMinutes(0, 0, 0);
  return target;
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface FinalApprovalZoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: CandidateRecord;
  doc: DocumentRecord | null;
  onConfirm: (params: {
    approvedAt: string;
    zoomScheduledAt: string;
    zoomLink: string;
  }) => Promise<void>;
}

export const FinalApprovalZoomModal: React.FC<FinalApprovalZoomModalProps> = ({
  isOpen,
  onClose,
  candidate,
  doc,
  onConfirm,
}) => {
  const [approvedAtIso, setApprovedAtIso] = useState<string>('');
  const [zoomLocalInput, setZoomLocalInput] = useState<string>('');
  const [zoomLink, setZoomLink] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const defaultZoom = calculateDefaultZoomSchedule(now);
    setApprovedAtIso(now.toISOString());
    setZoomLocalInput(toDatetimeLocalValue(defaultZoom));
    setZoomLink(
      candidate.processMeta?.videoInterview?.meetingUrl ||
        process.env.NEXT_PUBLIC_DEFAULT_ZOOM_LINK ||
        ''
    );
  }, [isOpen, candidate.id, candidate.processMeta?.videoInterview?.meetingUrl]);

  if (!isOpen || !doc) return null;

  const signedAttachments =
    doc.signedFiles && doc.signedFiles.length > 0
      ? doc.signedFiles
      : doc.signedStoragePath
      ? [{ name: doc.signedStoragePath.split('/').pop() || 'Signed Document', storagePath: doc.signedStoragePath }]
      : [];

  const handleOpenStorageFile = async (storagePath?: string) => {
    if (!storagePath) return;
    const win = window.open('about:blank', '_blank');
    const url = await getSignedDocumentUrl(storagePath);
    if (win) win.location.href = url;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoomLocalInput || isSubmitting) return;
    const parsedZoom = new Date(zoomLocalInput);
    const zoomIso = Number.isNaN(parsedZoom.getTime()) ? zoomLocalInput : parsedZoom.toISOString();

    setIsSubmitting(true);
    try {
      await onConfirm({
        approvedAt: approvedAtIso || new Date().toISOString(),
        zoomScheduledAt: zoomIso,
        zoomLink: zoomLink.trim(),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="final-approval-zoom-title"
    >
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 my-8">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <h2 id="final-approval-zoom-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Approve &amp; Schedule Zoom Session
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {candidate.name} ({candidate.passportNumber || 'No Passport'})
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close approval modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Submitted Files & Receipt Verification Quick Links */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Submitted Signed Documents &amp; €15 Payment Receipt
          </div>
          <div className="flex flex-wrap gap-2">
            {signedAttachments.map((att, idx) => {
              const labels = [
                'Signed Europass CV',
                'Signed Cover Letter',
                'Signed Sponsor Letter',
              ];
              return (
                <button
                  key={`${att.storagePath}-${idx}`}
                  type="button"
                  onClick={() => void handleOpenStorageFile(att.storagePath)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[180px]">{labels[idx] || att.name}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              );
            })}
            {doc.externalSignedStoragePath && (
              <button
                type="button"
                onClick={() => void handleOpenStorageFile(doc.externalSignedStoragePath)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>External Signed PDF</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {doc.receiptStoragePath ? (
              <button
                type="button"
                onClick={() => void handleOpenStorageFile(doc.receiptStoragePath)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Preview €15 Receipt</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            ) : (
              <span className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                No €15 payment receipt uploaded
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="zoom-schedule-datetime"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              <span>Scheduled Zoom Date &amp; Time (Auto: +2h, next clean hour) *</span>
            </label>
            <input
              id="zoom-schedule-datetime"
              type="datetime-local"
              required
              value={zoomLocalInput}
              onChange={(e) => setZoomLocalInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Defaults to at least 2 hours after approval rounded up to the next clean hour. You can adjust before sending.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="zoom-meeting-link"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <Video className="w-3.5 h-3.5 text-indigo-500" />
              <span>Zoom Meeting Link (Optional override of DEFAULT_ZOOM_LINK)</span>
            </label>
            <input
              id="zoom-meeting-link"
              type="url"
              value={zoomLink}
              onChange={(e) => setZoomLink(e.target.value)}
              placeholder="https://zoom.us/j/... (uses DEFAULT_ZOOM_LINK env if empty)"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !zoomLocalInput}
              className="px-5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isSubmitting ? 'Approving & Sending Email...' : 'Confirm Approve & Send Zoom Invite'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
