'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CandidateRecord } from '@/types';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supabase } from '@/lib/supabase';
import { X, Send, DollarSign, Upload, RefreshCw, FileText } from 'lucide-react';

interface DispatchDocModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: CandidateRecord;
}

const TITLE_PRESETS = [
  'Employment Contract',
  'Offer Letter',
  'SIRI Power of Attorney',
  'VFS Fee Invoice',
  'Custom',
] as const;

interface DispatchDraft {
  selectedTitleOption: string;
  customTitle: string;
  purpose: string;
  paymentAmount: string;
  currency: 'EUR' | 'NPR' | 'USD';
}

export const DispatchDocModal: React.FC<DispatchDocModalProps> = ({
  isOpen,
  onClose,
  candidate,
}) => {
  const { dispatchWorkflowDocument } = usePortalStore();
  const { user } = useAuth();
  const { showToast } = useToast();

  const draftKey = `dmrec_admin_dispatch_draft_${candidate.id}`;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedDraftKeyRef = useRef<string | null>(null);

  const [selectedTitleOption, setSelectedTitleOption] = useState<string>('Employment Contract');
  const [customTitle, setCustomTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [currency, setCurrency] = useState<'EUR' | 'NPR' | 'USD'>('EUR');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Restore saved draft from sessionStorage when opening modal for this candidate
  useEffect(() => {
    if (!isOpen) {
      hydratedDraftKeyRef.current = null;
      return;
    }
    if (hydratedDraftKeyRef.current === draftKey) return;
    hydratedDraftKeyRef.current = draftKey;

    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DispatchDraft>;
        if (typeof parsed.selectedTitleOption === 'string') setSelectedTitleOption(parsed.selectedTitleOption);
        if (typeof parsed.customTitle === 'string') setCustomTitle(parsed.customTitle);
        if (typeof parsed.purpose === 'string') setPurpose(parsed.purpose);
        if (typeof parsed.paymentAmount === 'string') setPaymentAmount(parsed.paymentAmount);
        if (parsed.currency === 'EUR' || parsed.currency === 'NPR' || parsed.currency === 'USD') {
          setCurrency(parsed.currency);
        }
      }
    } catch {
      // Ignore malformed sessionStorage draft
    }
  }, [isOpen, draftKey]);

  // Auto-save form draft to sessionStorage as coordinator types/selects
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    if (hydratedDraftKeyRef.current !== draftKey) return;
    try {
      const payload: DispatchDraft = {
        selectedTitleOption,
        customTitle,
        purpose,
        paymentAmount,
        currency,
      };
      sessionStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [isOpen, draftKey, selectedTitleOption, customTitle, purpose, paymentAmount, currency]);

  if (!isOpen) return null;

  const finalTitle = selectedTitleOption === 'Custom' ? customTitle.trim() : selectedTitleOption;

  const formatFileSize = (bytes: number) =>
    bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;

  const appendOfficialFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;

    const acceptedMimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
    const acceptedExtensions = /\.(pdf|jpe?g|png|webp)$/i;
    const validFiles: File[] = [];
    const errors: string[] = [];

    for (const file of incoming) {
      const hasValidType = acceptedMimeTypes.has(file.type) || acceptedExtensions.test(file.name);
      if (!hasValidType) {
        errors.push(`"${file.name}" is not a PDF, JPG, PNG, or WEBP file.`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        errors.push(`"${file.name}" exceeds the 5MB limit.`);
        continue;
      }
      validFiles.push(file);
    }

    if (errors.length > 0) {
      showToast(errors[0], 'error');
    }

    if (validFiles.length === 0) return;

    setAttachedFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}`));
      const dedupedNew = validFiles.filter((f) => !existingKeys.has(`${f.name}:${f.size}`));
      const combined = [...prev, ...dedupedNew];
      if (combined.length > 5) {
        showToast('Maximum 5 official files can be attached per dispatch.', 'warning');
        return combined.slice(0, 5);
      }
      return combined;
    });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedList = Array.from(event.target.files || []);
    appendOfficialFiles(selectedList);
    event.target.value = '';
  };

  const removeAttachedFile = (indexToRemove: number) => {
    if (isSubmitting) return;
    setAttachedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const clearDraftAndResetForm = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(draftKey);
    }
    setSelectedTitleOption('Employment Contract');
    setCustomTitle('');
    setPurpose('');
    setPaymentAmount('');
    setCurrency('EUR');
    setAttachedFiles([]);
    setIsDraggingOver(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleExplicitCancelOrClose = () => {
    if (isSubmitting) return;
    clearDraftAndResetForm();
    onClose();
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalTitle) {
      showToast('Please select or enter a Document Title.', 'error');
      return;
    }
    if (!purpose.trim()) {
      showToast('Purpose / Instructions are required.', 'error');
      return;
    }
    if (attachedFiles.length === 0) {
      showToast('Please attach at least one official PDF, JPG, PNG, or WEBP file.', 'error');
      return;
    }

    const numericPayment = Number(paymentAmount);
    const paymentPayload =
      paymentAmount.trim() !== '' && !isNaN(numericPayment) && numericPayment > 0
        ? { amount: numericPayment, currency }
        : null;

    setIsSubmitting(true);
    try {
      await dispatchWorkflowDocument(
        candidate.id,
        finalTitle,
        purpose.trim(),
        attachedFiles,
        paymentPayload,
        user?.name || 'Coordinator Desk'
      );

      // Trigger Edge Function to email the candidate's registered address
      try {
        const { data: emailRes, error: emailError } = await supabase.functions.invoke(
          'notify-document-dispatch',
          {
            body: {
              candidateId: candidate.id,
              candidateName: candidate.name,
              candidateEmail: candidate.email,
              documentTitle: finalTitle,
              purpose: purpose.trim(),
              paymentAmount: paymentPayload ? paymentPayload.amount : 0,
              currency: paymentPayload ? paymentPayload.currency : currency,
              attachedFileNames: attachedFiles.map((f) => f.name),
              fileCount: attachedFiles.length,
            },
          }
        );
        const countLabel = attachedFiles.length > 1 ? ` (${attachedFiles.length} files)` : '';
        if (emailError || !emailRes?.sent) {
          const reason = emailError?.message || emailRes?.error || 'Email service unavailable';
          showToast(
            `Document "${finalTitle}"${countLabel} saved to portal, but email notification failed (${reason}).`,
            'warning'
          );
        } else {
          showToast(
            `Dispatched "${finalTitle}"${countLabel} and emailed ${candidate.email}.`,
            'success'
          );
        }
      } catch (emailErr) {
        const reason = emailErr instanceof Error ? emailErr.message : 'Email service unreachable';
        const countLabel = attachedFiles.length > 1 ? ` (${attachedFiles.length} files)` : '';
        showToast(
          `Document "${finalTitle}"${countLabel} saved to portal, but email notification failed (${reason}).`,
          'warning'
        );
      }

      clearDraftAndResetForm();
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to dispatch document.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
              <Send className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Dispatch Document &amp; Action Request
              </h2>
              <p className="text-xs text-slate-500">
                Candidate: <strong>{candidate.name}</strong> ({candidate.passportNumber || 'No passport'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExplicitCancelOrClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleDispatch} className="space-y-4">
          {/* 1. Document Title */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              1. Document Title *
            </label>
            <select
              value={selectedTitleOption}
              onChange={(e) => setSelectedTitleOption(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            >
              {TITLE_PRESETS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'Custom' ? 'Custom Document Title...' : opt}
                </option>
              ))}
            </select>

            {selectedTitleOption === 'Custom' && (
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Enter custom document title..."
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            )}
          </div>

          {/* 2. Purpose / Instructions */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              2. Purpose / Instructions for Candidate *
            </label>
            <textarea
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Explain clearly what this document is for and what the candidate must sign, pay, and upload..."
              required
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          {/* 3. Payment Amount (Optional) */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
              <span>3. Required Payment Amount (Optional)</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as 'EUR' | 'NPR' | 'USD')}
                className="px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="EUR">EUR (€)</option>
                <option value="NPR">NPR (Rs)</option>
                <option value="USD">USD ($)</option>
              </select>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                placeholder="0 (Leave blank if no payment required)"
                className="col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              If set above 0, the candidate will be prompted to upload their payment receipt alongside the signed document.
            </p>
          </div>

          {/* 4. Attach Official Files (Multi-file dropzone + decoupled multiple input) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                4. Attach Official File(s) (Up to 5 files · PDF, JPG, PNG, WEBP, max 5MB each) *
              </span>
              {attachedFiles.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {attachedFiles.length}/5 Attached
                </span>
              )}
            </div>

            <button
              type="button"
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isSubmitting && attachedFiles.length < 5) setIsDraggingOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOver(false);
                if (isSubmitting) return;
                appendOfficialFiles(Array.from(e.dataTransfer.files || []));
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (attachedFiles.length >= 5) {
                  showToast('Maximum 5 official files can be attached per dispatch.', 'warning');
                  return;
                }
                fileInputRef.current?.click();
              }}
              className={`flex flex-col items-center justify-center w-full p-4 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                isDraggingOver
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-emerald-500'
              }`}
            >
              <Upload className="w-6 h-6 text-slate-400 mb-1.5" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {attachedFiles.length > 0
                  ? 'Click or drop additional file(s) to append'
                  : 'Click or drag & drop PDF, JPG, PNG, or WEBP file(s)'}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">
                Up to 5 files (e.g., NOC + COE PDFs) · Max 5MB per file
              </span>
            </button>

            {attachedFiles.length > 0 && (
              <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {attachedFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${file.size}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {idx + 1}. {file.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        ({formatFileSize(file.size)})
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => removeAttachedFile(idx)}
                      aria-label={`Remove ${file.name}`}
                      className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors shrink-0 disabled:opacity-40"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleExplicitCancelOrClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || attachedFiles.length === 0}
              className="px-5 py-2 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>
                {isSubmitting
                  ? 'Dispatching...'
                  : attachedFiles.length > 1
                  ? `Dispatch ${attachedFiles.length} Files to Candidate`
                  : 'Dispatch to Candidate'}
              </span>
            </button>
          </div>
        </form>

        {/* File input kept outside <form> so native picker actions never interfere with form submission */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </div>
  );
};
