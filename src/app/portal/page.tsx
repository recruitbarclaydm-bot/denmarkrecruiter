'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { Header } from '@/components/shared/Header';
import { CountrySearchSelect } from '@/components/shared/CountrySearchSelect';
import { Stepper } from '@/components/portal/Stepper';
import { DocumentUploadCard } from '@/components/portal/DocumentUploadCard';
import { ChecklistCard } from '@/components/portal/ChecklistCard';
import { CandidateProcessPanel } from '@/components/portal/CandidateProcessPanel';
import { SignatureModal } from '@/components/portal/SignatureModal';
import { DocumentSigningModal } from '@/components/portal/DocumentSigningModal';
import { WelcomeKycModal, WelcomeKycModalMode } from '@/components/portal/WelcomeKycModal';
import { DispatchedDocAlertModal } from '@/components/portal/DispatchedDocAlertModal';
import { VerifiedKycDossierView } from '@/components/portal/VerifiedKycDossierView';
import { OnboardingSignSubmitCard } from '@/components/portal/OnboardingSignSubmitCard';
import { CvApplicationModal } from '@/components/portal/CvApplicationModal';
import { DocPreviewModal } from '@/components/shared/DocPreviewModal';
import { PrivateDossierSummary } from '@/components/shared/PrivateDossierSummary';
import { generateAndDownloadVfsIcs } from '@/lib/icsGenerator';
import { generateDocumentPdf } from '@/lib/pdfGenerator';
import { resolveStorageUrlOrThrow, supabase } from '@/lib/supabase';
import { prepareUploadFile } from '@/utils/imageCompression';
import { COUNTRY_DIAL_CODES } from '@/data/countryDialCodes';
import {
  validateEmailWithTypoCheck,
  normalizeAndValidatePhone,
  splitPhoneToE164Parts,
  validatePassportNumber,
  validatePassportExpiry,
  formatProcessingFeeBadge,
} from '@/utils/globalValidation';
import { CandidateRecord, DocumentRecord, NepalKycDetails } from '@/types';
import {
  Home,
  Copy,
  Eye,
  EyeOff,
  Building2,
  FileCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Download,
  PenTool,
  Upload,
  AlertTriangle,
  ShieldCheck,
  MessageSquare,
  Camera,
  Sparkles,
  Send,
  Calendar,
  MapPin,
  HelpCircle,
  FolderOpen,
  Mail,
  Phone,
  Trash2,
  Check,
  ExternalLink,
  DollarSign,
  Receipt,
  Inbox,
  RefreshCw,
  X,
  Video,
} from 'lucide-react';

const formatToDateInput = (val?: string): string => {
  if (!val) return '';
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
};

const extractPhoneParts = (fullPhone?: string): { dialCode: string; number: string } =>
  splitPhoneToE164Parts(fullPhone);

interface KycFormValues extends NepalKycDetails {
  full_name: string;
  email: string;
  dob: string;
  nationality: string;
  dial_code: string;
  phone_number: string;
  phone: string;
  address: string;
  passport_number: string;
  passport_expiry: string;
  signature_data_url: string;
}

const emptyExtendedKyc: NepalKycDetails = {
  father_name: '',
  mother_name: '',
  marital_status: '',
  gender: '',
  citizenship_number: '',
  national_id_nin: '',
  passport_issue_date: '',
  passport_issue_place: '',
  emergency_contact_name: '',
  emergency_contact_relation: '',
  emergency_contact_phone: '',
  education_level: '',
  work_experience_years: '',
  work_skills_summary: '',
  previous_schengen_visa: '',
};

const getFormValues = (candidate: CandidateRecord): KycFormValues => {
  const phoneParts = extractPhoneParts(candidate.phone);
  return {
    full_name: candidate.name || '',
    email: candidate.email || '',
    dob: formatToDateInput(candidate.dob),
    nationality: candidate.nationality || '',
    dial_code: phoneParts.dialCode,
    phone_number: phoneParts.number,
    phone: candidate.phone || '',
    address: candidate.permanentAddress || '',
    passport_number: candidate.passportNumber || '',
    passport_expiry: formatToDateInput(candidate.passportExpiry),
    signature_data_url: candidate.signatureDataUrl || '',
    ...emptyExtendedKyc,
    ...candidate.extendedKyc,
    passport_issue_date: formatToDateInput(candidate.extendedKyc?.passport_issue_date),
    work_skills_summary: candidate.extendedKyc?.work_skills_summary || candidate.workExperienceSummary || '',
  };
};

const coreDocumentSlots = [
  {
    id: 'passport',
    name: 'Passport Bio-Data Scan (Front & Back)',
    category: 'Core Passport',
    aliases: ['passport'],
    required: true,
  },
  {
    id: 'citizenship',
    name: 'National ID / Citizenship Certificate',
    category: 'Core Citizenship',
    aliases: ['citizenship', 'national id'],
    required: true,
  },
  {
    id: 'europass',
    name: 'Official Europass CV / Resume',
    category: 'Core Europass CV',
    aliases: ['europass', 'resume', 'cv'],
    required: true,
  },
  {
    id: 'qualification',
    name: 'Academic & Work Experience / Training Certificate',
    category: 'Core Qualification',
    aliases: ['academic', 'work experience', 'training', 'agricultural working certificate'],
    required: true,
  },
  {
    id: 'police',
    name: 'Police Clearance Certificate (PCC)',
    category: 'Core Police Clearance',
    aliases: ['police', 'clearance certificate', 'pcc'],
    required: true,
  },
  {
    id: 'medical',
    name: 'Medical Fitness Certificate',
    category: 'Medical Fitness',
    aliases: ['medical', 'fitness certificate'],
    required: false,
  },
];

const matchesSlot = (document: DocumentRecord, slot: (typeof coreDocumentSlots)[number]) => {
  const searchable = `${document.title} ${document.category || ''} ${document.key}`.toLowerCase();
  return slot.aliases.some((alias) => searchable.includes(alias));
};

