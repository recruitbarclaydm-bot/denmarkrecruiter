'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { CandidateRecord, DocumentRecord, StoredFileAttachment } from '@/types';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useToast } from '@/context/ToastContext';
import {
  buildEuropassCvCoverLetterHtml,
  buildSponsorshipLetterHtml,
  extractTemplateCandidateData,
  urlToDataUrl,
} from '@/lib/documentTemplates';
import {
  FileText,
  PenTool,
  RotateCcw,
  CheckCircle2,
  Send,
  RefreshCw,
  Download,
  AlertCircle,
  Eye,
} from 'lucide-react';

interface OnboardingSignSubmitCardProps {
  candidate: CandidateRecord;
  doc: DocumentRecord;
  officialAttachments: StoredFileAttachment[];
  onOpenStoragePath: (storagePath: string) => Promise<void>;
}

export const OnboardingSignSubmitCard: React.FC<OnboardingSignSubmitCardProps> = ({
  candidate,
  doc,
  officialAttachments,
  onOpenStoragePath,
}) => {
  const { signAndSubmitOnboardingPack } = usePortalStore();
  const { showToast } = useToast();

  const [previewDocTab, setPreviewDocTab] = useState<'cv' | 'sponsorship'>('cv');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [europassLogoDataUrl, setEuropassLogoDataUrl] = useState<string | undefined>(undefined);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');
  const [confirmationChecked, setConfirmationChecked] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const signaturePadRef = useRef<SignaturePad | null>(null);

  // Load base64 assets for crisp inline document preview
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

  // Initialize signature_pad with crisp devicePixelRatio scaling
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const setupCanvas = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const width = canvas.offsetWidth || 480;
      const height = canvas.offsetHeight || 150;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(ratio, ratio);
      }
    };

    setupCanvas();
    const pad = new SignaturePad(canvas, {
      backgroundColor: 'rgb(255, 255, 255)',
      penColor: 'rgb(15, 23, 42)',
      minWidth: 1.2,
      maxWidth: 2.6,
    });
    signaturePadRef.current = pad;

    const handleEndStroke = () => {
      if (!pad.isEmpty()) {
        setSignatureDataUrl(pad.toDataURL('image/png'));
        setInlineError('');
      }
    };
    pad.addEventListener('endStroke', handleEndStroke);

    return () => {
      pad.removeEventListener('endStroke', handleEndStroke);
      pad.off();
      signaturePadRef.current = null;
    };
  }, []);

  const templateData = useMemo(() => extractTemplateCandidateData(candidate), [candidate]);
  const signedDatePreview = useMemo(
    () =>
      signatureDataUrl
        ? new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'Pending',
    [signatureDataUrl]
  );

  const previewHtml = useMemo(() => {
    const opts = {
      photoDataUrl,
      europassLogoDataUrl,
      signatureDataUrl: signatureDataUrl || undefined,
      signedDate: signedDatePreview,
    };
    return previewDocTab === 'cv'
      ? buildEuropassCvCoverLetterHtml(templateData, opts)
      : buildSponsorshipLetterHtml(templateData, opts);
  }, [previewDocTab, templateData, photoDataUrl, europassLogoDataUrl, signatureDataUrl, signedDatePreview]);

  const handleClearSignature = () => {
    signaturePadRef.current?.clear();
    setSignatureDataUrl('');
  };

  const handleSignAndSubmit = async () => {
    const pad = signaturePadRef.current;
    const latestSig =
      pad && !pad.isEmpty() ? pad.toDataURL('image/png') : signatureDataUrl;

    if (!latestSig) {
      setInlineError('Please draw your electronic signature in the box above.');
      showToast('Please draw your signature before submitting.', 'error');
      return;
    }
    if (!confirmationChecked) {
      setInlineError('Please check the confirmation & subscription box before clicking Sign & Submit.');
      showToast('Please check the confirmation & subscription agreement box.', 'error');
      return;
    }

    setInlineError('');
    setIsSubmitting(true);
    try {
      const res = await signAndSubmitOnboardingPack(candidate.id, doc.id, latestSig, true);
      if (!res.signed) {
        const errText = res.error || 'Failed to sign and submit documents.';
        setInlineError(errText);
        showToast(errText, 'error');
        return;
      }
      if (res.emailSent) {
        showToast('Documents signed, stamped & confirmation copy emailed to you!', 'success');
      } else {
        showToast(
          `Documents signed & saved! (${res.emailError || 'Confirmation email skipped'})`,
          'success'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Step 1: Interactive Multi-Document Preview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-emerald-600" />
              <span>Preview All Prepared Documents</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Review your 2-page Europass CV &amp; Cover Letter and 2-page Official Sponsorship Letter before signing.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setPreviewDocTab('cv')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                previewDocTab === 'cv'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Europass CV &amp; Cover Letter (2p)
            </button>
            <button
              type="button"
              onClick={() => setPreviewDocTab('sponsorship')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                previewDocTab === 'sponsorship'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Official Sponsorship Letter (2p)
            </button>
          </div>
        </div>

        {/* Live Document Preview Frame */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-900 overflow-hidden">
          <iframe
            title={
              previewDocTab === 'cv'
                ? 'Europass CV and Cover Letter Preview'
                : 'Official Sponsorship Letter Preview'
            }
            srcDoc={previewHtml}
            className="w-full h-[460px] sm:h-[540px] bg-white"
          />
        </div>

        {officialAttachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Dispatched PDFs:
            </span>
            {officialAttachments.map((att, idx) => (
              <button
                key={`${att.storagePath}-${idx}`}
                type="button"
                onClick={() => void onOpenStoragePath(att.storagePath)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3 h-3 text-emerald-600" />
                <span className="truncate max-w-[220px]">
                  <FileText className="w-3 h-3 inline mr-1" />
                  {att.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Signature Pad (signature_pad) + Confirmation Checkbox + Sign & Submit */}
      <div className="rounded-xl border-2 border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <PenTool className="w-4 h-4 text-emerald-600" />
              <span>Draw Your Electronic Signature *</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Your drawn signature and date will be stamped onto your CV, Cover Letter, and Official Sponsorship Letter.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {signatureDataUrl ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>Signature Captured</span>
              </span>
            ) : (
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                Sign Inside Box Below
              </span>
            )}
            <button
              type="button"
              onClick={handleClearSignature}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* White High-Contrast Canvas Box */}
        <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white p-1.5 overflow-hidden">
          <canvas
            ref={canvasRef}
            className="w-full h-[150px] touch-none cursor-crosshair block rounded-lg"
          />
        </div>

        {/* Confirmation & Subscription Checkbox */}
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
            <strong>Confirmation &amp; Subscription Agreement:</strong> I confirm that all personal details, passport data,
            and statements across my <strong>Europass CV, Cover Letter, and Official Sponsorship Letter</strong> are
            complete and accurate, and I accept the DMREC program subscription terms and binding electronic signature.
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
            disabled={isSubmitting || !signatureDataUrl || !confirmationChecked}
            onClick={() => void handleSignAndSubmit()}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {isSubmitting
                ? 'Stamping Signed PDFs & Submitting...'
                : 'Sign & Submit Official Documents'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
