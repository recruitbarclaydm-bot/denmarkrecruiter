'use client';

import React, { useState } from 'react';
import { CandidateRecord, DocumentRecord } from '@/types';
import { resolveStorageUrlOrThrow } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  FileText,
  Eye,
  Download,
  User,
  Camera,
  PenTool,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

interface VerifiedKycDossierViewProps {
  candidate: CandidateRecord;
  onPreviewFallbackDoc?: (doc: DocumentRecord) => void;
}

const isImageDoc = (doc: DocumentRecord) => {
  const target = `${doc.fileType || ''} ${doc.filename || ''} ${doc.storagePath || ''}`.toLowerCase();
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(target) || target.includes('image/');
};

export const VerifiedKycDossierView: React.FC<VerifiedKycDossierViewProps> = ({
  candidate,
  onPreviewFallbackDoc,
}) => {
  const { showToast } = useToast();
  const [loadingDocActionId, setLoadingDocActionId] = useState<string | null>(null);
  const [brokenPreviewIds, setBrokenPreviewIds] = useState<Record<string, boolean>>({});

  const rawStatus = String(candidate.kycStatus || 'pending').toLowerCase();
  const isVerified = rawStatus === 'verified' || rawStatus === 'approved';
  const isRejected = rawStatus === 'rejected';
  const hasSubmittedData = Boolean(
    candidate.passportNumber?.trim() ||
      candidate.extendedKyc?.citizenship_number?.trim() ||
      rawStatus === 'submitted'
  );

  const statusMeta = isVerified
    ? {
        label: 'Verified',
        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-[#10b981] border-emerald-500/35',
        Icon: CheckCircle2,
      }
    : isRejected
    ? {
        label: 'Rejected',
        badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
        Icon: AlertCircle,
      }
    : hasSubmittedData
    ? {
        label: 'Submitted — Under Coordinator Review',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
        Icon: Clock,
      }
    : {
        label: 'Not Submitted',
        badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
        Icon: Clock,
      };

  const StatusIcon = statusMeta.Icon;

  const uploadedDocs = candidate.documents.filter(
    (doc) => Boolean(doc.storagePath || doc.fileUrl || doc.fileData) && !doc.isDispatchedByAdmin
  );

  const openStoragePath = async (storagePath: string | undefined, actionKey: string, downloadName?: string) => {
    if (!storagePath) {
      showToast('This item has not been uploaded to cloud storage yet.', 'error');
      return;
    }
    setLoadingDocActionId(actionKey);
    try {
      const signedUrl = await resolveStorageUrlOrThrow(storagePath);
      if (downloadName) {
        const anchor = document.createElement('a');
        anchor.href = signedUrl;
        anchor.download = downloadName;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to access storage document.', 'error');
    } finally {
      setLoadingDocActionId(null);
    }
  };

  const basicDetails = [
    { label: 'Full Legal Name', value: candidate.name || 'Not provided' },
    { label: 'Email Address', value: candidate.email || 'Not provided', mono: true },
    { label: 'Mobile Phone', value: candidate.phone || 'Not provided', mono: true },
    { label: 'Date of Birth', value: candidate.dob || 'Not provided' },
    { label: 'Gender', value: candidate.extendedKyc?.gender || 'Not provided' },
    { label: 'Nationality', value: candidate.nationality || 'Not provided' },
    { label: 'Permanent Address', value: candidate.permanentAddress || 'Not provided' },
    {
      label: 'Passport Number & Expiry',
      value: candidate.passportNumber
        ? `${candidate.passportNumber}${candidate.passportExpiry ? ` (Exp: ${candidate.passportExpiry})` : ''}`
        : 'Not provided',
      mono: true,
    },
    {
      label: 'Citizenship Number',
      value: candidate.extendedKyc?.citizenship_number || 'Not provided',
      mono: true,
    },
  ];

  return (
    <section
      aria-label="My Profile and Verified KYC Dossier"
      className="rounded-2xl border border-slate-200 dark:border-emerald-500/20 bg-white dark:bg-[#0f172a]/90 p-5 sm:p-6 shadow-sm space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-[#10b981]">
            <ShieldCheck className="w-4 h-4" />
            <span>Saved Identity Snapshot &amp; Document Previews</span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-1">
            My Profile &amp; Verified KYC Dossier
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify all saved Basic Details, KYC status, biometric photo, signature, and uploaded dossier files stored in Supabase.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${statusMeta.badgeClass}`}
        >
          <StatusIcon className="w-3.5 h-3.5" />
          <span>KYC Status: {statusMeta.label}</span>
        </span>
      </div>

      {/* Rejection Feedback Banner */}
      {isRejected && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700/60 text-xs text-rose-900 dark:text-rose-200 space-y-1">
          <div className="font-bold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Coordinator Rejection Feedback (Action Required)</span>
          </div>
          <p className="leading-relaxed">
            {candidate.kycNote?.trim() ||
              'Your KYC submission requires correction. Please update the flagged details or re-upload clearer documents below.'}
          </p>
        </div>
      )}

      {/* Basic Details Structured Grid */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
          <User className="w-3.5 h-3.5 text-emerald-600 dark:text-[#10b981]" />
          <span>Saved Basic &amp; Passport Details</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {basicDetails.map((item) => {
            const isMissing = item.value === 'Not provided';
            return (
              <div
                key={item.label}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120]/70"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {item.label}
                </div>
                <div
                  className={`mt-1 text-xs font-semibold break-words ${
                    item.mono ? 'font-mono' : ''
                  } ${
                    isMissing
                      ? 'text-amber-600 dark:text-amber-400 italic'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {item.value}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Biometric Photo & Signature Previews */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120]/70 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-16 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
              {candidate.avatarUrl ? (
                <img
                  src={candidate.avatarUrl}
                  alt={`${candidate.name} biometric avatar`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Biometric Profile Photo</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {candidate.avatarStoragePath ? 'Stored securely in Supabase Vault' : 'Not uploaded yet'}
              </div>
            </div>
          </div>

          {candidate.avatarStoragePath && (
            <button
              type="button"
              disabled={loadingDocActionId === 'avatar_view'}
              onClick={() => void openStoragePath(candidate.avatarStoragePath, 'avatar_view')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
            >
              {loadingDocActionId === 'avatar_view' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>View</span>
            </button>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120]/70 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-28 h-16 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 bg-white flex items-center justify-center p-1 shrink-0">
              {candidate.signatureDataUrl ? (
                <img
                  src={candidate.signatureDataUrl}
                  alt="Candidate digital signature"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <PenTool className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Digital Signature</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {candidate.signatureDataUrl ? 'Captured & ready for official filings' : 'Not signed yet'}
              </div>
            </div>
          </div>

          {candidate.processMeta?.signatureStoragePath && (
            <button
              type="button"
              disabled={loadingDocActionId === 'sig_view'}
              onClick={() => void openStoragePath(candidate.processMeta?.signatureStoragePath, 'sig_view')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
            >
              {loadingDocActionId === 'sig_view' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ExternalLink className="w-3.5 h-3.5" />
              )}
              <span>View</span>
            </button>
          )}
        </div>
      </div>

      {/* Uploaded KYC & Supporting Documents Visual Gallery */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-[#10b981]" />
            <span>Uploaded KYC &amp; Dossier Documents ({uploadedDocs.length})</span>
          </div>
        </div>

        {uploadedDocs.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-[#0b1120]/50 text-center space-y-1">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              No KYC documents uploaded yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Upload your Passport scan, Citizenship certificate, Europass CV, and Police Clearance below or in the Documents Vault tab.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {uploadedDocs.map((doc) => {
              const docPreviewUrl = doc.fileUrl || doc.fileData || '';
              const showImgPreview = Boolean(docPreviewUrl) && isImageDoc(doc) && !brokenPreviewIds[doc.id];
              const viewKey = `view_${doc.id}`;
              const dlKey = `dl_${doc.id}`;

              return (
                <div
                  key={doc.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120]/70 flex items-center gap-3.5"
                >
                  {/* Visual Thumbnail / File Type Tile */}
                  <div className="w-16 h-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex items-center justify-center shrink-0">
                    {showImgPreview ? (
                      <img
                        src={docPreviewUrl}
                        alt={doc.title}
                        onError={() =>
                          setBrokenPreviewIds((prev) => ({ ...prev, [doc.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 p-1">
                        <FileText className="w-6 h-6 text-emerald-600 dark:text-[#10b981]" />
                        <span className="text-[9px] font-mono uppercase mt-1">
                          {/\.pdf/i.test(doc.filename || doc.storagePath || '') ? 'PDF' : 'FILE'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Metadata & Actions */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {doc.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {doc.filename || 'Uploaded scan'}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          doc.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : doc.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {doc.status === 'verified'
                          ? 'Verified'
                          : doc.status === 'rejected'
                          ? 'Fix Needed'
                          : 'Pending Audit'}
                      </span>
                    </div>

                    {doc.status === 'rejected' && doc.rejectionReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 leading-snug">
                        Note: {doc.rejectionReason}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <button
                        type="button"
                        disabled={loadingDocActionId === viewKey}
                        onClick={() => {
                          if (doc.storagePath) {
                            void openStoragePath(doc.storagePath, viewKey);
                          } else if (onPreviewFallbackDoc) {
                            onPreviewFallbackDoc(doc);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 transition-colors disabled:opacity-50"
                      >
                        {loadingDocActionId === viewKey ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Eye className="w-3 h-3 text-emerald-600 dark:text-[#10b981]" />
                        )}
                        <span>View Document</span>
                      </button>

                      {doc.storagePath && (
                        <button
                          type="button"
                          disabled={loadingDocActionId === dlKey}
                          onClick={() =>
                            void openStoragePath(
                              doc.storagePath,
                              dlKey,
                              doc.filename || `${doc.title.replace(/\s+/g, '_')}.pdf`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-[#10b981] dark:hover:bg-emerald-500 text-white dark:text-slate-950 text-[11px] font-bold flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          {loadingDocActionId === dlKey ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3" />
                          )}
                          <span>Download</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
