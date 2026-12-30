'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import {
  CandidateRecord,
  DocumentRecord,
  DocumentStatus,
  StageNumber,
  KycStatus,
  AccountStatus,
  AuditLogEntry,
  NotificationItem,
  NewCandidateInput,
  NepalKycDetails,
  CandidateProcessMetadata,
  ServiceFeeTransaction,
  VideoInterviewSchedule,
  ApplicationCenterSchedule,
  AdminCrmMetadata,
  DirectCoordinatorMessage,
  CandidateEvaluationScorecard,
  InterviewPreparationChecklist,
  DispatchedWorkflowMeta,
  DispatchedWorkflowStatus,
  StoredFileAttachment,
  SchemeType,
  CandidateCvApplicationData,
} from '@/types';
import { prepareUploadFile } from '@/utils/imageCompression';
import { generateSeparateOnboardingPdfPack, generateCvAndCoverLetterPack } from '@/lib/documentTemplates';
import { useToast } from '@/context/ToastContext';
import { INITIAL_CANDIDATES } from '@/data/mockUsers';
import {
  buildCandidateStoragePath,
  createEphemeralSupabaseClient,
  getSignedDocumentUrl,
  supabase,
} from '@/lib/supabase';

interface PortalStoreContextType {
  candidates: CandidateRecord[];
  selectedCandidateId: string;
  selectedCandidate: CandidateRecord | null;
  isInitialized: boolean;
  adminCrmMetadata: Record<string, AdminCrmMetadata>;
  saveAdminCrmMetadata: (candidateId: string, metadata: AdminCrmMetadata) => Promise<void>;
  refreshStore: () => Promise<void>;
  sendDirectMessage: (candidateId: string, messageText: string, sender: 'candidate' | 'coordinator', senderName?: string) => Promise<void>;
  markMessagesAsRead: (candidateId: string, reader: 'candidate' | 'coordinator') => Promise<void>;
  saveCandidateEvaluation: (candidateId: string, evaluation: CandidateEvaluationScorecard, evaluatorName?: string) => Promise<void>;
  savePrepChecklist: (candidateId: string, checklist: InterviewPreparationChecklist) => Promise<void>;
  bulkSendNotification: (candidateIds: string[], title: string, message: string, actor?: string) => Promise<void>;
  submitServiceFeeReceipt: (candidateId: string, file: File, transaction: ServiceFeeTransaction) => Promise<void>;
  reviewServiceFeeReceipt: (candidateId: string, approved: boolean, reason?: string, actor?: string) => Promise<void>;
  updateCandidateAgencyDetails: (candidateId: string, details: { balance?: string; status?: string; sponsorCode?: string; caseOrderId?: string; employerName?: string }, actor?: string) => Promise<void>;
  updateCandidateProcessMeta: (candidateId: string, metadata: Partial<CandidateProcessMetadata>, actor?: string) => Promise<void>;
  sendCandidateNotification: (candidateId: string, title: string, message: string, actor?: string) => Promise<void>;
  createAgencyDocument: (candidateId: string, title: string, html: string, requiresSignature: boolean, actor?: string) => Promise<void>;
  uploadCandidateAvatar: (candidateId: string, file: File) => Promise<void>;
  uploadCoreDocument: (candidateId: string, name: string, category: string, file: File, existingDocumentId?: string) => Promise<void>;
  dispatchWorkflowDocument: (
    candidateId: string,
    title: string,
    purpose: string,
    files: File | File[],
    payment?: { amount: number; currency: 'EUR' | 'NPR' | 'USD' } | null,
    actor?: string,
    documentKind?: 'onboarding_signature_pack' | 'standard'
  ) => Promise<void>;
  prepareAndDispatchOnboardingPack: (
    candidateId: string,
    actor?: string
  ) => Promise<{ dispatched: boolean; emailSent: boolean; emailError?: string; error?: string }>;
  prepareAndDispatchCvCoverLetterPack: (
    candidateId: string,
    actor?: string
  ) => Promise<{ dispatched: boolean; emailSent: boolean; emailError?: string; error?: string }>;
  submitCvApplication: (
    candidateId: string,
    formData: Omit<CandidateCvApplicationData, 'submittedAt' | 'cvPhotoStoragePath'>,
    photoFile?: File | null
  ) => Promise<{ submitted: boolean; cvPhotoUrl?: string; error?: string }>;
  submitDispatchedDocResponse: (
    candidateId: string,
    docId: string,
    signedFiles: File | File[],
    receiptFile?: File | null,
    transactionRef?: string,
    extraMeta?: Partial<DispatchedWorkflowMeta>
  ) => Promise<void>;
  signAndSubmitOnboardingPack: (
    candidateId: string,
    docId: string,
    payload: {
      signedCvFile: File;
      signedCoverLetterFile: File;
      signedSponsorLetterFile: File;
      paymentReceiptFile: File;
      transactionRef?: string;
      confirmationAccepted?: boolean;
    }
  ) => Promise<{ signed: boolean; emailSent: boolean; emailError?: string; error?: string }>;
  approveAndScheduleZoom: (
    candidateId: string,
    docId: string,
    params: {
      approvedAt: string;
      zoomScheduledAt: string;
      zoomLink: string;
    },
    actor?: string
  ) => Promise<{ approved: boolean; emailSent: boolean; emailError?: string; error?: string }>;
  reviewDispatchedDocument: (
    candidateId: string,
    docId: string,
    approved: boolean,
    rejectionReason?: string,
    actor?: string
  ) => Promise<{ emailPromise?: Promise<{ emailSent: boolean; emailError?: string }> }>;
  deleteDispatchedDocument: (documentId: string, actor?: string) => Promise<void>;
  selectCandidate: (id: string) => void;
  deleteCandidatePermanently: (candidateId: string) => Promise<void>;
  approveAccount: (
    candidateId: string,
    sponsorCode?: string,
    caseOrderId?: string,
    actor?: string
  ) => Promise<boolean>;
  rejectAccount: (candidateId: string, reason: string, actor?: string) => Promise<boolean>;
  verifyDocument: (
    candidateId: string,
    docId: string,
    actor?: string
  ) => Promise<{ verified: boolean; emailSent: boolean; emailError?: string; error?: string }>;
  bulkVerifyDocuments: (
    candidateId: string,
    docIds: string[],
    actor?: string
  ) => Promise<{ verifiedCount: number; error?: string }>;
  rejectDocument: (
    candidateId: string,
    docId: string,
    reason: string,
    actor?: string
  ) => Promise<boolean>;
  reuploadDocument: (
    candidateId: string,
    docId: string,
    fileData: string,
    fileName: string,
    fileType?: string
  ) => void;
  dispatchAdminDocument: (
    candidateId: string,
    title: string,
    category: string,
    body: string,
    requiresSignature: boolean,
    fileData?: string,
    actor?: string
  ) => void;
  signDocument: (
    candidateId: string,
    docId: string,
    signatureDataUrl: string,
    legalName: string
  ) => void;
  approveKyc: (candidateId: string, actor?: string) => Promise<boolean>;
  rejectKyc: (candidateId: string, note: string, actor?: string) => Promise<boolean>;
  updateCandidateKyc: (candidateId: string, data: Partial<CandidateRecord>) => Promise<void>;
  setCandidateStage: (
    candidateId: string,
    stage: StageNumber,
    actor?: string
  ) => { success: boolean; reason?: string };
  registerCandidate: (data: NewCandidateInput, useEphemeralClient?: boolean) => Promise<CandidateRecord>;
  completeOtpRegistration: (params: {
    userId: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    nationality?: string;
    scheme?: SchemeType;
  }) => Promise<void>;
  markNotificationRead: (candidateId: string, notifId: string) => void;
  markAllNotificationsRead: (candidateId: string) => void;
  saveCandidateSignature: (candidateId: string, signatureDataUrl: string) => void;
  toggleChecklistItem: (candidateId: string, checkId: string) => void;
  getCandidateById: (id: string) => CandidateRecord | undefined;
  getCandidateByEmail: (email: string) => CandidateRecord | undefined;
}

const PortalStoreContext = createContext<PortalStoreContextType | undefined>(undefined);

interface DbCandidateRow {
  id: string;
  email: string;
  full_name?: string | null;
  role?: string | null;
  account_status: AccountStatus;
  kyc_status: KycStatus;
  kyc_note?: string | null;
  avatar_url?: string | null;
  current_stage?: number | null;
  passport_number?: string | null;
  passport_expiry?: string | null;
  dob?: string | null;
  nationality?: string | null;
  address?: string | null;
  phone?: string | null;
  scheme?: SchemeType | null;
  sponsor_code?: string | null;
  case_order_id?: string | null;
  employer_name?: string | null;
  denbar_balance?: string | number | null;
  subscription_status?: string | null;
  gender?: string | null;
  created_at?: string | null;
}

interface DbDocumentRow {
  id: string;
  candidate_id: string;
  name: string;
  category?: string | null;
  direction?: string | null;
  requires_signature?: boolean | null;
  status: string;
  rejection_reason?: string | null;
  storage_path?: string | null;
  signature_data?: string | null;
  uploaded_at?: string | null;
}

interface DbNotificationRow {
  id: string;
  candidate_id: string;
  created_at: string;
  title: string;
  message: string;
  is_read?: boolean | null;
}

interface DbAuditLogRow {
  id: string;
  candidate_id: string;
  created_at: string;
  actor: string;
  action: string;
  details: string;
}

const serializeKycNote = (candidate: CandidateRecord) => JSON.stringify({
  schema: 'siri_kyc_v1',
  rejectionNote: candidate.kycNote || '',
  extended: candidate.extendedKyc || {},
  process: Object.fromEntries(Object.entries(candidate.processMeta || {}).filter(
    ([key]) => key !== 'coordinatorNotes' && key !== 'priority'
  )),
});

const parseKycNote = (rawValue: unknown): { rejectionNote: string; extended: Partial<NepalKycDetails>; process: CandidateProcessMetadata } => {
  if (typeof rawValue !== 'string' || !rawValue) return { rejectionNote: '', extended: {}, process: {} };
  try {
    const parsed = JSON.parse(rawValue);
    if (parsed?.schema === 'siri_kyc_v1') {
      return {
        rejectionNote: typeof parsed.rejectionNote === 'string' ? parsed.rejectionNote : '',
        extended: parsed.extended && typeof parsed.extended === 'object' ? parsed.extended : {},
        process: parsed.process && typeof parsed.process === 'object'
          ? Object.fromEntries(Object.entries(parsed.process).filter(([key]) => key !== 'coordinatorNotes' && key !== 'priority'))
          : {},
      };
    }
  } catch {
    return { rejectionNote: rawValue, extended: {}, process: {} };
  }
  return { rejectionNote: rawValue, extended: {}, process: {} };
};

const toUiDocumentStatus = (status: string): DocumentRecord['status'] => {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'awaiting_signature') return 'action_required';
  if (normalized === 'signed_pending_review') return 'signed_pending_review';
  if (normalized === 'rejected') return 'rejected';
  if (normalized === 'verified' || normalized === 'approved') return 'verified';
  return 'pending';
};

const toDatabaseDocumentStatus = (document: DocumentRecord) => {
  if (document.status === 'verified') return 'verified';
  if (document.status === 'rejected' || document.status === 'flagged') return 'rejected';
  if (document.status === 'signed_pending_review') return 'signed_pending_review';
  if (document.status === 'action_required' && document.requiresSignature) return 'awaiting_signature';
  return 'pending';
};

const toCandidateRow = (candidate: CandidateRecord) => ({
  id: candidate.id,
  email: candidate.email,
  full_name: candidate.name,
  role: 'candidate',
  account_status: candidate.accountStatus,
  kyc_status: candidate.kycStatus,
  kyc_note: serializeKycNote(candidate),
  avatar_url: candidate.avatarStoragePath || null,
  current_stage: candidate.currentStage,
  passport_number: candidate.passportNumber,
  passport_expiry: candidate.passportExpiry || null,
  dob: candidate.dob,
  nationality: candidate.nationality,
  address: candidate.permanentAddress,
  phone: candidate.phone,
  scheme: candidate.schemeType || null,
  sponsor_code: candidate.employer?.sponsorCode || null,
  case_order_id: candidate.siriCaseOrder?.caseOrderId || null,
  employer_name: candidate.employer?.name || null,
  denbar_balance: candidate.denbarAccount?.amount?.replace(/[^0-9.]/g, '') || null,
  subscription_status: candidate.actionRequired?.subscription || candidate.denbarAccount?.status || null,
});

const toDocumentRow = (candidateId: string, document: DocumentRecord, storagePath?: string) => ({
  candidate_id: candidateId,
  name: document.title || document.name || document.filename,
  category: document.category || 'General',
  direction: document.isDispatchedByAdmin ? 'admin_dispatched' : 'candidate_upload',
  requires_signature: Boolean(document.requiresSignature),
  status: toDatabaseDocumentStatus(document),
  rejection_reason: document.rejectionReason || null,
  storage_path: storagePath || document.storagePath || null,
  signature_data: document.workflowMeta
    ? JSON.stringify(document.workflowMeta)
    : document.transactionDetails
    ? JSON.stringify(document.transactionDetails)
    : document.signatureDataUrl || null,
  uploaded_at: document.uploadedAt || new Date().toISOString(),
});