export default function CandidatePortalPage() {
  const router = useRouter();
  const { user, isAuthInitialized, refreshAuthUser } = useAuth();
  const {
    candidates,
    uploadCandidateAvatar,
    uploadCoreDocument,
    updateCandidateKyc,
    sendDirectMessage,
    markMessagesAsRead,
    submitDispatchedDocResponse,
  } = usePortalStore();
  const { t } = useLanguage();
  const { showToast } = useToast();

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<'overview' | 'actions' | 'kyc' | 'documents' | 'appointments' | 'support'>('overview');

  // Dispatched Action Requests state (tracked per official document slot index)
  const [signedFilesMap, setSignedFilesMap] = useState<Record<string, Record<number, File>>>({});
  const [convertingSignedSlotKey, setConvertingSignedSlotKey] = useState<string | null>(null);
  const [receiptFilesMap, setReceiptFilesMap] = useState<Record<string, File | null>>({});
  const [txRefMap, setTxRefMap] = useState<Record<string, string>>({});
  const [actionErrorsMap, setActionErrorsMap] = useState<Record<string, string>>({});
  const [submittingActionDocId, setSubmittingActionDocId] = useState<string | null>(null);

  // UI state
  const [maskPassport, setMaskPassport] = useState(true);
  const [activeDocForPreview, setActiveDocForPreview] = useState<DocumentRecord | null>(null);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [docForSigning, setDocForSigning] = useState<DocumentRecord | null>(null);
  const [isCvModalOpen, setIsCvModalOpen] = useState(false);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const [welcomeModalMode, setWelcomeModalMode] = useState<WelcomeKycModalMode>('required');
  const [welcomeKycNote, setWelcomeKycNote] = useState<string | undefined>(undefined);
  // In-memory only dismissal key for persistent dispatched document popup (reappears on every portal visit/refresh until submitted)
  const [dismissedDispatchedIdsKey, setDismissedDispatchedIdsKey] = useState<string | null>(null);
  const actionsSectionRef = useRef<HTMLDivElement | null>(null);

  // Avatar upload
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);

  // Slot upload ref
  const [targetSlotId, setTargetSlotId] = useState<string | null>(null);
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const slotFileInputRef = useRef<HTMLInputElement | null>(null);

  // KYC Form state & tab-switch draft persistence
  const [kycForm, setKycForm] = useState<KycFormValues | null>(null);
  const [isSavingBasicDetails, setIsSavingBasicDetails] = useState(false);
  const [isSavingKyc, setIsSavingKyc] = useState(false);
  const [kycFormError, setKycFormError] = useState('');
  const [kycFieldErrors, setKycFieldErrors] = useState<Record<string, string>>({});
  const [slotUploadError, setSlotUploadError] = useState('');
  const hydratedKycCandidateIdRef = useRef<string | null>(null);
  const isKycDraftDirtyRef = useRef(false);
  const lastServerFormJsonRef = useRef<string>('');

  // Signature Pad state
  const [signatureMode, setSignatureMode] = useState<'draw' | 'upload'>('draw');
  const [isDrawing, setIsDrawing] = useState(false);
  const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const signatureUploadRef = useRef<HTMLInputElement | null>(null);

  // Messaging state
  const [messageInput, setMessageInput] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Resolve current candidate dynamically from store
  const candidate = user?.candidateId
    ? candidates.find((c) => c.id === user.candidateId)
    : user
    ? candidates.find((c) => c.email.toLowerCase() === user.email.toLowerCase())
    : null;

  // Initialize KYC form & activeTab cleanly per candidate, restoring any sessionStorage draft
  useEffect(() => {
    if (!candidate) return;
    const draftKey = `dmrec_portal_kyc_draft_${candidate.id}`;
    const tabKey = `dmrec_portal_active_tab_${candidate.id}`;
    const serverValues = getFormValues(candidate);
    const serverJson = JSON.stringify(serverValues);

    if (hydratedKycCandidateIdRef.current !== candidate.id) {
      hydratedKycCandidateIdRef.current = candidate.id;
      lastServerFormJsonRef.current = serverJson;

      if (typeof window !== 'undefined') {
        const savedTab = sessionStorage.getItem(tabKey);
        if (
          savedTab === 'overview' ||
          savedTab === 'actions' ||
          savedTab === 'kyc' ||
          savedTab === 'documents' ||
          savedTab === 'appointments' ||
          savedTab === 'support'
        ) {
          setActiveTab(savedTab);
        }

        try {
          const rawDraft = sessionStorage.getItem(draftKey);
          if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft) as Partial<KycFormValues>;
            isKycDraftDirtyRef.current = true;
            setKycForm({ ...serverValues, ...parsedDraft });
            return;
          }
        } catch {
          // Ignore malformed draft
        }
      }

      isKycDraftDirtyRef.current = false;
      setKycForm(serverValues);
      return;
    }

    // Background refetch: never overwrite unsaved user edits
    if (!isKycDraftDirtyRef.current && serverJson !== lastServerFormJsonRef.current) {
      lastServerFormJsonRef.current = serverJson;
      setKycForm(serverValues);
    }
  }, [candidate]);

  // Persist activeTab to sessionStorage
  useEffect(() => {
    if (!candidate?.id || typeof window === 'undefined') return;
    if (hydratedKycCandidateIdRef.current !== candidate.id) return;
    try {
      sessionStorage.setItem(`dmrec_portal_active_tab_${candidate.id}`, activeTab);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab, candidate?.id]);

  // Auto-save KYC form draft to sessionStorage whenever edited
  useEffect(() => {
    if (!candidate?.id || !kycForm || typeof window === 'undefined') return;
    if (hydratedKycCandidateIdRef.current !== candidate.id) return;
    const draftKey = `dmrec_portal_kyc_draft_${candidate.id}`;
    const currentJson = JSON.stringify(kycForm);
    if (currentJson === lastServerFormJsonRef.current) {
      isKycDraftDirtyRef.current = false;
      sessionStorage.removeItem(draftKey);
      return;
    }
    isKycDraftDirtyRef.current = true;
    try {
      sessionStorage.setItem(draftKey, currentJson);
    } catch {
      // Ignore quota errors (e.g. very large signature data URL)
    }
  }, [kycForm, candidate?.id]);

  // Mark messages as read when viewing support tab
  useEffect(() => {
    if (candidate && activeTab === 'support') {
      markMessagesAsRead(candidate.id, 'candidate');
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, candidate?.id, markMessagesAsRead]);

  // Authentication & Hold/Suspension Guards
  useEffect(() => {
    if (!isAuthInitialized) return;
    if (!user) {
      router.push('/');
      return;
    }
    if (user.role === 'admin') {
      router.push('/admin');
      return;
    }
    if (candidate && ['rejected', 'suspended', 'hold'].includes(candidate.accountStatus)) {
      router.push('/pending-approval');
    }
  }, [user, isAuthInitialized, candidate, router]);

  // Trigger Once-Per-Session Welcome & KYC Verification Modal
  useEffect(() => {
    if (!isAuthInitialized || !user || user.role !== 'candidate' || !candidate) return;
    if (['rejected', 'suspended', 'hold'].includes(candidate.accountStatus)) return;
    if (typeof window === 'undefined') return;

    const seenKey = `dmrec_kyc_popup_seen_${user.id}`;
    if (sessionStorage.getItem(seenKey)) return;

    let cancelled = false;
    const checkAndTriggerWelcomeModal = async () => {
      try {
        const { data: profileRow } = await supabase
          .from('candidates')
          .select('kyc_status, kyc_note, passport_number, avatar_url')
          .eq('id', user.id)
          .maybeSingle();

        if (cancelled) return;

        const rawStatus = String(profileRow?.kyc_status || candidate.kycStatus || 'pending').toLowerCase();

        // Case C: Already approved/verified -> do not show popup
        if (rawStatus === 'verified' || rawStatus === 'approved') {
          sessionStorage.setItem(seenKey, 'true');
          sessionStorage.removeItem('dmrec_welcome_mode');
          return;
        }

        const welcomeMode = sessionStorage.getItem('dmrec_welcome_mode');
        const hasSubmittedProfile = Boolean(
          profileRow?.passport_number?.trim() ||
            profileRow?.avatar_url ||
            candidate.passportNumber?.trim() ||
            candidate.avatarStoragePath
        );

        let parsedRejectionNote = candidate.kycNote || '';
        if (typeof profileRow?.kyc_note === 'string' && profileRow.kyc_note) {
          try {
            const parsed = JSON.parse(profileRow.kyc_note);
            if (typeof parsed?.rejectionNote === 'string') {
              parsedRejectionNote = parsed.rejectionNote;
            }
          } catch {
            parsedRejectionNote = profileRow.kyc_note;
          }
        }

        let nextMode: WelcomeKycModalMode;
        if (welcomeMode === 'register') {
          nextMode = 'register';
        } else if (rawStatus === 'rejected') {
          nextMode = 'rejected';
        } else if (rawStatus === 'submitted' || (rawStatus === 'pending' && hasSubmittedProfile)) {
          nextMode = 'under_review';
        } else {
          nextMode = 'required';
        }

        sessionStorage.setItem(seenKey, 'true');
        sessionStorage.removeItem('dmrec_welcome_mode');
        setWelcomeKycNote(parsedRejectionNote || undefined);
        setWelcomeModalMode(nextMode);
        setWelcomeModalOpen(true);
      } catch {
        // Non-blocking fallback using store state if direct query fails
        if (cancelled) return;
        const rawStatus = String(candidate.kycStatus || 'pending').toLowerCase();
        if (rawStatus === 'verified' || rawStatus === 'approved') {
          sessionStorage.setItem(seenKey, 'true');
          sessionStorage.removeItem('dmrec_welcome_mode');
          return;
        }
        const welcomeMode = sessionStorage.getItem('dmrec_welcome_mode');
        const nextMode: WelcomeKycModalMode =
          welcomeMode === 'register'
            ? 'register'
            : rawStatus === 'rejected'
            ? 'rejected'
            : rawStatus === 'submitted' || Boolean(candidate.passportNumber?.trim() || candidate.avatarStoragePath)
            ? 'under_review'
            : 'required';
        sessionStorage.setItem(seenKey, 'true');
        sessionStorage.removeItem('dmrec_welcome_mode');
        setWelcomeKycNote(candidate.kycNote || undefined);
        setWelcomeModalMode(nextMode);
        setWelcomeModalOpen(true);
      }
    };

    void checkAndTriggerWelcomeModal();
    return () => {
      cancelled = true;
    };
  }, [isAuthInitialized, user?.id, user?.role, candidate?.id]);

  if (!candidate || !kycForm) return null;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`Copied ${label} to clipboard!`, 'success');
  };

  const handleDownloadCalendar = () => {
    generateAndDownloadVfsIcs(
      candidate.vfsAppointment,
      candidate.name,
      candidate.passportNumber,
      candidate.siriCaseOrder.caseOrderId,
      candidate.employer.name
    );
    showToast('Downloaded VFS Appointment (.ics) calendar event', 'success');
  };

  const handleQuickDownloadDoc = async (doc: DocumentRecord) => {
    showToast(`Generating official PDF for ${doc.title}...`, 'info');
    await generateDocumentPdf(doc, candidate);
    showToast(`Downloaded: ${doc.title}.pdf`, 'success');
  };

  const rawKycStatus = String(candidate.kycStatus || 'pending').toLowerCase();
  const isKycVerified = rawKycStatus === 'verified' || rawKycStatus === 'approved';

  const previewDocument = async (document: DocumentRecord) => {
    if (document.storagePath) {
      const previewTab = window.open('about:blank', '_blank');
      try {
        const url = await resolveStorageUrlOrThrow(document.storagePath);
        if (previewTab) previewTab.location.href = url;
      } catch (err) {
        previewTab?.close();
        showToast(err instanceof Error ? err.message : 'Unable to open document preview.', 'error');
      }
    } else {
      setActiveDocForPreview(document);
    }
  };

  const downloadStorageDocument = async (document: DocumentRecord) => {
    if (!document.storagePath) {
      await handleQuickDownloadDoc(document);
      return;
    }
    try {
      const url = await resolveStorageUrlOrThrow(document.storagePath);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = document.filename || `${document.title.replace(/\s+/g, '_')}.pdf`;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download document.', 'error');
    }
  };

  // Avatar Photo Upload
  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isKycVerified) {
      showToast('Your KYC dossier is verified and locked by your coordinator.', 'error');
      e.target.value = '';
      return;
    }
    setKycFormError('');
    setIsUploadingAvatar(true);
    try {
      const comp = await prepareUploadFile(file, {
        maxWidth: 600,
        maxHeight: 800,
        quality: 0.85,
        maxSizeBytes: 10 * 1024 * 1024,
      });
      await uploadCandidateAvatar(candidate.id, comp.file);
      await refreshAuthUser();
      showToast(comp.wasCompressed ? `Biometric photo updated! (${comp.badgeText})` : 'Biometric photo updated successfully.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to upload photo.';
      setKycFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  // Signature Pad Handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = signatureCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    setKycForm((prev) => (prev ? { ...prev, signature_data_url: dataUrl } : null));
  };

  // Touch handlers for mobile/tablets
  const startTouchDrawing = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const touch = e.touches[0];
    const canvas = signatureCanvasRef.current;
    if (!canvas || !touch) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
    setIsDrawing(true);
  };

  const drawTouch = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!isDrawing) return;
    const touch = e.touches[0];
    const canvas = signatureCanvasRef.current;
    if (!canvas || !touch) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  const clearSignatureCanvas = () => {
    const canvas = signatureCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setKycForm((prev) => (prev ? { ...prev, signature_data_url: '' } : null));
  };

  const handleSignatureFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const comp = await prepareUploadFile(file, {
        maxWidth: 800,
        maxHeight: 400,
        quality: 0.9,
        maxSizeBytes: 10 * 1024 * 1024,
      });
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result as string;
        setKycForm((prev) => (prev ? { ...prev, signature_data_url: dataUrl } : null));
        showToast('Signature image uploaded and adopted.', 'success');
      };
      reader.readAsDataURL(comp.file);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to process signature image.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Document Vault Upload
  const triggerSlotUpload = (slotId: string) => {
    if (isKycVerified) {
      showToast('Your KYC dossier is verified and locked by your coordinator.', 'error');
      return;
    }
    setSlotUploadError('');
    setTargetSlotId(slotId);
    slotFileInputRef.current?.click();
  };

  const handleSlotFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slot = coreDocumentSlots.find((s) => s.id === targetSlotId);
    if (!file || !slot) return;

    setSlotUploadError('');
    setUploadingSlotId(slot.id);
    const existing = candidate.documents.find((d) => matchesSlot(d, slot));
    try {
      const comp = await prepareUploadFile(file, {
        maxWidth: 1800,
        maxHeight: 2400,
        quality: 0.82,
        maxSizeBytes: 10 * 1024 * 1024,
      });
      await uploadCoreDocument(candidate.id, slot.name, slot.category, comp.file, existing?.id);
      await refreshAuthUser();
      showToast(comp.wasCompressed ? `${slot.name} uploaded! (${comp.badgeText})` : `${slot.name} uploaded for caseworker review.`, 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to upload document.';
      setSlotUploadError(msg);
      setKycFormError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadingSlotId(null);
      setTargetSlotId(null);
      e.target.value = '';
    }
  };

  // Save Basic Details (Section 1 independent upsert so candidates can save profile immediately)
  const handleSaveBasicDetails = async () => {
    if (isKycVerified) {
      showToast('Your KYC dossier is verified and locked by your coordinator.', 'error');
      return;
    }
    setKycFormError('');
    const errs: Record<string, string> = {};
    if (!kycForm.full_name.trim()) errs.full_name = 'Full Legal Name is required.';

    const emailCheck = validateEmailWithTypoCheck(kycForm.email);
    if (!emailCheck.valid) {
      errs.email = emailCheck.error || 'Valid email address is required.';
    }

    if (!kycForm.dob.trim()) errs.dob = 'Date of Birth is required.';
    if (!kycForm.nationality.trim()) errs.nationality = 'Nationality is required.';

    const phoneCheck = normalizeAndValidatePhone(kycForm.dial_code, kycForm.phone_number);
    if (!phoneCheck.valid) {
      errs.phone_number = phoneCheck.error || 'Valid international phone number is required.';
    }

    if (!kycForm.address.trim()) errs.address = 'Permanent residential address is required.';

    if (Object.keys(errs).length > 0) {
      setKycFieldErrors(errs);
      const firstMsg = Object.values(errs)[0];
      setKycFormError(firstMsg);
      showToast(firstMsg, 'error');
      return;
    }

    setKycFieldErrors({});
    setIsSavingBasicDetails(true);
    try {
      await updateCandidateKyc(candidate.id, {
        name: kycForm.full_name.trim(),
        email: emailCheck.normalized,
        dob: kycForm.dob.trim(),
        nationality: kycForm.nationality.trim(),
        permanentAddress: kycForm.address.trim(),
        phone: phoneCheck.e164,
        kycStatus: candidate.passportNumber?.trim() || candidate.kycStatus === 'submitted' ? 'submitted' : 'pending',
        extendedKyc: {
          ...candidate.extendedKyc,
          marital_status: kycForm.marital_status,
          gender: kycForm.gender,
        },
      });
      await refreshAuthUser();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(`dmrec_portal_kyc_draft_${candidate.id}`);
      }
      isKycDraftDirtyRef.current = false;
      lastServerFormJsonRef.current = JSON.stringify(kycForm);
      showToast('Basic profile details saved cleanly!', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to save basic details.';
      setKycFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSavingBasicDetails(false);
    }
  };

  // Full KYC Save & Submit Handler
  const handleSaveKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isKycVerified) {
      showToast('Your KYC dossier is verified and locked by your coordinator.', 'error');
      return;
    }

    setKycFormError('');
    const errs: Record<string, string> = {};
    if (!kycForm.full_name.trim()) errs.full_name = 'Full Legal Name is required.';

    const emailCheck = validateEmailWithTypoCheck(kycForm.email);
    if (!emailCheck.valid) {
      errs.email = emailCheck.error || 'Valid Email ID is required.';
    }

    if (!kycForm.dob.trim()) errs.dob = 'Date of Birth is required.';
    if (!kycForm.nationality.trim()) errs.nationality = 'Nationality is required.';
    if (!kycForm.gender.trim()) errs.gender = 'Please select your gender.';
    if (!kycForm.marital_status.trim()) errs.marital_status = 'Please select your marital status.';

    const phoneCheck = normalizeAndValidatePhone(kycForm.dial_code, kycForm.phone_number);
    if (!phoneCheck.valid) {
      errs.phone_number = phoneCheck.error || 'Valid international mobile number is required.';
    }

    if (!kycForm.address.trim()) errs.address = 'Permanent residential address is required.';

    const passportCheck = validatePassportNumber(kycForm.passport_number);
    if (!passportCheck.valid) {
      errs.passport_number = passportCheck.error || 'Valid passport number is required.';
    }

    const expiryCheck = validatePassportExpiry(kycForm.passport_expiry);
    if (!expiryCheck.valid) {
      errs.passport_expiry = expiryCheck.error || 'Passport must remain valid for at least 6 months.';
    }

    if (!kycForm.citizenship_number.trim()) errs.citizenship_number = 'National ID / Citizenship Number is required.';
    if (!kycForm.father_name.trim()) errs.father_name = "Father's Full Name is required.";
    if (!kycForm.mother_name.trim()) errs.mother_name = "Mother's Full Name is required.";
    if (!kycForm.emergency_contact_name.trim()) errs.emergency_contact_name = 'Emergency Contact Name is required.';
    if (!kycForm.emergency_contact_relation.trim()) errs.emergency_contact_relation = 'Relationship is required.';
    if (!kycForm.emergency_contact_phone.trim()) errs.emergency_contact_phone = 'Emergency Contact Phone is required.';
    if (!kycForm.education_level.trim()) errs.education_level = 'Please select education level.';
    if (kycForm.work_experience_years === '') errs.work_experience_years = 'Years of experience is required.';
    if (!kycForm.previous_schengen_visa.trim()) errs.previous_schengen_visa = 'Please select Schengen travel history.';
    if (!kycForm.work_skills_summary.trim()) errs.work_skills_summary = 'Work experience & skills summary is required.';

    if (Object.keys(errs).length > 0) {
      setKycFieldErrors(errs);
      const firstMsg = Object.values(errs)[0];
      setKycFormError(`Please complete all required fields: ${firstMsg}`);
      showToast(firstMsg, 'error');
      return;
    }

    setKycFieldErrors({});
    setIsSavingKyc(true);
    const signatureUrl = kycForm.signature_data_url || candidate.signatureDataUrl || '';

    try {
      await updateCandidateKyc(candidate.id, {
        name: kycForm.full_name.trim(),
        email: emailCheck.normalized,
        dob: kycForm.dob.trim(),
        nationality: kycForm.nationality.trim(),
        permanentAddress: kycForm.address.trim(),
        phone: phoneCheck.e164,
        passportNumber: passportCheck.normalized,
        passportExpiry: kycForm.passport_expiry,
        kycStatus: 'submitted',
        signatureDataUrl: signatureUrl,
        signatureTimestamp: signatureUrl ? new Date().toISOString() : candidate.signatureTimestamp,
        extendedKyc: {
          father_name: kycForm.father_name.trim(),
          mother_name: kycForm.mother_name.trim(),
          marital_status: kycForm.marital_status,
          gender: kycForm.gender,
          citizenship_number: kycForm.citizenship_number.trim(),
          national_id_nin: kycForm.national_id_nin.trim(),
          passport_issue_date: kycForm.passport_issue_date,
          passport_issue_place: kycForm.passport_issue_place.trim(),
          emergency_contact_name: kycForm.emergency_contact_name.trim(),
          emergency_contact_relation: kycForm.emergency_contact_relation.trim(),
          emergency_contact_phone: kycForm.emergency_contact_phone.trim(),
          education_level: kycForm.education_level,
          work_experience_years: kycForm.work_experience_years,
          work_skills_summary: kycForm.work_skills_summary.trim(),
          previous_schengen_visa: kycForm.previous_schengen_visa,
        },
        workExperienceSummary: kycForm.work_skills_summary.trim(),
      });
      await refreshAuthUser();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(`dmrec_portal_kyc_draft_${candidate.id}`);
      }
      isKycDraftDirtyRef.current = false;
      lastServerFormJsonRef.current = JSON.stringify(kycForm);
      showToast('Submitted — Under Coordinator Review.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to update KYC details.';
      setKycFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSavingKyc(false);
    }
  };

  // Send Direct Message to Coordinator
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;
    setIsSendingMessage(true);
    try {
      await sendDirectMessage(candidate.id, messageInput.trim(), 'candidate', candidate.name);
      setMessageInput('');
      showToast('Message sent to caseworker desk.', 'success');
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to send message.', 'error');
    } finally {
      setIsSendingMessage(false);
    }
  };

  // Documents requiring candidate legacy signature
  const docsRequiringSignature = candidate.documents.filter(
    (d) => d.requiresSignature && d.status !== 'verified' && d.category !== 'admin_dispatched'
  );

  // Admin-dispatched workflow items (Action Requests & Receipts)
  const dispatchedWorkflowDocs = candidate.documents.filter(
    (d) => d.category === 'admin_dispatched' || d.isDispatchedByAdmin
  );
  const actionRequiredWorkflowDocs = dispatchedWorkflowDocs.filter((d) => {
    const wf =
      d.workflowStatus ||
      (d.status === 'verified'
        ? 'approved'
        : d.status === 'signed_pending_review'
        ? 'signed'
        : d.status === 'rejected'
        ? 'rejected'
        : 'dispatched');
    return wf === 'dispatched' || wf === 'rejected';
  });

  const handleOpenSignedStorage = async (path?: string) => {
    if (!path) return;
    const opened = window.open('about:blank', '_blank');
    try {
      const url = await resolveStorageUrlOrThrow(path);
      if (opened) opened.location.href = url;
    } catch (err) {
      opened?.close();
      showToast(err instanceof Error ? err.message : 'Unable to open storage file.', 'error');
    }
  };

  const handleSignedSlotFileChange = async (docId: string, slotIndex: number, rawFile: File | null) => {
    if (!rawFile) return;
    const maxBytes = 10 * 1024 * 1024;
    const validExt = /\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(rawFile.name);
    const validMime = /^(application\/pdf|image\/(jpeg|jpg|png|webp|heic|heif))$/i.test(rawFile.type);
    if (!validExt && !validMime) {
      setActionErrorsMap((prev) => ({
        ...prev,
        [docId]: `Unsupported file format (${rawFile.name}). Please upload PDF, JPG, PNG, WebP, or HEIC/HEIF.`,
      }));
      return;
    }
    if (rawFile.size > maxBytes) {
      setActionErrorsMap((prev) => ({
        ...prev,
        [docId]: `File "${rawFile.name}" exceeds the 10 MB limit (${(rawFile.size / (1024 * 1024)).toFixed(1)} MB).`,
      }));
      return;
    }

    const slotKey = `${docId}:${slotIndex}`;
    setConvertingSignedSlotKey(slotKey);
    setActionErrorsMap((prev) => ({ ...prev, [docId]: '' }));
    try {
      const { file: prepared } = await prepareUploadFile(rawFile, {
        maxWidth: 1800,
        maxHeight: 2400,
        quality: 0.85,
        maxSizeBytes: maxBytes,
      });
      setSignedFilesMap((prev) => ({
        ...prev,
        [docId]: {
          ...(prev[docId] || {}),
          [slotIndex]: prepared,
        },
      }));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to process selected file.';
      setActionErrorsMap((prev) => ({ ...prev, [docId]: msg }));
    } finally {
      setConvertingSignedSlotKey((curr) => (curr === slotKey ? null : curr));
    }
  };

  const handleSubmitDispatchedAction = async (doc: DocumentRecord) => {
    const officialAttachments =
      doc.officialFiles && doc.officialFiles.length > 0
        ? doc.officialFiles
        : doc.storagePath
        ? [{ name: doc.filename, storagePath: doc.storagePath }]
        : [];
    const requiredSlotCount = Math.max(1, officialAttachments.length);
    const slotFilesObj = signedFilesMap[doc.id] || {};
    const orderedSignedFiles = Array.from({ length: requiredSlotCount }, (_, idx) => slotFilesObj[idx]).filter(
      (f): f is File => Boolean(f)
    );
    const receiptFile = receiptFilesMap[doc.id];
    const requiresPayment = Boolean(doc.paymentAmount);

    setActionErrorsMap((prev) => ({ ...prev, [doc.id]: '' }));

    if (orderedSignedFiles.length < requiredSlotCount) {
      const msg =
        requiredSlotCount > 1
          ? `Please upload signed copies for all ${requiredSlotCount} official documents before submitting.`
          : 'Please upload your signed document (Step 2) before submitting.';
      setActionErrorsMap((prev) => ({ ...prev, [doc.id]: msg }));
      showToast(msg, 'error');
      return;
    }
    if (requiresPayment && !receiptFile && !doc.receiptStoragePath) {
      const msg = `Please upload your payment receipt for ${formatProcessingFeeBadge(doc.paymentAmount, doc.workflowMeta?.numericAmount, doc.workflowMeta?.currency)} (Step 3).`;
      setActionErrorsMap((prev) => ({ ...prev, [doc.id]: msg }));
      showToast(msg, 'error');
      return;
    }

    setSubmittingActionDocId(doc.id);
    try {
      await submitDispatchedDocResponse(
        candidate.id,
        doc.id,
        orderedSignedFiles,
        receiptFile || null,
        txRefMap[doc.id] || ''
      );
      setSignedFilesMap((prev) => ({ ...prev, [doc.id]: {} }));
      setReceiptFilesMap((prev) => ({ ...prev, [doc.id]: null }));
      setActionErrorsMap((prev) => ({ ...prev, [doc.id]: '' }));
      showToast(`Submitted "${doc.title}" — Under Coordinator Review.`, 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to submit response.';
      setActionErrorsMap((prev) => ({ ...prev, [doc.id]: msg }));
      showToast(msg, 'error');
    } finally {
      setSubmittingActionDocId(null);
    }
  };

  // Unread coordinator messages count
  const unreadMessagesCount =
    candidate.processMeta?.messages?.filter((m) => m.sender === 'coordinator' && !m.read).length || 0;

  // Document Vault & Priority KYC Completion Statistics
  const uploadedCoreDocsCount = coreDocumentSlots.filter((slot) =>
    candidate.documents.some((d) => matchesSlot(d, slot) && Boolean(d.storagePath))
  ).length;
  const requiredCoreSlots = coreDocumentSlots.filter((slot) => slot.required);
  const uploadedRequiredDocsCount = requiredCoreSlots.filter((slot) =>
    candidate.documents.some((d) => matchesSlot(d, slot) && Boolean(d.storagePath))
  ).length;

  const rejectedDocsCount = candidate.documents.filter((d) => d.status === 'rejected').length;

  const isBasicDetailsComplete = Boolean(
    candidate.name?.trim() &&
      candidate.email?.trim() &&
      candidate.phone?.trim() &&
      candidate.dob?.trim() &&
      candidate.nationality?.trim() &&
      candidate.permanentAddress?.trim()
  );

  const hasPassportAndDocs = Boolean(
    candidate.passportNumber?.trim() &&
      candidate.passportExpiry?.trim() &&
      uploadedRequiredDocsCount >= 1
  );

  const hasKycProfileData = Boolean(
    candidate.passportNumber?.trim() ||
      candidate.extendedKyc?.citizenship_number?.trim() ||
      rawKycStatus === 'submitted'
  );

  const isKycSubmittedOrVerified =
    isKycVerified ||
    (rawKycStatus === 'submitted' && isBasicDetailsComplete && Boolean(candidate.passportNumber?.trim()));

  const isSecondarySchemeGated = !isKycSubmittedOrVerified;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col transition-colors">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* COMPACT CANDIDATE COMMAND HEADER */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            {/* Candidate Identity Strip */}
            <div className="flex items-center gap-4">
              <div className="relative group shrink-0">
                <div className="w-14 h-14 rounded-full overflow-hidden bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold text-xl flex items-center justify-center border-2 border-emerald-500/40 shadow-sm">
                  {candidate.avatarUrl ? (
                    <img src={candidate.avatarUrl} alt={`${candidate.name} profile`} className="h-full w-full object-cover" />
                  ) : (
                    candidate.name.split(' ').map((n) => n[0]).join('')
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  disabled={isUploadingAvatar || isKycVerified}
                  title={isKycVerified ? 'Verified & Locked' : 'Upload / Change Biometric Profile Photo'}
                  className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-md transition-transform hover:scale-110 disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                    {candidate.name}
                  </h1>
                  {isKycVerified ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 flex items-center gap-1 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>SIRI VERIFIED APPLICANT</span>
                    </span>
                  ) : rawKycStatus === 'rejected' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 flex items-center gap-1 border border-red-200 dark:border-red-800">
                      <AlertCircle className="w-3 h-3" />
                      <span>KYC Correction Required</span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 flex items-center gap-1 border border-amber-200 dark:border-amber-800">
                      <Clock className="w-3 h-3" />
                      <span>
                        {hasKycProfileData
                          ? 'KYC Submitted — Pending Coordinator Verification'
                          : 'KYC Incomplete — Action Required'}
                      </span>
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    Stage {candidate.currentStage}: {candidate.currentStage === 4 ? 'Facial Verification' : candidate.currentStage === 5 ? 'VFS Biometrics' : 'Visa Processing'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{candidate.jobTitle}</span>
                  <span>&middot;</span>
                  <span>{candidate.employer.name}</span>
                  <span className="text-[11px] text-slate-400 font-mono">(Sponsor #{candidate.employer.sponsorCode.replace(/^#+/, '')})</span>
                </div>
              </div>
            </div>

            {/* Quick Identifier Chips & Chat Trigger */}
            <div className="flex items-center gap-2.5 flex-wrap w-full lg:w-auto justify-start lg:justify-end">
              {/* Passport Box */}
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400">Passport:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {candidate.passportNumber
                    ? maskPassport
                      ? `••••${candidate.passportNumber.slice(-4)}`
                      : candidate.passportNumber
                    : 'Pending KYC'}
                </span>
                {candidate.passportNumber && (
                  <>
                    <button
                      onClick={() => setMaskPassport(!maskPassport)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                      title={maskPassport ? 'Reveal passport' : 'Mask passport'}
                    >
                      {maskPassport ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => copyToClipboard(candidate.passportNumber, 'Passport Number')}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                      title="Copy passport"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* Case Order ID Box */}
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400">Case ID:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {candidate.siriCaseOrder.caseOrderId}
                </span>
                <button
                  onClick={() => copyToClipboard(candidate.siriCaseOrder.caseOrderId, 'Case Order ID')}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                  title="Copy case order ID"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Coordinator Support Switch Button */}
              <button
                type="button"
                onClick={() => setActiveTab('support')}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border transition-all ${
                  activeTab === 'support'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Caseworker Desk</span>
                {unreadMessagesCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-red-600 text-white animate-pulse">
                    {unreadMessagesCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* PRIORITY ONBOARDING & KYC PROGRESS CARD (#1 PRIORITY FLOW) */}
        <section
          aria-label="Priority Onboarding and KYC Progress"
          className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#0f172a] text-slate-100 shadow-lg"
          style={{ backdropFilter: 'blur(10px)' }}
        >
          <div className="h-1 w-full bg-gradient-to-r from-[#10b981] via-emerald-400 to-teal-500" />
          <div className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider text-[#10b981]">
                  <Sparkles className="w-3 h-3" />
                  <span>Priority #1 Onboarding Flow</span>
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {isKycVerified
                    ? 'Basic Details & KYC Verification Complete'
                    : rawKycStatus === 'rejected'
                    ? 'Action Needed: Update Your Basic Details & KYC Dossier'
                    : !isBasicDetailsComplete
                    ? 'Step 1 Priority: Complete Your Basic Details & KYC Profile'
                    : !hasPassportAndDocs
                    ? 'Step 2 Priority: Complete Passport Info & Upload KYC Documents'
                    : 'KYC Dossier Under Caseworker Review'}
                </h2>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  {isKycVerified
                    ? 'Your identity details, passport, and KYC documents have been verified by the SIRI coordinator desk.'
                    : rawKycStatus === 'rejected'
                    ? candidate.kycNote || 'Your coordinator requested corrections. Review your dossier and save updated details below.'
                    : 'Complete your Basic Details and KYC verification first to unlock Danish seasonal scheme processing, employer alignment, and VFS scheduling.'}
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('kyc')}
                  className="px-4 py-2.5 rounded-xl bg-[#10b981] hover:bg-emerald-500 text-slate-950 font-bold text-xs shadow-md shadow-emerald-950/50 transition-all flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isKycVerified
                      ? 'View Verified KYC Dossier →'
                      : !isBasicDetailsComplete || !candidate.passportNumber?.trim()
                      ? 'Complete Basic Details & KYC →'
                      : 'Edit Profile & View KYC →'}
                  </span>
                </button>
                {!isKycVerified && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('documents')}
                    className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs transition-colors flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#10b981]" />
                    <span>Upload Docs ({uploadedRequiredDocsCount}/{requiredCoreSlots.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsCvModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4" />
                  <span>
                    {candidate.processMeta?.cvApplicationStatus === 'submitted'
                      ? 'Edit Europass CV & Cover Letter Details'
                      : 'Apply for Europass CV & Cover Letter'}
                  </span>
                </button>
              </div>
            </div>

            {candidate.processMeta?.cvApplicationStatus === 'submitted' && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center justify-between gap-3 flex-wrap">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>CV &amp; Cover Letter Details Submitted &mdash; Ready for Admin Dispatch</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsCvModalOpen(true)}
                  className="text-[11px] font-semibold underline hover:text-white"
                >
                  Review / Edit Details
                </button>
              </div>
            )}

            {/* 3-Step Visual Progress Track */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                {
                  step: '1. Basic Details',
                  done: isBasicDetailsComplete,
                  statusText: isBasicDetailsComplete ? 'Saved & Complete' : 'Action Required',
                  onClick: () => setActiveTab('kyc'),
                },
                {
                  step: '2. Passport & KYC Documents',
                  done: hasPassportAndDocs,
                  statusText: hasPassportAndDocs
                    ? `${uploadedRequiredDocsCount}/${requiredCoreSlots.length} Required Docs`
                    : `${uploadedRequiredDocsCount}/${requiredCoreSlots.length} Docs Uploaded`,
                  onClick: () => setActiveTab(candidate.passportNumber?.trim() ? 'documents' : 'kyc'),
                },
                {
                  step: '3. Coordinator Verification',
                  done: isKycVerified,
                  statusText: isKycVerified
                    ? 'Verified & Approved'
                    : rawKycStatus === 'rejected'
                    ? 'Correction Required'
                    : isKycSubmittedOrVerified
                    ? 'Under Review'
                    : 'Awaiting Submission',
                  onClick: () => setActiveTab('kyc'),
                },
              ].map((item) => (
                <button
                  key={item.step}
                  type="button"
                  onClick={item.onClick}
                  className={`text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                    item.done
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
                      : 'bg-[#0b1120]/70 border-slate-700/80 hover:border-emerald-500/40 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.step}</div>
                    <div className={`text-[11px] mt-0.5 ${item.done ? 'text-[#10b981] font-semibold' : 'text-slate-400'}`}>
                      {item.statusText}
                    </div>
                  </div>
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* HORIZONTAL NAVIGATION BAR */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-1.5 shadow-sm border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <nav className="flex space-x-1 min-w-max" aria-label="Portal Navigation Tabs">
            {[
              { id: 'overview', label: 'Overview & Stage', Icon: Home, badge: null },
              {
                id: 'actions',
                label: 'Action Requests & Receipts',
                Icon: Inbox,
                badge: actionRequiredWorkflowDocs.length > 0 ? `${actionRequiredWorkflowDocs.length} Due` : dispatchedWorkflowDocs.length > 0 ? `${dispatchedWorkflowDocs.length}` : null,
                badgeColor:
                  actionRequiredWorkflowDocs.length > 0
                    ? 'bg-amber-500 text-white animate-pulse'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
              },
              {
                id: 'kyc',
                label: 'Basic Details & KYC',
                Icon: ShieldCheck,
                badge:
                  isKycVerified
                    ? 'Verified'
                    : rawKycStatus === 'rejected'
                    ? 'Fix Needed'
                    : hasKycProfileData
                    ? 'Under Review'
                    : 'Priority #1',
                badgeColor:
                  isKycVerified
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : rawKycStatus === 'rejected'
                    ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
              },
              {
                id: 'documents',
                label: 'Documents Vault',
                Icon: FolderOpen,
                badge: `${uploadedCoreDocsCount}/${coreDocumentSlots.length}`,
                badgeColor:
                  rejectedDocsCount > 0
                    ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
              },
              {
                id: 'appointments',
                label: 'Zoom & Appointments',
                Icon: Calendar,
                badge: 'Stage 4 & 5',
                badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
              },
              {
                id: 'support',
                label: 'Coordinator Support',
                Icon: MessageSquare,
                badge: unreadMessagesCount > 0 ? `${unreadMessagesCount} New` : null,
                badgeColor: 'bg-red-600 text-white animate-pulse',
              },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              const TabIcon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as 'overview' | 'actions' | 'kyc' | 'documents' | 'appointments' | 'support')}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <TabIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : tab.badgeColor
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* TAB 1: OVERVIEW & STAGE */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Gate Notice for Secondary Scheme Actions until Basic Details & KYC are Submitted */}
            {isSecondarySchemeGated && (
              <div className="p-4 sm:p-5 rounded-xl border-2 border-amber-400 dark:border-amber-600/80 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500 text-white shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                      Complete Basic Details &amp; KYC First to Unlock Scheme Actions
                    </h3>
                    <p className="text-xs text-amber-900/90 dark:text-amber-300/90 mt-1 leading-relaxed">
                      Secondary scheme &amp; appointment actions (VFS calendar exports and Stage 4/5 processing) remain gated until your Basic Details and KYC profile are submitted. Your Profile &amp; KYC form is 100% unlocked.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kyc')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm shrink-0 transition-colors"
                >
                  Go to Basic Details &amp; KYC →
                </button>
              </div>
            )}

            {/* KYC Onboarding & Verification Status Banner */}
            {!isKycVerified && (
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  candidate.kycStatus === 'rejected'
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/70'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      candidate.kycStatus === 'rejected'
                        ? 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300'
                        : 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {candidate.kycStatus === 'rejected' ? <AlertTriangle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3
                      className={`text-xs font-bold uppercase tracking-wider ${
                        candidate.kycStatus === 'rejected'
                          ? 'text-red-900 dark:text-red-200'
                          : 'text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      {candidate.kycStatus === 'rejected'
                        ? 'Action Required: KYC Corrections Requested'
                        : hasKycProfileData
                        ? 'KYC Submitted — Under Coordinator Review'
                        : 'Complete Your KYC Profile'}
                    </h3>
                    <p
                      className={`text-xs mt-0.5 ${
                        candidate.kycStatus === 'rejected'
                          ? 'text-red-800 dark:text-red-300'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {candidate.kycStatus === 'rejected'
                        ? candidate.kycNote || 'Please update your KYC details and re-submit.'
                        : hasKycProfileData
                        ? 'Your KYC profile is under caseworker review. Your portal remains fully accessible to edit details or upload documents.'
                        : 'Fill in your personal details, passport info, biometric photo, and digital signature in Edit KYC Profile.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kyc')}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm shrink-0 transition-colors"
                >
                  {hasKycProfileData ? 'Review / Edit KYC Profile' : 'Complete KYC Profile →'}
                </button>
              </div>
            )}

            {/* High-Visibility Action Banner for Dispatched Coordinator Requests */}
            {actionRequiredWorkflowDocs.length > 0 && (
              <div className="p-4 sm:p-5 rounded-xl border-2 border-amber-400 dark:border-amber-600/80 bg-gradient-to-r from-amber-50 via-amber-50/80 to-emerald-50/70 dark:from-amber-950/50 dark:via-slate-900 dark:to-emerald-950/30 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500 text-white shadow-sm shrink-0">
                    <Inbox className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                        Action Required from Your Coordinator ({actionRequiredWorkflowDocs.length})
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200 uppercase">
                        Action Needed
                      </span>
                    </div>
                    <p className="text-xs text-amber-900/90 dark:text-slate-300 mt-1">
                      You have {actionRequiredWorkflowDocs.length} document or payment request(s) requiring download, signature, or receipt upload:{' '}
                      <strong>{actionRequiredWorkflowDocs.map((d) => d.title).join(', ')}</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('actions')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <span>Open Action Requests &rarr;</span>
                </button>
              </div>
            )}

            {/* Stepper */}
            <Stepper candidate={candidate} />

            {/* Documents Requiring Signature Banner */}
            {docsRequiringSignature.length > 0 && (
              <div className="p-5 rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenTool className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-bold text-blue-950 dark:text-blue-200">
                      Official Documents Awaiting Your Digital Signature ({docsRequiringSignature.length})
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-200 text-blue-800 dark:bg-blue-900 dark:text-blue-300">
                    Action Required
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {docsRequiringSignature.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {doc.title}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {doc.docId} &middot; Issued by Caseworker Desk
                        </div>
                      </div>

                      <button
                        onClick={() => setDocForSigning(doc)}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center gap-1 flex-shrink-0"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{doc.status === 'signed_pending_review' ? 'Re-sign' : 'Review & Sign'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Statutory Overview 2-Widget Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Widget 1: SIRI Case Order ID */}
              <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {t('siriCaseWidgetTitle')}
                      </h3>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      ACTIVE CASE
                    </span>
                  </div>
                  <div className="flex items-center gap-2 my-2">
                    <span className="text-xl font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                      {candidate.siriCaseOrder.caseOrderId}
                    </span>
                    <button
                      onClick={() => copyToClipboard(candidate.siriCaseOrder.caseOrderId, 'Case Order ID')}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 mt-3">
                    <div><strong>Scheme:</strong> {candidate.siriCaseOrder.scheme}</div>
                    <div><strong>Registry:</strong> {candidate.siriCaseOrder.caseRegistry}</div>
                  </div>
                </div>
              </div>

              {/* Widget 2: VFS Global Appointment Desk */}
              <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {t('vfsWidgetTitle')}
                      </h3>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                      {t('vfsStatus')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 my-2">
                    <span className="text-xl font-mono font-extrabold text-blue-600 dark:text-blue-400">
                      {candidate.vfsAppointment.refNumber}
                    </span>
                    <button
                      onClick={() => copyToClipboard(candidate.vfsAppointment.refNumber, 'VFS Reference')}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400 mt-2">
                    <div><strong>Center:</strong> {candidate.vfsAppointment.centerName} ({candidate.vfsAppointment.address})</div>
                    <div><strong>Slot:</strong> {candidate.vfsAppointment.appointmentDate}</div>
                    <div><strong>Requirement:</strong> In-person Biometrics &amp; Original Passport Presentation</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={isSecondarySchemeGated}
                    title={isSecondarySchemeGated ? 'Complete Basic Details & KYC first to unlock calendar scheduling' : undefined}
                    onClick={handleDownloadCalendar}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{isSecondarySchemeGated ? 'Complete KYC First' : t('addToCalendar')}</span>
                  </button>
                  <a
                    href={candidate.vfsAppointment.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5 text-red-500" />
                    <span>{t('viewOnMaps')}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Danish Employer & Sponsor Registry Card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 transition-colors">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {t('employerRegistry')}
                  </h3>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  CVR ACTIVE &middot; SIRI FAST-TRACK VERIFIED
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('cvr')}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-1 block">
                    {candidate.employer.cvr}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('sponsorCode')}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-1 block">
                    {candidate.employer.sponsorCode}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('registeredOffice')}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 mt-1 block truncate">
                    {candidate.employer.address}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">{t('collectiveTerms')}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 mt-1 block">
                    {candidate.employer.monthlySalary} / mo (37 hrs)
                  </span>
                </div>
              </div>
            </div>

            {/* Dossier Summary & Print Section */}
            <PrivateDossierSummary candidate={candidate} />

            {/* Pre-departure Checklist */}
            <ChecklistCard />
          </div>
        )}

        {/* TAB: ACTION REQUESTS & RECEIPTS (WEB DOCUMENT WORKFLOW) */}
        {activeTab === 'actions' && (
          <div ref={actionsSectionRef} className="space-y-5">
            <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  <Inbox className="h-4 w-4" />
                  <span>Coordinator Document &amp; Payment Request Center</span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-2">
                  <Inbox className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Action Requests &amp; Receipts</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Download official coordinator documents, upload your signed copy and required payment receipt, and track approval status.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                {dispatchedWorkflowDocs.length} Dispatched Item(s)
              </span>
            </div>

            {dispatchedWorkflowDocs.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl p-10 text-center border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                <Inbox className="w-8 h-8 text-slate-400 mx-auto" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No Pending Coordinator Requests
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  When your coordinator dispatches an employment contract, offer letter, power of attorney, or fee invoice, it will appear here with download and upload steps.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {dispatchedWorkflowDocs.map((doc) => {
                  const wfStatus =
                    doc.workflowStatus ||
                    (doc.status === 'verified'
                      ? 'approved'
                      : doc.status === 'signed_pending_review'
                      ? 'signed'
                      : doc.status === 'rejected'
                      ? 'rejected'
                      : 'dispatched');
                  const requiresPayment = Boolean(doc.paymentAmount);
                  const isInteractive = wfStatus === 'dispatched' || wfStatus === 'rejected';
                  const isSubmittingThis = submittingActionDocId === doc.id;
                  const signedSlotMap = signedFilesMap[doc.id] || {};
                  const selectedReceiptFile = receiptFilesMap[doc.id];
                  const officialAttachments =
                    doc.officialFiles && doc.officialFiles.length > 0
                      ? doc.officialFiles
                      : doc.storagePath
                      ? [{ name: doc.filename, storagePath: doc.storagePath }]
                      : [];
                  const requiredSignedCount = Math.max(1, officialAttachments.length);
                  const filledSignedCount = Array.from({ length: requiredSignedCount }, (_, idx) => signedSlotMap[idx]).filter(Boolean).length;
                  const allSignedSlotsFilled = filledSignedCount === requiredSignedCount;
                  const submittedSignedAttachments =
                    doc.signedFiles && doc.signedFiles.length > 0
                      ? doc.signedFiles
                      : doc.signedStoragePath
                      ? [{ name: doc.signedStoragePath.split('/').pop() || 'Signed Copy', storagePath: doc.signedStoragePath }]
                      : [];

                  return (
                    <div
                      key={doc.id}
                      className={`bg-white dark:bg-slate-900 rounded-xl p-5 sm:p-6 shadow-sm border-2 space-y-5 transition-all ${
                        wfStatus === 'rejected'
                          ? 'border-red-300 dark:border-red-800'
                          : wfStatus === 'dispatched'
                          ? 'border-amber-300 dark:border-amber-700/80'
                          : wfStatus === 'approved'
                          ? 'border-emerald-300 dark:border-emerald-800'
                          : 'border-emerald-200 dark:border-emerald-800/60'
                      }`}
                    >
                      {/* Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                              {doc.title}
                            </h3>
                            {doc.paymentAmount && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                                <DollarSign className="w-3 h-3" />
                                <span>{formatProcessingFeeBadge(doc.paymentAmount, doc.workflowMeta?.numericAmount, doc.workflowMeta?.currency)}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            <strong>Official Case Notice:</strong> {doc.purpose || doc.body}
                          </p>
                          <div className="text-[11px] text-slate-400 font-mono">
                            Dispatched on {doc.date}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {wfStatus === 'approved' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Approved by Coordinator</span>
                            </span>
                          )}
                          {wfStatus === 'signed' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                              <Clock className="w-4 h-4" />
                              <span>Submitted &mdash; Under Coordinator Review</span>
                            </span>
                          )}
                          {wfStatus === 'rejected' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                              <AlertCircle className="w-4 h-4" />
                              <span>Re-upload Requested</span>
                            </span>
                          )}
                          {wfStatus === 'dispatched' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              <Clock className="w-4 h-4" />
                              <span>Action Required</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Rejection Reason Banner */}
                      {wfStatus === 'rejected' && doc.rejectionReason && (
                        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold uppercase tracking-wider text-[11px]">
                              Coordinator Correction Feedback:
                            </div>
                            <p className="mt-0.5 leading-relaxed">{doc.rejectionReason}</p>
                          </div>
                        </div>
                      )}

                      {/* Step 1 — Download Official Document(s) (skipped for interactive onboarding pack which renders its own complete Step 1-3 card) */}
                      {!(isInteractive && doc.workflowMeta?.documentKind === 'onboarding_signature_pack') && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/70 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                Step 1 &mdash; Download Official Document{officialAttachments.length > 1 ? `s (${officialAttachments.length} Files)` : ''}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {officialAttachments.length > 1
                                  ? `Open or download all ${officialAttachments.length} official documents attached by your coordinator, review every page, and sign as instructed.`
                                  : 'Open or download the official document attached by your coordinator, review all pages, and sign as instructed.'}
                              </p>
                            </div>
                            {officialAttachments.length <= 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  officialAttachments[0]?.storagePath
                                    ? void handleOpenSignedStorage(officialAttachments[0].storagePath)
                                    : void previewDocument(doc)
                                }
                                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 shadow-sm transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download Official File</span>
                              </button>
                            )}
                          </div>

                          {officialAttachments.length > 1 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              {officialAttachments.map((att, idx) => (
                                <button
                                  key={`${att.storagePath}-${idx}`}
                                  type="button"
                                  onClick={() => void handleOpenSignedStorage(att.storagePath)}
                                  className="px-3.5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-sm transition-colors text-left"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span className="truncate">
                                      Download Official File {idx + 1}: {att.name}
                                    </span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Steps 2-4 (Interactive Onboarding Sign & Submit OR File Upload & Submit) OR Submitted Summary */}
                      {isInteractive && doc.workflowMeta?.documentKind === 'onboarding_signature_pack' ? (
                        <OnboardingSignSubmitCard
                          candidate={candidate}
                          doc={doc}
                          officialAttachments={officialAttachments}
                          onOpenStoragePath={handleOpenSignedStorage}
                        />
                      ) : isInteractive ? (
                        <div className="space-y-4">
                          <div className={`grid grid-cols-1 ${requiresPayment ? 'md:grid-cols-2' : ''} gap-4`}>
                            {/* Step 2 — Upload Signed Document(s) * */}
                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  Step 2 &mdash; Upload Signed Document{officialAttachments.length > 1 ? `s (${officialAttachments.length} Required)` : ''} *
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    allSignedSlotsFilled
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  }`}
                                >
                                  {officialAttachments.length > 1
                                    ? `${filledSignedCount}/${requiredSignedCount} Uploaded`
                                    : filledSignedCount > 0
                                    ? '1 File Ready'
                                    : 'Required'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {officialAttachments.length > 1
                                  ? `Upload one signed copy for each official document below (PDF, JPG, PNG, WebP, HEIC/HEIF up to 10MB).`
                                  : 'Upload your signed scan or mobile photo (PDF, JPG, PNG, WebP, HEIC/HEIF up to 10MB).'}
                              </p>

                              {officialAttachments.length > 1 ? (
                                <div className="space-y-2.5">
                                  {officialAttachments.map((att, slotIdx) => {
                                    const slotFile = signedSlotMap[slotIdx];
                                    const isConvertingSlot = convertingSignedSlotKey === `${doc.id}:${slotIdx}`;

                                    return (
                                      <div
                                        key={`${att.storagePath}-slot-${slotIdx}`}
                                        className={`p-3 rounded-xl border transition-colors ${
                                          slotFile
                                            ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-1.5">
                                          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                                            Upload Signed Copy {slotIdx + 1}: {att.name}
                                          </span>
                                          {slotFile && (
                                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                              Attached
                                            </span>
                                          )}
                                        </div>

                                        {slotFile ? (
                                          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-950 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                              <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                {slotFile.name}
                                              </span>
                                              <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                                ({slotFile.size >= 1024 * 1024 ? `${(slotFile.size / (1024 * 1024)).toFixed(1)} MB` : `${(slotFile.size / 1024).toFixed(0)} KB`})
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <label className="px-2 py-1 rounded text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer transition-colors">
                                                <span>Replace</span>
                                                <input
                                                  type="file"
                                                  accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                                  className="hidden"
                                                  onChange={(e) => {
                                                    const picked = e.target.files?.[0] || null;
                                                    e.target.value = '';
                                                    void handleSignedSlotFileChange(doc.id, slotIdx, picked);
                                                  }}
                                                />
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setSignedFilesMap((prev) => {
                                                    const nextDocSlots = { ...(prev[doc.id] || {}) };
                                                    delete nextDocSlots[slotIdx];
                                                    return { ...prev, [doc.id]: nextDocSlots };
                                                  })
                                                }
                                                aria-label={`Remove signed copy ${slotIdx + 1}`}
                                                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </div>
                                        ) : (
                                          <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-emerald-500 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
                                            {isConvertingSlot ? (
                                              <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                                            ) : (
                                              <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                                            )}
                                            <span className="truncate">
                                              {isConvertingSlot
                                                ? 'Preparing file...'
                                                : `Tap to Upload Signed Copy ${slotIdx + 1} (PDF/JPG/PNG/HEIC)`}
                                            </span>
                                            <input
                                              type="file"
                                              accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                              className="hidden"
                                              onChange={(e) => {
                                                const picked = e.target.files?.[0] || null;
                                                e.target.value = '';
                                                void handleSignedSlotFileChange(doc.id, slotIdx, picked);
                                              }}
                                            />
                                          </label>
                                        )}
                                      </div>
                                    );
                                  })}

                                  {!allSignedSlotsFilled && (
                                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        Please upload signed copies for all {officialAttachments.length} official documents ({requiredSignedCount - filledSignedCount} remaining).
                                      </span>
                                    </div>
                                  )}
                                </div>
                              ) : signedSlotMap[0] ? (
                                <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {signedSlotMap[0].name}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                      ({signedSlotMap[0].size >= 1024 * 1024 ? `${(signedSlotMap[0].size / (1024 * 1024)).toFixed(1)} MB` : `${(signedSlotMap[0].size / 1024).toFixed(0)} KB`})
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <label className="px-2 py-1 rounded text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer transition-colors">
                                      <span>Replace</span>
                                      <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                        className="hidden"
                                        onChange={(e) => {
                                          const picked = e.target.files?.[0] || null;
                                          e.target.value = '';
                                          void handleSignedSlotFileChange(doc.id, 0, picked);
                                        }}
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => setSignedFilesMap((prev) => ({ ...prev, [doc.id]: {} }))}
                                      aria-label="Remove signed file"
                                      className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-emerald-500 bg-white dark:bg-slate-900 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
                                  {convertingSignedSlotKey === `${doc.id}:0` ? (
                                    <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                                  ) : (
                                    <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                                  )}
                                  <span className="truncate">
                                    {convertingSignedSlotKey === `${doc.id}:0`
                                      ? 'Preparing file...'
                                      : 'Choose Signed File (PDF/JPG/PNG/HEIC)'}
                                  </span>
                                  <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                    className="hidden"
                                    onChange={(e) => {
                                      const picked = e.target.files?.[0] || null;
                                      e.target.value = '';
                                      void handleSignedSlotFileChange(doc.id, 0, picked);
                                    }}
                                  />
                                </label>
                              )}
                            </div>

                            {/* Step 3 — Upload Payment Receipt (when paymentAmount specified) */}
                            {requiresPayment && (
                              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2.5">
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 flex-wrap">
                                  <span>Step 3 &mdash; Upload Payment Receipt *</span>
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                                    {formatProcessingFeeBadge(doc.paymentAmount, doc.workflowMeta?.numericAmount, doc.workflowMeta?.currency)}
                                  </span>
                                </div>
                                <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border-2 border-dashed border-amber-300 dark:border-amber-700 hover:border-emerald-500 bg-white dark:bg-slate-900 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors">
                                  <Receipt className="w-4 h-4 text-amber-600 shrink-0" />
                                  <span className="truncate">
                                    {selectedReceiptFile ? selectedReceiptFile.name : 'Choose Payment Receipt (PDF/JPG/PNG/HEIC)'}
                                  </span>
                                  <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0] || null;
                                      if (!file) return;
                                      const maxBytes = 10 * 1024 * 1024;
                                      const validExt = /\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(file.name);
                                      const validMime = /^(application\/pdf|image\/(jpeg|jpg|png|webp|heic|heif))$/i.test(file.type);
                                      if (!validExt && !validMime) {
                                        setActionErrorsMap((prev) => ({
                                          ...prev,
                                          [doc.id]: `Unsupported receipt format (${file.name}). Please upload PDF, JPG, PNG, WebP, or HEIC/HEIF.`,
                                        }));
                                        e.target.value = '';
                                        return;
                                      }
                                      if (file.size > maxBytes) {
                                        setActionErrorsMap((prev) => ({
                                          ...prev,
                                          [doc.id]: `Receipt "${file.name}" exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
                                        }));
                                        e.target.value = '';
                                        return;
                                      }
                                      setActionErrorsMap((prev) => ({ ...prev, [doc.id]: '' }));
                                      setReceiptFilesMap((prev) => ({ ...prev, [doc.id]: file }));
                                    }}
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={txRefMap[doc.id] || ''}
                                  onChange={(e) => setTxRefMap((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                                  placeholder="Optional Transaction Reference ID (e.g. TX-849201)"
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
                                />
                              </div>
                            )}
                          </div>

                          {actionErrorsMap[doc.id] && (
                            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                              <span>{actionErrorsMap[doc.id]}</span>
                            </div>
                          )}

                          {/* Step 4 — Submit Button */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <span className="text-[11px] text-slate-500">
                              Step 4 &mdash; Submit your files to alert your coordinator desk immediately.
                            </span>
                            <button
                              type="button"
                              disabled={isSubmittingThis || !allSignedSlotsFilled || Boolean(convertingSignedSlotKey?.startsWith(`${doc.id}:`))}
                              onClick={() => void handleSubmitDispatchedAction(doc)}
                              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                            >
                              {isSubmittingThis ? (
                                <RefreshCw className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4" />
                              )}
                              <span>
                                {isSubmittingThis
                                  ? 'Submitting...'
                                  : requiresPayment
                                  ? `Submit Signed Doc${requiredSignedCount > 1 ? `s (${filledSignedCount})` : ''} & Payment Receipt`
                                  : requiredSignedCount > 1
                                  ? `Submit All ${requiredSignedCount} Signed Documents`
                                  : 'Submit Signed Document'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                            <div className="font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                {wfStatus === 'approved'
                                  ? 'Approved & Verified by Coordinator Desk'
                                  : 'Submitted — Under Coordinator Review'}
                              </span>
                            </div>
                            {doc.transactionRef && (
                              <div className="text-[11px] font-mono text-emerald-800/80 dark:text-emerald-300/80">
                                Transaction Ref: {doc.transactionRef}
                              </div>
                            )}
                            {wfStatus === 'approved' && (doc.zoomScheduledAt || doc.zoomLink) && (
                              <div className="mt-2 p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-200 dark:border-emerald-800 text-[11px] space-y-1">
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <Video className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Scheduled Zoom Verification</span>
                                </div>
                                {doc.zoomScheduledAt && (
                                  <div className="text-slate-700 dark:text-slate-200">
                                    Date &amp; Time:{' '}
                                    <strong>
                                      {new Date(doc.zoomScheduledAt).toLocaleString('en-GB', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                      })}
                                    </strong>
                                  </div>
                                )}
                                {doc.zoomLink && (
                                  <a
                                    href={doc.zoomLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                  >
                                    <span>Join Zoom Meeting</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {submittedSignedAttachments.map((att, idx) => (
                              <button
                                key={`${att.storagePath}-${idx}`}
                                type="button"
                                onClick={() => void handleOpenSignedStorage(att.storagePath)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate max-w-[220px]">
                                  {submittedSignedAttachments.length > 1
                                    ? `View Signed File ${idx + 1}: ${att.name}`
                                    : 'View Signed Copy'}
                                </span>
                              </button>
                            ))}
                            {doc.externalSignedStoragePath && (
                              <button
                                type="button"
                                onClick={() => void handleOpenSignedStorage(doc.externalSignedStoragePath)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                <span>View External Signed PDF</span>
                              </button>
                            )}
                            {doc.receiptStoragePath && (
                              <button
                                type="button"
                                onClick={() => void handleOpenSignedStorage(doc.receiptStoragePath)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-1"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>View Receipt</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BASIC DETAILS & COMPLETE KYC */}
        {activeTab === 'kyc' && (
          <div className="space-y-6">
            {/* Saved Snapshot & Uploaded Documents Preview Section */}
            <VerifiedKycDossierView
              candidate={candidate}
              onPreviewFallbackDoc={(doc) => setActiveDocForPreview(doc)}
            />

            <div className="bg-white dark:bg-slate-900 rounded-xl p-5 sm:p-6 shadow-sm border border-slate-200 dark:border-slate-800 space-y-6">
              {/* Header Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                    <span>International Applicant KYC &amp; Identity Ledger</span>
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                    {isKycVerified ? 'Verified Candidate Profile & KYC Dossier' : 'Edit Basic Details & Complete KYC'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isKycVerified
                      ? 'Your identity profile and KYC dossier have been verified and locked by your coordinator.'
                      : 'Ensure all details match your Passport and Citizenship certificate exactly. Edits are saved directly to Supabase.'}
                  </p>
                </div>

                {/* Status Badge */}
                <div>
                  {isKycVerified && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-bold border border-emerald-300 dark:border-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Verified &amp; Locked by Coordinator</span>
                    </div>
                  )}
                  {!isKycVerified && rawKycStatus !== 'rejected' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-xs font-bold border border-amber-300 dark:border-amber-800">
                      <Clock className="w-4 h-4 text-amber-600" />
                      <span>
                        {hasKycProfileData
                          ? 'Under Review — Editable Anytime'
                          : 'Incomplete — Editable Anytime'}
                      </span>
                    </div>
                  )}
                  {rawKycStatus === 'rejected' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 text-xs font-bold border border-red-300 dark:border-red-800">
                      <AlertCircle className="w-4 h-4 text-red-600" />
                      <span>Correction Required</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Verified Lock Notice */}
              {isKycVerified && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Your KYC verification is approved. Profile fields and KYC uploads are locked; contact Caseworker Support if an official amendment is required.
                  </span>
                </div>
              )}

              {/* Rejection Note Warning if applicable */}
              {rawKycStatus === 'rejected' && candidate.kycNote && (
                <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs text-red-800 dark:text-red-200">
                  <div className="flex items-center gap-2 font-bold mb-1">
                    <AlertCircle className="w-4 h-4 text-red-600" />
                    <span>Caseworker Feedback:</span>
                  </div>
                  <p className="leading-relaxed">{candidate.kycNote}</p>
                </div>
              )}

              {/* Inline Save / Upload Error Banner */}
              {kycFormError && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Action Could Not Be Completed</div>
                    <p className="mt-0.5 leading-relaxed">{kycFormError}</p>
                  </div>
                </div>
              )}

              {/* 1. DEDICATED INLINE PROFILE PHOTO UPLOADER CARD */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold text-2xl flex items-center justify-center border-2 border-emerald-500/50 shadow-sm shrink-0">
                    {candidate.avatarUrl ? (
                      <img src={candidate.avatarUrl} alt={`${candidate.name} biometric profile`} className="h-full w-full object-cover" />
                    ) : (
                      candidate.name.split(' ').map((n) => n[0]).join('')
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span>Biometric Profile Photo</span>
                      {candidate.avatarUrl && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Uploaded
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-md leading-relaxed">
                      High-resolution passport-style photo. White background preferred. Supported formats: JPG, PNG, WebP, HEIC/HEIF up to 10MB.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  disabled={isUploadingAvatar || isKycVerified}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all shrink-0 disabled:opacity-50"
                >
                  {isUploadingAvatar ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  <span>
                    {isKycVerified
                      ? 'Verified & Locked'
                      : isUploadingAvatar
                      ? 'Optimizing & Uploading...'
                      : 'Upload / Change Profile Photo'}
                  </span>
                </button>
              </div>

              {/* Full Editable Form */}
              <form onSubmit={handleSaveKyc} noValidate className="space-y-6">
                {/* Group 1: Personal & Primary Identity */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                      1. Basic Details &amp; Contact Information
                    </h3>
                    {!isKycVerified && (
                      <button
                        type="button"
                        onClick={() => void handleSaveBasicDetails()}
                        disabled={isSavingBasicDetails || isSavingKyc}
                        className="px-3.5 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 dark:border-emerald-500/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isSavingBasicDetails ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{isSavingBasicDetails ? 'Saving Basic Details...' : 'Save Basic Details'}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Full Legal Name *
                      <input
                        type="text"
                        required
                        disabled={isKycVerified}
                        value={kycForm.full_name}
                        onChange={(e) => {
                          setKycForm({ ...kycForm, full_name: e.target.value });
                          if (kycFieldErrors.full_name) setKycFieldErrors((p) => ({ ...p, full_name: '' }));
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                      {kycFieldErrors.full_name && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.full_name}</span>}
                    </label>

                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Email ID *
                      <div className="relative mt-1">
                        <input
                          type="email"
                          required
                          disabled={isKycVerified}
                          value={kycForm.email}
                          onChange={(e) => {
                            setKycForm({ ...kycForm, email: e.target.value });
                            if (kycFieldErrors.email) setKycFieldErrors((p) => ({ ...p, email: '' }));
                          }}
                          className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                        />
                        <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                      </div>
                      {kycFieldErrors.email && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.email}</span>}
                    </label>

                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Date of Birth *
                      <input
                        type="date"
                        required
                        disabled={isKycVerified}
                        value={kycForm.dob}
                        onChange={(e) => {
                          setKycForm({ ...kycForm, dob: e.target.value });
                          if (kycFieldErrors.dob) setKycFieldErrors((p) => ({ ...p, dob: '' }));
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                      {kycFieldErrors.dob && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.dob}</span>}
                    </label>

                    <div className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="block mb-1">Nationality *</span>
                      <CountrySearchSelect
                        value={kycForm.nationality}
                        mode="nationality"
                        disabled={isKycVerified}
                        onChange={(val, item) => {
                          setKycForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  nationality: val,
                                  dial_code:
                                    item && !prev.phone_number.trim() ? item.code : prev.dial_code,
                                }
                              : null
                          );
                          if (kycFieldErrors.nationality) setKycFieldErrors((p) => ({ ...p, nationality: '' }));
                        }}
                      />
                      {kycFieldErrors.nationality && (
                        <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.nationality}</span>
                      )}
                    </div>

                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Gender *
                      <select
                        disabled={isKycVerified}
                        value={kycForm.gender}
                        onChange={(e) => {
                          setKycForm({ ...kycForm, gender: e.target.value });
                          if (kycFieldErrors.gender) setKycFieldErrors((p) => ({ ...p, gender: '' }));
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                      {kycFieldErrors.gender && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.gender}</span>}
                    </label>

                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Marital Status *
                      <select
                        disabled={isKycVerified}
                        value={kycForm.marital_status}
                        onChange={(e) => {
                          setKycForm({ ...kycForm, marital_status: e.target.value });
                          if (kycFieldErrors.marital_status) setKycFieldErrors((p) => ({ ...p, marital_status: '' }));
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      >
                        <option value="">Select Status</option>
                        <option value="Single">Single</option>
                        <option value="Married">Married</option>
                        <option value="Divorced">Divorced</option>
                        <option value="Widowed">Widowed</option>
                      </select>
                      {kycFieldErrors.marital_status && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.marital_status}</span>}
                    </label>

                    {/* Comprehensive Country Dial Code + Mobile Phone */}
                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Mobile Phone &amp; Country Code *
                      </span>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          disabled={isKycVerified}
                          value={kycForm.dial_code}
                          onChange={(e) => setKycForm({ ...kycForm, dial_code: e.target.value })}
                          className="w-full sm:w-60 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 font-medium disabled:opacity-60"
                        >
                          {COUNTRY_DIAL_CODES.map((c) => (
                            <option key={`${c.country}-${c.code}`} value={c.code}>
                              {c.flag} {c.country} ({c.code})
                            </option>
                          ))}
                        </select>
                        <div className="relative flex-1">
                          <input
                            type="tel"
                            required
                            disabled={isKycVerified}
                            placeholder="e.g. 9801234567"
                            value={kycForm.phone_number}
                            onChange={(e) => {
                              setKycForm({ ...kycForm, phone_number: e.target.value });
                              if (kycFieldErrors.phone_number) setKycFieldErrors((p) => ({ ...p, phone_number: '' }));
                            }}
                            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono disabled:opacity-60"
                          />
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                      </div>
                      {kycFieldErrors.phone_number && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.phone_number}</span>}
                    </div>

                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
                      Permanent Residential Address *
                      <input
                        type="text"
                        required
                        disabled={isKycVerified}
                        value={kycForm.address}
                        onChange={(e) => {
                          setKycForm({ ...kycForm, address: e.target.value });
                          if (kycFieldErrors.address) setKycFieldErrors((p) => ({ ...p, address: '' }));
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                      />
                      {kycFieldErrors.address && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.address}</span>}
                    </label>
                  </div>
                </div>

              {/* Group 2: Passport & Statutory ID */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider mb-3">
                  2. Passport &amp; Statutory Identifiers
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Passport Number *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      value={kycForm.passport_number}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, passport_number: e.target.value.toUpperCase() });
                        if (kycFieldErrors.passport_number) setKycFieldErrors((p) => ({ ...p, passport_number: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono uppercase text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.passport_number && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.passport_number}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Passport Expiry Date *
                    <input
                      type="date"
                      required
                      disabled={isKycVerified}
                      value={kycForm.passport_expiry}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, passport_expiry: e.target.value });
                        if (kycFieldErrors.passport_expiry) setKycFieldErrors((p) => ({ ...p, passport_expiry: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.passport_expiry && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.passport_expiry}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Passport Issue Date
                    <input
                      type="date"
                      disabled={isKycVerified}
                      value={kycForm.passport_issue_date}
                      onChange={(e) => setKycForm({ ...kycForm, passport_issue_date: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Passport Issue Place
                    <input
                      type="text"
                      disabled={isKycVerified}
                      placeholder="e.g. Issuing City / Authority"
                      value={kycForm.passport_issue_place}
                      onChange={(e) => setKycForm({ ...kycForm, passport_issue_place: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    National ID / Citizenship Number *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      value={kycForm.citizenship_number}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, citizenship_number: e.target.value });
                        if (kycFieldErrors.citizenship_number) setKycFieldErrors((p) => ({ ...p, citizenship_number: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.citizenship_number && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.citizenship_number}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    National ID / NIN (if issued)
                    <input
                      type="text"
                      disabled={isKycVerified}
                      value={kycForm.national_id_nin}
                      onChange={(e) => setKycForm({ ...kycForm, national_id_nin: e.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </label>
                </div>
              </div>

              {/* Group 3: Family & Emergency Contact */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider mb-3">
                  3. Family &amp; Emergency Contact
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Father&apos;s Full Name *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      value={kycForm.father_name}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, father_name: e.target.value });
                        if (kycFieldErrors.father_name) setKycFieldErrors((p) => ({ ...p, father_name: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.father_name && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.father_name}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mother&apos;s Full Name *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      value={kycForm.mother_name}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, mother_name: e.target.value });
                        if (kycFieldErrors.mother_name) setKycFieldErrors((p) => ({ ...p, mother_name: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.mother_name && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.mother_name}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Emergency Contact Name *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      value={kycForm.emergency_contact_name}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, emergency_contact_name: e.target.value });
                        if (kycFieldErrors.emergency_contact_name) setKycFieldErrors((p) => ({ ...p, emergency_contact_name: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.emergency_contact_name && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.emergency_contact_name}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Emergency Contact Relationship *
                    <input
                      type="text"
                      required
                      disabled={isKycVerified}
                      placeholder="e.g. Brother, Spouse"
                      value={kycForm.emergency_contact_relation}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, emergency_contact_relation: e.target.value });
                        if (kycFieldErrors.emergency_contact_relation) setKycFieldErrors((p) => ({ ...p, emergency_contact_relation: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.emergency_contact_relation && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.emergency_contact_relation}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Emergency Contact Phone *
                    <input
                      type="tel"
                      required
                      disabled={isKycVerified}
                      value={kycForm.emergency_contact_phone}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, emergency_contact_phone: e.target.value });
                        if (kycFieldErrors.emergency_contact_phone) setKycFieldErrors((p) => ({ ...p, emergency_contact_phone: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.emergency_contact_phone && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.emergency_contact_phone}</span>}
                  </label>
                </div>
              </div>

              {/* Group 4: Education & Experience */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider mb-3">
                  4. Qualifications &amp; Work Background
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Highest Education Level *
                    <select
                      disabled={isKycVerified}
                      value={kycForm.education_level}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, education_level: e.target.value });
                        if (kycFieldErrors.education_level) setKycFieldErrors((p) => ({ ...p, education_level: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="">Select Education</option>
                      <option value="Primary">Primary</option>
                      <option value="Secondary">Secondary</option>
                      <option value="Higher Secondary">Higher Secondary</option>
                      <option value="Diploma / Technical">Diploma / Technical</option>
                      <option value="Bachelor's">Bachelor&apos;s</option>
                      <option value="Master's or above">Master&apos;s or above</option>
                    </select>
                    {kycFieldErrors.education_level && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.education_level}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Relevant Work Experience (Years) *
                    <input
                      type="number"
                      required
                      disabled={isKycVerified}
                      min={0}
                      max={40}
                      value={kycForm.work_experience_years}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, work_experience_years: e.target.value });
                        if (kycFieldErrors.work_experience_years) setKycFieldErrors((p) => ({ ...p, work_experience_years: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.work_experience_years && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.work_experience_years}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Previous Schengen Travel *
                    <select
                      disabled={isKycVerified}
                      value={kycForm.previous_schengen_visa}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, previous_schengen_visa: e.target.value });
                        if (kycFieldErrors.previous_schengen_visa) setKycFieldErrors((p) => ({ ...p, previous_schengen_visa: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="">Select Option</option>
                      <option value="No">No previous Schengen visa</option>
                      <option value="Yes - approved">Yes - previously approved</option>
                      <option value="Yes - refused">Yes - previously refused</option>
                    </select>
                    {kycFieldErrors.previous_schengen_visa && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.previous_schengen_visa}</span>}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 sm:col-span-2 lg:col-span-3">
                    Work Experience &amp; Skills Summary *
                    <textarea
                      required
                      disabled={isKycVerified}
                      rows={3}
                      value={kycForm.work_skills_summary}
                      onChange={(e) => {
                        setKycForm({ ...kycForm, work_skills_summary: e.target.value });
                        if (kycFieldErrors.work_skills_summary) setKycFieldErrors((p) => ({ ...p, work_skills_summary: '' }));
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {kycFieldErrors.work_skills_summary && <span className="text-[11px] text-red-500 mt-1 block">{kycFieldErrors.work_skills_summary}</span>}
                  </label>
                </div>
              </div>

              {/* 5. DIGITAL SIGNATURE PAD & UPLOADER SECTION */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5 text-emerald-600" />
                      <span>5. Candidate Digital Signature *</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Provide your official electronic signature to be stamped on Danish visa petitions and employment contracts.
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setSignatureMode('draw')}
                      className={`px-3 py-1 rounded font-bold transition-all ${
                        signatureMode === 'draw'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Draw Signature
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignatureMode('upload')}
                      className={`px-3 py-1 rounded font-bold transition-all ${
                        signatureMode === 'upload'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Upload Signature
                    </button>
                  </div>
                </div>

                {/* Draw Canvas Mode */}
                {signatureMode === 'draw' && (
                  <div className="space-y-2">
                    <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white p-2">
                      <canvas
                        ref={signatureCanvasRef}
                        width={600}
                        height={180}
                        onMouseDown={isKycVerified ? undefined : startDrawing}
                        onMouseMove={isKycVerified ? undefined : draw}
                        onMouseUp={isKycVerified ? undefined : stopDrawing}
                        onMouseLeave={isKycVerified ? undefined : stopDrawing}
                        onTouchStart={isKycVerified ? undefined : startTouchDrawing}
                        onTouchMove={isKycVerified ? undefined : drawTouch}
                        onTouchEnd={isKycVerified ? undefined : stopDrawing}
                        className={`w-full h-36 bg-white touch-none rounded-lg ${isKycVerified ? 'opacity-60 cursor-not-allowed' : 'cursor-crosshair'}`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[11px] text-slate-400">
                        {isKycVerified ? 'Verified signature locked by coordinator.' : 'Sign inside the box using your mouse, trackpad, or touch screen.'}
                      </span>
                      {!isKycVerified && (
                        <button
                          type="button"
                          onClick={clearSignatureCanvas}
                          className="px-3 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Upload Image Mode */}
                {signatureMode === 'upload' && (
                  <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-6 text-center space-y-3">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Upload Your Signed Signature Image
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                        Photograph or scan your handwritten signature on blank white paper. Formats: PNG, JPG, WebP.
                      </p>
                    </div>
                    <input
                      ref={signatureUploadRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isKycVerified}
                      className="hidden"
                      onChange={handleSignatureFileUpload}
                    />
                    <button
                      type="button"
                      disabled={isKycVerified}
                      onClick={() => signatureUploadRef.current?.click()}
                      className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50"
                    >
                      {isKycVerified ? 'Verified & Locked' : 'Select Signature Image'}
                    </button>
                  </div>
                )}

                {/* Current Active Signature Preview Box */}
                {kycForm.signature_data_url && (
                  <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-44 rounded-lg bg-white border border-emerald-200 dark:border-emerald-800 p-1 flex items-center justify-center overflow-hidden shrink-0">
                        <img
                          src={kycForm.signature_data_url}
                          alt="Signature Preview"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>Active Signature Ready to Save</span>
                        </div>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                          This signature will be stamped on your official dossier and submitted to the caseworker desk.
                        </p>
                      </div>
                    </div>
                    {!isKycVerified && (
                      <button
                        type="button"
                        onClick={clearSignatureCanvas}
                        className="text-xs text-red-600 hover:text-red-700 dark:text-red-400 font-semibold self-end sm:self-auto"
                      >
                        Remove / Retake
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Group 6: Inline Core KYC & Supporting Documents Upload */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                      <span>6. Required KYC &amp; Identity Document Uploads</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload your Passport scan, Citizenship/National ID, CV, and supporting documents directly (PDF, JPG, PNG, WebP, HEIC/HEIF up to 10MB).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('documents')}
                    className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                  >
                    Open Full Documents Vault &rarr;
                  </button>
                </div>

                {slotUploadError && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{slotUploadError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {coreDocumentSlots.map((slot) => {
                    const doc = candidate.documents.find((d) => matchesSlot(d, slot));
                    const hasBinary = Boolean(doc?.storagePath);
                    const isRejected = doc?.status === 'rejected';
                    const isUploading = uploadingSlotId === slot.id;

                    return (
                      <div
                        key={`kyc-inline-${slot.id}`}
                        className={`p-3.5 rounded-xl border bg-slate-50/70 dark:bg-slate-800/30 flex items-center justify-between gap-3 ${
                          isRejected
                            ? 'border-red-300 dark:border-red-800'
                            : hasBinary
                            ? 'border-emerald-300 dark:border-emerald-800/70'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {slot.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {hasBinary ? doc?.filename || 'Uploaded' : slot.required ? 'Required for KYC' : 'Optional'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasBinary && doc && (
                            <button
                              type="button"
                              onClick={() => void previewDocument(doc)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isUploading || isKycVerified}
                            onClick={() => triggerSlotUpload(slot.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                          >
                            {isUploading ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{isUploading ? 'Uploading...' : hasBinary ? 'Replace' : 'Upload'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Prominent Save Button */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <p className="text-xs text-slate-500">
                  {isKycVerified
                    ? 'Verified KYC dossiers cannot be edited directly.'
                    : 'Click save to submit your complete Basic Details & KYC dossier for caseworker verification.'}
                </p>
                <button
                  type="submit"
                  disabled={isSavingKyc || isKycVerified}
                  className="px-6 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
                >
                  {isSavingKyc ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {isKycVerified
                      ? 'Verified & Locked'
                      : isSavingKyc
                      ? 'Saving Information...'
                      : 'Save & Submit Complete KYC Dossier'}
                  </span>
                </button>
              </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 3: DOCUMENTS VAULT */}
        {activeTab === 'documents' && (
          <div className="space-y-6">
            {/* Header Strip */}
            <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  <FolderOpen className="h-4 w-4" />
                  <span>Official SIRI &amp; Employer Document Vault</span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                  Required Statutory Dossier Files
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload official scans (PDF or JPG/PNG). You can preview, replace, or update any file at any time.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <a
                  href="https://europa.eu/europass/en/create-europass-cv"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-1"
                >
                  <span>Build Europass CV &rarr;</span>
                </a>
              </div>
            </div>

            {/* 6 Core Document Slots */}
            {slotUploadError && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{slotUploadError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4">
              {coreDocumentSlots.map((slot) => {
                const doc = candidate.documents.find((d) => matchesSlot(d, slot));
                const hasBinary = Boolean(doc?.storagePath);
                const isRejected = doc?.status === 'rejected';
                const isVerified = doc?.status === 'verified' && hasBinary;
                const isUploading = uploadingSlotId === slot.id;
                const isImg = Boolean(
                  doc?.fileUrl &&
                    (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(`${doc.filename} ${doc.storagePath || ''}`) ||
                      doc.fileType?.startsWith('image/'))
                );

                return (
                  <div
                    key={slot.id}
                    className={`p-4 rounded-xl border bg-white dark:bg-slate-900 transition-all shadow-sm ${
                      isRejected
                        ? 'border-red-300 dark:border-red-800 bg-red-50/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {hasBinary && doc && (
                          <div className="w-14 h-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                            {isImg && doc.fileUrl ? (
                              <img src={doc.fileUrl} alt={slot.name} className="w-full h-full object-cover" />
                            ) : (
                              <FileText className="w-6 h-6 text-emerald-600" />
                            )}
                          </div>
                        )}
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {slot.name}
                            </span>
                            {slot.required ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                Required
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                Optional / Stage-dependent
                              </span>
                            )}
                          </div>

                          {/* Status Pills */}
                          <div className="flex items-center gap-2 pt-0.5">
                            {isVerified ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verified by Caseworker Desk</span>
                              </span>
                            ) : isRejected ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>Correction Required</span>
                              </span>
                            ) : hasBinary ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Uploaded &middot; Pending Caseworker Audit</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <HelpCircle className="w-3.5 h-3.5" />
                                <span>No File Uploaded Yet</span>
                              </span>
                            )}
                          </div>

                          {/* Filename information */}
                          {hasBinary && (
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              File: {doc?.filename || doc?.name || 'Document scan'}
                            </div>
                          )}

                          {/* Rejection Note Callout */}
                          {isRejected && doc?.rejectionReason && (
                            <div className="mt-2 p-2.5 rounded-lg bg-red-100/70 dark:bg-red-950/60 text-xs text-red-900 dark:text-red-200 border border-red-200 dark:border-red-800">
                              <strong>Caseworker Note:</strong> {doc.rejectionReason}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {hasBinary && doc && (
                          <>
                            <button
                              type="button"
                              onClick={() => void previewDocument(doc)}
                              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Document</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void downloadStorageDocument(doc)}
                              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => triggerSlotUpload(slot.id)}
                          disabled={isUploading || isKycVerified}
                          className={`px-3.5 py-2 text-xs font-bold rounded-lg text-white shadow-sm flex items-center gap-1.5 transition-colors ${
                            isRejected
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-emerald-700 hover:bg-emerald-800'
                          } disabled:opacity-50`}
                        >
                          {isUploading ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isKycVerified
                              ? 'Verified & Locked'
                              : isUploading
                              ? 'Uploading...'
                              : isRejected
                              ? 'Re-upload Corrected File'
                              : hasBinary
                              ? 'Replace File'
                              : 'Upload File'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legacy Agency Contracts Section */}
            {candidate.documents.filter((d) => d.isDispatchedByAdmin && d.category !== 'admin_dispatched').length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Agency Contracts &amp; Letters
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {candidate.documents
                    .filter((d) => d.isDispatchedByAdmin && d.category !== 'admin_dispatched')
                    .map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {doc.title}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Status: {doc.status.replaceAll('_', ' ')}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {doc.requiresSignature && doc.status !== 'verified' && (
                            <button
                              onClick={() => setDocForSigning(doc)}
                              className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center gap-1"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              <span>{doc.status === 'signed_pending_review' ? 'Re-sign' : 'Sign'}</span>
                            </button>
                          )}
                          <button
                            onClick={() => void previewDocument(doc)}
                            className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded"
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* General Dropzone Upload */}
            <DocumentUploadCard isLocked={isKycVerified} />
          </div>
        )}

        {/* TAB 4: ZOOM & APPOINTMENTS (STAGE 4 & 5) */}
        {activeTab === 'appointments' && (
          <div className="space-y-5">
            {isSecondarySchemeGated ? (
              <div className="p-6 rounded-xl border-2 border-amber-400 dark:border-amber-600/80 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Complete Basic Details &amp; KYC Before Scheduling Appointments</span>
                  </h3>
                  <p className="text-xs text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                    Zoom identity verification and VFS biometrics appointment features unlock automatically once your Basic Details &amp; KYC dossier are submitted.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kyc')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm shrink-0"
                >
                  Complete Basic Details &amp; KYC →
                </button>
              </div>
            ) : (
              <CandidateProcessPanel candidate={candidate} />
            )}
          </div>
        )}

        {/* TAB 5: COORDINATOR SUPPORT (INLINE TWO-WAY MESSAGING) */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Main Chat Thread */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col h-[600px]">
              {/* Chat Header */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-300 dark:border-emerald-800">
                    DK
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      SIRI &amp; Agency Caseworker Desk
                    </h2>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Dedicated Caseworker Active &middot; SLA 2-4 Hours</span>
                    </p>
                  </div>
                </div>

                <span className="text-[11px] text-slate-400">
                  Ref: {candidate.siriCaseOrder.caseOrderId}
                </span>
              </div>

              {/* Message Feed */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-slate-50/50 dark:bg-slate-950/40">
                {(!candidate.processMeta?.messages || candidate.processMeta.messages.length === 0) ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
                    <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                    <p className="text-xs">No direct messages yet.</p>
                    <p className="text-[11px] text-slate-500 max-w-sm">
                      Send a message to your caseworker regarding your KYC verification, document uploads, or interview appointment.
                    </p>
                  </div>
                ) : (
                  candidate.processMeta.messages.map((msg) => {
                    const isCandidate = msg.sender === 'candidate';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCandidate ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-1 px-1">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            {isCandidate ? 'You' : msg.senderName || 'Caseworker Desk'}
                          </span>
                          <span>&middot;</span>
                          <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs shadow-sm ${
                            isCandidate
                              ? 'bg-emerald-700 text-white rounded-br-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Prompt Chips */}
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800/60 bg-white dark:bg-slate-900 flex items-center gap-2 overflow-x-auto text-[11px]">
                <span className="text-slate-400 font-semibold shrink-0">Quick prompts:</span>
                {[
                  'I have updated my KYC details.',
                  'When will my Zoom interview be scheduled?',
                  'Please confirm receipt of my documents.',
                ].map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setMessageInput(prompt)}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Message Input Box */}
              <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Type a message to your caseworker..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-emerald-600"
                />
                <button
                  type="submit"
                  disabled={isSendingMessage || !messageInput.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>

            {/* Sidebar: Coordination Info */}
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                  Caseworker Contact Details
                </h3>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Handling Desk</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      SIRI Fast-Track Coordination Team
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Office Hours</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      Monday &ndash; Friday: 08:30 &ndash; 16:30 CET
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Email Desk</span>
                    <a
                      href="mailto:support@denmarkrecruiter.dk"
                      className="font-mono text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      support@denmarkrecruiter.dk
                    </a>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Emergency Helpline</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      +45 70 80 90 00
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  <strong>Agency Note:</strong> All communications through this channel are logged into your official dossier audit trail.
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Hidden File Input for Biometric Avatar Photo */}
      <input
        ref={avatarFileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
        className="hidden"
        onChange={handleAvatarFileChange}
      />

      {/* Hidden File Input for Document Vault Slots */}
      <input
        ref={slotFileInputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif"
        className="hidden"
        onChange={handleSlotFileChange}
      />

      {/* Europass CV & Cover Letter Self-Service Application Modal */}
      <CvApplicationModal
        isOpen={isCvModalOpen}
        onClose={() => setIsCvModalOpen(false)}
        candidate={candidate}
      />

      {/* Signature Pad Modal */}
      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
      />

      {/* Two-Way Document Signing Modal */}
      <DocumentSigningModal
        isOpen={!!docForSigning}
        onClose={() => setDocForSigning(null)}
        candidate={candidate}
        document={docForSigning}
      />

      {/* Document Preview Modal */}
      <DocPreviewModal
        doc={activeDocForPreview}
        candidate={candidate}
        isOpen={!!activeDocForPreview}
        onClose={() => setActiveDocForPreview(null)}
        onOpenSignatureModal={() => setIsSignatureModalOpen(true)}
      />

      {/* Welcome & KYC Verification Popup Modal */}
      <WelcomeKycModal
        isOpen={welcomeModalOpen}
        mode={welcomeModalMode}
        candidateName={candidate.name}
        candidateEmail={candidate.email}
        kycNote={welcomeKycNote}
        onGoToKyc={() => {
          setActiveTab('kyc');
          setWelcomeModalOpen(false);
        }}
        onClose={() => setWelcomeModalOpen(false)}
      />

      {/* Persistent Mandatory Popup Until Candidate Submits Dispatched Document(s) */}
      <DispatchedDocAlertModal
        isOpen={
          actionRequiredWorkflowDocs.length > 0 &&
          dismissedDispatchedIdsKey !==
            actionRequiredWorkflowDocs
              .map((d) => `${d.id}:${d.status}:${d.workflowStatus || ''}`)
              .sort()
              .join('|')
        }
        candidateName={candidate.name}
        pendingDocs={actionRequiredWorkflowDocs}
        onReviewAndSubmit={() => {
          const currentKey = actionRequiredWorkflowDocs
            .map((d) => `${d.id}:${d.status}:${d.workflowStatus || ''}`)
            .sort()
            .join('|');
          setDismissedDispatchedIdsKey(currentKey);
          setActiveTab('actions');
          setTimeout(() => {
            actionsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }}
        onRemindLater={() => {
          const currentKey = actionRequiredWorkflowDocs
            .map((d) => `${d.id}:${d.status}:${d.workflowStatus || ''}`)
            .sort()
            .join('|');
          setDismissedDispatchedIdsKey(currentKey);
        }}
      />
    </div>
  );
}
