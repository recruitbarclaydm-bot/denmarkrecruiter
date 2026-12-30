'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/context/ToastContext';
import { DocPreviewModal } from '@/components/shared/DocPreviewModal';
import { DispatchDocumentModal } from '@/components/admin/DispatchDocumentModal';
import { FinalApprovalZoomModal } from '@/components/admin/FinalApprovalZoomModal';
import { CandidateQueue, QueueFunnelKey } from '@/components/admin/CandidateQueue';
import { DossierHeader } from '@/components/admin/DossierHeader';
import { StageStepper } from '@/components/admin/StageStepper';
import { ActivityDrawer } from '@/components/admin/ActivityDrawer';
import { NotesDrawer, CrmPriorityOption } from '@/components/admin/NotesDrawer';
import { MobileBottomNav } from '@/components/admin/MobileBottomNav';
import {
  getKycBadge,
  candidateNeedsKyc,
  candidateHasDocIssues,
  candidateHasDocsPending,
} from '@/lib/statusBadges';
import { ManualRegisterModal } from '@/components/admin/ManualRegisterModal';
import { AdminCaseTools } from '@/components/admin/AdminCaseTools';
import { OfficialContractGeneratorModal } from '@/components/admin/OfficialContractGeneratorModal';
import { LightboxSplitInspectorModal, REJECTION_PRESET_CHIPS } from '@/components/admin/LightboxSplitInspectorModal';
import { generateDocumentPdf } from '@/lib/pdfGenerator';
import { seedDipakAndNokha } from '@/lib/cloudSeeder';
import { INITIAL_CANDIDATES } from '@/data/mockUsers';
import { DocumentRecord, StageNumber, DocumentStatus, AccountStatus, KycStatus } from '@/types';
import JSZip from 'jszip';
import { supabase, getSignedDocumentUrl } from '@/lib/supabase';
import {
  Search,
  UserCheck,
  ArrowRight,
  CheckCircle,
  AlertTriangle,
  FileText,
  Download,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Send,
  UserPlus,
  Check,
  X,
  RefreshCw,
  Lock,
  Unlock,
  AlertCircle,
  Activity,
  DownloadCloud,
  Maximize2,
  Copy,
  Trash2,
  Key,
  ShieldAlert,
  PauseCircle,
  PlayCircle,
  Menu,
  Sun,
  Moon,
  LogOut,
  StickyNote,
  X as CloseIcon,
} from 'lucide-react';

type AdminTab = 'overview' | 'documents' | 'dispatched' | 'interviews';

