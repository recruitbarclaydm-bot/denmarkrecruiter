'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CandidateRecord, DocumentRecord, StoredFileAttachment } from '@/types';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useToast } from '@/context/ToastContext';
import { prepareUploadFile } from '@/utils/imageCompression';
import {
  buildCoverLetterHtml,
  buildEuropassCvHtml,
  buildSponsorshipLetterHtml,
  extractTemplateCandidateData,
  urlToDataUrl,
} from '@/lib/documentTemplates';
import {
  FileText,
  CheckCircle2,
  Send,
  RefreshCw,
  Download,
  AlertCircle,
  Eye,
  Receipt,
  Upload,
  X,
  CreditCard,
} from 'lucide-react';

interface OnboardingSignSubmitCardProps {
  candidate: CandidateRecord;
  doc: DocumentRecord;
  officialAttachments: StoredFileAttachment[];
  onOpenStoragePath: (storagePath: string) => Promise<void>;
}

const formatBytes = (sizeBytes?: number): string => {
  if (!sizeBytes || sizeBytes <= 0) return '';
  if (sizeBytes < 1024 * 1024) return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const OnboardingSignSubmitCard: React.FC<OnboardingSignSubmitCardProps> = ({
  candidate,
  doc,
  officialAttachments,
  onOpenStoragePath,
}) => {
  const { signAndSubmitOnboardingPack } = usePortalStore();
  const { showToast } = useToast();

  const [previewDocTab, setPreviewDocTab] = useState<'cv' | 'cover_letter' | 'sponsorship'>('cv');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [europassLogoDataUrl, setEuropassLogoDataUrl] = useState<string | undefined>(undefined);

  // 4 separate required upload slots
  const [signedCvFile, setSignedCvFile] = useState<File | null>(null);
  const [signedCoverLetterFile, setSignedCoverLetterFile] = useState<File | null>(null);
  const [signedSponsorLetterFile, setSignedSponsorLetterFile] = useState<File | null>(null);
  const [paymentReceiptFile, setPaymentReceiptFile] = useState<File | null>(null);

  const [preparingSlot, setPreparingSlot] = useState<string | null>(null);
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [confirmationChecked, setConfirmationChecked] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');

  // Load candidate photo + Europass logo as data URLs for live document previews
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [photo, logo] = await Promise.all([
        urlToDataUrl(candidate.avatarUrl),
        urlToDataUrl('/template/europass-logo.png'),
      ]);
      if (cancelled) return;
      setPhotoDataUrl(photo);
      setEuropassLogoDataUrl(logo);
    })();
    return () => {
      cancelled = true;
    };
  }, [candidate.avatarUrl]);

  const templateData = useMemo(() => extractTemplateCandidateData(candidate), [candidate]);

  const previewHtml = useMemo(() => {
    const opts = { photoDataUrl, europassLogoDataUrl };
    if (previewDocTab === 'cv') return buildEuropassCvHtml(templateData, opts);
    if (previewDocTab === 'cover_letter') return buildCoverLetterHtml(templateData, opts);
    return buildSponsorshipLetterHtml(templateData, opts);
  }, [previewDocTab, templateData, photoDataUrl, europassLogoDataUrl]);

  const handlePickSlotFile = async (
    slotKey: 'cv' | 'cover_letter' | 'sponsorship' | 'receipt',
    picked: File | null,
    setter: (f: File | null) => void,
    label: string
  ) => {
    if (!picked) {
      setter(null);
      return;
    }
    setInlineError('');
    setPreparingSlot(slotKey);
    try {
      const result = await prepareUploadFile(picked, {
        maxWidth: 1800,
        maxHeight: 2400,
        quality: 0.85,
        maxSizeBytes: 10 * 1024 * 1024,
      });
      setter(result.file);
      showToast(
        `${label} ready (${result.file.name}, ${formatBytes(result.file.size)}).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Invalid file selected for ${label}.`;
      setInlineError(msg);
      showToast(msg, 'error');
    } finally {
      setPreparingSlot(null);
    }
  };

  const allFourUploaded = Boolean(
    signedCvFile && signedCoverLetterFile && signedSponsorLetterFile && paymentReceiptFile
  );

  const handleSubmitFourFiles = async () => {
    if (!signedCvFile || !signedCoverLetterFile || !signedSponsorLetterFile || !paymentReceiptFile) {
      setInlineError(
        'Please upload all 4 required files before submitting: Signed Europass CV, Signed Cover Letter, Signed Official Sponsorship Letter, and €15 Payment Receipt.'
      );
      return;
    }
    if (!confirmationChecked) {
      setInlineError('Please confirm the accuracy and €15 subscription agreement checkbox.');
      return;
    }

    setInlineError('');
    setIsSubmitting(true);
    try {
      const result = await signAndSubmitOnboardingPack(candidate.id, doc.id, {
        signedCvFile,
        signedCoverLetterFile,
        signedSponsorLetterFile,
        paymentReceiptFile,
        transactionRef: transactionRef.trim() || undefined,
        confirmationAccepted: confirmationChecked,
      });

      if (!result.signed) {
        const msg = result.error || 'Could not submit your signed documents and €15 receipt.';
        setInlineError(msg);
        showToast(msg, 'error');
        return;
      }

      if (result.emailSent) {
        showToast(
          'All 4 files submitted for coordinator verification! Confirmation email sent.',
          'success'
        );
      } else {
        showToast(
          'All 4 files submitted for coordinator review.',
          'info'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const officialButtonLabels = [
    'Download 1. Europass CV (PDF)',
    'Download 2. Cover Letter (PDF)',
    'Download 3. Official Sponsorship Letter (PDF)',
  ];

  const uploadSlots: Array<{
    key: 'cv' | 'cover_letter' | 'sponsorship' | 'receipt';
    stepNumber: number;
    title: string;
    subtitle: string;
    file: File | null;
    setter: (f: File | null) => void;
    accent: 'emerald' | 'amber';
  }> = [
    {
      key: 'cv',
      stepNumber: 1,
      title: 'Signed Europass CV',
      subtitle: 'PDF, JPG, or PNG with your signature on Page 1',
      file: signedCvFile,
      setter: setSignedCvFile,
      accent: 'emerald',
    },
    {
      key: 'cover_letter',
      stepNumber: 2,
      title: 'Signed Cover Letter',
      subtitle: 'PDF, JPG, or PNG with your signature under Kind regards',
      file: signedCoverLetterFile,
      setter: setSignedCoverLetterFile,
      accent: 'emerald',
    },
    {
      key: 'sponsorship',
      stepNumber: 3,
      title: 'Signed Official Sponsorship Letter',
      subtitle: 'PDF, JPG, or PNG with your signature under Client / Candidate',
      file: signedSponsorLetterFile,
      setter: setSignedSponsorLetterFile,
      accent: 'emerald',
    },
    {
      key: 'receipt',
      stepNumber: 4,
      title: '€15 Payment Statement / Receipt',
      subtitle: 'Bank slip, transfer screenshot, or receipt confirming €15 payment',
      file: paymentReceiptFile,
      setter: setPaymentReceiptFile,
      accent: 'amber',
    },
  ];

  const uploadedCount = [
    signedCvFile,
    signedCoverLetterFile,
    signedSponsorLetterFile,
    paymentReceiptFile,
  ].filter(Boolean).length;

  return (
    <div className="space-y-5 mt-3">
      {/* Step 1: Download All 3 Official Dispatched Documents */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Step 1 — Download Your 3 Dispatched Official Documents
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              Download each PDF below, sign all 3 documents carefully, and inspect the live previews if needed.
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setPreviewDocTab('cv')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                previewDocTab === 'cv'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Europass CV
            </button>
            <button
              type="button"
              onClick={() => setPreviewDocTab('cover_letter')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                previewDocTab === 'cover_letter'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Cover Letter
            </button>
            <button
              type="button"
              onClick={() => setPreviewDocTab('sponsorship')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                previewDocTab === 'sponsorship'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Sponsor Letter
            </button>
          </div>
        </div>

        {/* Direct Download Buttons */}
        <div className="p-3 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {officialAttachments.length > 0 ? (
            officialAttachments.map((file, idx) => (
              <button
                key={file.storagePath}
                type="button"
                onClick={() => void onOpenStoragePath(file.storagePath)}
                className="px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-between gap-2 transition-colors border border-slate-700 shadow-sm"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{officialButtonLabels[idx] || file.name}</span>
                </span>
                <Download className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              </button>
            ))
          ) : doc.storagePath ? (
            <button
              type="button"
              onClick={() => void onOpenStoragePath(doc.storagePath!)}
              className="sm:col-span-3 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Download Official Dispatched Pack</span>
            </button>
          ) : null}
        </div>

        {/* Live Document Preview */}
        <div className="bg-slate-200 dark:bg-slate-950 p-2 sm:p-4">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-emerald-600" />
              Document Preview:{' '}
              {previewDocTab === 'cv'
                ? 'Europass CV'
                : previewDocTab === 'cover_letter'
                ? 'Cover Letter'
                : 'Official Sponsorship Letter'}
            </span>
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              Prepared for {candidate.name}
            </span>
          </div>
          <div className="w-full rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 bg-white shadow-inner">
            <iframe
              title={`Preview ${previewDocTab}`}
              srcDoc={previewHtml}
              className="w-full h-[380px] sm:h-[440px] bg-white border-0"
              sandbox="allow-same-origin"
            />
          </div>
        </div>
      </div>

      {/* Fee & Instructions Notice */}
      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5">
        <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
          <p className="font-bold">Step 2 — Sign All 3 Documents &amp; Pay the €15 Subscription / Approval Fee</p>
          <p className="mt-0.5 text-amber-900/90 dark:text-amber-200/90">
            Complete the <strong>€15 subscription/approval fee</strong> payment, then upload all{' '}
            <strong>4 required separate files</strong> below (Signed Europass CV, Signed Cover Letter, Signed Official Sponsorship Letter, and €15 Payment Statement / Receipt).
          </p>
        </div>
      </div>

      {/* Step 3: 4 Separate Required File Upload Inputs */}
      <div className="p-4 sm:p-5 rounded-xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/40 dark:bg-slate-900/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Step 3 — Upload 4 Required Files ({uploadedCount} / 4 Uploaded)
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              Accepted formats: PDF, JPG, PNG (up to 10 MB per file).
            </p>
          </div>
          <span
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
              allFourUploaded
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            {uploadedCount} of 4 Ready
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {uploadSlots.map((slot) => {
            const isSlotPreparing = preparingSlot === slot.key;
            const borderTone = slot.file
              ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'
              : slot.accent === 'amber'
              ? 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950';

            return (
              <div
                key={slot.key}
                className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${borderTone}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {slot.accent === 'amber' ? (
                        <Receipt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span>
                        {slot.stepNumber}. {slot.title} *
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {slot.subtitle}
                    </p>
                  </div>
                  {slot.file && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </div>

                {slot.file ? (
                  <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                        {slot.file.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {formatBytes(slot.file.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => slot.setter(null)}
                      className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      title={`Remove ${slot.title}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="block cursor-pointer">
                    <div className="px-3 py-2.5 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 bg-slate-50 dark:bg-slate-900/70 text-center transition-colors">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                        {isSlotPreparing ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span>
                          {isSlotPreparing
                            ? 'Processing file...'
                            : `Upload ${slot.title} (PDF/JPG/PNG)`}
                        </span>
                      </span>
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                      className="hidden"
                      disabled={isSubmitting || Boolean(preparingSlot)}
                      onChange={(e) => {
                        const picked = e.target.files?.[0] || null;
                        e.target.value = '';
                        void handlePickSlotFile(slot.key, picked, slot.setter, slot.title);
                      }}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>

        <input
          type="text"
          value={transactionRef}
          onChange={(e) => setTransactionRef(e.target.value)}
          disabled={isSubmitting}
          placeholder="Optional Payment / Transaction Reference ID (e.g. TX-15EUR-8492)"
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
        />

        <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/90 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={confirmationChecked}
            disabled={isSubmitting}
            onChange={(e) => {
              setConfirmationChecked(e.target.checked);
              if (e.target.checked) setInlineError('');
            }}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 shrink-0"
          />
          <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            <strong>Confirmation &amp; €15 Subscription Agreement:</strong> I confirm that my{' '}
            <strong>Signed Europass CV, Signed Cover Letter, Signed Official Sponsorship Letter</strong>, and{' '}
            <strong>€15 fee payment statement/receipt</strong> are genuine, complete, and submitted for final verification.
          </span>
        </label>

        {inlineError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{inlineError}</span>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={isSubmitting || Boolean(preparingSlot) || !allFourUploaded || !confirmationChecked}
            onClick={() => void handleSubmitFourFiles()}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {isSubmitting
                ? 'Uploading All 4 Files...'
                : 'Submit All 4 Files for Approval'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