const uploadDocumentData = async (
  candidateId: string,
  fileName: string,
  fileData?: string,
  isAdminUpload = false,
  pathPrefix = ''
) => {
  if (!fileData) return undefined;
  const blob = fileData.startsWith('data:')
    ? await (await fetch(fileData)).blob()
    : new Blob([Uint8Array.from(atob(fileData), (character) => character.charCodeAt(0))]);
  const storagePath = buildCandidateStoragePath(candidateId, fileName, isAdminUpload ? 'admin_' : pathPrefix);
  const { error } = await supabase.storage.from('dossier-documents').upload(storagePath, blob, {
    contentType: blob.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) throw error;
  return storagePath;
};

const persistCandidateDiff = async (previous: CandidateRecord | undefined, candidate: CandidateRecord) => {
  const { error: profileUpsertError } = await supabase
    .from('candidates')
    .upsert(toCandidateRow(candidate), { onConflict: 'id' })
    .select('id')
    .maybeSingle();
  if (profileUpsertError) throw profileUpsertError;

  const oldDocuments = new Map((previous?.documents || []).map((document) => [document.id, document]));
  for (const document of candidate.documents) {
    const oldDocument = oldDocuments.get(document.id);
    if (oldDocument && JSON.stringify(oldDocument) === JSON.stringify(document)) continue;
    const uploadedPath = document.fileData
      ? await uploadDocumentData(candidate.id, document.filename, document.fileData, document.isDispatchedByAdmin)
      : undefined;
    const payload = toDocumentRow(candidate.id, document, uploadedPath);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(document.id);
    const result = oldDocument && isUuid
      ? await supabase
          .from('dossier_documents')
          .update(payload)
          .eq('id', document.id)
          .eq('candidate_id', candidate.id)
          .select('id')
          .single()
      : await supabase.from('dossier_documents').insert(payload).select('id').single();
    if (result.error) throw result.error;
  }

  const oldNotifications = new Map((previous?.notifications || []).map((item) => [item.id, item]));
  for (const notification of candidate.notifications) {
    const oldNotification = oldNotifications.get(notification.id);
    if (oldNotification && oldNotification.read === notification.read) continue;
    const result = oldNotification
      ? await supabase.from('notifications').update({ is_read: notification.read }).eq('id', notification.id)
      : await supabase.from('notifications').insert({
          candidate_id: candidate.id,
          title: notification.title,
          message: notification.message,
          is_read: notification.read,
        });
    if (result.error) throw result.error;
  }

  const oldLogs = new Set((previous?.auditLog || []).map((item) => item.id));
  const newLogs = candidate.auditLog.filter((item) => !oldLogs.has(item.id));
  const signaturePath = candidate.signatureDataUrl && candidate.signatureDataUrl !== previous?.signatureDataUrl
    ? await uploadDocumentData(candidate.id, 'candidate-signature.png', candidate.signatureDataUrl, false, 'signature_')
    : undefined;
  if (newLogs.length) {
    const { error } = await supabase.from('audit_logs').insert(
      newLogs.map((item) => ({
        candidate_id: candidate.id,
        actor: item.actor,
        action: item.action,
        details: item.action === 'Biometric Canvas Signature Recorded' && signaturePath
          ? JSON.stringify({ storage_path: signaturePath })
          : item.details,
      }))
    );
    if (error) throw error;
  }
};

const getBaseTemplateForCandidate = (email?: string, scheme?: string | null): CandidateRecord => {
  const template = email
    ? INITIAL_CANDIDATES.find((candidate) => candidate.email.toLowerCase() === String(email).toLowerCase())
    : undefined;
  return template || INITIAL_CANDIDATES[scheme === 'seasonal_agriculture' ? 1 : 0];
};

const mapNotificationRow = (item: DbNotificationRow): NotificationItem => ({
  id: item.id,
  timestamp: item.created_at,
  title: item.title,
  message: item.message,
  read: Boolean(item.is_read),
  type: 'info',
});

const mapAuditLogRow = (item: DbAuditLogRow): AuditLogEntry => ({
  id: item.id,
  timestamp: item.created_at,
  actor: item.actor,
  action: item.action,
  details: item.details,
});

const mapSingleDocumentRow = async (
  document: DbDocumentRow,
  base: CandidateRecord
): Promise<DocumentRecord> => {
  const source = base.documents.find((item) =>
    (item.title || item.name || '').toLowerCase() === String(document.name || '').toLowerCase()
  );
  const storagePath = document.storage_path || null;
  const fileUrl = storagePath ? await getSignedDocumentUrl(storagePath) : source?.fileUrl;
  let signatureDataUrl: string | undefined;
  let transactionDetails: ServiceFeeTransaction | undefined;
  let workflowMeta: DispatchedWorkflowMeta | undefined;
  if (typeof document.signature_data === 'string' && document.signature_data) {
    try {
      const parsed = JSON.parse(document.signature_data);
      if (parsed && typeof parsed === 'object' && parsed.schema === 'dispatched_workflow_v1') {
        workflowMeta = parsed as DispatchedWorkflowMeta;
      } else if (parsed && typeof parsed === 'object' && 'transactionId' in parsed) {
        transactionDetails = parsed as ServiceFeeTransaction;
      } else {
        signatureDataUrl = document.signature_data;
      }
    } catch {
      signatureDataUrl = document.signature_data;
    }
  }
  const signedFileUrl = workflowMeta?.signedStoragePath
    ? await getSignedDocumentUrl(workflowMeta.signedStoragePath)
    : undefined;
  const signedCvStoragePath = workflowMeta?.signedCvUrl || workflowMeta?.signedFiles?.[0]?.storagePath;
  const signedCoverStoragePath = workflowMeta?.signedCoverLetterUrl || workflowMeta?.signedFiles?.[1]?.storagePath;
  const signedSponsorStoragePath = workflowMeta?.signedSponsorLetterUrl || workflowMeta?.signedFiles?.[2]?.storagePath;
  const [signedCvUrl, signedCoverLetterUrl, signedSponsorLetterUrl] = await Promise.all([
    signedCvStoragePath ? getSignedDocumentUrl(signedCvStoragePath) : Promise.resolve(undefined),
    signedCoverStoragePath ? getSignedDocumentUrl(signedCoverStoragePath) : Promise.resolve(undefined),
    signedSponsorStoragePath ? getSignedDocumentUrl(signedSponsorStoragePath) : Promise.resolve(undefined),
  ]);
  const externalSignedFileUrl = workflowMeta?.externalSignedStoragePath
    ? await getSignedDocumentUrl(workflowMeta.externalSignedStoragePath)
    : undefined;
  const receiptFileUrl = workflowMeta?.receiptStoragePath
    ? await getSignedDocumentUrl(workflowMeta.receiptStoragePath)
    : undefined;
  const derivedWorkflowStatus: DispatchedWorkflowStatus | undefined = workflowMeta?.workflowStatus
    ? workflowMeta.workflowStatus
    : document.category === 'admin_dispatched'
    ? document.status === 'verified'
      ? 'approved'
      : document.status === 'signed_pending_review'
      ? 'signed'
      : document.status === 'rejected'
      ? 'rejected'
      : 'dispatched'
    : undefined;
  const derivedOfficialFiles: StoredFileAttachment[] | undefined =
    workflowMeta?.officialFiles && workflowMeta.officialFiles.length > 0
      ? workflowMeta.officialFiles
      : storagePath
      ? [
          {
            name:
              storagePath.split('/').pop()?.replace(/^(?:dispatched_)?\d+(?:_\d+)?_/, '') ||
              source?.filename ||
              document.name,
            storagePath,
          },
        ]
      : undefined;
  const derivedSignedFiles: StoredFileAttachment[] | undefined =
    workflowMeta?.signedFiles && workflowMeta.signedFiles.length > 0
      ? workflowMeta.signedFiles
      : workflowMeta?.signedStoragePath
      ? [
          {
            name:
              workflowMeta.signedStoragePath
                .split('/')
                .pop()
                ?.replace(/^(?:signed_)?\d+(?:_\d+)?_/, '') || 'Signed Document',
            storagePath: workflowMeta.signedStoragePath,
          },
        ]
      : undefined;
  return {
    ...(source || {}),
    id: document.id,
    key: source?.key || String(document.category || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    title: document.name,
    name: document.name,
    filename:
      derivedOfficialFiles?.[0]?.name ||
      storagePath?.split('/').pop()?.replace(/^\d+_/, '') ||
      source?.filename ||
      document.name,
    category: document.category || source?.category || 'General',
    date: source?.date || new Date(document.uploaded_at || Date.now()).toLocaleDateString('en-GB'),
    uploadedAt: document.uploaded_at || source?.uploadedAt,
    status: toUiDocumentStatus(document.status),
    rejectionReason: document.rejection_reason || undefined,
    fileUrl,
    storagePath: storagePath || undefined,
    officialFiles: derivedOfficialFiles,
    fileData: undefined,
    isCandidateUpload: document.direction === 'candidate_upload',
    isDispatchedByAdmin: document.direction === 'admin_dispatched' || document.category === 'admin_dispatched',
    requiresSignature: Boolean(document.requires_signature),
    signatureDataUrl,
    transactionDetails,
    purpose: workflowMeta?.purpose,
    paymentAmount: workflowMeta?.paymentAmount ?? null,
    signedStoragePath: workflowMeta?.signedStoragePath || derivedSignedFiles?.[0]?.storagePath,
    signedFileUrl,
    signedFiles: derivedSignedFiles,
    signedCvUrl,
    signedCoverLetterUrl,
    signedSponsorLetterUrl,
    externalSignedStoragePath: workflowMeta?.externalSignedStoragePath,
    externalSignedFileUrl,
    receiptStoragePath: workflowMeta?.receiptStoragePath,
    receiptFileUrl,
    paymentProofUrl: workflowMeta?.paymentProofUrl || receiptFileUrl,
    transactionRef: workflowMeta?.transactionRef,
    zoomScheduledAt: workflowMeta?.zoomScheduledAt,
    zoomLink: workflowMeta?.zoomLink,
    workflowStatus: derivedWorkflowStatus,
    workflowMeta,
    body: workflowMeta?.purpose || source?.body || `Submitted document: ${document.name}.`,
  } as DocumentRecord;
};

const mapCandidateRow = async (
  row: DbCandidateRow,
  documents: DbDocumentRow[],
  notifications: DbNotificationRow[],
  auditLogs: DbAuditLogRow[]
): Promise<CandidateRecord> => {
  const base = getBaseTemplateForCandidate(row.email, row.scheme);
  const mappedDocuments = await Promise.all(documents.map((document) => mapSingleDocumentRow(document, base)));

  const stage = Math.min(6, Math.max(1, Number(row.current_stage) || 1)) as StageNumber;
  const kycData = parseKycNote(row.kyc_note);
  const avatarStoragePath = row.avatar_url || undefined;
  const avatarUrl = avatarStoragePath ? await getSignedDocumentUrl(avatarStoragePath) : undefined;
  const cvPhotoPath =
    kycData.process?.cvApplicationData?.cvPhotoStoragePath ||
    kycData.process?.cvPhotoStoragePath ||
    undefined;
  const cvPhotoUrl = cvPhotoPath ? await getSignedDocumentUrl(cvPhotoPath) : undefined;
  const checklistLog = auditLogs.find((item) => item.action === 'Checklist State');
  let checklist = base.checklist;
  if (checklistLog) {
    try {
      checklist = JSON.parse(checklistLog.details);
    } catch {
      checklist = base.checklist;
    }
  }
  let signatureDataUrl = base.signatureDataUrl;
  const signatureLog = auditLogs.find((item) => item.action === 'Biometric Canvas Signature Recorded');
  if (kycData.process?.signatureStoragePath) {
    signatureDataUrl = await getSignedDocumentUrl(kycData.process.signatureStoragePath);
  } else if (signatureLog) {
    try {
      const signatureDetails = JSON.parse(signatureLog.details);
      if (signatureDetails.storage_path) signatureDataUrl = await getSignedDocumentUrl(signatureDetails.storage_path);
    } catch {
      signatureDataUrl = base.signatureDataUrl;
    }
  }
  const mergedExtendedKyc: Partial<NepalKycDetails> = {
    ...kycData.extended,
    ...(row.gender ? { gender: kycData.extended?.gender || String(row.gender) } : {}),
  };
  return {
    ...base,
    id: row.id,
    email: row.email,
    name: row.full_name || base.name,
    password: undefined,
    passportNumber: row.passport_number || '',
    passportExpiry: row.passport_expiry || '',
    dob: row.dob || '',
    nationality: row.nationality || '',
    permanentAddress: row.address || '',
    phone: row.phone || '',
    schemeType: row.scheme || base.schemeType,
    currentStage: stage,
    stages: base.stages.map((item) => ({
      ...item,
      status: item.number < stage ? 'completed' : item.number === stage ? 'active' : 'pending',
    })),
    accountStatus: row.account_status,
    accountRejectionReason: row.account_status === 'rejected' ? kycData.rejectionNote || undefined : undefined,
    kycStatus: row.kyc_status,
    kycNote: kycData.rejectionNote,
    extendedKyc: mergedExtendedKyc,
    processMeta: kycData.process,
    avatarUrl,
    avatarStoragePath,
    cvPhotoUrl,
    employer: { ...base.employer, name: row.employer_name || base.employer.name, sponsorCode: row.sponsor_code || '' },
    siriCaseOrder: { ...base.siriCaseOrder, caseOrderId: row.case_order_id || '' },
    denbarAccount: row.denbar_balance
      ? {
          ...(base.denbarAccount || { vfsFee: 'Fully Sponsored', linkedTo: 'Pending Setup' }),
          amount: `€${row.denbar_balance}`,
          status: row.subscription_status || 'Pending',
        }
      : base.denbarAccount,
    actionRequired: row.subscription_status
      ? {
          ...(base.actionRequired || { facialTime: '10:00 AM', task: 'Portal Verification' }),
          subscription: row.subscription_status,
        }
      : base.actionRequired,
    documents: mappedDocuments,
    checklist,
    signatureDataUrl,
    signatureTimestamp: signatureLog?.created_at || base.signatureTimestamp,
    notifications: notifications.filter((item) => !String(item.title || '').startsWith('crm:')).map(mapNotificationRow),
    auditLog: auditLogs.map(mapAuditLogRow),
  };
};

export const PortalStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();
  const pathname = usePathname();
  const isAdminRoute = pathname === '/admin' || pathname === '/admin/';
  const [candidates, setCandidates] = useState<CandidateRecord[]>([]);
  const [adminCrmMetadata, setAdminCrmMetadata] = useState<Record<string, AdminCrmMetadata>>({});
  const candidatesRef = useRef<CandidateRecord[]>([]);
  const lastAuthUserIdRef = useRef<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const isAdminRouteRef = useRef<boolean>(isAdminRoute);
  const activeMutationsRef = useRef<number>(0);
  const deletedDocIdsRef = useRef<Set<string>>(new Set());
  const recentlyMutatedDocIdsRef = useRef<Map<string, number>>(new Map());
  const recentlyMutatedCandidateIdsRef = useRef<Map<string, number>>(new Map());
  const lastSecondaryRefreshAtRef = useRef<number>(0);
  const secondaryRefreshInFlightRef = useRef<Promise<void> | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [isInitialized, setIsInitialized] = useState(false);

  const markDocsRecentlyMutated = useCallback((docIds: string[]) => {
    const now = Date.now();
    for (const id of docIds) {
      if (id) recentlyMutatedDocIdsRef.current.set(id, now);
    }
  }, []);

  const isDocRecentlyMutated = useCallback((docId: string, ttlMs = 8000): boolean => {
    const ts = recentlyMutatedDocIdsRef.current.get(docId);
    if (!ts) return false;
    if (Date.now() - ts > ttlMs) {
      recentlyMutatedDocIdsRef.current.delete(docId);
      return false;
    }
    return true;
  }, []);

  const markCandidateRecentlyMutated = useCallback((candidateId: string) => {
    if (candidateId) recentlyMutatedCandidateIdsRef.current.set(candidateId, Date.now());
  }, []);

  const isCandidateRecentlyMutated = useCallback((candidateId: string, ttlMs = 8000): boolean => {
    const ts = recentlyMutatedCandidateIdsRef.current.get(candidateId);
    if (!ts) return false;
    if (Date.now() - ts > ttlMs) {
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      return false;
    }
    return true;
  }, []);

  useEffect(() => {
    isAdminRouteRef.current = isAdminRoute;
  }, [isAdminRoute]);

  const refreshStore = useCallback(async () => {
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        if (authError && candidatesRef.current.length > 0) {
          console.warn('Transient auth check issue during background refresh:', authError.message);
          return;
        }
        lastAuthUserIdRef.current = null;
        setAdminCrmMetadata({});
        candidatesRef.current = [];
        setCandidates([]);
        setSelectedCandidateId('');
        return;
      }
      lastAuthUserIdRef.current = authData.user.id;

      const { data: ownProfile, error: profileError } = await supabase
        .from('candidates')
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!ownProfile) {
        setAdminCrmMetadata({});
        candidatesRef.current = [];
        setCandidates([]);
        setSelectedCandidateId('');
        return;
      }

      if (ownProfile.role === 'admin') {
        const { data: crmRows, error: crmError } = await supabase.from('notifications')
          .select('title,message')
          .eq('candidate_id', authData.user.id)
          .like('title', 'crm:%');
        if (crmError) throw crmError;
        const crmMetadata = Object.fromEntries((crmRows || []).flatMap((row) => {
          try {
            return [[row.title.slice(4), JSON.parse(row.message) as AdminCrmMetadata]];
          } catch {
            return [];
          }
        }));
        setAdminCrmMetadata(crmMetadata);
      } else {
        setAdminCrmMetadata({});
      }

      const candidateQuery = supabase.from('candidates').select('*').eq('role', 'candidate');
      const { data: candidateRows, error: candidatesError } = ownProfile.role === 'admin'
        ? await candidateQuery.order('created_at', { ascending: false })
        : await supabase.from('candidates').select('*').eq('id', authData.user.id).eq('role', 'candidate');
      if (candidatesError) throw candidatesError;

      const rows = (candidateRows || []) as DbCandidateRow[];
      const candidateIds = rows.map((row) => row.id);
      if (!candidateIds.length) {
        candidatesRef.current = [];
        setCandidates([]);
        setSelectedCandidateId('');
        return;
      }

      const [documentResult, notificationResult, auditResult] = await Promise.all([
        supabase.from('dossier_documents').select('*').in('candidate_id', candidateIds),
        supabase.from('notifications').select('*').in('candidate_id', candidateIds).order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').in('candidate_id', candidateIds).order('created_at', { ascending: false }),
      ]);
      if (documentResult.error) throw documentResult.error;
      if (notificationResult.error) throw notificationResult.error;
      if (auditResult.error) throw auditResult.error;

      const docRows = (documentResult.data || []) as DbDocumentRow[];
      const notifRows = (notificationResult.data || []) as DbNotificationRow[];
      const auditRows = (auditResult.data || []) as DbAuditLogRow[];

      const hydrated = await Promise.all(rows.map(async (row) => {
        const mapped = await mapCandidateRow(
          row,
          docRows.filter((item) => item.candidate_id === row.id && !deletedDocIdsRef.current.has(item.id)),
          notifRows.filter((item) => item.candidate_id === row.id),
          auditRows.filter((item) => item.candidate_id === row.id)
        );
        const existingLocal = candidatesRef.current.find((c) => c.id === row.id);
        if (!existingLocal) return mapped;

        const mergedDocs = mapped.documents.map((doc) => {
          if (isDocRecentlyMutated(doc.id)) {
            const localDoc = existingLocal.documents.find((d) => d.id === doc.id);
            if (localDoc) return localDoc;
          }
          return doc;
        });

        const preserveCand = isCandidateRecentlyMutated(row.id);
        return {
          ...mapped,
          ...(preserveCand
            ? {
                accountStatus: existingLocal.accountStatus,
                kycStatus: existingLocal.kycStatus,
                kycNote: existingLocal.kycNote,
                accountRejectionReason: existingLocal.accountRejectionReason,
                employer: existingLocal.employer,
                siriCaseOrder: existingLocal.siriCaseOrder,
              }
            : {}),
          documents: mergedDocs,
        };
      }));
      if (activeMutationsRef.current > 0) return;
      lastSecondaryRefreshAtRef.current = Date.now();
      candidatesRef.current = hydrated;
      setCandidates(hydrated);
      setSelectedCandidateId((selectedId) => hydrated.some((candidate) => candidate.id === selectedId)
        ? selectedId
        : hydrated[0]?.id || '');
    } catch (error) {
      console.error('Unable to load portal data from Supabase:', error);
      // Preserve loaded workspace data on transient background refetch errors so open modals/forms stay mounted
      if (candidatesRef.current.length === 0) {
        setAdminCrmMetadata({});
        candidatesRef.current = [];
        setCandidates([]);
      }
    } finally {
      setIsInitialized(true);
    }
  }, []);

  // Lightweight background refresh of dossier_documents, notifications, and audit_logs (throttled max once per 20s)
  const refreshSecondaryTables = useCallback(async (force = false): Promise<void> => {
    const currentUserId = lastAuthUserIdRef.current;
    if (!currentUserId || activeMutationsRef.current > 0) return;

    const now = Date.now();
    if (!force && now - lastSecondaryRefreshAtRef.current < 20_000) return;
    if (secondaryRefreshInFlightRef.current) return secondaryRefreshInFlightRef.current;

    const run = (async () => {
      const currentCandidates = candidatesRef.current;
      if (!currentCandidates.length) {
        await refreshStore();
        return;
      }

      lastSecondaryRefreshAtRef.current = Date.now();
      const candidateIds = currentCandidates.map((c) => c.id);
      const notifCandidateIds = Array.from(new Set([...candidateIds, currentUserId]));

      try {
        const [documentResult, notificationResult, auditResult] = await Promise.all([
          supabase.from('dossier_documents').select('*').in('candidate_id', candidateIds),
          supabase
            .from('notifications')
            .select('*')
            .in('candidate_id', notifCandidateIds)
            .order('created_at', { ascending: false }),
          supabase
            .from('audit_logs')
            .select('*')
            .in('candidate_id', candidateIds)
            .order('created_at', { ascending: false }),
        ]);

        if (documentResult.error || notificationResult.error || auditResult.error) return;
        if (activeMutationsRef.current > 0) return;

        const docRows = (documentResult.data || []) as DbDocumentRow[];
        const notifRows = (notificationResult.data || []) as DbNotificationRow[];
        const auditRows = (auditResult.data || []) as DbAuditLogRow[];

        if (isAdminRouteRef.current) {
          const crmMetadata = Object.fromEntries(
            notifRows
              .filter((row) => row.candidate_id === currentUserId && String(row.title || '').startsWith('crm:'))
              .flatMap((row) => {
                try {
                  return [[row.title.slice(4), JSON.parse(row.message) as AdminCrmMetadata]];
                } catch {
                  return [];
                }
              })
          );
          setAdminCrmMetadata(crmMetadata);
        }

        const updatedCandidates = await Promise.all(
          currentCandidates.map(async (candidate) => {
            const base = getBaseTemplateForCandidate(candidate.email, candidate.schemeType);
            const candDocs = docRows.filter(
              (item) => item.candidate_id === candidate.id && !deletedDocIdsRef.current.has(item.id)
            );
            const mappedDocs = await Promise.all(
              candDocs.map(async (docRow) => {
                if (isDocRecentlyMutated(docRow.id)) {
                  const localDoc = candidate.documents.find((d) => d.id === docRow.id);
                  if (localDoc) return localDoc;
                }
                return mapSingleDocumentRow(docRow, base);
              })
            );
            const mappedNotifs = notifRows
              .filter((item) => item.candidate_id === candidate.id && !String(item.title || '').startsWith('crm:'))
              .map(mapNotificationRow);
            const mappedAudits = auditRows
              .filter((item) => item.candidate_id === candidate.id)
              .map(mapAuditLogRow);
            return {
              ...candidate,
              documents: mappedDocs,
              notifications: mappedNotifs,
              auditLog: mappedAudits,
            };
          })
        );

        if (activeMutationsRef.current > 0) return;
        candidatesRef.current = updatedCandidates;
        setCandidates(updatedCandidates);
      } catch (err) {
        console.warn('Background secondary table refresh skipped:', err);
      }
    })().finally(() => {
      secondaryRefreshInFlightRef.current = null;
    });

    secondaryRefreshInFlightRef.current = run;
    return run;
  }, [refreshStore]);

  // Auth initialization & state listener (never unmounts workspace on token refresh / tab switch)
  useEffect(() => {
    void refreshStore();

    void supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id || null;
      lastAuthUserIdRef.current = uid;
      setAuthUserId(uid);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user?.id) {
        lastAuthUserIdRef.current = null;
        setAuthUserId(null);
        candidatesRef.current = [];
        setAdminCrmMetadata({});
        setCandidates([]);
        setSelectedCandidateId('');
        setIsInitialized(true);
        return;
      }
      // Never reset isInitialized or refetch on background TOKEN_REFRESHED / duplicate tab-focus SIGNED_IN
      if (
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED' ||
        session.user.id === lastAuthUserIdRef.current
      ) {
        return;
      }
      lastAuthUserIdRef.current = session.user.id;
      setAuthUserId(session.user.id);
      queueMicrotask(() => void refreshStore());
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshStore]);

  // Route-scoped Supabase Realtime subscriptions
  useEffect(() => {
    if (!authUserId) return;

    let isCancelled = false;

    const handleDocumentRealtime = async (payload: RealtimePostgresChangesPayload<DbDocumentRow>) => {
      if (isCancelled || activeMutationsRef.current > 0) return;

      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old as Partial<DbDocumentRow> | null;
        const deletedId = typeof oldRow?.id === 'string' ? oldRow.id : undefined;
        if (!deletedId) {
          void refreshSecondaryTables(true);
          return;
        }
        const nextCandidates = candidatesRef.current.map((candidate) => ({
          ...candidate,
          documents: candidate.documents.filter((doc) => doc.id !== deletedId),
        }));
        candidatesRef.current = nextCandidates;
        setCandidates(nextCandidates);
        return;
      }

      const newRow = payload.new as DbDocumentRow | null;
      if (!newRow?.id || !newRow?.candidate_id || deletedDocIdsRef.current.has(newRow.id)) return;
      if (isDocRecentlyMutated(newRow.id)) return;

      const targetCandidate = candidatesRef.current.find((c) => c.id === newRow.candidate_id);
      if (!targetCandidate) {
        if (isAdminRoute) void refreshStore();
        return;
      }

      const base = getBaseTemplateForCandidate(targetCandidate.email, targetCandidate.schemeType);
      const mappedDoc = await mapSingleDocumentRow(newRow, base);
      if (isCancelled || activeMutationsRef.current > 0 || deletedDocIdsRef.current.has(newRow.id)) return;

      setCandidates((prev) => {
        const next = prev.map((candidate) => {
          if (candidate.id !== newRow.candidate_id) return candidate;
          const exists = candidate.documents.some((d) => d.id === mappedDoc.id);
          return {
            ...candidate,
            documents: exists
              ? candidate.documents.map((d) => (d.id === mappedDoc.id ? mappedDoc : d))
              : [mappedDoc, ...candidate.documents],
          };
        });
        candidatesRef.current = next;
        return next;
      });
    };

    const handleNotificationRealtime = (payload: RealtimePostgresChangesPayload<DbNotificationRow>) => {
      if (isCancelled || activeMutationsRef.current > 0) return;

      if (payload.eventType === 'DELETE') {
        const oldRow = payload.old as Partial<DbNotificationRow> | null;
        const deletedId = typeof oldRow?.id === 'string' ? oldRow.id : undefined;
        if (!deletedId) {
          void refreshSecondaryTables(true);
          return;
        }
        setCandidates((prev) => {
          const next = prev.map((candidate) => ({
            ...candidate,
            notifications: candidate.notifications.filter((n) => n.id !== deletedId),
          }));
          candidatesRef.current = next;
          return next;
        });
        return;
      }

      const newRow = payload.new as DbNotificationRow | null;
      if (!newRow?.id || !newRow?.candidate_id) return;

      if (String(newRow.title || '').startsWith('crm:')) {
        if (isAdminRoute && newRow.candidate_id === authUserId) {
          try {
            const parsed = JSON.parse(newRow.message) as AdminCrmMetadata;
            setAdminCrmMetadata((prev) => ({
              ...prev,
              [newRow.title.slice(4)]: parsed,
            }));
          } catch {
            // Ignore malformed CRM payload
          }
        }
        return;
      }

      const targetExists = candidatesRef.current.some((c) => c.id === newRow.candidate_id);
      if (!targetExists) {
        if (isAdminRoute) void refreshStore();
        return;
      }

      const mappedNotif = mapNotificationRow(newRow);
      setCandidates((prev) => {
        const next = prev.map((candidate) => {
          if (candidate.id !== newRow.candidate_id) return candidate;
          const merged = [mappedNotif, ...candidate.notifications.filter((n) => n.id !== mappedNotif.id)];
          merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          return {
            ...candidate,
            notifications: merged,
          };
        });
        candidatesRef.current = next;
        return next;
      });
    };

    const handleAuditLogRealtime = (payload: RealtimePostgresChangesPayload<DbAuditLogRow>) => {
      if (isCancelled || activeMutationsRef.current > 0) return;
      const newRow = payload.new as DbAuditLogRow | null;
      if (!newRow?.id || !newRow?.candidate_id) return;

      const targetExists = candidatesRef.current.some((c) => c.id === newRow.candidate_id);
      if (!targetExists) {
        if (isAdminRoute) void refreshStore();
        return;
      }

      const mappedAudit = mapAuditLogRow(newRow);
      setCandidates((prev) => {
        const next = prev.map((candidate) => {
          if (candidate.id !== newRow.candidate_id) return candidate;
          const merged = [mappedAudit, ...candidate.auditLog.filter((entry) => entry.id !== mappedAudit.id)];
          merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          return {
            ...candidate,
            auditLog: merged,
          };
        });
        candidatesRef.current = next;
        return next;
      });
    };

    let channel: RealtimeChannel;
    if (isAdminRoute) {
      channel = supabase
        .channel(`admin-realtime-${authUserId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'dossier_documents' },
          (payload: RealtimePostgresChangesPayload<DbDocumentRow>) => {
            void handleDocumentRealtime(payload);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          (payload: RealtimePostgresChangesPayload<DbNotificationRow>) => {
            handleNotificationRealtime(payload);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'audit_logs' },
          (payload: RealtimePostgresChangesPayload<DbAuditLogRow>) => {
            handleAuditLogRealtime(payload);
          }
        )
        .subscribe();
    } else {
      channel = supabase
        .channel(`portal-realtime-${authUserId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: `candidate_id=eq.${authUserId}` },
          (payload: RealtimePostgresChangesPayload<DbNotificationRow>) => {
            handleNotificationRealtime(payload);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'dossier_documents', filter: `candidate_id=eq.${authUserId}` },
          (payload: RealtimePostgresChangesPayload<DbDocumentRow>) => {
            void handleDocumentRealtime(payload);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'candidates', filter: `id=eq.${authUserId}` },
          () => {
            if (activeMutationsRef.current === 0) {
              queueMicrotask(() => void refreshStore());
            }
          }
        )
        .subscribe();
    }

    return () => {
      isCancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [authUserId, isAdminRoute, refreshSecondaryTables, refreshStore]);

  // Visibility & window focus refresh fallback (throttled max once every 20s)
  useEffect(() => {
    if (!authUserId) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshSecondaryTables(false);
      }
    };

    const handleWindowFocus = () => {
      void refreshSecondaryTables(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [authUserId, refreshSecondaryTables]);

  const saveToStorage = (updated: CandidateRecord[], propagateError = false): Promise<void> => {
    const previous = candidatesRef.current;
    candidatesRef.current = updated;
    setCandidates(updated);
    const changed = updated.filter((candidate) => {
      const oldCandidate = previous.find((item) => item.id === candidate.id);
      return !oldCandidate || JSON.stringify(oldCandidate) !== JSON.stringify(candidate);
    });
    activeMutationsRef.current += 1;
    return Promise.all(changed.map((candidate) => persistCandidateDiff(
      previous.find((item) => item.id === candidate.id),
      candidate
    ))).then(() => refreshStore()).catch((error) => {
      // Optimistic rollback + user-facing error toast
      candidatesRef.current = previous;
      setCandidates(previous);
      const message = error instanceof Error ? error.message : 'Unable to save portal changes to Supabase.';
      console.error('Unable to save portal changes to Supabase:', error);
      showToast(message, 'error');
      if (propagateError) throw error;
    }).finally(() => {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    });
  };

  const uploadCandidateAvatar = async (candidateId: string, file: File) => {
    const existingCandidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (
      existingCandidate &&
      ['verified', 'approved'].includes(String(existingCandidate.kycStatus || '').toLowerCase())
    ) {
      throw new Error('Your KYC dossier is already verified and locked by your coordinator.');
    }

    const compression = await prepareUploadFile(file, {
      maxWidth: 600,
      maxHeight: 800,
      quality: 0.85,
      maxSizeBytes: 10 * 1024 * 1024,
    });
    const uploadFile = compression.file;
    if (!uploadFile.type.startsWith('image/')) {
      throw new Error('Choose a JPG, PNG, WEBP, or HEIC/HEIF image.');
    }
    const storagePath = buildCandidateStoragePath(candidateId, uploadFile.name, 'avatar_');
    const { error: uploadError } = await supabase.storage.from('dossier-documents').upload(storagePath, uploadFile, {
      contentType: uploadFile.type,
      upsert: false,
    });
    if (uploadError) {
      throw new Error(`Photo storage upload failed: ${uploadError.message}`);
    }

    const { data: authData } = await supabase.auth.getUser();
    const fallbackEmail = existingCandidate?.email || authData.user?.email || '';
    const fallbackName = existingCandidate?.name || fallbackEmail.split('@')[0] || 'Candidate';
    const nextKycStatus: KycStatus =
      existingCandidate?.kycStatus === 'submitted' ? 'submitted' : 'pending';

    const upsertPayload: Record<string, unknown> = existingCandidate
      ? toCandidateRow({
          ...existingCandidate,
          avatarStoragePath: storagePath,
          kycStatus: nextKycStatus,
        })
      : {
          id: candidateId,
          email: fallbackEmail,
          full_name: fallbackName,
          role: 'candidate',
          account_status: 'approved',
          kyc_status: nextKycStatus,
          avatar_url: storagePath,
        };

    const { error: profileError } = await supabase
      .from('candidates')
      .upsert(upsertPayload, { onConflict: 'id' })
      .select('id')
      .single();
    if (profileError) {
      await supabase.storage.from('dossier-documents').remove([storagePath]);
      throw new Error(`Failed to save profile photo to database: ${profileError.message}`);
    }

    const actor = fallbackName;
    const auditDetails = `Candidate uploaded / replaced their biometric profile photo.${compression.wasCompressed ? ` (${compression.badgeText})` : ''}`;
    const { error: auditError } = await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: `${actor} (Applicant)`,
      action: 'Candidate Updated KYC / Profile Photo',
      details: auditDetails,
    });
    if (auditError) {
      console.warn('Non-fatal audit log error on avatar upload:', auditError.message);
    }

    const signedUrl = await getSignedDocumentUrl(storagePath);
    const updated = candidatesRef.current.map((item) => item.id === candidateId
      ? {
          ...item,
          avatarStoragePath: storagePath,
          avatarUrl: signedUrl,
          kycStatus: nextKycStatus,
          auditLog: [{
            id: `avatar_${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: `${actor} (Applicant)`,
            action: 'Candidate Updated KYC / Profile Photo',
            details: auditDetails,
          }, ...item.auditLog],
        }
      : item);
    candidatesRef.current = updated;
    setCandidates(updated);
    await refreshStore();
  };

  const uploadCoreDocument = async (
    candidateId: string,
    name: string,
    category: string,
    file: File,
    existingDocumentId?: string
  ) => {
    const compression = await prepareUploadFile(file, {
      maxWidth: 1800,
      maxHeight: 2400,
      quality: 0.82,
      maxSizeBytes: 10 * 1024 * 1024,
    });
    const uploadFile = compression.file;
    const storagePath = buildCandidateStoragePath(candidateId, uploadFile.name);
    const { error: uploadError } = await supabase.storage.from('dossier-documents').upload(storagePath, uploadFile, {
      contentType: uploadFile.type,
      upsert: false,
    });
    if (uploadError) {
      throw new Error(`Document storage upload failed: ${uploadError.message}`);
    }

    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const existing =
      candidate?.documents.find((document) => document.id === existingDocumentId) ||
      candidate?.documents.find(
        (document) =>
          document.title.toLowerCase() === name.toLowerCase() ||
          (Boolean(category) && document.category?.toLowerCase() === category.toLowerCase())
      );

    let targetDocId = existing?.id;
    if (!targetDocId || !/^[0-9a-f-]{36}$/i.test(targetDocId)) {
      const { data: byNameRow } = await supabase
        .from('dossier_documents')
        .select('id')
        .eq('candidate_id', candidateId)
        .eq('name', name)
        .limit(1)
        .maybeSingle();
      if (byNameRow?.id) {
        targetDocId = byNameRow.id;
      } else if (category) {
        const { data: byCategoryRow } = await supabase
          .from('dossier_documents')
          .select('id')
          .eq('candidate_id', candidateId)
          .eq('category', category)
          .limit(1)
          .maybeSingle();
        if (byCategoryRow?.id) targetDocId = byCategoryRow.id;
      }
    }

    const row = {
      candidate_id: candidateId,
      name,
      category,
      direction: 'candidate_upload',
      requires_signature: false,
      status: 'pending',
      rejection_reason: null,
      storage_path: storagePath,
      signature_data: null,
      uploaded_at: new Date().toISOString(),
    };
    const documentResult = targetDocId && /^[0-9a-f-]{36}$/i.test(targetDocId)
      ? await supabase.from('dossier_documents').update(row).eq('id', targetDocId).select('id').single()
      : await supabase.from('dossier_documents').insert(row).select('id').single();
    if (documentResult.error) {
      await supabase.storage.from('dossier-documents').remove([storagePath]);
      throw new Error(`Database save failed for ${name}: ${documentResult.error.message}`);
    }

    const auditDetails = `Candidate uploaded / replaced ${name} (${uploadFile.name}) for caseworker review.${compression.wasCompressed ? ` (${compression.badgeText})` : ''}`;
    const { error: auditError } = await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: `${candidate?.name || 'Candidate'} (Applicant)`,
      action: `Candidate Uploaded / Replaced Document: ${name}`,
      details: auditDetails,
    });
    if (auditError) {
      console.warn('Non-fatal audit log error on document upload:', auditError.message);
    }
    await refreshStore();
  };

  const selectCandidate = useCallback((id: string) => {
    setSelectedCandidateId(id);
  }, []);

  const getCandidateById = (id: string) => {
    return candidates.find((c) => c.id === id);
  };

  const getCandidateByEmail = (email: string) => {
    return candidates.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
  };

  // Helper to add notification and audit log
  const pushNotification = (
    candidate: CandidateRecord,
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ): NotificationItem => {
    return {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      title,
      message,
      read: false,
      type,
    };
  };

  const createAuditEntry = (actor: string, action: string, details: string): AuditLogEntry => {
    return {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      actor,
      action,
      details,
    };
  };

  const submitServiceFeeReceipt = async (
    candidateId: string,
    file: File,
    transaction: ServiceFeeTransaction
  ) => {
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Choose a PDF, JPG, PNG, or WEBP receipt.');
    }
    if (file.size > 10 * 1024 * 1024) throw new Error('Receipt must be 10MB or smaller.');
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${candidateId}/receipt_${Date.now()}_${safeName}`;
    const { error: uploadError } = await supabase.storage.from('dossier-documents').upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const existing = candidate.documents.find((document) => document.category === 'subscription_receipt');
    let targetDocId = existing?.id;
    if (!targetDocId || !/^[0-9a-f-]{36}$/i.test(targetDocId)) {
      const { data: foundRow } = await supabase.from('dossier_documents')
        .select('id')
        .eq('candidate_id', candidateId)
        .eq('category', 'subscription_receipt')
        .maybeSingle();
      if (foundRow?.id) targetDocId = foundRow.id;
    }
    const documentRow = {
      candidate_id: candidateId,
      name: 'Service Fee Payment Receipt',
      category: 'subscription_receipt',
      direction: 'candidate_upload',
      requires_signature: false,
      status: 'pending',
      rejection_reason: null,
      storage_path: storagePath,
      signature_data: JSON.stringify(transaction),
      uploaded_at: new Date().toISOString(),
    };
    const documentResult = targetDocId && /^[0-9a-f-]{36}$/i.test(targetDocId)
      ? await supabase.from('dossier_documents').update(documentRow).eq('id', targetDocId)
      : await supabase.from('dossier_documents').insert(documentRow);
    if (documentResult.error) {
      await supabase.storage.from('dossier-documents').remove([storagePath]);
      throw documentResult.error;
    }

    const processMeta: CandidateProcessMetadata = {
      ...candidate.processMeta,
      serviceFeeTransaction: transaction,
    };
    const status = 'Service Fee Receipt Submitted (Under Review)';
    const { error: profileError } = await supabase
      .from('candidates')
      .upsert(
        toCandidateRow({
          ...candidate,
          processMeta,
          actionRequired: {
            ...(candidate.actionRequired || { facialTime: '', task: '' }),
            subscription: status,
          },
        }),
        { onConflict: 'id' }
      )
      .select('id')
      .single();
    if (profileError) throw profileError;

    const { error: auditError } = await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: `${candidate.name} (Applicant)`,
      action: 'Candidate Uploaded / Replaced Document: Service Fee Payment Receipt',
      details: `Receipt uploaded: ${transaction.amount} by ${transaction.method}; reference ${transaction.transactionId}.`,
    });
    if (auditError) throw auditError;
    await refreshStore();
  };

  const reviewServiceFeeReceipt = async (
    candidateId: string,
    approved: boolean,
    reason = '',
    actor = 'Recruitment Coordinator'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const receipt = candidate?.documents.find((document) => document.category === 'subscription_receipt');
    if (!candidate || !receipt) throw new Error('No service-fee receipt is available to review.');
    if (!approved && !reason.trim()) throw new Error('Enter a reason for rejecting this receipt.');

    const status = approved ? 'Verified' : 'Correction Required';
    const { error: documentError } = await supabase.from('dossier_documents').update({
      status: approved ? 'verified' : 'rejected',
      rejection_reason: approved ? null : reason.trim(),
    }).eq('id', receipt.id).eq('candidate_id', candidateId);
    if (documentError) throw documentError;

    const { error: profileError } = await supabase
      .from('candidates')
      .upsert(
        toCandidateRow({
          ...candidate,
          denbarAccount: candidate.denbarAccount
            ? { ...candidate.denbarAccount, status }
            : { amount: '€0.00', status, vfsFee: 'Not applicable', linkedTo: 'Candidate account' },
          actionRequired: candidate.actionRequired
            ? { ...candidate.actionRequired, subscription: status }
            : { facialTime: '', task: '', subscription: status },
        }),
        { onConflict: 'id' }
      )
      .select('id')
      .single();
    if (profileError) throw profileError;

    const title = approved ? 'Service Fee Receipt Approved' : 'Service Fee Receipt Requires Correction';
    const message = approved
      ? 'Your service-fee receipt has been reviewed and verified by the recruitment coordinator.'
      : `Your service-fee receipt could not be verified: ${reason.trim()}. Please upload a corrected receipt.`;
    const [{ error: notificationError }, { error: auditError }] = await Promise.all([
      supabase.from('notifications').insert({ candidate_id: candidateId, title, message, is_read: false }),
      supabase.from('audit_logs').insert({
        candidate_id: candidateId,
        actor,
        action: approved ? 'Service Fee Receipt Approved' : 'Service Fee Receipt Rejected',
        details: approved ? 'Receipt verified and account fee status updated.' : `Receipt rejected: ${reason.trim()}`,
      }),
    ]);
    if (notificationError) throw notificationError;
    if (auditError) throw auditError;
    await refreshStore();
  };

  const updateCandidateAgencyDetails = async (
    candidateId: string,
    details: { balance?: string; status?: string; sponsorCode?: string; caseOrderId?: string; employerName?: string },
    actor = 'Recruitment Coordinator'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');
    const updated: CandidateRecord = {
      ...candidate,
      employer: {
        ...candidate.employer,
        name: details.employerName ?? candidate.employer.name,
        sponsorCode: details.sponsorCode ?? candidate.employer.sponsorCode,
      },
      siriCaseOrder: { ...candidate.siriCaseOrder, caseOrderId: details.caseOrderId ?? candidate.siriCaseOrder.caseOrderId },
      denbarAccount: candidate.denbarAccount ? {
        ...candidate.denbarAccount,
        amount: details.balance ?? candidate.denbarAccount.amount,
        status: details.status ?? candidate.denbarAccount.status,
      } : {
        amount: details.balance || '€0.00',
        status: details.status || 'Not set',
        vfsFee: 'Not applicable',
        linkedTo: 'Candidate account',
      },
      actionRequired: candidate.actionRequired ? {
        ...candidate.actionRequired,
        subscription: details.status ?? candidate.actionRequired.subscription,
      } : details.status ? {
        facialTime: '', task: '', subscription: details.status,
      } : undefined,
      auditLog: [createAuditEntry(actor, 'Agency Profile Details Updated', JSON.stringify(details)), ...candidate.auditLog],
    };
    await saveToStorage(candidatesRef.current.map((item) => item.id === candidateId ? updated : item), true);
  };

  const updateCandidateProcessMeta = async (
    candidateId: string,
    metadata: Partial<CandidateProcessMetadata>,
    actor = 'Recruitment Coordinator'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');
    const processMeta: CandidateProcessMetadata = { ...candidate.processMeta, ...metadata };
    const updated = {
      ...candidate,
      processMeta,
      auditLog: [createAuditEntry(actor, 'Candidate Process Metadata Updated', JSON.stringify(metadata)), ...candidate.auditLog],
    };
    await saveToStorage(candidatesRef.current.map((item) => item.id === candidateId ? updated : item), true);
  };

  const sendCandidateNotification = async (
    candidateId: string,
    title: string,
    message: string,
    actor = 'Recruitment Coordinator'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');
    const updated = {
      ...candidate,
      notifications: [pushNotification(candidate, title, message), ...candidate.notifications],
      auditLog: [createAuditEntry(actor, 'Portal Notification Sent', `${title}: ${message}`), ...candidate.auditLog],
    };
    await saveToStorage(candidatesRef.current.map((item) => item.id === candidateId ? updated : item), true);
  };

  const sendDirectMessage = async (
    candidateId: string,
    messageText: string,
    sender: 'candidate' | 'coordinator',
    senderName?: string
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');

    const name = senderName || (sender === 'candidate' ? candidate.name : 'Recruitment Coordinator');
    const newMessage: DirectCoordinatorMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      sender,
      senderName: name,
      message: messageText.trim(),
      timestamp: new Date().toISOString(),
      read: false,
    };

    const existingMessages = candidate.processMeta?.messages || [];
    const updatedMessages = [...existingMessages, newMessage];

    const processMeta: CandidateProcessMetadata = {
      ...candidate.processMeta,
      messages: updatedMessages,
    };

    const { error: profileError } = await supabase
      .from('candidates')
      .upsert(toCandidateRow({ ...candidate, processMeta }), { onConflict: 'id' })
      .select('id')
      .single();
    if (profileError) throw profileError;

    if (sender === 'coordinator') {
      await supabase.from('notifications').insert({
        candidate_id: candidateId,
        title: '💬 Coordinator Message: Direct Support',
        message: messageText.trim(),
        is_read: false,
      });
    }

    await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: `${name} (${sender === 'candidate' ? 'Applicant' : 'Coordinator'})`,
      action: sender === 'candidate' ? 'Candidate Sent Direct Support Message' : 'Coordinator Sent Direct Message',
      details: messageText.trim(),
    });

    await refreshStore();
  };

  const markMessagesAsRead = async (candidateId: string, reader: 'candidate' | 'coordinator') => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate || !candidate.processMeta?.messages) return;

    const targetSender = reader === 'candidate' ? 'coordinator' : 'candidate';
    let hasUnread = false;
    const updatedMessages = candidate.processMeta.messages.map((m) => {
      if (m.sender === targetSender && !m.read) {
        hasUnread = true;
        return { ...m, read: true };
      }
      return m;
    });

    if (!hasUnread) return;

    const processMeta: CandidateProcessMetadata = {
      ...candidate.processMeta,
      messages: updatedMessages,
    };

    await supabase
      .from('candidates')
      .upsert(toCandidateRow({ ...candidate, processMeta }), { onConflict: 'id' });

    await refreshStore();
  };

  const saveCandidateEvaluation = async (
    candidateId: string,
    evaluation: CandidateEvaluationScorecard,
    evaluatorName = 'Morten Nyborg (Senior Caseworker)'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');

    const fullEvaluation: CandidateEvaluationScorecard = {
      ...evaluation,
      evaluatedAt: new Date().toISOString(),
      evaluatedBy: evaluatorName,
    };

    const processMeta: CandidateProcessMetadata = {
      ...candidate.processMeta,
      evaluation: fullEvaluation,
    };

    const { error: profileError } = await supabase
      .from('candidates')
      .upsert(toCandidateRow({ ...candidate, processMeta }), { onConflict: 'id' })
      .select('id')
      .single();
    if (profileError) throw profileError;

    const totalScore =
      evaluation.communicationRating +
      evaluation.experienceRating +
      evaluation.documentAuthenticityRating +
      evaluation.employerReadinessRating;

    await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: evaluatorName,
      action: 'Coordinator Evaluation Scorecard Recorded',
      details: `Scorecard: ${totalScore}/20. Notes: ${evaluation.notes || 'None'}`,
    });

    await refreshStore();
  };

  const savePrepChecklist = async (candidateId: string, checklist: InterviewPreparationChecklist) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) return;

    const processMeta: CandidateProcessMetadata = {
      ...candidate.processMeta,
      prepChecklist: checklist,
    };

    await supabase
      .from('candidates')
      .upsert(toCandidateRow({ ...candidate, processMeta }), { onConflict: 'id' });

    await refreshStore();
  };

  const bulkSendNotification = async (
    candidateIds: string[],
    title: string,
    message: string,
    actor = 'Morten Nyborg (Coordinator)'
  ) => {
    if (!candidateIds.length || !title.trim() || !message.trim()) return;

    const notifRows = candidateIds.map((cid) => ({
      candidate_id: cid,
      title: title.trim(),
      message: message.trim(),
      is_read: false,
    }));

    const auditRows = candidateIds.map((cid) => ({
      candidate_id: cid,
      actor,
      action: 'Bulk Portal Notice Dispatched',
      details: `Broadcast: "${title.trim()}": ${message.trim()}`,
    }));

    const [{ error: notifErr }, { error: auditErr }] = await Promise.all([
      supabase.from('notifications').insert(notifRows),
      supabase.from('audit_logs').insert(auditRows),
    ]);

    if (notifErr) throw notifErr;
    if (auditErr) throw auditErr;

    await refreshStore();
  };

  const saveAdminCrmMetadata = async (candidateId: string, metadata: AdminCrmMetadata) => {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) throw new Error('Coordinator authentication is required.');
    const title = `crm:${candidateId}`;
    const { data: existing, error: lookupError } = await supabase.from('notifications')
      .select('id')
      .eq('candidate_id', authData.user.id)
      .eq('title', title)
      .maybeSingle();
    if (lookupError) throw lookupError;
    const result = existing
      ? await supabase.from('notifications').update({ message: JSON.stringify(metadata), is_read: true }).eq('id', existing.id)
      : await supabase.from('notifications').insert({
          candidate_id: authData.user.id,
          title,
          message: JSON.stringify(metadata),
          is_read: true,
        });
    if (result.error) throw result.error;
    setAdminCrmMetadata((current) => ({ ...current, [candidateId]: metadata }));
  };

  const createAgencyDocument = async (
    candidateId: string,
    title: string,
    html: string,
    requiresSignature: boolean,
    actor = 'Recruitment Coordinator'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');
    const fileName = `${title.replace(/[^a-zA-Z0-9._-]/g, '_')}.html`;
    const storagePath = `${candidateId}/agency_${Date.now()}_${fileName}`;
    const { error: uploadError } = await supabase.storage.from('dossier-documents').upload(
      storagePath,
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      { contentType: 'text/html;charset=utf-8', upsert: false }
    );
    if (uploadError) throw uploadError;
    const { error: documentError } = await supabase.from('dossier_documents').insert({
      candidate_id: candidateId,
      name: title,
      category: 'agency_document',
      direction: 'admin_dispatched',
      requires_signature: requiresSignature,
      status: requiresSignature ? 'awaiting_signature' : 'pending',
      storage_path: storagePath,
      signature_data: null,
      uploaded_at: new Date().toISOString(),
    });
    if (documentError) {
      await supabase.storage.from('dossier-documents').remove([storagePath]);
      throw documentError;
    }
    const [{ error: notificationError }, { error: auditError }] = await Promise.all([
      supabase.from('notifications').insert({
        candidate_id: candidateId,
        title: requiresSignature ? 'Agency Agreement Requires Your Signature' : 'New Agency Document Available',
        message: `A private recruitment agency document, "${title}", is available in your dossier.`,
        is_read: false,
      }),
      supabase.from('audit_logs').insert({ candidate_id: candidateId, actor, action: 'Agency Document Generated', details: title }),
    ]);
    if (notificationError) throw notificationError;
    if (auditError) throw auditError;
    await refreshStore();
  };

  const dispatchWorkflowDocument = async (
    candidateId: string,
    title: string,
    purpose: string,
    filesOrFile: File | File[],
    payment?: { amount: number; currency: 'EUR' | 'NPR' | 'USD' } | null,
    actor = 'Coordinator Desk',
    documentKind: 'onboarding_signature_pack' | 'standard' = 'standard'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) throw new Error('Candidate profile is not available.');

    const rawFiles = (Array.isArray(filesOrFile) ? filesOrFile : [filesOrFile]).filter(Boolean);
    if (rawFiles.length === 0) throw new Error('Please attach at least one official file.');
    if (rawFiles.length > 5) throw new Error('You can attach up to 5 official files per dispatch.');

    const uploadedOfficialFiles: StoredFileAttachment[] = [];
    const uploadedPaths: string[] = [];
    const batchTs = Date.now();

    try {
      for (let idx = 0; idx < rawFiles.length; idx++) {
        const rawFile = rawFiles[idx];
        const { file: uploadFile } = await prepareUploadFile(rawFile, {
          maxWidth: 1800,
          maxHeight: 2400,
          quality: 0.85,
          maxSizeBytes: 5 * 1024 * 1024,
        });
        const sanitizedFilename = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${candidateId}/dispatched_${batchTs}_${idx}_${sanitizedFilename}`;
        const { error: uploadError } = await supabase.storage.from('dossier-documents').upload(storagePath, uploadFile, {
          contentType: uploadFile.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
        uploadedPaths.push(storagePath);
        uploadedOfficialFiles.push({
          name: uploadFile.name,
          storagePath,
          mimeType: uploadFile.type,
          sizeBytes: uploadFile.size,
        });
      }
    } catch (uploadErr) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('dossier-documents').remove(uploadedPaths);
      }
      throw uploadErr;
    }

    const primaryStoragePath = uploadedOfficialFiles[0].storagePath;
    const numericAmount = payment && payment.amount > 0 ? Number(payment.amount) : 0;
    const currency = payment?.currency || 'EUR';
    const paymentAmountStr = numericAmount > 0 ? `${currency} ${numericAmount}` : null;

    const workflowMeta: DispatchedWorkflowMeta = {
      schema: 'dispatched_workflow_v1',
      documentKind,
      purpose: purpose.trim(),
      paymentAmount: paymentAmountStr,
      currency: numericAmount > 0 ? currency : undefined,
      numericAmount: numericAmount > 0 ? numericAmount : undefined,
      workflowStatus: 'dispatched',
      officialFiles: uploadedOfficialFiles,
      dispatchedAt: new Date().toISOString(),
    };

    const { error: docError } = await supabase.from('dossier_documents').insert({
      candidate_id: candidateId,
      category: 'admin_dispatched',
      direction: 'admin_dispatched',
      name: title.trim(),
      storage_path: primaryStoragePath,
      requires_signature: true,
      status: 'awaiting_signature',
      rejection_reason: null,
      signature_data: JSON.stringify(workflowMeta),
      uploaded_at: new Date().toISOString(),
    });
    if (docError) {
      await supabase.storage.from('dossier-documents').remove(uploadedPaths);
      throw docError;
    }

    const filesLabel =
      uploadedOfficialFiles.length > 1
        ? ` (${uploadedOfficialFiles.length} attached files)`
        : '';
    const notifMessage = paymentAmountStr
      ? `${purpose.trim()}${filesLabel} (Payment Required: ${paymentAmountStr})`
      : `${purpose.trim()}${filesLabel}`;

    const [{ error: notifError }, { error: auditError }] = await Promise.all([
      supabase.from('notifications').insert({
        candidate_id: candidateId,
        title: `Action Required: ${title.trim()}`,
        message: notifMessage,
        is_read: false,
      }),
      supabase.from('audit_logs').insert({
        candidate_id: candidateId,
        actor,
        action: `Dispatched Document: ${title.trim()}`,
        details: `${purpose.trim()}${filesLabel}${paymentAmountStr ? ` | Payment Required: ${paymentAmountStr}` : ''}`,
      }),
    ]);
    if (notifError) throw notifError;
    if (auditError) throw auditError;
    await refreshStore();
  };

  const submitDispatchedDocResponse = async (
    candidateId: string,
    docId: string,
    signedFilesOrFile: File | File[],
    receiptFile?: File | null,
    transactionRef?: string,
    extraMeta?: Partial<DispatchedWorkflowMeta>
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const targetDoc = candidate?.documents.find((d) => d.id === docId);
    if (!candidate || !targetDoc) throw new Error('Dispatched document record not found.');

    const rawSignedFiles = (Array.isArray(signedFilesOrFile) ? signedFilesOrFile : [signedFilesOrFile]).filter(Boolean);
    if (rawSignedFiles.length === 0) throw new Error('Please upload at least one signed document.');
    if (rawSignedFiles.length > 5) throw new Error('You can upload up to 5 signed files per submission.');

    const uploadedSignedFiles: StoredFileAttachment[] = [];
    const uploadedPaths: string[] = [];
    const batchTs = Date.now();

    try {
      for (let idx = 0; idx < rawSignedFiles.length; idx++) {
        const rawSigned = rawSignedFiles[idx];
        const processedSignedResult = await prepareUploadFile(rawSigned, {
          maxWidth: 1800,
          maxHeight: 2400,
          quality: 0.85,
          maxSizeBytes: 10 * 1024 * 1024,
        });
        const processedSigned = processedSignedResult.file;
        const safeSignedName = processedSigned.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const signedStoragePath = `${candidateId}/signed_${batchTs}_${idx}_${safeSignedName}`;
        const { error: signedUpErr } = await supabase.storage.from('dossier-documents').upload(signedStoragePath, processedSigned, {
          contentType: processedSigned.type,
          upsert: false,
        });
        if (signedUpErr) throw signedUpErr;
        uploadedPaths.push(signedStoragePath);
        uploadedSignedFiles.push({
          name: processedSigned.name,
          storagePath: signedStoragePath,
          mimeType: processedSigned.type,
          sizeBytes: processedSigned.size,
        });
      }
    } catch (uploadErr) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from('dossier-documents').remove(uploadedPaths);
      }
      throw uploadErr;
    }

    const primarySignedStoragePath = uploadedSignedFiles[0].storagePath;

    let receiptStoragePath = targetDoc.receiptStoragePath;
    if (receiptFile) {
      const processedReceiptResult = await prepareUploadFile(receiptFile, {
        maxWidth: 1800,
        maxHeight: 2400,
        quality: 0.85,
        maxSizeBytes: 10 * 1024 * 1024,
      });
      const processedReceipt = processedReceiptResult.file;
      const safeReceiptName = processedReceipt.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      receiptStoragePath = `${candidateId}/receipt_${batchTs}_${safeReceiptName}`;
      const { error: receiptUpErr } = await supabase.storage.from('dossier-documents').upload(receiptStoragePath, processedReceipt, {
        contentType: processedReceipt.type,
        upsert: false,
      });
      if (receiptUpErr) {
        await supabase.storage.from('dossier-documents').remove(uploadedPaths);
        throw receiptUpErr;
      }
    }

    const updatedMeta: DispatchedWorkflowMeta = {
      schema: 'dispatched_workflow_v1',
      documentKind: extraMeta?.documentKind || targetDoc.workflowMeta?.documentKind,
      purpose: targetDoc.purpose || targetDoc.body || '',
      paymentAmount: targetDoc.paymentAmount ?? null,
      currency: targetDoc.workflowMeta?.currency,
      numericAmount: targetDoc.workflowMeta?.numericAmount,
      workflowStatus: 'signed',
      officialFiles: targetDoc.officialFiles || targetDoc.workflowMeta?.officialFiles,
      signedStoragePath: primarySignedStoragePath,
      signedFiles: uploadedSignedFiles,
      signedCvUrl: extraMeta?.signedCvUrl || uploadedSignedFiles[0]?.storagePath || targetDoc.workflowMeta?.signedCvUrl,
      signedCoverLetterUrl:
        extraMeta?.signedCoverLetterUrl || uploadedSignedFiles[1]?.storagePath || targetDoc.workflowMeta?.signedCoverLetterUrl,
      signedSponsorLetterUrl:
        extraMeta?.signedSponsorLetterUrl || uploadedSignedFiles[2]?.storagePath || targetDoc.workflowMeta?.signedSponsorLetterUrl,
      externalSignedStoragePath: extraMeta?.externalSignedStoragePath || targetDoc.workflowMeta?.externalSignedStoragePath,
      externalSignedPdfUrl: extraMeta?.externalSignedPdfUrl || targetDoc.workflowMeta?.externalSignedPdfUrl,
      signatureStoragePath: extraMeta?.signatureStoragePath || targetDoc.workflowMeta?.signatureStoragePath,
      signatureStamped: extraMeta?.signatureStamped ?? targetDoc.workflowMeta?.signatureStamped,
      confirmationAccepted: extraMeta?.confirmationAccepted ?? targetDoc.workflowMeta?.confirmationAccepted,
      signedAt: extraMeta?.signedAt || targetDoc.workflowMeta?.signedAt,
      receiptStoragePath,
      paymentProofUrl: extraMeta?.paymentProofUrl || receiptStoragePath || targetDoc.workflowMeta?.paymentProofUrl,
      transactionRef: transactionRef?.trim() || targetDoc.transactionRef,
      dispatchedAt: targetDoc.workflowMeta?.dispatchedAt || targetDoc.uploadedAt || new Date().toISOString(),
      submittedAt: new Date().toISOString(),
    };

    const { error: updateErr } = await supabase
      .from('dossier_documents')
      .update({
        status: 'signed_pending_review',
        rejection_reason: null,
        signature_data: JSON.stringify(updatedMeta),
      })
      .eq('id', docId)
      .eq('candidate_id', candidateId);

    if (updateErr) {
      const cleanupPaths = [...uploadedPaths, ...(receiptFile && receiptStoragePath ? [receiptStoragePath] : [])];
      await supabase.storage.from('dossier-documents').remove(cleanupPaths);
      throw updateErr;
    }

    const signedCountNote =
      uploadedSignedFiles.length > 1
        ? ` (${uploadedSignedFiles.length} signed files)`
        : '';
    const { error: auditError } = await supabase.from('audit_logs').insert({
      candidate_id: candidateId,
      actor: `${candidate.name} (Applicant)`,
      action: `Candidate Submitted Signed Document & Receipt: ${targetDoc.title}`,
      details: receiptStoragePath
        ? `Uploaded signed document${signedCountNote} and payment receipt.${transactionRef?.trim() ? ` Transaction Ref: ${transactionRef.trim()}` : ''}`
        : `Uploaded signed document${signedCountNote} for coordinator approval.`,
    });
    if (auditError) throw auditError;
    await refreshStore();
  };

  const prepareAndDispatchByMode = async (
    candidateId: string,
    actor: string,
    mode: 'three_pack' | 'cv_and_cover'
  ): Promise<{ dispatched: boolean; emailSent: boolean; emailError?: string; error?: string }> => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) {
      const msg = 'Candidate record is not loaded.';
      showToast(msg, 'error');
      return { dispatched: false, emailSent: false, emailError: msg, error: msg };
    }

    const packTitle =
      mode === 'cv_and_cover'
        ? 'Official Europass CV & Cover Letter'
        : 'Official Onboarding Pack (Europass CV, Cover Letter & Sponsorship Letter)';
    const packPurpose =
      mode === 'cv_and_cover'
        ? 'Download your prepared Europass CV and Cover Letter, sign both documents, pay the €15 subscription/approval fee, and upload your signed copies plus payment receipt.'
        : 'Download your Europass CV, Cover Letter, and Official Sponsorship Letter, sign all 3 documents, pay the €15 subscription/approval fee, and upload the 3 signed documents plus your €15 payment receipt.';

    try {
      const generatedFiles: File[] =
        mode === 'cv_and_cover'
          ? await (async () => {
              const { cvFile, coverLetterFile } = await generateCvAndCoverLetterPack(candidate);
              return [cvFile, coverLetterFile];
            })()
          : await (async () => {
              const { cvFile, coverLetterFile, sponsorshipFile } =
                await generateSeparateOnboardingPdfPack(candidate);
              return [cvFile, coverLetterFile, sponsorshipFile];
            })();

      await dispatchWorkflowDocument(
        candidateId,
        packTitle,
        packPurpose,
        generatedFiles,
        { amount: 15, currency: 'EUR' },
        actor,
        'onboarding_signature_pack'
      );

      try {
        const { data: emailRes, error: emailErr } = await supabase.functions.invoke(
          'notify-document-dispatch',
          {
            body: {
              eventType: 'dispatched',
              candidateId: candidate.id,
              candidateName: candidate.name,
              candidateEmail: candidate.email,
              documentTitle: packTitle,
              purpose: packPurpose,
              paymentAmount: 15,
              currency: 'EUR',
              attachedFileNames: generatedFiles.map((f) => f.name),
              fileCount: generatedFiles.length,
            },
          }
        );

        if (emailErr || !emailRes?.sent) {
          return {
            dispatched: true,
            emailSent: false,
            emailError: emailErr?.message || emailRes?.error || 'SMTP2GO email unavailable',
          };
        }
        return { dispatched: true, emailSent: true };
      } catch (emailException) {
        return {
          dispatched: true,
          emailSent: false,
          emailError: emailException instanceof Error ? emailException.message : 'SMTP2GO unreachable',
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate and dispatch onboarding PDF pack.';
      console.error('prepareAndDispatchByMode error:', err);
      showToast(msg, 'error');
      return { dispatched: false, emailSent: false, emailError: msg, error: msg };
    }
  };

  const prepareAndDispatchOnboardingPack = (
    candidateId: string,
    actor = 'Coordinator Desk'
  ) => prepareAndDispatchByMode(candidateId, actor, 'three_pack');

  const prepareAndDispatchCvCoverLetterPack = (
    candidateId: string,
    actor = 'Coordinator Desk'
  ) => prepareAndDispatchByMode(candidateId, actor, 'cv_and_cover');

  const submitCvApplication = async (
    candidateId: string,
    formData: Omit<CandidateCvApplicationData, 'submittedAt' | 'cvPhotoStoragePath'>,
    photoFile?: File | null
  ): Promise<{ submitted: boolean; cvPhotoUrl?: string; error?: string }> => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    if (!candidate) {
      return { submitted: false, error: 'Candidate session record not loaded yet.' };
    }

    let cvPhotoStoragePath =
      candidate.processMeta?.cvApplicationData?.cvPhotoStoragePath ||
      candidate.processMeta?.cvPhotoStoragePath;
    let uploadedNewPhoto = false;

    try {
      if (photoFile) {
        const prepared = await prepareUploadFile(photoFile, {
          maxWidth: 800,
          maxHeight: 1000,
          quality: 0.88,
          maxSizeBytes: 5 * 1024 * 1024,
        });
        const cleanName = prepared.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const nextPath = `${candidateId}/cv_photo_${Date.now()}_${cleanName}`;
        const { error: upErr } = await supabase.storage
          .from('dossier-documents')
          .upload(nextPath, prepared.file, {
            contentType: prepared.file.type || 'image/jpeg',
            upsert: false,
          });
        if (upErr) throw upErr;
        cvPhotoStoragePath = nextPath;
        uploadedNewPhoto = true;
      }

      const submittedAt = new Date().toISOString();
      const cvApplicationData: CandidateCvApplicationData = {
        ...formData,
        cvPhotoStoragePath,
        submittedAt,
      };

      const nextProcessMeta: CandidateProcessMetadata = {
        ...candidate.processMeta,
        cvApplicationData,
        cvApplicationStatus: 'submitted',
        cvPhotoStoragePath,
      };

      const updatedCandidate: CandidateRecord = {
        ...candidate,
        processMeta: nextProcessMeta,
      };

      const { error: upsertErr } = await supabase
        .from('candidates')
        .upsert(toCandidateRow(updatedCandidate), { onConflict: 'id' })
        .select('id')
        .single();

      if (upsertErr) {
        if (uploadedNewPhoto && cvPhotoStoragePath) {
          await supabase.storage.from('dossier-documents').remove([cvPhotoStoragePath]);
        }
        throw upsertErr;
      }

      await supabase.from('audit_logs').insert({
        candidate_id: candidateId,
        actor: `${formData.fullName || candidate.name} (Applicant)`,
        action: 'Candidate Submitted Europass CV & Cover Letter Details',
        details: `Submitted CV details for ${formData.targetJobRole} (${formData.workExperience.length} experience entries).`,
      });

      const resolvedPhotoUrl = cvPhotoStoragePath
        ? await getSignedDocumentUrl(cvPhotoStoragePath)
        : candidate.cvPhotoUrl;

      await refreshStore();
      return { submitted: true, cvPhotoUrl: resolvedPhotoUrl };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save Europass CV application details.';
      console.error('submitCvApplication error:', err);
      return { submitted: false, error: msg };
    }
  };

  const signAndSubmitOnboardingPack = async (
    candidateId: string,
    docId: string,
    payload: {
      signedCvFile: File;
      signedCoverLetterFile: File;
      signedSponsorLetterFile: File;
      paymentReceiptFile: File;
      transactionRef?: string;
      confirmationAccepted?: boolean;
    }
  ): Promise<{ signed: boolean; emailSent: boolean; emailError?: string; error?: string }> => {
    const {
      signedCvFile,
      signedCoverLetterFile,
      signedSponsorLetterFile,
      paymentReceiptFile,
      transactionRef,
      confirmationAccepted = true,
    } = payload;

    if (!signedCvFile || !signedCoverLetterFile || !signedSponsorLetterFile || !paymentReceiptFile) {
      return {
        signed: false,
        emailSent: false,
        error: 'Please upload all 4 required files: Signed Europass CV, Signed Cover Letter, Signed Official Sponsorship Letter, and €15 Payment Receipt.',
      };
    }

    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const targetDoc = candidate?.documents.find((d) => d.id === docId);
    if (!candidate || !targetDoc) {
      return {
        signed: false,
        emailSent: false,
        error: 'Dispatched document pack not found.',
      };
    }

    const signedDateReadable = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const signedAtIso = new Date().toISOString();

    try {
      const renameWithPrefix = (file: File, prefix: string): File =>
        new File([file], `${prefix}_${file.name}`, { type: file.type || 'application/pdf' });

      const signedFilesToUpload: File[] = [
        renameWithPrefix(signedCvFile, 'Signed_Europass_CV'),
        renameWithPrefix(signedCoverLetterFile, 'Signed_Cover_Letter'),
        renameWithPrefix(signedSponsorLetterFile, 'Signed_Official_Sponsorship_Letter'),
      ];

      await submitDispatchedDocResponse(
        candidateId,
        docId,
        signedFilesToUpload,
        paymentReceiptFile,
        transactionRef,
        {
          documentKind: 'onboarding_signature_pack',
          signatureStamped: false,
          confirmationAccepted,
          signedAt: signedAtIso,
        }
      );

      // Email confirmation copy via SMTP2GO Edge Function
      try {
        const { data: emailRes, error: emailErr } = await supabase.functions.invoke(
          'notify-document-dispatch',
          {
            body: {
              eventType: 'signed_confirmation',
              candidateId: candidate.id,
              candidateName: candidate.name,
              candidateEmail: candidate.email,
              documentTitle: targetDoc.title,
              signedAt: signedDateReadable,
              signedFileNames: signedFilesToUpload.map((f) => f.name),
            },
          }
        );

        if (emailErr || !emailRes?.sent) {
          return {
            signed: true,
            emailSent: false,
            emailError: emailErr?.message || emailRes?.error || 'SMTP2GO confirmation unavailable',
          };
        }
        return { signed: true, emailSent: true };
      } catch (emailException) {
        return {
          signed: true,
          emailSent: false,
          emailError: emailException instanceof Error ? emailException.message : 'SMTP2GO unreachable',
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit signed documents and €15 receipt.';
      console.error('signAndSubmitOnboardingPack error:', err);
      return { signed: false, emailSent: false, error: msg };
    }
  };

  const approveAndScheduleZoom = async (
    candidateId: string,
    docId: string,
    params: {
      approvedAt: string;
      zoomScheduledAt: string;
      zoomLink: string;
    },
    actor = 'Coordinator Desk'
  ): Promise<{ approved: boolean; emailSent: boolean; emailError?: string; error?: string }> => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const targetDoc = candidate?.documents.find((d) => d.id === docId);
    if (!candidate || !targetDoc) {
      const msg = 'Dispatched document record not found.';
      showToast(msg, 'error');
      return { approved: false, emailSent: false, emailError: msg, error: msg };
    }

    const approvedAtIso = params.approvedAt || new Date().toISOString();
    const zoomScheduledIso = params.zoomScheduledAt;
    const zoomLinkClean = params.zoomLink.trim();
    const zoomScheduledDateObj = new Date(zoomScheduledIso);
    const zoomScheduledLabel = !Number.isNaN(zoomScheduledDateObj.getTime())
      ? zoomScheduledDateObj.toLocaleString('en-GB', {
          dateStyle: 'full',
          timeStyle: 'short',
        })
      : zoomScheduledIso;

    const updatedMeta: DispatchedWorkflowMeta = {
      schema: 'dispatched_workflow_v1',
      documentKind: targetDoc.workflowMeta?.documentKind || 'onboarding_signature_pack',
      purpose: targetDoc.purpose || targetDoc.body || '',
      paymentAmount: targetDoc.paymentAmount ?? 'EUR 15',
      currency: targetDoc.workflowMeta?.currency || 'EUR',
      numericAmount: targetDoc.workflowMeta?.numericAmount ?? 15,
      workflowStatus: 'approved',
      officialFiles: targetDoc.officialFiles || targetDoc.workflowMeta?.officialFiles,
      signedStoragePath: targetDoc.signedStoragePath,
      signedFiles: targetDoc.signedFiles || targetDoc.workflowMeta?.signedFiles,
      externalSignedStoragePath:
        targetDoc.externalSignedStoragePath || targetDoc.workflowMeta?.externalSignedStoragePath,
      externalSignedPdfUrl:
        targetDoc.externalSignedStoragePath || targetDoc.workflowMeta?.externalSignedPdfUrl,
      signatureStoragePath: targetDoc.workflowMeta?.signatureStoragePath,
      signatureStamped: targetDoc.workflowMeta?.signatureStamped,
      confirmationAccepted: targetDoc.workflowMeta?.confirmationAccepted,
      signedAt: targetDoc.workflowMeta?.signedAt,
      receiptStoragePath: targetDoc.receiptStoragePath,
      paymentProofUrl:
        targetDoc.workflowMeta?.paymentProofUrl ||
        targetDoc.receiptStoragePath ||
        targetDoc.paymentProofUrl,
      transactionRef: targetDoc.transactionRef,
      zoomScheduledAt: zoomScheduledIso,
      zoomLink: zoomLinkClean || undefined,
      dispatchedAt: targetDoc.workflowMeta?.dispatchedAt || targetDoc.uploadedAt || approvedAtIso,
      submittedAt: targetDoc.workflowMeta?.submittedAt,
      approvedAt: approvedAtIso,
    };

    const previous = candidatesRef.current;
    markDocsRecentlyMutated([docId]);
    markCandidateRecentlyMutated(candidateId);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedDocRow, error: docErr } = await supabase
        .from('dossier_documents')
        .update({
          status: 'verified',
          rejection_reason: null,
          signature_data: JSON.stringify(updatedMeta),
        })
        .eq('id', docId)
        .eq('candidate_id', candidateId)
        .select('*')
        .single();

      if (docErr || !confirmedDocRow) {
        const errMsg = docErr?.message || 'Failed to update document status to approved.';
        console.error('Supabase approveAndScheduleZoom UPDATE failed:', docErr);
        recentlyMutatedDocIdsRef.current.delete(docId);
        recentlyMutatedCandidateIdsRef.current.delete(candidateId);
        showToast(errMsg, 'error');
        return { approved: false, emailSent: false, emailError: errMsg, error: errMsg };
      }

      // Persist Zoom interview schedule onto candidate profile processMeta so portal shows it cleanly
      const updatedProcessMeta: CandidateProcessMetadata = {
        ...candidate.processMeta,
        videoInterview: {
          meetingUrl: zoomLinkClean || candidate.processMeta?.videoInterview?.meetingUrl || '',
          meetingId: candidate.processMeta?.videoInterview?.meetingId || 'DMREC-ZOOM-2027',
          passcode: candidate.processMeta?.videoInterview?.passcode || '',
          scheduledAt: zoomScheduledIso,
          coordinatorName: actor,
          preparationNotes:
            candidate.processMeta?.videoInterview?.preparationNotes ||
            'Please keep your original passport ready and test your camera and microphone 10 minutes before the session.',
        },
      };
      const nextKycNote = serializeKycNote({
        ...candidate,
        processMeta: updatedProcessMeta,
      });

      const { error: candErr } = await supabase
        .from('candidates')
        .update({
          kyc_note: nextKycNote,
        })
        .eq('id', candidateId)
        .select('id')
        .single();
      if (candErr) {
        console.warn('Candidate Zoom metadata update warning:', candErr.message);
      }

      const base = getBaseTemplateForCandidate(candidate.email, candidate.schemeType);
      const confirmedDoc = await mapSingleDocumentRow(confirmedDocRow as DbDocumentRow, base);
      markDocsRecentlyMutated([docId]);
      markCandidateRecentlyMutated(candidateId);

      const notifTitle = 'Approved & Zoom Verification Scheduled';
      const notifMsg = `Your signed documents and €15 fee receipt are approved! Zoom session scheduled for ${zoomScheduledLabel}.${zoomLinkClean ? ` Join link: ${zoomLinkClean}` : ''}`;
      const auditAction = 'Approved Onboarding Pack & Scheduled Zoom';
      const auditDetails = `Coordinator approved signed documents and €15 receipt. Zoom scheduled for ${zoomScheduledLabel}.`;

      const [{ data: notifRow }, { data: auditRow }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(candidate, notifTitle, notifMsg, 'success');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      const synced = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              processMeta: updatedProcessMeta,
              documents: c.documents.map((d) => (d.id === docId ? confirmedDoc : d)),
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = synced;
      setCandidates(synced);
    } catch (err) {
      recentlyMutatedDocIdsRef.current.delete(docId);
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = err instanceof Error ? err.message : 'Unable to complete final approval.';
      console.error('approveAndScheduleZoom error:', err);
      showToast(errMsg, 'error');
      return { approved: false, emailSent: false, emailError: errMsg, error: errMsg };
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }

    // Trigger SMTP2GO email via Edge Function with eventType = 'final_approval_zoom'
    try {
      const { data: emailRes, error: emailErr } = await supabase.functions.invoke(
        'notify-document-dispatch',
        {
          body: {
            eventType: 'final_approval_zoom',
            candidateId: candidate.id,
            candidateName: candidate.name,
            candidateEmail: candidate.email,
            documentTitle: targetDoc.title,
            approvedAt: approvedAtIso,
            zoomScheduledAt: zoomScheduledIso,
            zoomScheduledLabel,
            zoomLink: zoomLinkClean,
          },
        }
      );

      if (emailErr || !emailRes?.sent) {
        return {
          approved: true,
          emailSent: false,
          emailError: emailErr?.message || emailRes?.error || 'SMTP2GO email unavailable',
        };
      }
      return { approved: true, emailSent: true };
    } catch (emailException) {
      return {
        approved: true,
        emailSent: false,
        emailError: emailException instanceof Error ? emailException.message : 'SMTP2GO unreachable',
      };
    }
  };

  const sendDocumentApprovedEmail = async (
    candidate: CandidateRecord,
    documentTitle: string,
    opts?: {
      hasPaymentReceipt?: boolean;
      paymentAmount?: number;
      currency?: string;
    }
  ): Promise<{ emailSent: boolean; emailError?: string }> => {
    try {
      const video = candidate.processMeta?.videoInterview;
      const { data: emailRes, error: emailError } = await supabase.functions.invoke(
        'notify-document-dispatch',
        {
          body: {
            eventType: 'approved',
            candidateId: candidate.id,
            candidateName: candidate.name,
            fullName: candidate.name,
            candidateEmail: candidate.email,
            documentTitle,
            hasPaymentReceipt: Boolean(opts?.hasPaymentReceipt),
            paymentAmount: opts?.paymentAmount ?? 0,
            currency: opts?.currency || 'EUR',
            zoomDateTime: video?.scheduledAt || '',
            zoomMeetingId: video?.meetingId || '',
            zoomPasscode: video?.passcode || '',
            zoomLink: video?.meetingUrl || '',
          },
        }
      );

      if (emailError || !emailRes?.sent) {
        return {
          emailSent: false,
          emailError: emailError?.message || emailRes?.error || 'Email service unavailable',
        };
      }
      return { emailSent: true };
    } catch (err) {
      return {
        emailSent: false,
        emailError: err instanceof Error ? err.message : 'Email service unreachable',
      };
    }
  };

  const reviewDispatchedDocument = async (
    candidateId: string,
    docId: string,
    approved: boolean,
    rejectionReason = '',
    actor = 'Coordinator Desk'
  ) => {
    const candidate = candidatesRef.current.find((item) => item.id === candidateId);
    const targetDoc = candidate?.documents.find((d) => d.id === docId);
    if (!candidate || !targetDoc) throw new Error('Dispatched document record not found.');
    if (!approved && !rejectionReason.trim()) {
      throw new Error('Please enter a reason when requesting correction or re-upload.');
    }

    const updatedMeta: DispatchedWorkflowMeta = {
      schema: 'dispatched_workflow_v1',
      purpose: targetDoc.purpose || targetDoc.body || '',
      paymentAmount: targetDoc.paymentAmount ?? null,
      currency: targetDoc.workflowMeta?.currency,
      numericAmount: targetDoc.workflowMeta?.numericAmount,
      workflowStatus: approved ? 'approved' : 'rejected',
      officialFiles: targetDoc.officialFiles || targetDoc.workflowMeta?.officialFiles,
      signedStoragePath: targetDoc.signedStoragePath,
      signedFiles: targetDoc.signedFiles || targetDoc.workflowMeta?.signedFiles,
      receiptStoragePath: targetDoc.receiptStoragePath,
      transactionRef: targetDoc.transactionRef,
      dispatchedAt: targetDoc.workflowMeta?.dispatchedAt || targetDoc.uploadedAt || new Date().toISOString(),
      submittedAt: targetDoc.workflowMeta?.submittedAt,
      approvedAt: approved ? new Date().toISOString() : undefined,
    };

    const previous = candidatesRef.current;
    const optimistic = previous.map((c) =>
      c.id === candidateId
        ? {
            ...c,
            documents: c.documents.map((d) =>
              d.id === docId
                ? {
                    ...d,
                    status: (approved ? 'verified' : 'rejected') as DocumentStatus,
                    workflowStatus: (approved ? 'approved' : 'rejected') as DispatchedWorkflowStatus,
                    rejectionReason: approved ? undefined : rejectionReason.trim(),
                    workflowMeta: updatedMeta,
                  }
                : d
            ),
          }
        : c
    );
    candidatesRef.current = optimistic;
    setCandidates(optimistic);

    markDocsRecentlyMutated([docId]);
    activeMutationsRef.current += 1;
    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('dossier_documents')
        .update({
          status: approved ? 'verified' : 'rejected',
          rejection_reason: approved ? null : rejectionReason.trim(),
          signature_data: JSON.stringify(updatedMeta),
        })
        .eq('id', docId)
        .eq('candidate_id', candidateId)
        .select('*')
        .single();
      if (updateErr || !confirmedRow) {
        throw updateErr || new Error('Dispatched document row was not updated in Supabase.');
      }

      const base = getBaseTemplateForCandidate(candidate.email, candidate.schemeType);
      const confirmedDoc = await mapSingleDocumentRow(confirmedRow as DbDocumentRow, base);
      markDocsRecentlyMutated([docId]);

      const notifTitle = approved
        ? `Approved: ${targetDoc.title}`
        : `Re-upload Requested: ${targetDoc.title}`;
      const notifMessage = approved
        ? `Your signed document${targetDoc.receiptStoragePath ? ' and payment receipt' : ''} for "${targetDoc.title}" have been approved by your coordinator.`
        : `Coordinator requested correction for "${targetDoc.title}": ${rejectionReason.trim()}`;

      const [{ data: insertedNotif, error: notifErr }, { data: insertedAudit, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMessage,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: approved
              ? `Approved Signed Doc & Receipt: ${targetDoc.title}`
              : `Requested Correction for Dispatched Doc: ${targetDoc.title}`,
            details: approved ? 'Coordinator approved signed document and payment submission.' : `Reason: ${rejectionReason.trim()}`,
          })
          .select('*')
          .single(),
      ]);
      if (notifErr) console.warn('Notification insert failed after dispatch review:', notifErr.message);
      if (auditErr) console.warn('Audit log insert failed after dispatch review:', auditErr.message);

      const newNotif = insertedNotif
        ? mapNotificationRow(insertedNotif as DbNotificationRow)
        : pushNotification(candidate, notifTitle, notifMessage, approved ? 'success' : 'warning');
      const newAudit = insertedAudit
        ? mapAuditLogRow(insertedAudit as DbAuditLogRow)
        : createAuditEntry(
            actor,
            approved ? `Approved Signed Doc & Receipt: ${targetDoc.title}` : `Requested Correction for Dispatched Doc: ${targetDoc.title}`,
            approved ? 'Coordinator approved signed document and payment submission.' : `Reason: ${rejectionReason.trim()}`
          );

      const nextCandidates = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              documents: c.documents.map((d) => (d.id === docId ? confirmedDoc : d)),
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = nextCandidates;
      setCandidates(nextCandidates);
    } catch (error) {
      recentlyMutatedDocIdsRef.current.delete(docId);
      candidatesRef.current = previous;
      setCandidates(previous);
      console.error('Supabase reviewDispatchedDocument UPDATE failed:', error);
      showToast(error instanceof Error ? error.message : 'Unable to save review decision.', 'error');
      throw error;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }

    const emailPromise = approved
      ? sendDocumentApprovedEmail(candidate, targetDoc.title, {
          hasPaymentReceipt: Boolean(targetDoc.receiptStoragePath || targetDoc.paymentAmount),
          paymentAmount: targetDoc.workflowMeta?.numericAmount || 0,
          currency: targetDoc.workflowMeta?.currency || 'EUR',
        })
      : undefined;

    return { emailPromise };
  };

  const deleteDispatchedDocument = async (
    documentId: string,
    actor = 'Coordinator Desk'
  ) => {
    let targetCandidateId: string | undefined;
    let targetDoc: DocumentRecord | undefined;

    for (const c of candidatesRef.current) {
      const found = c.documents.find((d) => d.id === documentId);
      if (found) {
        targetCandidateId = c.id;
        targetDoc = found;
        break;
      }
    }

    const storagePaths = new Set<string>();
    if (targetDoc) {
      if (targetDoc.storagePath) storagePaths.add(targetDoc.storagePath);
      targetDoc.officialFiles?.forEach((f) => {
        if (f.storagePath) storagePaths.add(f.storagePath);
      });
      if (targetDoc.signedStoragePath) storagePaths.add(targetDoc.signedStoragePath);
      targetDoc.signedFiles?.forEach((f) => {
        if (f.storagePath) storagePaths.add(f.storagePath);
      });
      if (targetDoc.receiptStoragePath) storagePaths.add(targetDoc.receiptStoragePath);
    } else {
      const { data: row } = await supabase
        .from('dossier_documents')
        .select('id, candidate_id, name, storage_path, signature_data')
        .eq('id', documentId)
        .maybeSingle();
      if (row) {
        targetCandidateId = String(row.candidate_id || '');
        if (row.storage_path) storagePaths.add(String(row.storage_path));
        if (typeof row.signature_data === 'string' && row.signature_data) {
          try {
            const wf = JSON.parse(row.signature_data) as Partial<DispatchedWorkflowMeta>;
            wf.officialFiles?.forEach((f) => {
              if (f.storagePath) storagePaths.add(f.storagePath);
            });
            if (wf.signedStoragePath) storagePaths.add(wf.signedStoragePath);
            wf.signedFiles?.forEach((f) => {
              if (f.storagePath) storagePaths.add(f.storagePath);
            });
            if (wf.receiptStoragePath) storagePaths.add(wf.receiptStoragePath);
          } catch {
            // Ignore non-JSON signature_data
          }
        }
      }
    }

    const previous = candidatesRef.current;
    const optimistic = previous.map((c) => ({
      ...c,
      documents: c.documents.filter((d) => d.id !== documentId),
    }));
    deletedDocIdsRef.current.add(documentId);
    candidatesRef.current = optimistic;
    setCandidates(optimistic);
    activeMutationsRef.current += 1;

    try {
      const pathsList = Array.from(storagePaths).filter(Boolean);
      if (pathsList.length > 0) {
        const { error: removeStorageErr } = await supabase.storage
          .from('dossier-documents')
          .remove(pathsList);
        if (removeStorageErr) {
          console.warn('Non-fatal storage cleanup error during dispatch delete:', removeStorageErr.message);
        }
      }

      const { error: deleteErr } = await supabase
        .from('dossier_documents')
        .delete()
        .eq('id', documentId);
      if (deleteErr) throw deleteErr;

      if (targetCandidateId) {
        await supabase.from('audit_logs').insert({
          candidate_id: targetCandidateId,
          actor,
          action: `Deleted / Revoked Dispatched Document: ${targetDoc?.title || documentId}`,
          details: `Coordinator removed dispatched document and ${pathsList.length} attached storage file(s).`,
        });
      }

      await refreshStore();
    } catch (error) {
      deletedDocIdsRef.current.delete(documentId);
      candidatesRef.current = previous;
      setCandidates(previous);
      showToast(error instanceof Error ? error.message : 'Unable to delete dispatched document.', 'error');
      throw error;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  // Account Approval for Registration (direct Supabase update + .select().single())
  const approveAccount = async (
    candidateId: string,
    sponsorCode?: string,
    caseOrderId?: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<boolean> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      showToast('Candidate record not found in memory.', 'error');
      return false;
    }

    const nextSponsorCode = sponsorCode || targetCandidate.employer.sponsorCode;
    const nextCaseOrderId = caseOrderId || targetCandidate.siriCaseOrder.caseOrderId;
    const nextKycNote = serializeKycNote({ ...targetCandidate, kycNote: '' });

    const previous = candidatesRef.current;
    const optimisticCandidate: CandidateRecord = {
      ...targetCandidate,
      accountStatus: 'approved',
      accountRejectionReason: undefined,
      kycNote: '',
      employer: {
        ...targetCandidate.employer,
        sponsorCode: nextSponsorCode,
      },
      siriCaseOrder: {
        ...targetCandidate.siriCaseOrder,
        caseOrderId: nextCaseOrderId,
      },
    };
    const optimisticList = previous.map((c) => (c.id === candidateId ? optimisticCandidate : c));
    markCandidateRecentlyMutated(candidateId);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('candidates')
        .update({
          account_status: 'approved',
          sponsor_code: nextSponsorCode || null,
          case_order_id: nextCaseOrderId || null,
          kyc_note: nextKycNote,
        })
        .eq('id', candidateId)
        .select('id, account_status, sponsor_code, case_order_id, kyc_note')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Database refused account approval update.';
        console.error('Supabase approveAccount UPDATE failed:', updateErr);
        recentlyMutatedCandidateIdsRef.current.delete(candidateId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Failed to approve account: ${errMsg}`, 'error');
        return false;
      }

      const confirmedNotifTitle = 'Account Approved & Portal Unlocked';
      const confirmedNotifMsg = `Your registration has been approved. Sponsor code ${confirmedRow.sponsor_code || nextSponsorCode} and Case Order ID ${confirmedRow.case_order_id || nextCaseOrderId} have been registered.`;
      const auditAction = 'Account Registration Approved';
      const auditDetails = `Unlocked candidate portal dossier. Assigned Sponsor: ${confirmedRow.sponsor_code || nextSponsorCode}`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: confirmedNotifTitle,
            message: confirmedNotifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after account approval:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after account approval:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, confirmedNotifTitle, confirmedNotifMsg, 'success');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      markCandidateRecentlyMutated(candidateId);
      const confirmedStatus = String(confirmedRow.account_status || 'approved').trim().toLowerCase() as AccountStatus;
      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              accountStatus: confirmedStatus,
              accountRejectionReason: undefined,
              kycNote: '',
              employer: {
                ...c.employer,
                sponsorCode: confirmedRow.sponsor_code || nextSponsorCode,
              },
              siriCaseOrder: {
                ...c.siriCaseOrder,
                caseOrderId: confirmedRow.case_order_id || nextCaseOrderId,
              },
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      return true;
    } catch (error) {
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to save account approval.';
      console.error('Supabase approveAccount exception:', error);
      showToast(`Failed to approve account: ${errMsg}`, 'error');
      return false;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  const rejectAccount = async (
    candidateId: string,
    reason: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<boolean> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      showToast('Candidate record not found in memory.', 'error');
      return false;
    }

    const cleanReason = reason.trim();
    const nextKycNote = serializeKycNote({ ...targetCandidate, kycNote: cleanReason });
    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? {
            ...c,
            accountStatus: 'rejected' as AccountStatus,
            accountRejectionReason: cleanReason,
            kycNote: cleanReason,
          }
        : c
    );
    markCandidateRecentlyMutated(candidateId);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('candidates')
        .update({
          account_status: 'rejected',
          kyc_note: nextKycNote,
        })
        .eq('id', candidateId)
        .select('id, account_status')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Database refused account status update.';
        console.error('Supabase rejectAccount UPDATE failed:', updateErr);
        recentlyMutatedCandidateIdsRef.current.delete(candidateId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Failed to update account hold: ${errMsg}`, 'error');
        return false;
      }

      const notifTitle = 'Registration Feedback & Action Required';
      const notifMsg = `Your account registration was not approved: ${cleanReason}. Please update your details or contact the help desk.`;
      const auditAction = 'Account Registration Rejected';
      const auditDetails = `Registration rejected. Reason: ${cleanReason}`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after account rejection:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after account rejection:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'error');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      markCandidateRecentlyMutated(candidateId);
      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              accountStatus: String(confirmedRow.account_status || 'rejected').trim().toLowerCase() as AccountStatus,
              accountRejectionReason: cleanReason,
              kycNote: cleanReason,
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      return true;
    } catch (error) {
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to save account hold status.';
      console.error('Supabase rejectAccount exception:', error);
      showToast(`Failed to update account hold: ${errMsg}`, 'error');
      return false;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  // Permanent Candidate Deletion (Storage + DB + Auth RPC)
  const deleteCandidatePermanently = async (candidateId: string): Promise<void> => {
    try {
      // 1. List and remove all objects in private 'dossier-documents' bucket under folder `${candidateId}`
      const { data: files, error: listError } = await supabase.storage
        .from('dossier-documents')
        .list(candidateId);

      const pathsToRemove: string[] = [];
      if (!listError && files && files.length > 0) {
        for (const file of files) {
          pathsToRemove.push(`${candidateId}/${file.name}`);
        }
      }

      // Also collect any explicit storage paths recorded in candidate records
      const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
      if (targetCandidate) {
        if (targetCandidate.avatarStoragePath) {
          pathsToRemove.push(targetCandidate.avatarStoragePath);
        }
        for (const doc of targetCandidate.documents) {
          if (doc.storagePath) pathsToRemove.push(doc.storagePath);
          if (doc.signedStoragePath) pathsToRemove.push(doc.signedStoragePath);
          if (doc.receiptStoragePath) pathsToRemove.push(doc.receiptStoragePath);
        }
      }

      const uniquePaths = Array.from(new Set(pathsToRemove));
      if (uniquePaths.length > 0) {
        await supabase.storage.from('dossier-documents').remove(uniquePaths);
      }

      // 2. Call RPC 'delete_candidate_permanently' to permanently delete records and auth user
      const { error: rpcError } = await supabase.rpc('delete_candidate_permanently', {
        target_candidate_id: candidateId,
      });

      if (rpcError) {
        console.warn('RPC delete_candidate_permanently failed or not found, performing cascade delete fallback:', rpcError);
        await supabase.from('notifications').delete().eq('candidate_id', candidateId);
        await supabase.from('audit_logs').delete().eq('candidate_id', candidateId);
        await supabase.from('dossier_documents').delete().eq('candidate_id', candidateId);
        const { error: candidateDelError } = await supabase.from('candidates').delete().eq('id', candidateId);
        if (candidateDelError) throw candidateDelError;
      }

      // 3. Refresh local store state and select next candidate
      const remaining = candidatesRef.current.filter((c) => c.id !== candidateId);
      candidatesRef.current = remaining;
      setCandidates(remaining);

      if (selectedCandidateId === candidateId) {
        const nextId = remaining[0]?.id || '';
        setSelectedCandidateId(nextId);
      }

      await refreshStore();
    } catch (error) {
      console.error('Error permanently deleting candidate:', error);
      throw error;
    }
  };

  // Document Verification (direct Supabase update + .select().single() confirmation)
  const verifyDocument = async (
    candidateId: string,
    docId: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<{ verified: boolean; emailSent: boolean; emailError?: string; error?: string }> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      const msg = 'Candidate profile not loaded.';
      showToast(msg, 'error');
      return { verified: false, emailSent: false, emailError: msg, error: msg };
    }

    const targetDoc = targetCandidate.documents.find((d) => d.id === docId);
    if (!targetDoc) {
      const msg = 'Document record not found.';
      showToast(msg, 'error');
      return { verified: false, emailSent: false, emailError: msg, error: msg };
    }

    const verifiedDocTitle = targetDoc.title || targetDoc.name || 'Document';
    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? {
            ...c,
            documents: c.documents.map((d) =>
              d.id === docId
                ? { ...d, status: 'verified' as const, rejectionReason: undefined }
                : d
            ),
          }
        : c
    );
    markDocsRecentlyMutated([docId]);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('dossier_documents')
        .update({
          status: 'verified',
          rejection_reason: null,
        })
        .eq('id', docId)
        .eq('candidate_id', candidateId)
        .select('*')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Document status could not be updated in database.';
        console.error('Supabase verifyDocument UPDATE failed:', updateErr);
        recentlyMutatedDocIdsRef.current.delete(docId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Verification failed for "${verifiedDocTitle}": ${errMsg}`, 'error');
        return { verified: false, emailSent: false, emailError: errMsg, error: errMsg };
      }

      const base = getBaseTemplateForCandidate(targetCandidate.email, targetCandidate.schemeType);
      const confirmedDoc = await mapSingleDocumentRow(confirmedRow as DbDocumentRow, base);
      markDocsRecentlyMutated([docId]);

      const notifTitle = 'Document Approved';
      const notifMsg = `Your document "${verifiedDocTitle}" has been verified and cleared by the caseworker.`;
      const auditAction = 'Document Verified';
      const auditDetails = `Approved document: ${verifiedDocTitle}`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after document verification:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after document verification:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'success');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              documents: c.documents.map((d) => (d.id === docId ? confirmedDoc : d)),
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
    } catch (error) {
      recentlyMutatedDocIdsRef.current.delete(docId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to persist document verification.';
      console.error('Supabase verifyDocument exception:', error);
      showToast(`Verification failed for "${verifiedDocTitle}": ${errMsg}`, 'error');
      return { verified: false, emailSent: false, emailError: errMsg, error: errMsg };
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }

    const emailRes = await sendDocumentApprovedEmail(targetCandidate, verifiedDocTitle);
    return {
      verified: true,
      emailSent: emailRes.emailSent,
      emailError: emailRes.emailError,
    };
  };

  // Batch verify multiple candidate documents in a single Supabase UPDATE
  const bulkVerifyDocuments = async (
    candidateId: string,
    docIds: string[],
    actor = 'Coordinator Desk'
  ): Promise<{ verifiedCount: number; error?: string }> => {
    const uniqueDocIds = Array.from(new Set(docIds.filter(Boolean)));
    if (uniqueDocIds.length === 0) {
      return { verifiedCount: 0, error: 'No documents selected.' };
    }

    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      const msg = 'Candidate profile not loaded.';
      showToast(msg, 'error');
      return { verifiedCount: 0, error: msg };
    }

    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? {
            ...c,
            documents: c.documents.map((d) =>
              uniqueDocIds.includes(d.id)
                ? { ...d, status: 'verified' as const, rejectionReason: undefined }
                : d
            ),
          }
        : c
    );
    markDocsRecentlyMutated(uniqueDocIds);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRows, error: updateErr } = await supabase
        .from('dossier_documents')
        .update({
          status: 'verified',
          rejection_reason: null,
        })
        .eq('candidate_id', candidateId)
        .in('id', uniqueDocIds)
        .select('*');

      if (updateErr || !confirmedRows || confirmedRows.length === 0) {
        const errMsg = updateErr?.message || 'No matching document rows were updated in database.';
        console.error('Supabase bulkVerifyDocuments UPDATE failed:', updateErr);
        for (const id of uniqueDocIds) recentlyMutatedDocIdsRef.current.delete(id);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Bulk verification failed: ${errMsg}`, 'error');
        return { verifiedCount: 0, error: errMsg };
      }

      const typedConfirmed = confirmedRows as DbDocumentRow[];
      const base = getBaseTemplateForCandidate(targetCandidate.email, targetCandidate.schemeType);
      const confirmedDocs = await Promise.all(typedConfirmed.map((row) => mapSingleDocumentRow(row, base)));
      const confirmedMap = new Map(confirmedDocs.map((d) => [d.id, d]));
      markDocsRecentlyMutated(confirmedDocs.map((d) => d.id));

      const patchedDocs = targetCandidate.documents.map((d) => confirmedMap.get(d.id) || d);
      const candidateUploadedDocs = patchedDocs.filter(
        (d) => !(d.category === 'admin_dispatched' || d.isDispatchedByAdmin)
      );
      const allCandidateDocsVerified =
        candidateUploadedDocs.length > 0 &&
        candidateUploadedDocs.every((d) => String(d.status || '').toLowerCase() === 'verified');

      const docNames = confirmedDocs.map((d) => d.title || d.name || 'Document');
      const notifTitle = allCandidateDocsVerified
        ? 'All Submitted Documents Verified'
        : `${confirmedDocs.length} Document${confirmedDocs.length === 1 ? '' : 's'} Verified by Coordinator`;
      const notifMsg = allCandidateDocsVerified
        ? `All ${candidateUploadedDocs.length} submitted dossier documents have been verified by your coordinator.`
        : `Coordinator verified ${confirmedDocs.length} document${confirmedDocs.length === 1 ? '' : 's'}: ${docNames.join(', ')}.`;
      const auditAction = 'Bulk Document Verification';
      const auditDetails = `Coordinator verified ${confirmedDocs.length} document(s): ${docNames.join(', ')}.`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after bulk document verification:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after bulk document verification:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'success');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              documents: c.documents.map((d) => confirmedMap.get(d.id) || d),
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      showToast(`${confirmedDocs.length} document${confirmedDocs.length === 1 ? '' : 's'} verified.`, 'success');
      return { verifiedCount: confirmedDocs.length };
    } catch (error) {
      for (const id of uniqueDocIds) recentlyMutatedDocIdsRef.current.delete(id);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to complete bulk document verification.';
      console.error('Supabase bulkVerifyDocuments exception:', error);
      showToast(`Bulk verification failed: ${errMsg}`, 'error');
      return { verifiedCount: 0, error: errMsg };
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  const rejectDocument = async (
    candidateId: string,
    docId: string,
    reason: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<boolean> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      showToast('Candidate profile not loaded.', 'error');
      return false;
    }

    const targetDoc = targetCandidate.documents.find((d) => d.id === docId);
    if (!targetDoc) {
      showToast('Document record not found.', 'error');
      return false;
    }

    const cleanReason = reason.trim();
    const rejectedDocTitle = targetDoc.title || targetDoc.name || 'Document';
    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? {
            ...c,
            documents: c.documents.map((d) =>
              d.id === docId
                ? { ...d, status: 'rejected' as const, rejectionReason: cleanReason }
                : d
            ),
          }
        : c
    );
    markDocsRecentlyMutated([docId]);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('dossier_documents')
        .update({
          status: 'rejected',
          rejection_reason: cleanReason,
        })
        .eq('id', docId)
        .eq('candidate_id', candidateId)
        .select('*')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Document status could not be updated in database.';
        console.error('Supabase rejectDocument UPDATE failed:', updateErr);
        recentlyMutatedDocIdsRef.current.delete(docId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Failed to reject "${rejectedDocTitle}": ${errMsg}`, 'error');
        return false;
      }

      const base = getBaseTemplateForCandidate(targetCandidate.email, targetCandidate.schemeType);
      const confirmedDoc = await mapSingleDocumentRow(confirmedRow as DbDocumentRow, base);
      markDocsRecentlyMutated([docId]);

      const notifTitle = 'Document Requires Re-upload';
      const notifMsg = `"${rejectedDocTitle}" was rejected: ${cleanReason}. Please upload a new scan to proceed.`;
      const auditAction = 'Document Rejected';
      const auditDetails = `Flagged "${rejectedDocTitle}". Feedback: ${cleanReason}`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after document rejection:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after document rejection:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'warning');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              documents: c.documents.map((d) => (d.id === docId ? confirmedDoc : d)),
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      return true;
    } catch (error) {
      recentlyMutatedDocIdsRef.current.delete(docId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to save document rejection.';
      console.error('Supabase rejectDocument exception:', error);
      showToast(`Failed to reject "${rejectedDocTitle}": ${errMsg}`, 'error');
      return false;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  const reuploadDocument = (
    candidateId: string,
    docId: string,
    fileData: string,
    fileName: string,
    fileType = 'application/pdf'
  ) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        let docTitle = 'Document';
        const updatedDocs = c.documents.map((d) => {
          if (d.id === docId) {
            docTitle = d.title || d.name || 'Document';
            return {
              ...d,
              status: 'pending' as const,
              rejectionReason: undefined,
              fileData,
              filename: fileName,
              fileType,
              uploadedAt: new Date().toISOString(),
            };
          }
          return d;
        });

        const log = createAuditEntry(
          `${c.name} (Applicant)`,
          `Candidate Uploaded / Replaced Document: ${docTitle}`,
          `Uploaded revised file for "${docTitle}" (${fileName})`
        );

        return {
          ...c,
          kycStatus: (c.kycStatus === 'verified' ? 'verified' : 'submitted') as KycStatus,
          documents: updatedDocs,
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  // Two-way Document Dispatch (Admin -> Candidate)
  const dispatchAdminDocument = (
    candidateId: string,
    title: string,
    category: string,
    body: string,
    requiresSignature: boolean,
    fileData?: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        const newDocId = `doc_dispatched_${Date.now()}`;
        const newDoc: DocumentRecord = {
          id: newDocId,
          key: `dispatched_${Date.now()}`,
          title,
          name: title,
          category,
          body,
          filename: `${title.replace(/\s+/g, '_')}.pdf`,
          docId: `DK-SIRI-REQ-${Math.floor(1000 + Math.random() * 9000)}`,
          authority: 'Danish Agency for International Recruitment and Integration (SIRI)',
          date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          uploadedAt: new Date().toISOString(),
          status: requiresSignature ? 'action_required' : 'verified',
          isDispatchedByAdmin: true,
          requiresSignature,
          fileData,
          fileType: fileData?.startsWith('data:image/') ? 'image/png' : 'application/pdf',
        };

        const notif = pushNotification(
          c,
          requiresSignature ? 'Action Required: Document Awaiting Your Signature' : 'New Official Document Dispatched',
          `Caseworker has dispatched "${title}". ${requiresSignature ? 'Please review and electronically sign this document in your portal.' : 'Available for download.'}`,
          requiresSignature ? 'warning' : 'info'
        );
        const log = createAuditEntry(
          actor,
          'Document Dispatched to Candidate',
          `Dispatched "${title}" (Signature Required: ${requiresSignature ? 'Yes' : 'No'})`
        );

        return {
          ...c,
          documents: [newDoc, ...c.documents],
          notifications: [notif, ...c.notifications],
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  // Two-way Document Signing (Candidate signs back)
  const signDocument = (
    candidateId: string,
    docId: string,
    signatureDataUrl: string,
    legalName: string
  ) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        let signedDocTitle = 'Document';
        const updatedDocs = c.documents.map((d) => {
          if (d.id === docId) {
            signedDocTitle = d.title || d.name || 'Document';
            return {
              ...d,
              status: 'signed_pending_review' as const,
              signatureDataUrl,
              signerLegalName: legalName,
              signedAt: new Date().toISOString(),
            };
          }
          return d;
        });

        const notif = pushNotification(
          c,
          'Signature Submitted',
          `Your electronic signature for "${signedDocTitle}" has been received and forwarded to the SIRI caseworker for final endorsement.`,
          'success'
        );
        const log = createAuditEntry(
          `${c.name} (Applicant)`,
          'Document Signed & Submitted',
          `Applicant electronically signed "${signedDocTitle}" as "${legalName}"`
        );

        return {
          ...c,
          documents: updatedDocs,
          notifications: [notif, ...c.notifications],
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  // KYC Approval / Rejection (direct Supabase update + .select().single() confirmation)
  const approveKyc = async (
    candidateId: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<boolean> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      showToast('Candidate profile not loaded.', 'error');
      return false;
    }

    const nextKycNote = serializeKycNote({ ...targetCandidate, kycNote: '' });
    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? { ...c, kycStatus: 'verified' as KycStatus, kycNote: '' }
        : c
    );
    markCandidateRecentlyMutated(candidateId);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('candidates')
        .update({
          kyc_status: 'verified',
          kyc_note: nextKycNote,
        })
        .eq('id', candidateId)
        .select('id, kyc_status, kyc_note')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Database refused KYC approval update.';
        console.error('Supabase approveKyc UPDATE failed:', updateErr);
        recentlyMutatedCandidateIdsRef.current.delete(candidateId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Failed to approve KYC: ${errMsg}`, 'error');
        return false;
      }

      const notifTitle = 'KYC Verification Clearance Approved';
      const notifMsg = 'Your biometric and statutory identity documents have met all Danish SIRI compliance standards.';
      const auditAction = 'KYC Clearance Approved';
      const auditDetails = 'All identity records, MRZ parameters, and background checks endorsed.';

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after KYC approval:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after KYC approval:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'success');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      markCandidateRecentlyMutated(candidateId);
      const confirmedKycStatus = String(confirmedRow.kyc_status || 'verified').trim().toLowerCase() as KycStatus;
      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              kycStatus: confirmedKycStatus,
              kycNote: '',
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      return true;
    } catch (error) {
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to save KYC approval.';
      console.error('Supabase approveKyc exception:', error);
      showToast(`Failed to approve KYC: ${errMsg}`, 'error');
      return false;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  const rejectKyc = async (
    candidateId: string,
    note: string,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): Promise<boolean> => {
    const targetCandidate = candidatesRef.current.find((c) => c.id === candidateId);
    if (!targetCandidate) {
      showToast('Candidate profile not loaded.', 'error');
      return false;
    }

    const cleanNote = note.trim();
    const nextKycNote = serializeKycNote({ ...targetCandidate, kycNote: cleanNote });
    const previous = candidatesRef.current;
    const optimisticList = previous.map((c) =>
      c.id === candidateId
        ? { ...c, kycStatus: 'rejected' as KycStatus, kycNote: cleanNote }
        : c
    );
    markCandidateRecentlyMutated(candidateId);
    candidatesRef.current = optimisticList;
    setCandidates(optimisticList);
    activeMutationsRef.current += 1;

    try {
      const { data: confirmedRow, error: updateErr } = await supabase
        .from('candidates')
        .update({
          kyc_status: 'rejected',
          kyc_note: nextKycNote,
        })
        .eq('id', candidateId)
        .select('id, kyc_status, kyc_note')
        .single();

      if (updateErr || !confirmedRow) {
        const errMsg = updateErr?.message || 'Database refused KYC correction update.';
        console.error('Supabase rejectKyc UPDATE failed:', updateErr);
        recentlyMutatedCandidateIdsRef.current.delete(candidateId);
        candidatesRef.current = previous;
        setCandidates(previous);
        showToast(`Failed to flag KYC: ${errMsg}`, 'error');
        return false;
      }

      const notifTitle = 'KYC Review Notice';
      const notifMsg = `Caseworker has requested updates to your identity dossier: ${cleanNote}. Please update your KYC information.`;
      const auditAction = 'KYC Clearance Flagged';
      const auditDetails = `KYC dossier flagged for correction. Note: ${cleanNote}`;

      const [{ data: notifRow, error: notifErr }, { data: auditRow, error: auditErr }] = await Promise.all([
        supabase
          .from('notifications')
          .insert({
            candidate_id: candidateId,
            title: notifTitle,
            message: notifMsg,
            is_read: false,
          })
          .select('*')
          .single(),
        supabase
          .from('audit_logs')
          .insert({
            candidate_id: candidateId,
            actor,
            action: auditAction,
            details: auditDetails,
          })
          .select('*')
          .single(),
      ]);

      if (notifErr) console.warn('Notification insert error after KYC flag:', notifErr.message);
      if (auditErr) console.warn('Audit log insert error after KYC flag:', auditErr.message);

      const newNotif = notifRow
        ? mapNotificationRow(notifRow as DbNotificationRow)
        : pushNotification(targetCandidate, notifTitle, notifMsg, 'warning');
      const newAudit = auditRow
        ? mapAuditLogRow(auditRow as DbAuditLogRow)
        : createAuditEntry(actor, auditAction, auditDetails);

      markCandidateRecentlyMutated(candidateId);
      const syncedList = candidatesRef.current.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              kycStatus: String(confirmedRow.kyc_status || 'rejected').trim().toLowerCase() as KycStatus,
              kycNote: cleanNote,
              notifications: [newNotif, ...c.notifications],
              auditLog: [newAudit, ...c.auditLog],
            }
          : c
      );
      candidatesRef.current = syncedList;
      setCandidates(syncedList);
      return true;
    } catch (error) {
      recentlyMutatedCandidateIdsRef.current.delete(candidateId);
      candidatesRef.current = previous;
      setCandidates(previous);
      const errMsg = error instanceof Error ? error.message : 'Unable to flag KYC dossier.';
      console.error('Supabase rejectKyc exception:', error);
      showToast(`Failed to flag KYC: ${errMsg}`, 'error');
      return false;
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
    }
  };

  // Candidate updates their personal Basic Details & KYC data (ALWAYS uses upsert so missing rows never fail)
  const updateCandidateKyc = async (candidateId: string, data: Partial<CandidateRecord>) => {
    let existingCandidate = candidatesRef.current.find((item) => item.id === candidateId);

    if (!existingCandidate) {
      const { data: dbRow } = await supabase
        .from('candidates')
        .select('*')
        .eq('id', candidateId)
        .maybeSingle();
      if (dbRow) {
        existingCandidate = await mapCandidateRow(dbRow, [], [], []);
      }
    }

    if (
      existingCandidate &&
      ['verified', 'approved'].includes(String(existingCandidate.kycStatus || '').toLowerCase())
    ) {
      throw new Error('Your KYC dossier is already verified and locked by your coordinator.');
    }

    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData.user;
    const baseTemplate = INITIAL_CANDIDATES[existingCandidate?.schemeType === 'seasonal_agriculture' ? 1 : 0];
    const baseCandidate: CandidateRecord = existingCandidate || {
      ...baseTemplate,
      id: candidateId,
      email: data.email || authUser?.email || '',
      name: data.name || authUser?.email?.split('@')[0] || 'Candidate',
      passportNumber: '',
      passportExpiry: '',
      dob: '',
      nationality: data.nationality || '',
      permanentAddress: '',
      phone: '',
      accountStatus: 'approved',
      kycStatus: 'pending',
      kycNote: '',
      documents: [],
      notifications: [],
      auditLog: [],
    };

    let nextSignatureStoragePath = baseCandidate.processMeta?.signatureStoragePath;
    if (
      data.signatureDataUrl &&
      data.signatureDataUrl.startsWith('data:') &&
      data.signatureDataUrl !== baseCandidate.signatureDataUrl
    ) {
      nextSignatureStoragePath = await uploadDocumentData(
        candidateId,
        'candidate-signature.png',
        data.signatureDataUrl,
        false,
        'signature_'
      );
    }

    const nextProcessMeta: CandidateProcessMetadata = {
      ...(baseCandidate.processMeta || {}),
      ...(data.processMeta || {}),
      ...(nextSignatureStoragePath ? { signatureStoragePath: nextSignatureStoragePath } : {}),
    };

    const mergedPassportNumber =
      data.passportNumber !== undefined ? data.passportNumber : baseCandidate.passportNumber;
    const nextKycStatus: KycStatus =
      data.kycStatus || (mergedPassportNumber?.trim() ? 'submitted' : 'pending');

    const mergedCandidate: CandidateRecord = {
      ...baseCandidate,
      ...data,
      id: candidateId,
      email: (data.email ?? baseCandidate.email).trim().toLowerCase(),
      name: (data.name ?? baseCandidate.name).trim(),
      kycStatus: nextKycStatus,
      kycNote: nextKycStatus === 'submitted' ? '' : (data.kycNote ?? baseCandidate.kycNote ?? ''),
      extendedKyc: {
        ...(baseCandidate.extendedKyc || {}),
        ...(data.extendedKyc || {}),
      },
      processMeta: nextProcessMeta,
    };

    const upsertRow = toCandidateRow(mergedCandidate);
    const { error: upsertError } = await supabase
      .from('candidates')
      .upsert(upsertRow, { onConflict: 'id' })
      .select('id')
      .single();
    if (upsertError) {
      throw new Error(`Unable to save profile/KYC to database: ${upsertError.message}`);
    }

    const actorName = `${mergedCandidate.name || 'Candidate'} (Applicant)`;
    const notifTitle = nextKycStatus === 'submitted' ? 'KYC Dossier Submitted' : 'Basic Profile Details Saved';
    const notifMsg =
      nextKycStatus === 'submitted'
        ? 'Your updated identity information and KYC dossier have been submitted for caseworker verification.'
        : 'Your basic contact and profile details were saved.';

    const writeOps: PromiseLike<unknown>[] = [
      supabase.from('notifications').insert({
        candidate_id: candidateId,
        title: notifTitle,
        message: notifMsg,
        is_read: false,
      }),
      supabase.from('audit_logs').insert({
        candidate_id: candidateId,
        actor: actorName,
        action: 'Candidate Updated KYC / Profile Photo',
        details:
          nextKycStatus === 'submitted'
            ? 'Applicant saved and submitted KYC identity profile for review.'
            : 'Applicant updated Basic Details & Contact profile.',
      }),
    ];
    if (nextSignatureStoragePath && data.signatureDataUrl?.startsWith('data:')) {
      writeOps.push(
        supabase.from('audit_logs').insert({
          candidate_id: candidateId,
          actor: actorName,
          action: 'Biometric Canvas Signature Recorded',
          details: JSON.stringify({ storage_path: nextSignatureStoragePath }),
        })
      );
    }
    await Promise.all(writeOps);

    await refreshStore();
  };

  // Gated Stage Controller
  const setCandidateStage = (
    candidateId: string,
    stage: StageNumber,
    actor = 'Morten Nyborg (SIRI Caseworker)'
  ): { success: boolean; reason?: string } => {
    const candidate = candidates.find((c) => c.id === candidateId);
    if (!candidate) return { success: false, reason: 'Candidate not found.' };

    if (stage >= 4) {
      const policeClearance = candidate.documents.find((document) =>
        document.title.toLowerCase().includes('police') || document.title.toLowerCase().includes('pcc')
      );
      if (!policeClearance?.storagePath || policeClearance.status !== 'verified') {
        return {
          success: false,
          reason: 'Stage 4/5 clearance is locked until a valid Police Clearance Certificate is uploaded and verified.',
        };
      }
    }

    // Stage 5 Gatekeeper: Check that KYC is verified and core documents are approved
    if (stage >= 5) {
      const passportDoc = candidate.documents.find((d) =>
        d.key === 'passport' || d.title.toLowerCase().includes('passport')
      );
      const passportVerified = passportDoc?.status === 'verified';
      const kycVerified = candidate.kycStatus === 'verified';

      if (!passportVerified || !kycVerified) {
        const missing = [];
        if (!passportVerified) missing.push('Passport Scan Verified');
        if (!kycVerified) missing.push('Full KYC Clearance Approved');
        return {
          success: false,
          reason: `Stage 5 (SIRI Case Processing & Assessment) is locked. Requirements missing: ${missing.join(', ')}.`,
        };
      }
    }

    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        const updatedStages = c.stages.map((st) => {
          if (st.number < stage) return { ...st, status: 'completed' as const };
          if (st.number === stage) return { ...st, status: 'active' as const };
          return { ...st, status: 'pending' as const };
        });

        const notif = pushNotification(
          c,
          `Visa Stage Updated to Stage ${stage}`,
          `Your immigration application has advanced to Stage ${stage}: ${c.stages[stage - 1]?.title || 'In Process'}.`,
          'info'
        );
        const log = createAuditEntry(
          actor,
          `Workflow Advanced to Stage ${stage}`,
          `Candidate dossier transitioned to Stage ${stage} (${c.stages[stage - 1]?.title || ''})`
        );

        return {
          ...c,
          currentStage: stage,
          stages: updatedStages,
          notifications: [notif, ...c.notifications],
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    saveToStorage(updated);
    return { success: true };
  };

  // Self-Registration Wizard / Admin Manual Registration
  const registerCandidate = async (data: NewCandidateInput, useEphemeralClient = false): Promise<CandidateRecord> => {
    const authClient = useEphemeralClient ? createEphemeralSupabaseClient() : supabase;
    const { data: authData, error: signUpError } = await authClient.auth.signUp({
      email: data.email.trim().toLowerCase(),
      password: data.password || 'Candidate@2026',
    });
    if (signUpError) throw signUpError;
    if (!authData.user) throw new Error('Supabase did not return a user for this registration.');

    const newId = authData.user.id;
    const candidateName = (data.fullName || data.name || 'Candidate').trim();
    const isHerdsman = data.scheme === 'siri_herdsman';
    const caseId = `SB6-${Math.floor(100000 + Math.random() * 900000)}-2026`;
    const vfsRef = `VFS-KTM-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const initialDocs: DocumentRecord[] = [];

    // Passport Doc
    initialDocs.push({
      id: `doc_${newId}_passport`,
      key: 'passport',
      title: `Passport Scan (${data.passportNumber})`,
      name: `Passport Scan (${data.passportNumber})`,
      category: 'Identity',
      filename: `${candidateName.replace(/\s+/g, '_')}_Passport_Scan.pdf`,
      docId: `DOC-NPL-${data.passportNumber}`,
      authority: 'Ministry of Foreign Affairs, Kathmandu',
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      uploadedAt: new Date().toISOString(),
      status: 'pending',
      body: `Color biometric scan and identity details page for Nepalese Passport ${data.passportNumber} issued to ${candidateName}.`,
      fileData: data.passportScanData || data.initialDocData,
      fileType: data.passportScanData?.startsWith('data:image/') ? 'image/png' : 'application/pdf',
      isCandidateUpload: true,
    });

    // Citizenship Doc
    if (data.citizenshipScanData) {
      initialDocs.push({
        id: `doc_${newId}_citizenship`,
        key: 'citizenship',
        title: 'Citizenship Certificate / National ID',
        name: 'Citizenship Certificate / National ID',
        category: 'Identity',
        filename: `${candidateName.replace(/\s+/g, '_')}_Citizenship.pdf`,
        docId: `CIT-NPL-${Math.floor(100000 + Math.random() * 900000)}`,
        authority: 'District Administration Office, Nepal',
        date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        uploadedAt: new Date().toISOString(),
        status: 'pending',
        body: `Certified copy of National Citizenship Certificate for ${candidateName}.`,
        fileData: data.citizenshipScanData,
        fileType: 'image/png',
        isCandidateUpload: true,
      });
    }

    // CV Doc
    if (data.cvData) {
      initialDocs.push({
        id: `doc_${newId}_cv`,
        key: 'cv',
        title: 'Europass CV / Agricultural Profile',
        name: 'Europass CV / Agricultural Profile',
        category: 'Qualification',
        filename: `${candidateName.replace(/\s+/g, '_')}_CV.pdf`,
        docId: `CV-EU-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        authority: 'Europass Standard Framework',
        date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        uploadedAt: new Date().toISOString(),
        status: 'pending',
        body: `Curriculum Vitae detailing agricultural background for ${candidateName}. Experience summary: ${data.workExperienceSummary || 'Verified agricultural experience.'}`,
        fileData: data.cvData,
        fileType: 'application/pdf',
        isCandidateUpload: true,
      });
    }

    const newCandidate: CandidateRecord = {
      id: newId,
      email: data.email.trim().toLowerCase(),
      password: undefined,
      name: candidateName,
      passportNumber: data.passportNumber.trim(),
      passportExpiry: data.passportExpiry || '2032-12-31',
      dob: data.dob,
      nationality: data.nationality || '',
      permanentAddress: data.permanentAddress || '',
      phone: data.phone || '',
      jobTitle: data.jobTitle || (isHerdsman ? 'Herdsman / Agricultural Specialist' : 'Agriculturist'),
      schemeType: data.scheme,
      contractDuration: isHerdsman ? '24 Months (Extendable to Permanent)' : 'January 2027 – June 2028',
      statusBadgeText: 'Registration Under Review',
      accountStatus: 'pending_approval',
      kycStatus: 'submitted',
      kycNote: '',
      workExperienceSummary: data.workExperienceSummary,
      employer: {
        name: isHerdsman ? 'AgroNord A/S' : 'Denmark Seasonal Agricultural Scheme',
        cvr: '38291044',
        sponsorCode: data.sponsorCode || '#944135',
        address: 'Havnegade 42, 5000 Odense C, Denmark',
        collectiveAgreement: isHerdsman
          ? '3F / GLA Agreement (Gartneri-, Land- og Skovbrugets Arbejdsgivere)'
          : 'Denmark Seasonal Scheme Collective Terms',
        monthlySalary: 'DKK 35,705.00',
        workingHours: '37 Hours/Week',
      },
      currentStage: 1,
      stages: [
        {
          number: 1,
          titleKey: 'stage1',
          title: 'Employment Contract Signed',
          description: 'Standard 37-hr Danish collective contract signed under 3F / GLA terms.',
          status: 'active',
        },
        {
          number: 2,
          titleKey: 'stage2',
          title: 'SIRI Case Order ID Created & Paid',
          description: `SIRI Case Order ID ${caseId} registered.`,
          status: 'pending',
        },
        {
          number: 3,
          titleKey: 'stage3',
          title: 'Online Application Form (AR1) Submitted',
          description: 'Joint employer and applicant filing on Newtodenmark.dk.',
          status: 'pending',
        },
        {
          number: 4,
          titleKey: 'stage4',
          title: 'VFS Biometrics & Passport Presentation',
          description: 'Sign biometric consent declaration & present passport at your designated VFS Global / Embassy Center.',
          status: 'pending',
        },
        {
          number: 5,
          titleKey: 'stage5',
          title: 'SIRI Case Processing & Assessment',
          description: 'Danish Immigration Authority assessment of qualification and compliance.',
          status: 'pending',
        },
        {
          number: 6,
          titleKey: 'stage6',
          title: 'Residence & Work Permit Decision',
          description: 'Approval letter, biometric card (opholdskort), and entry visa vignette.',
          status: 'pending',
        },
      ],
      siriCaseOrder: {
        caseOrderId: caseId,
        scheme: isHerdsman
          ? 'Herdsmen & Farm Managers Scheme (SIRI Section 9a)'
          : 'Denmark Seasonal Agricultural Scheme',
        statutoryFee: isHerdsman ? 'DKK 4,405.00' : 'Sponsored Employer Filing',
        feeStatus: 'paid',
        caseRegistry: 'Danish Immigration Service · Copenhagen',
      },
      vfsAppointment: {
        refNumber: vfsRef,
        centerName: 'Designated Visa Application Center (VFS / Embassy)',
        address: 'Applicant Jurisdiction Center (Confirmed Post-Approval)',
        appointmentDate: 'Scheduled Post-Approval',
        isoDateTime: new Date(Date.now() + 14 * 86400000).toISOString(),
        status: 'booked',
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=VFS+Global+Visa+Application+Centre',
      },
      actionRequired: !isHerdsman
        ? {
            facialTime: '10:00 AM CET',
            subscription: 'Active Case',
            task: 'Portal Verification',
          }
        : undefined,
      quickActions: !isHerdsman
        ? {
            zoomUrl: 'https://us05web.zoom.us/j/87248052434?pwd=BLjLLbOBFdg93bEHEkRTkIuZzc6QXY.1',
            supportEmail: 'verification@denmarkscheme.com',
            subscriptionAmount: '',
          }
        : undefined,
      documents: initialDocs,
      checklist: [
        { id: `chk_${newId}_1`, label: 'Passport & Citizenship Documents Submitted', checked: true },
        { id: `chk_${newId}_2`, label: 'Police Clearance Certificate (Apostilled)', checked: false },
        { id: `chk_${newId}_3`, label: 'Signed Biometric Consent & Data Privacy Declaration', checked: false },
        { id: `chk_${newId}_4`, label: 'Medical Clearance & Physical Fitness Certificate', checked: false },
      ],
      notifications: [
        {
          id: `notif_${newId}_welcome`,
          timestamp: new Date().toISOString(),
          title: 'Registration Received',
          message: 'Your registration dossier has been submitted to the SIRI Caseworker Division for account approval.',
          read: false,
          type: 'info',
        },
      ],
      auditLog: [
        {
          id: `log_${newId}_init`,
          timestamp: new Date().toISOString(),
          actor: `${data.name} (Applicant)`,
          action: 'Candidate Registered',
          details: `Self-registered via Portal wizard with Passport ${data.passportNumber}.`,
        },
      ],
    };

    const updatedList = [newCandidate, ...candidates];
    candidatesRef.current = updatedList;
    setCandidates(updatedList);
    newCandidate.auditLog.unshift(createAuditEntry(
      `${candidateName} (Applicant)`,
      'Checklist State',
      JSON.stringify(newCandidate.checklist)
    ));
    await persistCandidateDiff(undefined, newCandidate);
    await refreshStore();
    return newCandidate;
  };

  const completeOtpRegistration = async (params: {
    userId: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    nationality?: string;
    scheme?: SchemeType;
  }): Promise<void> => {
    const cleanEmail = params.email.trim().toLowerCase();
    const fullName = `${params.firstName.trim()} ${params.lastName.trim()}`.trim();
    const scheme = params.scheme || 'seasonal_agriculture';
    const isHerdsman = scheme === 'siri_herdsman';
    const caseId = `SB6-${Math.floor(100000 + Math.random() * 900000)}-2026`;

    const { data: existingRow } = await supabase
      .from('candidates')
      .select('id,case_order_id,sponsor_code,kyc_note')
      .eq('id', params.userId)
      .maybeSingle();

    const kycNotePayload =
      existingRow?.kyc_note ||
      JSON.stringify({
        schema: 'siri_kyc_v1',
        rejectionNote: '',
        extended: {},
        process: {},
      });

    const { error: upsertError } = await supabase.from('candidates').upsert(
      {
        id: params.userId,
        email: cleanEmail,
        full_name: fullName,
        role: 'candidate',
        account_status: 'approved',
        kyc_status: 'pending',
        kyc_note: kycNotePayload,
        current_stage: 1,
        passport_number: '',
        passport_expiry: null,
        dob: '',
        nationality: params.nationality?.trim() || '',
        address: '',
        phone: params.phone.trim(),
        scheme,
        sponsor_code: existingRow?.sponsor_code || '#944135',
        case_order_id: existingRow?.case_order_id || caseId,
        employer_name: isHerdsman ? 'AgroNord A/S' : 'Denmark Seasonal Agricultural Scheme',
      },
      { onConflict: 'id' }
    );
    if (upsertError) throw upsertError;

    if (!existingRow) {
      const defaultChecklist = [
        { id: `chk_${params.userId}_1`, label: 'Passport & Citizenship Documents Submitted', checked: false },
        { id: `chk_${params.userId}_2`, label: 'Police Clearance Certificate (Apostilled)', checked: false },
        { id: `chk_${params.userId}_3`, label: 'Signed Biometric Consent & Data Privacy Declaration', checked: false },
        { id: `chk_${params.userId}_4`, label: 'Medical Clearance & Physical Fitness Certificate', checked: false },
      ];
      await Promise.all([
        supabase.from('notifications').insert({
          candidate_id: params.userId,
          title: 'Welcome — Complete Your KYC Profile',
          message: 'Your email has been verified. Please complete your KYC Profile, upload required documents, and record your digital signature.',
          is_read: false,
        }),
        supabase.from('audit_logs').insert([
          {
            candidate_id: params.userId,
            actor: `${fullName} (Applicant)`,
            action: 'Candidate Registered',
            details: `Email verified via 6-digit OTP (${cleanEmail}). Portal unlocked for KYC completion.`,
          },
          {
            candidate_id: params.userId,
            actor: `${fullName} (Applicant)`,
            action: 'Checklist State',
            details: JSON.stringify(defaultChecklist),
          },
        ]),
      ]);
    }

    await refreshStore();
  };

  // Notification management
  const markNotificationRead = (candidateId: string, notifId: string) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        return {
          ...c,
          notifications: c.notifications.map((n) => (n.id === notifId ? { ...n, read: true } : n)),
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  const markAllNotificationsRead = (candidateId: string) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        return {
          ...c,
          notifications: c.notifications.map((n) => ({ ...n, read: true })),
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  const saveCandidateSignature = (candidateId: string, signatureDataUrl: string) => {
    const updated = candidatesRef.current.map((c) => {
      if (c.id === candidateId) {
        const log = createAuditEntry(
          `${c.name} (Applicant)`,
          'Biometric Canvas Signature Recorded',
          'Candidate completed digital signature capture on official portal canvas.'
        );
        return {
          ...c,
          signatureDataUrl,
          signatureTimestamp: new Date().toISOString(),
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    void saveToStorage(updated);
  };

  const toggleChecklistItem = (candidateId: string, checkId: string) => {
    const updated = candidates.map((c) => {
      if (c.id === candidateId) {
        const checklist = c.checklist.map((item) => (item.id === checkId ? { ...item, checked: !item.checked } : item));
        const log = createAuditEntry(`${c.name} (Applicant)`, 'Checklist State', JSON.stringify(checklist));
        return {
          ...c,
          checklist,
          auditLog: [log, ...c.auditLog],
        };
      }
      return c;
    });
    saveToStorage(updated);
  };

  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) || candidates[0] || null;

  return (
    <PortalStoreContext.Provider
      value={{
        candidates,
        selectedCandidateId,
        selectedCandidate,
        isInitialized,
        adminCrmMetadata,
        saveAdminCrmMetadata,
        refreshStore,
        submitServiceFeeReceipt,
        reviewServiceFeeReceipt,
        updateCandidateAgencyDetails,
        updateCandidateProcessMeta,
        sendCandidateNotification,
        sendDirectMessage,
        markMessagesAsRead,
        saveCandidateEvaluation,
        savePrepChecklist,
        bulkSendNotification,
        createAgencyDocument,
        uploadCandidateAvatar,
        uploadCoreDocument,
        dispatchWorkflowDocument,
        prepareAndDispatchOnboardingPack,
        prepareAndDispatchCvCoverLetterPack,
        submitCvApplication,
        submitDispatchedDocResponse,
        signAndSubmitOnboardingPack,
        approveAndScheduleZoom,
        reviewDispatchedDocument,
        deleteDispatchedDocument,
        selectCandidate,
        deleteCandidatePermanently,
        approveAccount,
        rejectAccount,
        verifyDocument,
        bulkVerifyDocuments,
        rejectDocument,
        reuploadDocument,
        dispatchAdminDocument,
        signDocument,
        approveKyc,
        rejectKyc,
        updateCandidateKyc,
        setCandidateStage,
        registerCandidate,
        completeOtpRegistration,
        markNotificationRead,
        markAllNotificationsRead,
        saveCandidateSignature,
        toggleChecklistItem,
        getCandidateById,
        getCandidateByEmail,
      }}
    >
      {children}
    </PortalStoreContext.Provider>
  );
};

export const usePortalStore = (): PortalStoreContextType => {
  const context = useContext(PortalStoreContext);
  if (!context) {
    throw new Error('usePortalStore must be used within a PortalStoreProvider');
  }
  return context;
};