export default function AdminPage() {
  const router = useRouter();
  const { user, isAuthInitialized, logout } = useAuth();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [isMobileQueueOpen, setIsMobileQueueOpen] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const {
    candidates,
    isInitialized,
    selectedCandidateId,
    selectCandidate,
    deleteCandidatePermanently,
    approveAccount,
    rejectAccount,
    verifyDocument,
    bulkVerifyDocuments,
    rejectDocument,
    approveKyc,
    rejectKyc,
    prepareAndDispatchOnboardingPack,
    prepareAndDispatchCvCoverLetterPack,
    approveAndScheduleZoom,
    setCandidateStage,
    refreshStore,
    adminCrmMetadata,
    saveAdminCrmMetadata,
    bulkSendNotification,
  } = usePortalStore();
  const { t } = useLanguage();
  const { showToast } = useToast();

  // Selected candidate from store
  const activeCandidate = candidates.find((c) => c.id === selectedCandidateId) || candidates[0] || INITIAL_CANDIDATES[0];

  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFunnel, setActiveFunnel] = useState<QueueFunnelKey>('all');
  const [selectedCountryFilter, setSelectedCountryFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [activeMobileSection, setActiveMobileSection] = useState<'queue' | 'overview' | 'dispatched'>('overview');
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [activeDocForFullPreview, setActiveDocForFullPreview] = useState<DocumentRecord | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Inspector Viewer State
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [rotationAngle, setRotationAngle] = useState<number>(0);

  // Modal States
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [isContractGeneratorOpen, setIsContractGeneratorOpen] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isSeedFormOpen, setIsSeedFormOpen] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [dipakSeedPassword, setDipakSeedPassword] = useState('');
  const [nokhaSeedPassword, setNokhaSeedPassword] = useState('');
  const [isRejectDocModalOpen, setIsRejectDocModalOpen] = useState(false);
  const [rejectDocReason, setRejectDocReason] = useState('Blurry or illegible scan');
  const [customRejectDocReason, setCustomRejectDocReason] = useState('');

  // Account Approval Form States
  const [sponsorCodeInput, setSponsorCodeInput] = useState('');
  const [caseOrderIdInput, setCaseOrderIdInput] = useState('');
  const [isRejectAccountModalOpen, setIsRejectAccountModalOpen] = useState(false);
  const [accountRejectionReason, setAccountRejectionReason] = useState('Incomplete passport documentation or unverifiable details.');

  // KYC Reject Form
  const [isRejectKycModalOpen, setIsRejectKycModalOpen] = useState(false);
  const [kycRejectionNote, setKycRejectionNote] = useState('Passport photo page is partially obscured. Please provide a clear color scan.');

  // Account Hold & Danger Zone States
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isSendingPasswordReset, setIsSendingPasswordReset] = useState(false);
  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('Account temporarily placed on administrative hold pending caseworker review.');
  const [isPermanentDeleteModalOpen, setIsPermanentDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingPermanently, setIsDeletingPermanently] = useState(false);

  // Overview Internal CRM Notes & Priority
  const [crmPriority, setCrmPriority] = useState<CrmPriorityOption>('Normal');
  const [crmNotes, setCrmNotes] = useState<string>('');
  const [isSavingCrm, setIsSavingCrm] = useState(false);

  // Bulk Operations State
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Set<string>>(new Set());
  const [isBulkNoticeModalOpen, setIsBulkNoticeModalOpen] = useState(false);
  const [bulkNoticeTitle, setBulkNoticeTitle] = useState('');
  const [bulkNoticeMessage, setBulkNoticeMessage] = useState('');
  const [isDispatchingBulkNotice, setIsDispatchingBulkNotice] = useState(false);

  // Tab 2 Bulk Document Selection & Verification State
  const [selectedKycDocIds, setSelectedKycDocIds] = useState<Set<string>>(new Set());
  const [isBulkVerifyingDocs, setIsBulkVerifyingDocs] = useState(false);
  const [isConfirmVerifyAllOpen, setIsConfirmVerifyAllOpen] = useState(false);
  const [isVerifyingSingleDoc, setIsVerifyingSingleDoc] = useState(false);
  const [preparingCandidateId, setPreparingCandidateId] = useState<string | null>(null);
  const [approvalModalTarget, setApprovalModalTarget] = useState<{
    candidateId: string;
    docId: string;
  } | null>(null);

  // Sync dark theme class for consistent Coordinator Desk contrast
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = localStorage.getItem('siri_theme');
    const dark = savedTheme ? savedTheme === 'dark' : true;
    setIsDarkTheme(dark);
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDarkTheme;
    setIsDarkTheme(nextDark);
    if (typeof window !== 'undefined') {
      if (nextDark) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('siri_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('siri_theme', 'light');
      }
    }
    showToast(nextDark ? 'Dark mode enabled' : 'Light mode enabled', 'info');
  };

  // Global keyboard shortcuts: Ctrl+K (focus search) & 1-4 (switch workspace tabs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }

      if (e.key === '1') setActiveTab('overview');
      else if (e.key === '2') setActiveTab('documents');
      else if (e.key === '3') setActiveTab('dispatched');
      else if (e.key === '4') setActiveTab('interviews');
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Admin Guard
  useEffect(() => {
    if (isAuthInitialized && (!user || user.role !== 'admin')) {
      router.push('/admin/login');
    }
  }, [user, isAuthInitialized, router]);

  const lastSyncedCandidateIdRef = useRef<string | null>(null);

  // Sync inputs ONLY when switching to a different candidate (ignore background adminCrmMetadata/candidates refetches)
  useEffect(() => {
    if (!activeCandidate) return;
    if (lastSyncedCandidateIdRef.current === activeCandidate.id) return;
    lastSyncedCandidateIdRef.current = activeCandidate.id;

    setSponsorCodeInput(activeCandidate.employer?.sponsorCode || '#944135');
    setCaseOrderIdInput(activeCandidate.siriCaseOrder?.caseOrderId || `SB6-${Math.floor(100000 + Math.random() * 900000)}-2026`);
    const kycDocs = activeCandidate.documents.filter((d) => !(d.category === 'admin_dispatched' || d.isDispatchedByAdmin));
    if (kycDocs.length > 0) {
      setSelectedDocId(kycDocs[0].id);
    } else if (activeCandidate.documents.length > 0) {
      setSelectedDocId(activeCandidate.documents[0].id);
    }
    setCrmNotes(adminCrmMetadata[activeCandidate.id]?.notes || '');
    const existingPri = adminCrmMetadata[activeCandidate.id]?.priority || 'Normal';
    const normalizedPriority: CrmPriorityOption =
      existingPri === 'Urgent' || existingPri === 'On Hold'
        ? 'Urgent'
        : existingPri === 'High' || existingPri === 'High Priority'
        ? 'High'
        : 'Normal';
    setCrmPriority(normalizedPriority);
    setZoomLevel(100);
    setRotationAngle(0);
    setSelectedKycDocIds(new Set());
    setIsConfirmVerifyAllOpen(false);

    if (typeof window !== 'undefined' && sessionStorage.getItem('dmrec_admin_dispatch_open_candidate') === activeCandidate.id) {
      setIsDispatchModalOpen(true);
    }
  }, [activeCandidate?.id, adminCrmMetadata]);

  const openDispatchModal = () => {
    if (typeof window !== 'undefined' && activeCandidate?.id) {
      sessionStorage.setItem('dmrec_admin_dispatch_open_candidate', activeCandidate.id);
    }
    setIsDispatchModalOpen(true);
  };

  const closeDispatchModal = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('dmrec_admin_dispatch_open_candidate');
    }
    setIsDispatchModalOpen(false);
  };

  const needsSeed = ['dk3430143@gmail.com', 'madanadhikari65@gmail.com'].some(
    (email) => !candidates.some((candidate) => candidate.email.toLowerCase() === email)
  );

  if (!isAuthInitialized || !user || user.role !== 'admin') return null;

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-5 flex items-center justify-between">
          <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-8 w-80 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse hidden sm:block" />
          <div className="h-8 w-44 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </header>
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">
          <div className="space-y-3">
            <div className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            <div className="h-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            <div className="h-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          </div>
          <div className="space-y-4">
            <div className="h-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            <div className="h-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          </div>
        </main>
      </div>
    );
  }

  // Candidate KYC/Statutory documents (Tab 2) & Dispatched documents (Tab 3)
  const candidateKycDocs = activeCandidate.documents.filter(
    (d) => !(d.category === 'admin_dispatched' || d.isDispatchedByAdmin)
  );
  const dispatchedDocs = activeCandidate.documents.filter(
    (d) => d.category === 'admin_dispatched' || d.isDispatchedByAdmin
  );
  const pendingKycDocs = candidateKycDocs.filter(
    (d) => !['verified', 'approved'].includes(String(d.status || '').trim().toLowerCase())
  );
  const allPendingDocsSelected =
    pendingKycDocs.length > 0 && pendingKycDocs.every((d) => selectedKycDocIds.has(d.id));

  const toggleSelectKycDoc = (docId: string) => {
    setSelectedKycDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  };

  const toggleSelectAllPendingKycDocs = () => {
    if (allPendingDocsSelected) {
      setSelectedKycDocIds(new Set());
    } else {
      setSelectedKycDocIds(new Set(pendingKycDocs.map((d) => d.id)));
    }
  };

  const handleBulkApproveSelectedDocs = async () => {
    const ids = Array.from(selectedKycDocIds).filter((id) => candidateKycDocs.some((d) => d.id === id));
    if (ids.length === 0 || isBulkVerifyingDocs) return;
    setIsBulkVerifyingDocs(true);
    try {
      const res = await bulkVerifyDocuments(activeCandidate.id, ids, user.name);
      if (res.verifiedCount > 0) {
        setSelectedKycDocIds(new Set());
      }
    } finally {
      setIsBulkVerifyingDocs(false);
    }
  };

  const handleVerifyAllPendingDocs = async () => {
    const ids = pendingKycDocs.map((d) => d.id);
    if (ids.length === 0 || isBulkVerifyingDocs) return;
    setIsBulkVerifyingDocs(true);
    try {
      const res = await bulkVerifyDocuments(activeCandidate.id, ids, user.name);
      if (res.verifiedCount > 0) {
        setSelectedKycDocIds(new Set());
        setIsConfirmVerifyAllOpen(false);
      }
    } finally {
      setIsBulkVerifyingDocs(false);
    }
  };

  // Active Document for Tab 2 Center Pane
  const activeDoc = candidateKycDocs.find((d) => d.id === selectedDocId) || candidateKycDocs[0];
  const extendedKyc = activeCandidate.extendedKyc || {};

  const availableCountries = Array.from(
    new Set(
      candidates
        .map((c) => (c.nationality || '').trim())
        .filter((n) => n.length > 0 && n.toLowerCase() !== 'pending')
    )
  ).sort((a, b) => a.localeCompare(b));

  // Candidates filtering (searches name, passport, email, phone, nationality, case ID, sponsor code)
  const filteredCandidates = candidates.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.passportNumber.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.nationality || '').toLowerCase().includes(q) ||
      (c.siriCaseOrder?.caseOrderId || '').toLowerCase().includes(q) ||
      (c.employer?.sponsorCode || '').toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (
      selectedCountryFilter !== 'all' &&
      (c.nationality || '').trim().toLowerCase() !== selectedCountryFilter.toLowerCase()
    ) {
      return false;
    }

    if (activeFunnel === 'needs_kyc' && !candidateNeedsKyc(c)) return false;
    if (activeFunnel === 'doc_issues' && !candidateHasDocIssues(c)) return false;
    if (activeFunnel === 'docs_pending' && !candidateHasDocsPending(c)) return false;
    if (activeFunnel === 'stage4' && c.currentStage !== 4) return false;
    if (activeFunnel === 'ready' && c.currentStage < 5) return false;
    return true;
  });

  const handleNavigateQueue = (direction: 'up' | 'down') => {
    if (filteredCandidates.length === 0) return;
    const currentIdx = filteredCandidates.findIndex((c) => c.id === activeCandidate.id);
    const baseIdx = currentIdx === -1 ? 0 : currentIdx;
    const nextIdx =
      direction === 'down'
        ? (baseIdx + 1) % filteredCandidates.length
        : (baseIdx - 1 + filteredCandidates.length) % filteredCandidates.length;
    selectCandidate(filteredCandidates[nextIdx].id);
  };

  // Smart Passport Validity Alert (<12m or expired)
  const getPassportValidityAlert = (c: typeof activeCandidate): { type: 'expired' | 'expiring_soon'; text: string; badgeClass: string } | null => {
    const extRecord = c.extendedKyc as Record<string, string | undefined> | undefined;
    const expiryStr = c.passportExpiry || extRecord?.passportExpiry;
    if (!expiryStr) return null;
    const expiryDate = new Date(expiryStr);
    if (isNaN(expiryDate.getTime())) return null;
    const now = new Date();
    const diffMs = expiryDate.getTime() - now.getTime();
    const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30.44);

    if (diffMs <= 0) {
      return {
        type: 'expired',
        text: '⚠️ Passport Expired',
        badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800',
      };
    } else if (diffMonths < 12) {
      return {
        type: 'expiring_soon',
        text: '⚠️ Passport < 12m',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800',
      };
    }
    return null;
  };

  // SLA Warning Alert (>48h pending action)
  const getSlaWarning = (c: typeof activeCandidate): { text: string; badgeClass: string } | null => {
    const isPending =
      c.accountStatus === 'pending_approval' ||
      c.kycStatus === 'submitted' ||
      c.documents.some((d) => d.status === 'pending' || d.status === 'signed_pending_review');

    if (!isPending) return null;

    const timestamps: number[] = [];
    if (c.createdAt) {
      const t = new Date(c.createdAt).getTime();
      if (!isNaN(t)) timestamps.push(t);
    }
    c.documents.forEach((d) => {
      if (d.status === 'pending' || d.status === 'signed_pending_review') {
        if (d.uploadedAt) {
          const t = new Date(d.uploadedAt).getTime();
          if (!isNaN(t)) timestamps.push(t);
        }
      }
    });

    const referenceTime = timestamps.length > 0 ? Math.max(...timestamps) : (c.createdAt ? new Date(c.createdAt).getTime() : 0);
    if (!referenceTime) return null;
    const ageHours = (Date.now() - referenceTime) / (1000 * 60 * 60);

    if (ageHours >= 48) {
      return {
        text: '⏱️ Needs Review',
        badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 border border-orange-300 dark:border-orange-800 animate-pulse',
      };
    }
    return null;
  };

  // Multi-Select Handlers
  const toggleSelectCandidate = (candidateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedCandidateIds((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) {
        next.delete(candidateId);
      } else {
        next.add(candidateId);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    if (selectedCandidateIds.size === filteredCandidates.length) {
      setSelectedCandidateIds(new Set());
    } else {
      setSelectedCandidateIds(new Set(filteredCandidates.map((c) => c.id)));
    }
  };

  const clearSelection = () => {
    setSelectedCandidateIds(new Set());
  };

  const handleBulkDispatchNotice = async () => {
    if (!bulkNoticeTitle.trim() || !bulkNoticeMessage.trim()) {
      showToast('Please enter both notice title and message body.', 'error');
      return;
    }
    if (selectedCandidateIds.size === 0) return;
    setIsDispatchingBulkNotice(true);
    try {
      await bulkSendNotification(
        Array.from(selectedCandidateIds),
        bulkNoticeTitle.trim(),
        bulkNoticeMessage.trim(),
        user.name || 'Coordinator Desk'
      );
      showToast(`Notice successfully dispatched to ${selectedCandidateIds.size} candidates.`, 'success');
      setIsBulkNoticeModalOpen(false);
      setBulkNoticeTitle('');
      setBulkNoticeMessage('');
      setSelectedCandidateIds(new Set());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk notice dispatch failed.', 'error');
    } finally {
      setIsDispatchingBulkNotice(false);
    }
  };

  const handleBulkExportSelectedCsv = () => {
    const selected = candidates.filter((c) => selectedCandidateIds.has(c.id));
    if (selected.length === 0) return;
    const quote = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      ['Name', 'Email', 'Phone', 'Passport Number', 'Scheme', 'Stage', 'Account Status', 'KYC Status', 'Case Order ID', 'Sponsor Code'],
      ...selected.map((c) => [
        c.name,
        c.email,
        c.phone || '',
        c.passportNumber,
        c.jobTitle,
        c.currentStage,
        c.accountStatus,
        c.kycStatus,
        c.siriCaseOrder?.caseOrderId || '',
        c.employer?.sponsorCode || '',
      ]),
    ];
    const csv = rows.map((r) => r.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `bulk-candidates-${selected.length}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported CSV for ${selected.length} selected candidates.`, 'success');
  };

  // Overview CRM Save Handler
  const handleSaveOverviewCrm = async () => {
    setIsSavingCrm(true);
    try {
      await saveAdminCrmMetadata(activeCandidate.id, {
        notes: crmNotes.trim(),
        priority: crmPriority || 'Normal',
      });
      showToast('Internal CRM notes & priority saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save CRM notes.', 'error');
    } finally {
      setIsSavingCrm(false);
    }
  };

  // Action Handlers
  const handleApproveAccount = async () => {
    const ok = await approveAccount(activeCandidate.id, sponsorCodeInput.trim(), caseOrderIdInput.trim(), user.name);
    if (ok) {
      showToast(`Account approved and portal unlocked for ${activeCandidate.name}.`, 'success');
    }
  };

  const handleOpenStorageFile = async (storagePath: string) => {
    if (!storagePath) return;
    const win = window.open('about:blank', '_blank');
    const url = await getSignedDocumentUrl(storagePath);
    if (win) win.location.href = url;
  };

  const handleOpenApprovalModal = (candidateId: string, docId: string) => {
    setApprovalModalTarget({ candidateId, docId });
  };

  const handleConfirmFinalApproval = async (params: {
    approvedAt: string;
    zoomScheduledAt: string;
    zoomLink: string;
  }) => {
    if (!approvalModalTarget) return;
    const res = await approveAndScheduleZoom(
      approvalModalTarget.candidateId,
      approvalModalTarget.docId,
      params,
      user.name
    );
    if (!res.approved) return;
    const targetName =
      candidates.find((c) => c.id === approvalModalTarget.candidateId)?.name || 'candidate';
    setApprovalModalTarget(null);
    if (res.emailSent) {
      showToast(
        `Approved ${targetName} & sent Zoom schedule email via SMTP2GO.`,
        'success'
      );
    } else {
      showToast(
        `Approved ${targetName} & scheduled Zoom (SMTP2GO email skipped: ${res.emailError || 'unavailable'}).`,
        'warning'
      );
    }
  };

  const handlePrepareAndDispatch = async (targetCandidateId: string, mode: 'three_pack' | 'cv_and_cover' = 'three_pack') => {
    if (preparingCandidateId) return;
    const targetCand = candidates.find((c) => c.id === targetCandidateId);
    setPreparingCandidateId(targetCandidateId);
    try {
      const res =
        mode === 'cv_and_cover'
          ? await prepareAndDispatchCvCoverLetterPack(targetCandidateId, user.name)
          : await prepareAndDispatchOnboardingPack(targetCandidateId, user.name);
      if (!res.dispatched) return;
      const candLabel = targetCand?.name || 'candidate';
      const labelDesc =
        mode === 'cv_and_cover'
          ? 'Europass CV & Cover Letter'
          : '3-Pack (CV, Cover Letter & Sponsorship Letter)';
      if (res.emailSent) {
        showToast(
          `Generated & dispatched ${labelDesc} for ${candLabel} and emailed via SMTP2GO.`,
          'success'
        );
      } else {
        showToast(
          `Prepared & dispatched ${labelDesc} for ${candLabel} (SMTP2GO email notice skipped: ${res.emailError || 'unavailable'}).`,
          'warning'
        );
      }
    } finally {
      setPreparingCandidateId(null);
    }
  };

  const handleRejectAccountSubmit = async () => {
    if (!accountRejectionReason.trim()) {
      showToast('Please provide a reason for registration rejection.', 'error');
      return;
    }
    const ok = await rejectAccount(activeCandidate.id, accountRejectionReason.trim(), user.name);
    if (ok) {
      setIsRejectAccountModalOpen(false);
      showToast(`Account rejected for ${activeCandidate.name}.`, 'info');
    }
  };

  const handleVerifyDocument = async () => {
    if (!activeDoc || isVerifyingSingleDoc) return;
    const docId = activeDoc.id;
    const docTitle = activeDoc.title;
    setIsVerifyingSingleDoc(true);
    try {
      const res = await verifyDocument(activeCandidate.id, docId, user.name);
      if (!res.verified) return;
      setSelectedKycDocIds((prev) => {
        if (!prev.has(docId)) return prev;
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
      if (res.emailSent) {
        showToast(`Document "${docTitle}" verified & notification email sent.`, 'success');
      } else {
        showToast(
          `Document "${docTitle}" marked as Verified (email notice skipped: ${res.emailError || 'unavailable'}).`,
          'success'
        );
      }
    } finally {
      setIsVerifyingSingleDoc(false);
    }
  };

  const handleRejectDocumentSubmit = async () => {
    if (!activeDoc) return;
    const reason = rejectDocReason === 'custom' ? customRejectDocReason : rejectDocReason;
    if (!reason.trim()) {
      showToast('Please provide a rejection reason.', 'error');
      return;
    }
    const ok = await rejectDocument(activeCandidate.id, activeDoc.id, reason, user.name);
    if (ok) {
      setIsRejectDocModalOpen(false);
      showToast(`Document "${activeDoc.title}" rejected and flagged for re-upload.`, 'warning');
    }
  };

  const handleApproveKyc = async () => {
    const ok = await approveKyc(activeCandidate.id, user.name);
    if (ok) {
      showToast(`KYC clearance verified for ${activeCandidate.name}.`, 'success');
    }
  };

  const handleRejectKycSubmit = async () => {
    if (!kycRejectionNote.trim()) {
      showToast('Please provide a KYC note.', 'error');
      return;
    }
    const ok = await rejectKyc(activeCandidate.id, kycRejectionNote.trim(), user.name);
    if (ok) {
      setIsRejectKycModalOpen(false);
      showToast(`KYC clearance flagged for correction.`, 'warning');
    }
  };

  const handleStageAdvance = () => {
    const nextStage = (activeCandidate.currentStage + 1) as StageNumber;
    if (nextStage > 6) {
      showToast('Candidate is already at final stage 6.', 'info');
      return;
    }
    const res = setCandidateStage(activeCandidate.id, nextStage, user.name);
    if (!res.success) {
      showToast(res.reason || 'Cannot advance stage.', 'error');
    } else {
      showToast(`Advanced ${activeCandidate.name} to Stage ${nextStage}.`, 'success');
    }
  };

  const handleStageRollback = () => {
    const prevStage = (activeCandidate.currentStage - 1) as StageNumber;
    if (prevStage < 1) {
      showToast('Candidate is already at Stage 1.', 'info');
      return;
    }
    const res = setCandidateStage(activeCandidate.id, prevStage, user.name);
    if (!res.success) {
      showToast(res.reason || 'Cannot rollback stage.', 'error');
    } else {
      showToast(`Rolled back ${activeCandidate.name} to Stage ${prevStage}.`, 'info');
    }
  };

  const handleSetStage = (stage: StageNumber) => {
    const res = setCandidateStage(activeCandidate.id, stage, user.name);
    if (!res.success) {
      showToast(res.reason || 'Cannot set stage.', 'error');
    } else {
      showToast(`Updated workflow stage to Stage ${stage}.`, 'success');
    }
  };

  const handleDownloadDoc = async (doc: DocumentRecord) => {
    showToast(`Generating official PDF for ${doc.title}...`, 'info');
    await generateDocumentPdf(doc, activeCandidate);
    showToast(`Downloaded: ${doc.title}.pdf`, 'success');
  };

  const handleSeedCandidates = async () => {
    if (!dipakSeedPassword || !nokhaSeedPassword) {
      showToast('Enter both candidate passwords to seed their cloud accounts.', 'error');
      return;
    }
    setIsSeeding(true);
    try {
      await seedDipakAndNokha({
        'dk3430143@gmail.com': dipakSeedPassword,
        'madanadhikari65@gmail.com': nokhaSeedPassword,
      });
      await refreshStore();
      setIsSeedFormOpen(false);
      setDipakSeedPassword('');
      setNokhaSeedPassword('');
      showToast('Dipak and Nokha are synced to Supabase Cloud.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Cloud seeding failed.', 'error');
    } finally {
      setIsSeeding(false);
    }
  };

  // Live Sync from Supabase Cloud
  const handleLiveSync = async () => {
    setIsSyncing(true);
    try {
      await refreshStore();
      showToast('Real-time sync complete: candidates & audit logs refreshed.', 'success');
    } catch {
      showToast('Real-time sync failed. Please check your network connection.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // WhatsApp Welcome & Login Card Copy
  const copyCandidateCard = async (c: typeof activeCandidate) => {
    const summary = `🇩🇰 Danish Immigration & Candidate Portal · Official Onboarding
Candidate: ${c.name}
Portal URL: https://denmarkrecruiter.netlify.app/
Registered Email: ${c.email}
Case Order ID: ${c.siriCaseOrder?.caseOrderId || 'Assigned'}
Sponsor Code: ${c.employer?.sponsorCode || '#944135'}
Visa Scheme: ${c.jobTitle}
Status: Active in SIRI Caseworker Queue
Please log in to complete your KYC declaration and review official documents.`;
    await navigator.clipboard.writeText(summary);
    showToast(`Copied ${c.name}'s Onboarding Card to clipboard!`, 'success');
  };

  // WhatsApp Alert Generator
  const handleSendWhatsAppAlert = () => {
    const cleanPhone = (activeCandidate.phone || '').replace(/[^0-9]/g, '');
    if (!cleanPhone) {
      showToast('No valid phone number found for candidate.', 'error');
      return;
    }
    const stageTitle = activeCandidate.stages[activeCandidate.currentStage - 1]?.title || 'Processing';
    const message = `Hello ${activeCandidate.name}, this is ${user.name} from your private recruitment coordination team regarding your application (${activeCandidate.passportNumber}). Current workflow: Stage ${activeCandidate.currentStage}, ${stageTitle}. Please log in to your candidate portal for updates.`;
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
  };

  // 1-Click Full Dossier ZIP Export (Summary + Documents + Signatures)
  const handleDownloadFullDossierZip = async () => {
    setIsExportingZip(true);
    showToast(`Packaging full dossier for ${activeCandidate.name}...`, 'info');
    try {
      const zip = new JSZip();

      // 1. Text Summary File
      const summaryLines = [
        '=========================================================================',
        '       DENMARK RECRUITER & SIRI IMMIGRATION CANDIDATE DOSSIER',
        '=========================================================================',
        `Generated On:           ${new Date().toLocaleString()}`,
        `Caseworker / Actor:     ${user.name}`,
        `Dossier Status:         ${activeCandidate.accountStatus.toUpperCase()} (KYC: ${activeCandidate.kycStatus.toUpperCase()})`,
        `Current Workflow Stage: Stage ${activeCandidate.currentStage} of 6 - ${activeCandidate.stages[activeCandidate.currentStage - 1]?.title || 'Processing'}`,
        '',
        '-------------------------------------------------------------------------',
        '1. CANDIDATE IDENTIFICATION & STATUTORY DETAILS',
        '-------------------------------------------------------------------------',
        `Full Legal Name:        ${activeCandidate.name}`,
        `Passport Number:        ${activeCandidate.passportNumber}`,
        `Passport Expiry:        ${activeCandidate.passportExpiry || 'N/A'}`,
        `Date of Birth:          ${activeCandidate.dob || 'N/A'}`,
        `Nationality:            ${activeCandidate.nationality || 'Nepalese'}`,
        `Contact Mobile:         ${activeCandidate.phone || 'N/A'}`,
        `Registered Email:       ${activeCandidate.email}`,
        `Permanent Address:      ${activeCandidate.permanentAddress || 'N/A'}`,
        '',
        '-------------------------------------------------------------------------',
        '2. EXTENDED STATUTORY KYC DATA (NEPAL / SIRI)',
        '-------------------------------------------------------------------------',
        `Father's Name:          ${extendedKyc.father_name || 'N/A'}`,
        `Mother's Name:          ${extendedKyc.mother_name || 'N/A'}`,
        `Gender:                 ${extendedKyc.gender || 'N/A'}`,
        `Marital Status:         ${extendedKyc.marital_status || 'N/A'}`,
        `Citizenship No.:        ${extendedKyc.citizenship_number || 'N/A'}`,
        `National ID (NIN):      ${extendedKyc.national_id_nin || 'N/A'}`,
        `Passport Issue Date:    ${extendedKyc.passport_issue_date || 'N/A'}`,
        `Passport Issue Place:   ${extendedKyc.passport_issue_place || 'N/A'}`,
        `Emergency Contact:      ${extendedKyc.emergency_contact_name || 'N/A'}${extendedKyc.emergency_contact_relation ? ` (${extendedKyc.emergency_contact_relation})` : ''} - Phone: ${extendedKyc.emergency_contact_phone || 'N/A'}`,
        `Education Level:        ${extendedKyc.education_level || 'N/A'}`,
        `Relevant Experience:    ${extendedKyc.work_experience_years ? `${extendedKyc.work_experience_years} years` : 'N/A'}`,
        `Previous Schengen Visa: ${extendedKyc.previous_schengen_visa || 'None'}`,
        `Work Skills Summary:    ${extendedKyc.work_skills_summary || activeCandidate.workExperienceSummary || 'N/A'}`,
        `Caseworker KYC Note:    ${activeCandidate.kycNote || 'None'}`,
        '',
        '-------------------------------------------------------------------------',
        '3. EMPLOYER SPONSORSHIP & CONSULAR CASE',
        '-------------------------------------------------------------------------',
        `Assigned Employer:      ${activeCandidate.employer?.name || 'AgroNord A/S'}`,
        `Sponsor Code:           ${activeCandidate.employer?.sponsorCode || '#944135'}`,
        `Employer CVR:           ${activeCandidate.employer?.cvr || 'DK-39841209'}`,
        `Visa Placement Scheme:  ${activeCandidate.jobTitle}`,
        `Monthly Salary / Hours: ${activeCandidate.employer?.monthlySalary || '28,500 DKK'} / ${activeCandidate.employer?.workingHours || '37 hrs/week'}`,
        `SIRI Case Order ID:     ${activeCandidate.siriCaseOrder?.caseOrderId || 'Assigned'}`,
        `VFS Biometrics Ref:     ${activeCandidate.vfsAppointment?.refNumber || 'N/A'}`,
        `VFS Center Location:    ${activeCandidate.vfsAppointment?.centerName || 'VFS Global Kathmandu'} (${activeCandidate.vfsAppointment?.appointmentDate || 'Confirmed'})`,
        '',
        '-------------------------------------------------------------------------',
        '4. UPLOADED & DISPATCHED DOSSIER DOCUMENTS',
        '-------------------------------------------------------------------------',
        ...activeCandidate.documents.map((doc, idx) =>
          `[${idx + 1}] ${doc.title} | Category: ${doc.category || 'General'} | Status: ${doc.status.toUpperCase()} | Authority: ${doc.authority} | Doc ID: ${doc.docId} | File: ${doc.filename}`
        ),
        '',
        '-------------------------------------------------------------------------',
        '6. CONSULAR & AGENCY AUDIT TRAIL',
        '-------------------------------------------------------------------------',
        ...activeCandidate.auditLog.map((log) =>
          `[${new Date(log.timestamp).toISOString()}] ${log.action} | Actor: ${log.actor} | Details: ${log.details}`
        ),
        '=========================================================================',
      ];

      zip.file('00_Candidate_Summary.txt', summaryLines.join('\r\n'));

      // 2. Fetch and pack each document file
      for (let i = 0; i < activeCandidate.documents.length; i++) {
        const doc = activeCandidate.documents[i];
        const indexNum = String(i + 1).padStart(2, '0');
        const safeTitle = (doc.title || doc.filename || `document_${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_');

        let extension = 'pdf';
        if (doc.filename && doc.filename.includes('.')) {
          extension = doc.filename.split('.').pop() || 'pdf';
        }

        const zipFileName = `${indexNum}_${safeTitle}.${extension}`;

        let addedFile = false;
        let targetUrl = doc.fileUrl;
        if (!targetUrl && doc.storagePath) {
          try {
            targetUrl = (await getSignedDocumentUrl(doc.storagePath)) || undefined;
          } catch {
            // pass
          }
        }

        if (targetUrl) {
          try {
            const res = await fetch(targetUrl);
            if (res.ok) {
              const blob = await res.blob();
              zip.file(zipFileName, blob);
              addedFile = true;
            }
          } catch (fetchErr) {
            console.warn(`Could not fetch binary for ${doc.title}:`, fetchErr);
          }
        }

        if (!addedFile && doc.body) {
          zip.file(
            `${indexNum}_${safeTitle}.txt`,
            `Document: ${doc.title}\nAuthority: ${doc.authority}\nDate: ${doc.date}\nStatus: ${doc.status}\n\n${doc.body}`
          );
        }
      }

      // 3. Add biometric signature if available
      if (activeCandidate.signatureDataUrl && activeCandidate.signatureDataUrl.startsWith('data:image/')) {
        try {
          const base64Data = activeCandidate.signatureDataUrl.split(',')[1];
          if (base64Data) {
            zip.file('00_Biometric_Signature.png', base64Data, { base64: true });
          }
        } catch (e) {
          console.warn('Error adding signature image to zip', e);
        }
      }

      // 4. Generate and download zip
      const blob = await zip.generateAsync({ type: 'blob' });
      const zipName = `${activeCandidate.name.replace(/\s+/g, '_')}_${activeCandidate.passportNumber || 'Dossier'}.zip`;
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      showToast(`Dossier package "${zipName}" downloaded successfully!`, 'success');
    } catch (error) {
      console.error('Failed to export dossier ZIP:', error);
      showToast('Failed to generate ZIP export. Please try again.', 'error');
    } finally {
      setIsExportingZip(false);
    }
  };

  // Password Reset Email Dispatch
  const handleSendPasswordReset = async () => {
    setIsSendingPasswordReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(activeCandidate.email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      showToast(`Password reset instructions emailed to ${activeCandidate.email}.`, 'success');
    } catch (err) {
      console.error('Password reset email error:', err);
      showToast(err instanceof Error ? err.message : 'Failed to dispatch password reset email.', 'error');
    } finally {
      setIsSendingPasswordReset(false);
    }
  };

  // Account Hold & Reactivation
  const handleConfirmAccountHold = async () => {
    if (!holdReason.trim()) {
      showToast('Please provide a reason for placing account on hold.', 'error');
      return;
    }
    const ok = await rejectAccount(activeCandidate.id, holdReason.trim(), user.name);
    if (ok) {
      setIsHoldModalOpen(false);
      showToast(`Account for ${activeCandidate.name} has been placed on Administrative Hold.`, 'warning');
    }
  };

  const handleReactivateAccount = async () => {
    const ok = await approveAccount(
      activeCandidate.id,
      activeCandidate.employer?.sponsorCode || '#944135',
      activeCandidate.siriCaseOrder?.caseOrderId || `SB6-${Math.floor(100000 + Math.random() * 900000)}-2026`,
      user.name
    );
    if (ok) {
      showToast(`Account for ${activeCandidate.name} has been reactivated and unlocked.`, 'success');
    }
  };

  // Permanent Candidate Deletion
  const isDeleteConfirmed =
    deleteConfirmText.trim().toUpperCase() === 'DELETE' ||
    (Boolean(activeCandidate.passportNumber) &&
      deleteConfirmText.trim().toUpperCase() === activeCandidate.passportNumber.toUpperCase());

  const handleConfirmPermanentDelete = async () => {
    if (!isDeleteConfirmed) return;
    setIsDeletingPermanently(true);
    try {
      await deleteCandidatePermanently(activeCandidate.id);
      showToast(`Candidate "${activeCandidate.name}" and all storage files were permanently deleted.`, 'success');
      setIsPermanentDeleteModalOpen(false);
      setDeleteConfirmText('');
    } catch (err) {
      console.error('Permanent delete failed:', err);
      showToast(err instanceof Error ? err.message : 'Permanent deletion failed.', 'error');
    } finally {
      setIsDeletingPermanently(false);
    }
  };

  const globalActivity = candidates.flatMap((candidate) => candidate.auditLog.map((log) => ({ candidate, log })))
    .sort((left, right) => new Date(right.log.timestamp).getTime() - new Date(left.log.timestamp).getTime())
    .slice(0, 25);

  const funnelCounts: Record<QueueFunnelKey, number> = {
    all: candidates.length,
    needs_kyc: candidates.filter(candidateNeedsKyc).length,
    doc_issues: candidates.filter(candidateHasDocIssues).length,
    docs_pending: candidates.filter(candidateHasDocsPending).length,
    stage4: candidates.filter((candidate) => candidate.currentStage === 4).length,
    ready: candidates.filter((candidate) => candidate.currentStage >= 5).length,
  };

  const exportQueueCsv = () => {
    const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ['Name', 'Email', 'Stage', 'Account status', 'KYC status', 'Employer', 'Sponsor reference', 'Case reference'],
      ...filteredCandidates.map((candidate) => [
        candidate.name,
        candidate.email,
        candidate.currentStage,
        candidate.accountStatus,
        candidate.kycStatus,
        candidate.employer.name,
        candidate.employer.sponsorCode,
        candidate.siriCaseOrder.caseOrderId,
      ]),
    ];
    const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'private-recruitment-queue.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const PIPELINE_STEPS: { number: StageNumber; shortLabel: string }[] = [
    { number: 1, shortLabel: 'Submitted' },
    { number: 2, shortLabel: 'KYC' },
    { number: 3, shortLabel: 'Docs' },
    { number: 4, shortLabel: 'Zoom' },
    { number: 5, shortLabel: 'Visa' },
    { number: 6, shortLabel: 'Ready' },
  ];

  const getStageGuidance = (stage: StageNumber, kycStatus: KycStatus) => {
    switch (stage) {
      case 1:
        return {
          title: 'Stage 1 Intake — Initial Dossier Review',
          body: 'Candidate account has been registered. Verify sponsor allocation, confirm Case Order ID formatting, and invite the applicant to submit complete KYC details.',
          badge: 'Intake',
        };
      case 2:
        return {
          title: 'Stage 2 KYC Verification — Identity & Passport Audit',
          body:
            kycStatus === 'verified'
              ? 'Applicant identity and passport data are verified. Proceed to review supporting statutory documents in Candidate Documents.'
              : 'Cross-check passport bio-page, nationality, date of birth, and biometric photo below before granting KYC verification clearance.',
          badge: 'KYC Decision',
        };
      case 3:
        return {
          title: 'Stage 3 Statutory Dossier — Supporting Document Clearance',
          body:
            kycStatus === 'verified'
              ? 'Identity KYC is approved. Verify required supporting uploads (Europass CV, Police Clearance, Qualifications) and dispatch employer agreements before advancing to Stage 4 Zoom.'
              : 'Complete applicant KYC approval alongside statutory document review so the file can advance to Stage 4 Zoom verification.',
          badge: 'Documents',
        };
      case 4:
        return {
          title: 'Stage 4 Live Verification — Video Interview & Readiness',
          body: 'Candidate is in live Zoom identity & trade verification. Confirm video interview schedule, complete the evaluation scorecard, and verify signed agreements prior to Stage 5.',
          badge: 'Stage 4 Zoom',
        };
      case 5:
        return {
          title: 'Stage 5 Visa Processing — Consular & VFS Biometrics Clearance',
          body: 'Identity KYC and dossier vetting are verified for Stage 5 processing. Monitor VFS appointment attendance, signed authorization/fee receipts in Dispatched Docs & Payments, and SIRI case readiness.',
          badge: 'Stage 5 Visa',
        };
      case 6:
        return {
          title: 'Stage 6 Deployment Ready — Pre-Departure Cleared',
          body: 'Candidate has cleared Stage 5 consular/visa steps and is ready for employer onboarding and travel mobilization. Archive final copies or export the full dossier ZIP.',
          badge: 'Stage 6 Ready',
        };
    }
  };

  const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  const activeKycBadge = getKycBadge(activeCandidate);
  const activeDocIssueBadge = activeCandidate.documents.some(
    (d) => !(d.category === 'admin_dispatched' || d.isDispatchedByAdmin) && (d.status === 'rejected' || d.status === 'flagged')
  );
  const dispatchedPendingCount = dispatchedDocs.filter((d) => d.status === 'signed_pending_review').length;

  const commandNavbar = (
    <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-3">
      {/* Left: Mobile Drawer + Danish Flag + DMREC Admin Badge */}
      <div className="flex items-center gap-2.5 shrink-0">
        {candidates.length > 0 && (
          <button
            type="button"
            onClick={() => setIsMobileQueueOpen(true)}
            aria-label="Open candidate queue drawer"
            className={`lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusClass}`}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <div className="w-7 h-5 rounded overflow-hidden shadow-sm shrink-0 border border-slate-200 dark:border-slate-700" aria-hidden="true">
          <svg viewBox="0 0 370 280" className="w-full h-full">
            <rect width="370" height="280" fill="#c8102e" />
            <rect x="120" width="40" height="280" fill="#ffffff" />
            <rect y="120" width="370" height="40" fill="#ffffff" />
          </svg>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white tracking-tight">DMREC</span>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
            Admin
          </span>
        </div>
      </div>

      {/* Center: Global Quick Search (Ctrl+K / Cmd+K) */}
      <div className="relative flex-1 max-w-md hidden sm:block">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchInputRef}
          type="search"
          aria-label="Global candidate quick search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search name, passport, phone, or Case ID..."
          className={`w-full h-9 pl-9 pr-16 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 ${focusClass}`}
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
          Ctrl+K
        </kbd>
      </div>

      {/* Right: Sync, Activity, Notes, CSV, Theme, Log Out, + New Candidate */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {needsSeed && (
          <button
            type="button"
            onClick={() => setIsSeedFormOpen((open) => !open)}
            className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors ${focusClass}`}
          >
            <span>Seed Profiles</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleLiveSync}
          disabled={isSyncing}
          aria-label="Sync cloud data"
          title="Sync cloud data"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 ${focusClass}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-500' : ''}`} />
          <span className="hidden xl:inline">{isSyncing ? 'Syncing...' : 'Sync'}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsActivityOpen(true)}
          aria-label="Open activity timeline drawer"
          title="Activity Timeline"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusClass}`}
        >
          <Activity className="w-3.5 h-3.5 text-indigo-500" />
          <span className="hidden xl:inline">Activity</span>
        </button>

        <button
          type="button"
          onClick={() => setIsNotesOpen(true)}
          aria-label="Open coordinator notes drawer"
          title="Quick Notes"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusClass}`}
        >
          <StickyNote className="w-3.5 h-3.5 text-amber-500" />
          <span className="hidden xl:inline">Notes</span>
        </button>

        <button
          type="button"
          onClick={exportQueueCsv}
          aria-label="Export candidate queue CSV"
          title="Export CSV"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusClass}`}
        >
          <DownloadCloud className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">CSV</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          title="Toggle Theme"
          className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${focusClass}`}
        >
          {isDarkTheme ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={logout}
          aria-label="Log out"
          title="Log Out"
          className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-rose-400/60 hover:text-rose-500 transition-colors ${focusClass}`}
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setIsRegisterModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors ${focusClass}`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">+ New Candidate</span>
        </button>
      </div>
    </header>
  );

  const renderQueuePanel = (closeAfterSelect = false) => (
    <CandidateQueue
      candidates={candidates}
      filteredCandidates={filteredCandidates}
      activeCandidateId={activeCandidate.id}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      activeFunnel={activeFunnel}
      onFunnelChange={setActiveFunnel}
      funnelCounts={funnelCounts}
      selectedCountryFilter={selectedCountryFilter}
      onCountryFilterChange={setSelectedCountryFilter}
      availableCountries={availableCountries}
      selectedCandidateIds={selectedCandidateIds}
      onToggleSelectCandidate={toggleSelectCandidate}
      onSelectAllFiltered={selectAllFiltered}
      onClearSelection={clearSelection}
      onSelectCandidate={(id) => {
        selectCandidate(id);
        if (closeAfterSelect) setIsMobileQueueOpen(false);
        if (activeMobileSection === 'queue') setActiveMobileSection('overview');
      }}
      onNavigateQueue={handleNavigateQueue}
      onPrepareAndDispatch={(id) => void handlePrepareAndDispatch(id)}
      preparingCandidateId={preparingCandidateId}
      onApproveSignedPack={handleOpenApprovalModal}
      onOpenStorageFile={(path) => void handleOpenStorageFile(path)}
    />
  );

  if (!candidates.length) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        {commandNavbar}
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-6 space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                DMREC Coordinator Desk
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">No candidate records are currently available in the cloud.</p>
            </div>
            {needsSeed && (
              <button
                type="button"
                onClick={() => setIsSeedFormOpen((open) => !open)}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg bg-sky-700 hover:bg-sky-600 text-white shadow-sm transition-colors ${focusClass}`}
              >
                Seed Profiles to Supabase Cloud
              </button>
            )}
          </div>
          {needsSeed && isSeedFormOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-4 rounded-lg border border-sky-800 bg-slate-900">
              <input
                type="password"
                value={dipakSeedPassword}
                onChange={(event) => setDipakSeedPassword(event.target.value)}
                placeholder="Dipak account password"
                autoComplete="new-password"
                className={`px-3 py-2 text-xs rounded-md border border-slate-700 bg-slate-950 text-gray-100 ${focusClass}`}
              />
              <input
                type="password"
                value={nokhaSeedPassword}
                onChange={(event) => setNokhaSeedPassword(event.target.value)}
                placeholder="Nokha account password"
                autoComplete="new-password"
                className={`px-3 py-2 text-xs rounded-md border border-slate-700 bg-slate-950 text-gray-100 ${focusClass}`}
              />
              <button
                type="button"
                onClick={handleSeedCandidates}
                disabled={isSeeding}
                className={`sm:col-span-2 px-3 py-2 text-xs font-bold rounded-md bg-sky-700 hover:bg-sky-600 text-white disabled:opacity-50 ${focusClass}`}
              >
                {isSeeding ? 'Syncing profiles and documents...' : 'Create / Sync Cloud Profiles'}
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  const stageGuidance = getStageGuidance(activeCandidate.currentStage, activeCandidate.kycStatus);
  const passportValidityAlert = getPassportValidityAlert(activeCandidate);
  const slaWarningAlert = getSlaWarning(activeCandidate);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {commandNavbar}

      {/* Mobile Slide-Over Candidate Queue Drawer */}
      {isMobileQueueOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileQueueOpen(false)}
        >
          <aside
            className="w-[320px] max-w-[90vw] h-full bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 p-3 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Candidate Queue
              </span>
              <button
                type="button"
                onClick={() => setIsMobileQueueOpen(false)}
                aria-label="Close candidate queue drawer"
                className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 ${focusClass}`}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            {renderQueuePanel(true)}
          </aside>
        </div>
      )}

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 py-5 pb-24 md:pb-8 space-y-4">
        {/* Optional Seed Panel */}
        {needsSeed && isSeedFormOpen && (
          <div className="p-3 rounded-xl border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="password"
              value={dipakSeedPassword}
              onChange={(event) => setDipakSeedPassword(event.target.value)}
              placeholder="Dipak account password"
              autoComplete="new-password"
              className={`px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${focusClass}`}
            />
            <input
              type="password"
              value={nokhaSeedPassword}
              onChange={(event) => setNokhaSeedPassword(event.target.value)}
              placeholder="Nokha account password"
              autoComplete="new-password"
              className={`px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${focusClass}`}
            />
            <button
              type="button"
              onClick={handleSeedCandidates}
              disabled={isSeeding}
              className={`sm:col-span-2 px-3 py-2 text-xs font-bold rounded-lg bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 ${focusClass}`}
            >
              {isSeeding ? 'Syncing profiles and documents...' : 'Create / Sync Cloud Profiles'}
            </button>
          </div>
        )}

        {/* Modern 2-Column Workspace (320px Queue + Full-Width Dossier) */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
          {/* Left Queue Sidebar: visible on desktop OR when mobile Queue tab selected */}
          <aside className={`${activeMobileSection === 'queue' ? 'block' : 'hidden'} lg:block lg:sticky lg:top-[72px]`}>
            {renderQueuePanel(false)}
          </aside>

          {/* Main Dossier Workspace */}
          <div className={`${activeMobileSection === 'queue' ? 'hidden lg:block' : 'block'} min-w-0 space-y-4`}>
            {/* Dossier Header & Connected 6-Stage Stepper Card */}
            <div>
              <DossierHeader
                candidate={activeCandidate}
                passportAlert={passportValidityAlert}
                slaAlert={slaWarningAlert}
                isExportingZip={isExportingZip}
                isPreparingPack={preparingCandidateId === activeCandidate.id}
                pendingSignedPackDoc={
                  dispatchedDocs.find(
                    (d) => d.status === 'signed_pending_review' || d.workflowStatus === 'signed'
                  ) || null
                }
                onApproveSignedPack={handleOpenApprovalModal}
                onOpenStorageFile={(path) => void handleOpenStorageFile(path)}
                onPrepareAndDispatch={() => void handlePrepareAndDispatch(activeCandidate.id, 'three_pack')}
                onPrepareAndDispatchCvOnly={() => void handlePrepareAndDispatch(activeCandidate.id, 'cv_and_cover')}
                onOpenDispatchModal={openDispatchModal}
                onAdvanceStage={handleStageAdvance}
                onOpenContractGenerator={() => setIsContractGeneratorOpen(true)}
                onSendWhatsAppAlert={handleSendWhatsAppAlert}
                onDownloadZip={handleDownloadFullDossierZip}
                onCopyCard={() => void copyCandidateCard(activeCandidate)}
                onOpenScorecardTab={() => setActiveTab('interviews')}
              />

              <div className="mt-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 p-4 shadow-sm">
                <StageStepper
                  candidate={activeCandidate}
                  onSelectStage={handleSetStage}
                  onRollback={handleStageRollback}
                  onAdvance={handleStageAdvance}
                />
              </div>
            </div>

            {/* Primary Dossier Column (Full Remaining Width) */}
            <div className="min-w-0 space-y-4">
              {/* 4 Clean Underline Tabs (1-4 Keyboard Shortcuts) */}
              <nav
                aria-label="Candidate workspace sections"
                className="flex items-center gap-5 sm:gap-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto px-1"
              >
                {([
                  ['overview', 'Overview & KYC', '1', activeCandidate.kycStatus === 'submitted' || activeCandidate.accountStatus === 'pending_approval'],
                  ['documents', `Candidate Docs (${candidateKycDocs.length})`, '2', activeDocIssueBadge || candidateKycDocs.filter((d) => d.status === 'pending' || d.status === 'signed_pending_review').length],
                  ['dispatched', 'Dispatched & Payments', '3', dispatchedPendingCount],
                  ['interviews', 'Zoom & Account', '4', activeCandidate.processMeta?.messages?.filter((m) => (m.sender === 'candidate' || m.senderRole === 'candidate') && !m.read).length || false],
                ] as [AdminTab, string, string, boolean | number][]).map(([tabKey, tabTitle, shortcutKey, badge]) => {
                  const isCurrent = activeTab === tabKey;
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => {
                        setActiveTab(tabKey);
                        if (tabKey === 'dispatched') setActiveMobileSection('dispatched');
                        else if (tabKey === 'overview') setActiveMobileSection('overview');
                      }}
                      className={`relative py-3 text-xs sm:text-sm whitespace-nowrap flex items-center gap-2 border-b-2 transition-colors ${focusClass} ${
                        isCurrent
                          ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-bold'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 font-medium'
                      }`}
                    >
                      <span>{tabTitle}</span>
                      <kbd className="hidden md:inline-block px-1.5 py-0.2 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {shortcutKey}
                      </kbd>
                      {typeof badge === 'number' && badge > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                          {badge}
                        </span>
                      )}
                      {typeof badge === 'boolean' && badge && (
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* TAB 1: OVERVIEW & KYC */}
              {activeTab === 'overview' && (
                <div className="space-y-4 animate-fade-in">
                  {/* Compact Account Verification Bar */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`p-2 rounded-lg ${
                          activeCandidate.accountStatus === 'approved'
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                        }`}
                      >
                        {activeCandidate.accountStatus === 'approved' ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      </span>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                          Account Verification
                        </h2>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                            activeCandidate.accountStatus === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : activeCandidate.accountStatus === 'pending_approval'
                              ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                          }`}
                        >
                          {['rejected', 'suspended', 'hold'].includes(activeCandidate.accountStatus)
                            ? 'On Hold'
                            : activeCandidate.accountStatus.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 xl:justify-end">
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="overview-sponsor-input" className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400 shrink-0">
                          Sponsor:
                        </label>
                        <input
                          id="overview-sponsor-input"
                          type="text"
                          value={sponsorCodeInput}
                          onChange={(e) => setSponsorCodeInput(e.target.value)}
                          placeholder="#944135"
                          className={`w-full sm:w-28 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white ${focusClass}`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="overview-case-input" className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400 shrink-0">
                          Case ID:
                        </label>
                        <input
                          id="overview-case-input"
                          type="text"
                          value={caseOrderIdInput}
                          onChange={(e) => setCaseOrderIdInput(e.target.value)}
                          placeholder="SB6-..."
                          className={`w-full sm:w-40 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white ${focusClass}`}
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleApproveAccount}
                          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-colors ${focusClass}`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Account</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            activeCandidate.accountStatus === 'approved'
                              ? setIsHoldModalOpen(true)
                              : setIsRejectAccountModalOpen(true)
                          }
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-rose-400/60 hover:text-rose-600 dark:hover:text-rose-300 flex items-center gap-1.5 transition-colors ${focusClass}`}
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Hold</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Unified Identity, Passport & KYC Verification Decision Card */}
                  <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-16 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950">
                          {activeCandidate.avatarUrl ? (
                            <img
                              src={activeCandidate.avatarUrl}
                              alt={`${activeCandidate.name} biometric avatar`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                              No photo
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <UserCheck className="w-4 h-4" />
                            <span>Applicant Identity &amp; KYC Decision</span>
                          </div>
                          <div className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                            {activeCandidate.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{activeCandidate.email}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs font-bold px-3 py-1.5 rounded-lg border uppercase tracking-wide ${activeKycBadge.badgeClass}`}>
                          {activeKycBadge.label}
                        </span>
                      </div>
                    </div>

                    {/* Clean <dl> Grid (omits empty optional N/A clutter) */}
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Passport Number</dt>
                        <dd className="text-base font-bold text-slate-900 dark:text-white font-mono mt-1">
                          {activeCandidate.passportNumber || 'Not Provided'}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Sponsor Code</dt>
                        <dd className="text-base font-bold text-slate-900 dark:text-white font-mono mt-1">
                          #{String(activeCandidate.employer?.sponsorCode || '944135').replace(/^#+/, '')}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">SIRI Case Order ID</dt>
                        <dd className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono mt-1">
                          {activeCandidate.siriCaseOrder?.caseOrderId || 'Pending Assignment'}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Mobile Phone</dt>
                        <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono mt-1">
                          {activeCandidate.phone || 'Not Provided'}
                        </dd>
                      </div>

                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Assigned Employer</dt>
                        <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                          {activeCandidate.employer?.name || 'AgroNord A/S'}
                        </dd>
                      </div>

                      {activeCandidate.nationality && activeCandidate.nationality.toLowerCase() !== 'pending' && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Nationality</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {activeCandidate.nationality}
                          </dd>
                        </div>
                      )}

                      {activeCandidate.dob && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Date of Birth</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {activeCandidate.dob}
                          </dd>
                        </div>
                      )}

                      {activeCandidate.passportExpiry && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Passport Expiry Date</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono mt-1">
                            {activeCandidate.passportExpiry}
                          </dd>
                        </div>
                      )}

                      {(extendedKyc.citizenship_number || extendedKyc.national_id_nin) && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">National ID / Citizenship No.</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 font-mono mt-1">
                            {extendedKyc.citizenship_number || extendedKyc.national_id_nin}
                          </dd>
                        </div>
                      )}

                      {extendedKyc.father_name && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Father&apos;s Name</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {extendedKyc.father_name}
                          </dd>
                        </div>
                      )}

                      {extendedKyc.mother_name && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Mother&apos;s Name</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {extendedKyc.mother_name}
                          </dd>
                        </div>
                      )}

                      {(extendedKyc.education_level || extendedKyc.work_experience_years) && (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Education &amp; Experience</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {[
                              extendedKyc.education_level,
                              extendedKyc.work_experience_years ? `${extendedKyc.work_experience_years} yrs` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </dd>
                        </div>
                      )}

                      {activeCandidate.permanentAddress && (
                        <div className="sm:col-span-2 lg:col-span-3">
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Permanent Residential Address</dt>
                          <dd className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {activeCandidate.permanentAddress}
                          </dd>
                        </div>
                      )}

                      {(extendedKyc.work_skills_summary || activeCandidate.workExperienceSummary) && (
                        <div className="sm:col-span-2 lg:col-span-3">
                          <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Work Experience &amp; Skills Summary</dt>
                          <dd className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mt-1">
                            {extendedKyc.work_skills_summary || activeCandidate.workExperienceSummary}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {activeCandidate.kycNote && (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                        <strong className="text-amber-900 dark:text-amber-100">KYC Coordinator Feedback:</strong> {activeCandidate.kycNote}
                      </div>
                    )}

                    {/* Stage-Aware Dynamic Guidance Copy */}
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {stageGuidance.title}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                          {stageGuidance.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {stageGuidance.body}
                      </p>
                    </div>

                    {/* Quick Rejection Presets + Primary KYC Verification Actions */}
                    <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase mr-1">
                          Quick Correction Presets:
                        </span>
                        {['Blurry ID', 'Expired Passport', 'Europass CV Required', 'Name / DOB Mismatch'].map((reason) => (
                          <button
                            key={reason}
                            type="button"
                            onClick={() => {
                              setKycRejectionNote(reason);
                              setIsRejectKycModalOpen(true);
                            }}
                            className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-rose-400/60 hover:text-rose-600 dark:hover:text-rose-300 transition-colors ${focusClass}`}
                          >
                            {reason}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => void copyCandidateCard(activeCandidate)}
                          className={`px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors ${focusClass}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy WhatsApp Card</span>
                        </button>

                        <div className="flex items-center gap-2.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setIsRejectKycModalOpen(true)}
                            className={`px-4 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5 transition-colors ${focusClass}`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                            <span>Flag / Reject KYC</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleApproveKyc}
                            className={`px-5 py-2 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-colors ${focusClass}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve KYC Clearance</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* TAB 2: CANDIDATE DOCUMENTS (KYC / STATUTORY FILES) */}
              {activeTab === 'documents' && (
                <div className="bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4 animate-fade-in">
              {/* TAB 2: CANDIDATE DOCUMENTS LIST */}
                    <div className="flex flex-col md:flex-row gap-4 items-start">
                      {/* Sub-pane A: Candidate Documents List */}
                      <div className="w-full md:w-80 shrink-0 space-y-2.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 pr-0 md:pr-4 pb-4 md:pb-0">
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                          <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                            Candidate KYC Files ({candidateKycDocs.length})
                          </span>
                          <button
                            type="button"
                            onClick={openDispatchModal}
                            className={`text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline rounded px-1 ${focusClass}`}
                          >
                            + Dispatch Doc
                          </button>
                        </div>

                        {/* Compact Bulk Select & Approve Action Bar */}
                        {candidateKycDocs.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={allPendingDocsSelected}
                                  disabled={pendingKycDocs.length === 0 || isBulkVerifyingDocs}
                                  onChange={toggleSelectAllPendingKycDocs}
                                  className={`w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer disabled:opacity-40 ${focusClass}`}
                                />
                                <span>Select All</span>
                                {pendingKycDocs.length > 0 && (
                                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                    ({pendingKycDocs.length} pending)
                                  </span>
                                )}
                              </label>

                              {pendingKycDocs.length > 0 && !isConfirmVerifyAllOpen && (
                                <button
                                  type="button"
                                  disabled={isBulkVerifyingDocs}
                                  onClick={() => setIsConfirmVerifyAllOpen(true)}
                                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1 transition-colors disabled:opacity-50 ${focusClass}`}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Verify All Docs ({pendingKycDocs.length})</span>
                                </button>
                              )}
                            </div>

                            {selectedKycDocIds.size > 0 && (
                              <button
                                type="button"
                                disabled={isBulkVerifyingDocs}
                                onClick={() => void handleBulkApproveSelectedDocs()}
                                className={`w-full py-1.5 px-2.5 text-[11px] font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${focusClass}`}
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                <span>
                                  {isBulkVerifyingDocs
                                    ? 'Verifying Selected...'
                                    : `Approve Selected (${selectedKycDocIds.size})`}
                                </span>
                              </button>
                            )}

                            {isConfirmVerifyAllOpen && (
                              <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
                                <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                                  Verify all {pendingKycDocs.length} unverified candidate documents?
                                </p>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBulkVerifyingDocs}
                                    onClick={() => void handleVerifyAllPendingDocs()}
                                    className={`flex-1 py-1 px-2 text-[11px] font-bold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 ${focusClass}`}
                                  >
                                    {isBulkVerifyingDocs ? 'Verifying...' : 'Confirm Verify All'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBulkVerifyingDocs}
                                    onClick={() => setIsConfirmVerifyAllOpen(false)}
                                    className={`py-1 px-2.5 text-[11px] font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 ${focusClass}`}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="space-y-1.5 max-h-[550px] overflow-y-auto pr-1 custom-scrollbar">
                          {candidateKycDocs.map((d) => {
                            const isDocActive = d.id === (activeDoc?.id || '');
                            const isChecked = selectedKycDocIds.has(d.id);
                            return (
                              <div
                                key={d.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedDocId(d.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSelectedDocId(d.id);
                                  }
                                }}
                                className={`p-2.5 rounded-xl border transition-all cursor-pointer ${focusClass} ${
                                  isDocActive
                                    ? 'bg-indigo-50/70 dark:bg-slate-800 border-indigo-300 dark:border-slate-600 border-l-4 border-l-indigo-600 dark:border-l-indigo-400'
                                    : 'bg-slate-50/60 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      aria-label={`Select ${d.title}`}
                                      onChange={() => {}}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleSelectKycDoc(d.id);
                                      }}
                                      className={`mt-0.5 w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer shrink-0 ${focusClass}`}
                                    />
                                    <div className="min-w-0">
                                      <span className="font-bold text-xs text-slate-900 dark:text-white block truncate">
                                        {d.title}
                                      </span>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 truncate">
                                        {d.docId} &middot; {d.authority}
                                      </div>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                                      d.status === 'verified'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                        : d.status === 'signed_pending_review'
                                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                                        : d.status === 'rejected'
                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    }`}
                                  >
                                    {d.status}
                                  </span>
                                </div>

                                {d.signatureDataUrl && (
                                  <div className="mt-1.5 pl-5 flex items-center gap-1 text-[9px] text-emerald-600 dark:text-emerald-400 font-medium">
                                    <CheckCircle className="w-3 h-3" />
                                    <span>Candidate Signed</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {candidateKycDocs.length === 0 && (
                            <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                              No candidate documents uploaded yet.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Sub-pane B: Document Inspector */}
                      <div className="flex-1 min-w-0 space-y-3">
                        {activeDoc ? (
                          <div className="space-y-3">
                            {/* Inspector Top Controls */}
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                              <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                  {activeDoc.title}
                                </h3>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                                  ID: {activeDoc.docId} &middot; Issuer: {activeDoc.authority} &middot; Category: {activeDoc.category}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                                <div className="flex items-center gap-1 mr-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <button
                                    type="button"
                                    onClick={() => setZoomLevel(Math.max(50, zoomLevel - 15))}
                                    aria-label="Zoom out document preview"
                                    title="Zoom Out"
                                    className={`p-1 rounded text-slate-600 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 ${focusClass}`}
                                  >
                                    <ZoomOut className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="text-[10px] font-mono font-bold px-1 text-slate-700 dark:text-slate-200">{zoomLevel}%</span>
                                  <button
                                    type="button"
                                    onClick={() => setZoomLevel(Math.min(200, zoomLevel + 15))}
                                    aria-label="Zoom in document preview"
                                    title="Zoom In"
                                    className={`p-1 rounded text-slate-600 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 ${focusClass}`}
                                  >
                                    <ZoomIn className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRotationAngle((rotationAngle + 90) % 360)}
                                    aria-label="Rotate document preview 90 degrees"
                                    title="Rotate 90deg"
                                    className={`p-1 rounded text-slate-600 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 ${focusClass}`}
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setIsLightboxOpen(true)}
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 ${focusClass}`}
                                >
                                  <Maximize2 className="w-3.5 h-3.5 text-indigo-500" />
                                  <span className="hidden sm:inline">Split-View</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveDocForFullPreview(activeDoc)}
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 ${focusClass}`}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(activeDoc)}
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 ${focusClass}`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>PDF</span>
                                </button>
                              </div>
                            </div>

                            {/* Document Content Display Box */}
                            <div className="relative border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-950/70 min-h-[260px] max-h-[460px] overflow-auto custom-scrollbar flex flex-col justify-between">
                              <div
                                style={{
                                  transform: `scale(${zoomLevel / 100}) rotate(${rotationAngle}deg)`,
                                  transformOrigin: 'top center',
                                  transition: 'transform 0.2s ease',
                                }}
                                className="space-y-3"
                              >
                                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                                  <div>
                                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                                      {activeDoc.title}
                                    </span>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                      File: {activeDoc.filename}
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase ${
                                      activeDoc.status === 'verified'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                        : activeDoc.status === 'signed_pending_review'
                                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                                        : activeDoc.status === 'rejected'
                                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    }`}
                                  >
                                    {activeDoc.status}
                                  </span>
                                </div>

                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {activeDoc.body ||
                                    `Official statutory document record issued under Danish Green Sector labor agreements. File: ${activeDoc.filename}`}
                                </p>

                                {activeDoc.fileUrl && (
                                  /\.(pdf|html?)($|\?)/i.test(activeDoc.filename) || activeDoc.fileType === 'application/pdf'
                                    ? <iframe title={`${activeDoc.title} preview`} src={activeDoc.fileUrl} className="mt-3 h-80 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white" />
                                    : <img src={activeDoc.fileUrl} alt={`${activeDoc.title} uploaded file`} className="mt-3 max-h-80 max-w-full rounded-xl border border-slate-200 dark:border-slate-700 object-contain mx-auto" />
                                )}

                                {activeDoc.signatureDataUrl && (
                                  <div className="mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3">
                                    <div>
                                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200 block">
                                        Candidate Electronic Signature Attached
                                      </span>
                                      <span className="text-[10px] text-emerald-700 dark:text-slate-300">
                                        Signer: {activeDoc.signerLegalName || activeCandidate.name} &middot; Date: {activeDoc.signedAt ? new Date(activeDoc.signedAt).toLocaleString() : 'Recent'}
                                      </span>
                                    </div>
                                    <div className="p-1 bg-white rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                                      <img
                                        src={activeDoc.signatureDataUrl}
                                        alt="Signature"
                                        className="max-h-8 object-contain"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Inspector Bottom Action Controls */}
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Preset:</span>
                                {['Blurry Scan', 'Missing Signature', 'Expired Document'].map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => {
                                      setRejectDocReason('custom');
                                      setCustomRejectDocReason(chip);
                                      setIsRejectDocModalOpen(true);
                                    }}
                                    className={`px-2 py-0.5 text-[10px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors ${focusClass}`}
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-2 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => setIsRejectDocModalOpen(true)}
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors ${focusClass}`}
                                >
                                  Reject / Re-upload
                                </button>
                                <button
                                  type="button"
                                  disabled={isVerifyingSingleDoc || isBulkVerifyingDocs}
                                  onClick={() => void handleVerifyDocument()}
                                  className={`px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 ${focusClass}`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isVerifyingSingleDoc ? 'Verifying...' : 'Verify Document'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-12 text-xs text-slate-500 dark:text-slate-400">
                            No document selected.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: DISPATCHED DOCS & PAYMENTS */}
                {activeTab === 'dispatched' && (
                  <div className="space-y-4 animate-fade-in">
                    <AdminCaseTools
                      candidate={activeCandidate}
                      actor={user.name}
                      activeTab="dispatched"
                      onOpenDispatchModal={openDispatchModal}
                    />
                  </div>
                )}

                {/* TAB 4: INTERVIEWS & ACCOUNT */}
                {activeTab === 'interviews' && (
                  <div className="space-y-5 animate-fade-in">
                    <AdminCaseTools candidate={activeCandidate} actor={user.name} activeTab="interviews" />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Account Access Controls */}
                      <div className="bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                        <div className="border-b border-slate-200 dark:border-slate-800 pb-2 flex items-center justify-between">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                            <Key className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Account &amp; Security Controls</span>
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase border ${
                              activeCandidate.accountStatus === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : activeCandidate.accountStatus === 'pending_approval'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                            }`}
                          >
                            {['rejected', 'suspended', 'hold'].includes(activeCandidate.accountStatus)
                              ? 'On Hold / Suspended'
                              : activeCandidate.accountStatus}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase block font-semibold">Registered Email</span>
                            <span className="font-mono text-slate-900 dark:text-slate-100">{activeCandidate.email}</span>
                          </div>

                          {activeCandidate.accountRejectionReason && activeCandidate.accountStatus === 'rejected' && (
                            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                              <strong>Administrative Hold Reason:</strong> {activeCandidate.accountRejectionReason}
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          {activeCandidate.accountStatus === 'approved' ? (
                            <button
                              type="button"
                              onClick={() => setIsHoldModalOpen(true)}
                              className={`w-full py-2 px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors ${focusClass}`}
                            >
                              <PauseCircle className="w-3.5 h-3.5 text-amber-500" />
                              <span>Put Account on Administrative Hold</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleReactivateAccount}
                              className={`w-full py-2 px-3 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 transition-colors ${focusClass}`}
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>Reactivate &amp; Unlock Portal Access</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={handleSendPasswordReset}
                            disabled={isSendingPasswordReset}
                            className={`w-full py-2 px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${focusClass}`}
                          >
                            {isSendingPasswordReset ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                            ) : (
                              <Key className="w-3.5 h-3.5 text-indigo-500" />
                            )}
                            <span>{isSendingPasswordReset ? 'Sending Reset Instructions...' : 'Send Password Reset Email'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void copyCandidateCard(activeCandidate)}
                            className={`w-full py-2 px-3 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors ${focusClass}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Onboarding Credentials Card</span>
                          </button>
                        </div>
                      </div>

                      {/* Danger Zone Card */}
                      <div className="bg-rose-50/50 dark:bg-rose-950/20 rounded-xl p-4 sm:p-5 border border-rose-200 dark:border-rose-900/50 shadow-sm space-y-3 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <h3 className="text-xs font-bold uppercase tracking-wider">
                              Danger Zone &middot; Irreversible
                            </h3>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Permanently delete this candidate from Supabase Cloud Storage, database tables, and authentication records.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsPermanentDeleteModalOpen(true)}
                          className={`w-full py-2.5 px-3 text-xs font-bold rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-100/70 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 hover:bg-rose-200 dark:hover:bg-rose-900/70 flex items-center justify-center gap-1.5 transition-colors ${focusClass}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Candidate Permanently</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeMobileSection={activeMobileSection}
        pendingDispatchedCount={dispatchedPendingCount}
        onSelectQueue={() => setActiveMobileSection('queue')}
        onSelectOverview={() => {
          setActiveMobileSection('overview');
          setActiveTab('overview');
        }}
        onSelectDispatched={() => {
          setActiveMobileSection('dispatched');
          setActiveTab('dispatched');
        }}
        onOpenDispatch={openDispatchModal}
      />

      {/* Slide-Over Activity Timeline Drawer */}
      <ActivityDrawer
        isOpen={isActivityOpen}
        onClose={() => setIsActivityOpen(false)}
        activeCandidate={activeCandidate}
        globalActivity={globalActivity}
        onSelectCandidate={(id) => {
          selectCandidate(id);
          setActiveMobileSection('overview');
        }}
      />

      {/* Slide-Over Coordinator Quick Notes Drawer */}
      <NotesDrawer
        isOpen={isNotesOpen}
        onClose={() => setIsNotesOpen(false)}
        candidate={activeCandidate}
        priority={crmPriority}
        onPriorityChange={setCrmPriority}
        notes={crmNotes}
        onNotesChange={setCrmNotes}
        isSaving={isSavingCrm}
        onSave={() => void handleSaveOverviewCrm()}
      />

      {/* Reject Document Modal */}
      {isRejectDocModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Reject &amp; Request Document Re-upload</span>
              </h3>
              <button
                type="button"
                aria-label="Close reject document modal"
                onClick={() => setIsRejectDocModalOpen(false)}
                className={`p-1 rounded-lg ${focusClass}`}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  1-Click Rejection Preset Chips
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {REJECTION_PRESET_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setRejectDocReason('custom');
                        setCustomRejectDocReason(chip);
                      }}
                      className="rounded border border-red-200 bg-red-50 px-2 py-1 text-[9px] font-semibold text-red-800 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Preset Rejection Feedback
                </label>
                <select
                  value={rejectDocReason}
                  onChange={(e) => setRejectDocReason(e.target.value)}
                  className="w-full p-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Blurry or illegible scan">Blurry or illegible scan</option>
                  <option value="Missing official consular stamp or seal">Missing official consular stamp or seal</option>
                  <option value="Expired validity date">Expired validity date</option>
                  <option value="Incorrect document category uploaded">Incorrect document category uploaded</option>
                  <option value="custom">Custom Reason...</option>
                </select>
              </div>

              {rejectDocReason === 'custom' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Specific Instructions for Candidate
                  </label>
                  <textarea
                    rows={3}
                    value={customRejectDocReason}
                    onChange={(e) => setCustomRejectDocReason(e.target.value)}
                    placeholder="Enter instructions..."
                    className="w-full p-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsRejectDocModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectDocumentSubmit}
                className="px-4 py-1.5 text-xs font-bold rounded bg-red-600 hover:bg-red-700 text-white shadow-sm"
              >
                Confirm Document Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Account Modal */}
      {isRejectAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Reject Account Registration</span>
              </h3>
              <button
                type="button"
                aria-label="Close reject account modal"
                onClick={() => setIsRejectAccountModalOpen(false)}
                className={`p-1 rounded-lg ${focusClass}`}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                Reason for Rejection (Displayed to Candidate)
              </label>
              <textarea
                rows={3}
                value={accountRejectionReason}
                onChange={(e) => setAccountRejectionReason(e.target.value)}
                className="w-full p-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsRejectAccountModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectAccountSubmit}
                className="px-4 py-1.5 text-xs font-bold rounded bg-red-600 hover:bg-red-700 text-white shadow-sm"
              >
                Confirm Account Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject KYC Modal */}
      {isRejectKycModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-600" />
                <span>Flag KYC Clearance for Correction</span>
              </h3>
              <button
                type="button"
                aria-label="Close reject KYC modal"
                onClick={() => setIsRejectKycModalOpen(false)}
                className={`p-1 rounded-lg ${focusClass}`}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                1-Click Rejection Presets
              </label>
              <div className="flex flex-wrap gap-1.5">
                {REJECTION_PRESET_CHIPS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setKycRejectionNote(reason)}
                    className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 transition-colors"
                  >
                    {reason}
                  </button>
                ))}
              </div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mt-2">
                Correction Instructions for Candidate
              </label>
              <textarea
                rows={3}
                value={kycRejectionNote}
                onChange={(e) => setKycRejectionNote(e.target.value)}
                className="w-full p-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsRejectKycModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectKycSubmit}
                className="px-4 py-1.5 text-xs font-bold rounded bg-red-600 hover:bg-red-700 text-white shadow-sm"
              >
                Send KYC Correction Notice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Register Modal */}
      <ManualRegisterModal
        isOpen={isRegisterModalOpen}
        onClose={() => setIsRegisterModalOpen(false)}
      />

      {/* Dispatch Document Modal */}
      <DispatchDocumentModal
        isOpen={isDispatchModalOpen}
        onClose={closeDispatchModal}
        candidate={activeCandidate}
      />

      {/* Final €15 Receipt + Signed Pack Approval & 2-Hour Zoom Scheduler Modal */}
      {(() => {
        const modalCandidate = approvalModalTarget
          ? candidates.find((c) => c.id === approvalModalTarget.candidateId) || activeCandidate
          : activeCandidate;
        const modalDoc = approvalModalTarget
          ? modalCandidate.documents.find((d) => d.id === approvalModalTarget.docId) || null
          : null;
        return (
          <FinalApprovalZoomModal
            isOpen={Boolean(approvalModalTarget && modalDoc)}
            onClose={() => setApprovalModalTarget(null)}
            candidate={modalCandidate}
            doc={modalDoc}
            onConfirm={handleConfirmFinalApproval}
          />
        );
      })()}

      {/* Full Document Preview Modal */}
      <DocPreviewModal
        doc={activeDocForFullPreview}
        candidate={activeCandidate}
        showKycComparison
        isOpen={!!activeDocForFullPreview}
        onClose={() => setActiveDocForFullPreview(null)}
      />

      {/* Official Statutory Contract & Document Generator */}
      <OfficialContractGeneratorModal
        isOpen={isContractGeneratorOpen}
        onClose={() => setIsContractGeneratorOpen(false)}
        candidate={activeCandidate}
        actor={user.name}
      />

      {/* Lightbox Split-View Document & KYC Inspector */}
      <LightboxSplitInspectorModal
        isOpen={isLightboxOpen}
        onClose={() => setIsLightboxOpen(false)}
        document={activeDoc}
        candidate={activeCandidate}
        onVerify={async (docId) => {
          const docTitle = activeCandidate.documents.find((d) => d.id === docId)?.title || activeDoc?.title || 'Document';
          const res = await verifyDocument(activeCandidate.id, docId, user.name);
          if (!res.verified) return;
          if (res.emailSent) {
            showToast(`Document "${docTitle}" verified & notification email sent.`, 'success');
          } else {
            showToast(
              `Document "${docTitle}" marked as Verified (email notice skipped: ${res.emailError || 'unavailable'}).`,
              'success'
            );
          }
        }}
        onReject={async (docId, reason) => {
          const ok = await rejectDocument(activeCandidate.id, docId, reason, user.name);
          if (ok) {
            showToast(`Document rejected and flagged for re-upload.`, 'warning');
          }
        }}
      />

      {/* Account Hold Modal */}
      {isHoldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600">
                  <PauseCircle className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Place Account On Administrative Hold
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close administrative hold modal"
                onClick={() => setIsHoldModalOpen(false)}
                className={`text-slate-400 hover:text-slate-600 p-1 rounded-lg ${focusClass}`}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Placing <strong>{activeCandidate.name}</strong>&apos;s account on hold will suspend portal access and send a notification dispatch to the applicant.
            </p>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                Administrative Reason
              </label>
              <textarea
                rows={3}
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="State reason for placing account on hold..."
                className="w-full p-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsHoldModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAccountHold}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white shadow-sm flex items-center gap-1.5"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Apply Administrative Hold</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Candidate Deletion Modal */}
      {isPermanentDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-red-300 dark:border-red-900/60 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-red-100 dark:border-red-900/40 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400">
                  <Trash2 className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-red-950 dark:text-red-100">
                    Permanent Candidate Deletion
                  </h3>
                  <p className="text-xs text-red-700/80 dark:text-red-300/70">
                    Irreversible Cloud Storage, Database &amp; Auth RPC Removal
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close permanent deletion modal"
                onClick={() => {
                  setIsPermanentDeleteModalOpen(false);
                  setDeleteConfirmText('');
                }}
                className={`text-slate-400 hover:text-slate-600 p-1 rounded-lg ${focusClass}`}
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs text-red-900 dark:text-red-200 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Warning: This destructive operation cannot be undone.</span>
              </div>
              <p className="text-[11px] leading-relaxed text-red-800 dark:text-red-300">
                All uploaded passport scans, certificates, digital signatures, notifications, audit trails, and authentication credentials for this candidate will be purged permanently from Supabase Cloud Storage (<code>dossier-documents/{activeCandidate.id}/*</code>) and PostgreSQL records.
              </p>
            </div>

            <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-white/5">
                <span className="text-slate-500">Legal Full Name:</span>
                <strong className="text-slate-800 dark:text-slate-200">{activeCandidate.name}</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-white/5">
                <span className="text-slate-500">Registered Email:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{activeCandidate.email}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60 dark:border-white/5">
                <span className="text-slate-500">Passport Number:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{activeCandidate.passportNumber}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Storage Files in Vault:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">{activeCandidate.documents.length} files will be deleted</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Type <span className="font-mono text-red-600 font-extrabold">DELETE</span> or passport number <span className="font-mono text-red-600 font-extrabold">{activeCandidate.passportNumber}</span> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={`Type DELETE or ${activeCandidate.passportNumber}`}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setIsPermanentDeleteModalOpen(false);
                  setDeleteConfirmText('');
                }}
                disabled={isDeletingPermanently}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPermanentDelete}
                disabled={!isDeleteConfirmed || isDeletingPermanently}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5 transition-colors"
              >
                {isDeletingPermanently ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Purging Records...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Permanent Deletion</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Multi-Select Bulk Actions Bar */}
      {selectedCandidateIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 dark:bg-slate-800/95 text-white backdrop-blur-md px-5 py-3 rounded-2xl shadow-2xl border border-white/10 flex items-center gap-4 text-xs animate-fade-in">
          <div className="flex items-center gap-2 pr-3 border-r border-white/10">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-bold">
              {selectedCandidateIds.size} Candidate{selectedCandidateIds.size > 1 ? 's' : ''} Selected
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsBulkNoticeModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/20 transition-all"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Bulk Dispatch Notice</span>
          </button>
          <button
            type="button"
            onClick={handleBulkExportSelectedCsv}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1.5 transition-all border border-white/10"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            <span>Export Selected CSV</span>
          </button>
          <button
            type="button"
            onClick={clearSelection}
            aria-label="Clear selected candidates"
            className={`p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors ${focusClass}`}
            title="Clear Selection"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bulk Notification Dispatch Modal */}
      {isBulkNoticeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-emerald-500" />
                  <span>Bulk Notification Dispatch</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sending notification to {selectedCandidateIds.size} selected candidate{selectedCandidateIds.size > 1 ? 's' : ''}.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bulk notification modal"
                onClick={() => setIsBulkNoticeModalOpen(false)}
                className={`text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg ${focusClass}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Notice Title *
                </label>
                <input
                  type="text"
                  value={bulkNoticeTitle}
                  onChange={(e) => setBulkNoticeTitle(e.target.value)}
                  placeholder="e.g. Schedule Update / Stage Notice"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Message Body *
                </label>
                <textarea
                  rows={4}
                  value={bulkNoticeMessage}
                  onChange={(e) => setBulkNoticeMessage(e.target.value)}
                  placeholder="Write the message that will appear in each applicant's candidate portal..."
                  className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
              <button
                type="button"
                onClick={() => setIsBulkNoticeModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDispatchingBulkNotice || !bulkNoticeTitle.trim() || !bulkNoticeMessage.trim()}
                onClick={handleBulkDispatchNotice}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-md disabled:opacity-50 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isDispatchingBulkNotice ? 'Dispatching...' : `Dispatch to ${selectedCandidateIds.size}`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
