'use client';

import React, { useState, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useToast } from '@/context/ToastContext';
import { useLanguage } from '@/context/LanguageContext';
import { UploadCloud, FilePlus, ShieldCheck, RefreshCw, AlertCircle } from 'lucide-react';

export const DocumentUploadCard: React.FC<{ isLocked?: boolean }> = ({ isLocked = false }) => {
  const { candidate } = useAuth();
  const { uploadCoreDocument } = usePortalStore();
  const { showToast } = useToast();
  const { t } = useLanguage();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(
    'Vocational Agriculture Certificate (Landbrugsuddannelse / CTEVT)'
  );
  const [customTitle, setCustomTitle] = useState('');

  if (!candidate) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || isLocked) return;
    setUploadError('');

    const validExtensions = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'heic', 'heif'];
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB
    const fileList = Array.from(files);

    setIsUploading(true);
    try {
      for (const file of fileList) {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        if (!validExtensions.includes(ext)) {
          throw new Error(`Unsupported file format ("${file.name}"). Upload PDF, JPG, PNG, WEBP, or HEIC/HEIF.`);
        }
        if (file.size > maxSizeBytes) {
          throw new Error(`File "${file.name}" exceeds the 10 MB limit.`);
        }

        const docTitle = customTitle.trim() || `${selectedCategory} — ${file.name}`;
        await uploadCoreDocument(
          candidate.id,
          docTitle,
          `Supporting: ${selectedCategory} (${Date.now()})`,
          file
        );
        showToast(`Uploaded to encrypted vault: ${docTitle}`, 'success');
      }
      setCustomTitle('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload supporting document.';
      setUploadError(msg);
      showToast(msg, 'error');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
        <div className="flex items-center gap-2">
          <UploadCloud className="w-5 h-5 text-brand-primary dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {t('uploadTitle')}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          <ShieldCheck className="w-3 h-3" />
          <span>ENCRYPTED EMBASSY UPLOAD</span>
        </span>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
        {t('uploadDesc')}
      </p>

      {uploadError && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          if (isLocked || isUploading) return;
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (!isLocked && !isUploading) void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => {
          if (!isLocked && !isUploading) fileInputRef.current?.click();
        }}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
          isLocked || isUploading
            ? 'opacity-60 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/40'
            : isDragOver
            ? 'cursor-pointer border-brand-primary bg-emerald-50/50 dark:bg-emerald-950/20 scale-[1.01]'
            : 'cursor-pointer border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 hover:border-brand-primary hover:bg-emerald-50/20'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple
          disabled={isLocked || isUploading}
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-brand-primary dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
          {isUploading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <FilePlus className="w-6 h-6" />}
        </div>
        <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
          {isLocked
            ? 'Verified & Locked — Supporting KYC uploads disabled'
            : isUploading
            ? 'Uploading supporting document to Supabase Storage...'
            : t('dropzonePrimary')}
        </div>
        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
          {t('dropzoneSecondary')}
        </div>
      </div>

      {/* Upload Controls Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">
            {t('categoryLabel')}
          </label>
          <select
            value={selectedCategory}
            disabled={isLocked || isUploading}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-brand-primary focus:outline-none disabled:opacity-60"
          >
            <option value="Vocational Agriculture Certificate (Landbrugsuddannelse / CTEVT)">
              Vocational Agriculture Certificate (Landbrugsuddannelse / CTEVT)
            </option>
            <option value="Heavy Machinery & Tractor Operating License">
              Heavy Machinery &amp; Tractor Operating License
            </option>
            <option value="Prior Dairy & Livestock Experience Certificate">
              Prior Dairy &amp; Livestock Experience Certificate
            </option>
            <option value="Bank Solvency & Financial Guarantee">
              Bank Solvency &amp; Financial Guarantee
            </option>
            <option value="English / Danish Language Proficiency Certificate">
              English / Danish Language Proficiency Certificate
            </option>
            <option value="Medical & Physical Fitness Certificate">
              Medical &amp; Physical Fitness Certificate
            </option>
            <option value="Other Official Supporting Document">
              Other Official Supporting Document
            </option>
          </select>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">
            {t('customTitleLabel')}
          </label>
          <input
            type="text"
            value={customTitle}
            disabled={isLocked || isUploading}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="e.g., CTEVT Dairy Management Diploma"
            className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-brand-primary focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={isLocked || isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-4 bg-brand-primary hover:bg-brand-secondary text-white text-xs font-bold rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            <span>{isUploading ? 'Uploading...' : t('attachBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
