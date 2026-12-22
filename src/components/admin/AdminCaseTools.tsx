'use client';

import React, { useEffect, useState } from 'react';
import { AdminCrmMetadata, CandidateRecord, DocumentRecord } from '@/types';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useToast } from '@/context/ToastContext';
import { getSignedDocumentUrl } from '@/lib/supabase';
import {
  CalendarDays,
  CheckCircle2,
  FileText,
  MessageCircle,
  Send,
  Video,
  Copy,
  AlertTriangle,
  Sparkles,
  PenTool,
  Star,
  MessageSquare,
  Award,
  Check,
  ExternalLink,
  DollarSign,
  XCircle,
  Clock,
  Receipt,
  FileCheck,
  Trash2,
} from 'lucide-react';
import { OfficialContractGeneratorModal } from './OfficialContractGeneratorModal';

interface AdminCaseToolsProps {
  candidate: CandidateRecord;
  actor: string;
  activeTab?: 'overview' | 'dispatched' | 'interviews' | 'all';
  onOpenDispatchModal?: () => void;
}

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-slate-900/80 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all';

const notificationPresets = {
  'KYC Approved':
    'Your statutory identity and biometric KYC clearance has been approved by the SIRI caseworker desk.',
  'Action Required: Upload Documents':
    'Please review your profile details and upload any missing documents in your candidate portal.',
  'Zoom Facial Verification Scheduled':
    'Your Stage 4 Live Zoom Facial Verification is scheduled. Review the meeting details and preparation notes in your candidate portal.',
  'Document Dispatched for Signature':
    'An official document has been dispatched to your Action Requests & Receipts tab. Please review, sign, and submit your response.',
  'Stage 5 Biometrics Confirmed':
    'Your Stage 5 Embassy / VFS Global Biometrics appointment is confirmed. Bring your original passport and printed appointment slip.',
  'Custom Agency Notice': '',
};

const DISPATCH_REJECTION_CHIPS = [
  'Signature missing on page 2',
  'Payment receipt blurry',
  'Transaction reference does not match amount',
  'All 4 corners of document must be visible',
  'Wrong document uploaded',
];

const RatingSelector = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
}) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
        {label}
      </span>
      <span className="text-xs font-bold text-amber-500 flex items-center gap-1">
        {value} / 5 <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
      </span>
    </div>
    <div className="grid grid-cols-5 gap-1.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          className={`py-1.5 text-xs font-bold rounded-lg border transition-all ${
            value >= star
              ? 'bg-amber-500/20 border-amber-500/40 text-amber-500 dark:text-amber-300 shadow-sm'
              : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-400 hover:text-slate-200'
          }`}
        >
          {star} ★
        </button>
      ))}
    </div>
  </div>
);

export const AdminCaseTools: React.FC<AdminCaseToolsProps> = ({
  candidate,
  actor,
  activeTab = 'all',
  onOpenDispatchModal,
}) => {
  const {
    reviewDispatchedDocument,
    deleteDispatchedDocument,
    updateCandidateProcessMeta,
    sendCandidateNotification,
    adminCrmMetadata,
    saveAdminCrmMetadata,
    saveCandidateEvaluation,
    sendDirectMessage,
    markMessagesAsRead,
  } = usePortalStore();
  const { showToast } = useToast();

  // Rejection & deletion state for Dispatched Docs & Payments
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState<string>(DISPATCH_REJECTION_CHIPS[0]);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);

  // Stage 4 Zoom Scheduler
  const [meetingUrl, setMeetingUrl] = useState(candidate.processMeta?.videoInterview?.meetingUrl || '');
  const [meetingId, setMeetingId] = useState(candidate.processMeta?.videoInterview?.meetingId || '');
  const [passcode, setPasscode] = useState(candidate.processMeta?.videoInterview?.passcode || '');
  const [interviewAt, setInterviewAt] = useState(candidate.processMeta?.videoInterview?.scheduledAt || '');
  const [interviewCoordinator, setInterviewCoordinator] = useState(
    candidate.processMeta?.videoInterview?.coordinatorName || actor
  );
  const [preparationNotes, setPreparationNotes] = useState(
    candidate.processMeta?.videoInterview?.preparationNotes ||
      'Please have your original passport in hand. Ensure adequate lighting and quiet room for high-definition biometric verification.'
  );

  // Stage 5 VFS Scheduler
  const [centerLocation, setCenterLocation] = useState(
    candidate.processMeta?.applicationCenter?.location || 'VFS Global Accredited Application Center'
  );
  const [appointmentAt, setAppointmentAt] = useState(
    candidate.processMeta?.applicationCenter?.scheduledAt || ''
  );
  const [appointmentRef, setAppointmentRef] = useState(
    candidate.processMeta?.applicationCenter?.referenceCode || `VFS-APP-${Math.floor(100000 + Math.random() * 900000)}`
  );
  const [appointmentNotes, setAppointmentNotes] = useState(
    candidate.processMeta?.applicationCenter?.documentNotes ||
      'Mandatory: Original Passport, Printed SIRI Biometrics Authorization, 2 passport photos, and printed appointment slip.'
  );

  // Notice & WhatsApp
  const [preset, setPreset] = useState<keyof typeof notificationPresets>('KYC Approved');
  const [noticeTitle, setNoticeTitle] = useState('KYC Approved');
  const [noticeMessage, setNoticeMessage] = useState(notificationPresets['KYC Approved']);

  // CRM
  const [coordinatorNotes, setCoordinatorNotes] = useState(adminCrmMetadata[candidate.id]?.notes || '');
  const [priority, setPriority] = useState<AdminCrmMetadata['priority']>(
    adminCrmMetadata[candidate.id]?.priority || 'Normal'
  );

  // Scorecard state
  const existingEval = candidate.processMeta?.evaluation;
  const [commRating, setCommRating] = useState<number>(existingEval?.communicationRating ?? 5);
  const [expRating, setExpRating] = useState<number>(existingEval?.experienceRating ?? 4);
  const [authRating, setAuthRating] = useState<number>(existingEval?.documentAuthenticityRating ?? 5);
  const [readinessRating, setReadinessRating] = useState<number>(
    existingEval?.overallReadinessRating ?? existingEval?.employerReadinessRating ?? 5
  );
  const [evalNotes, setEvalNotes] = useState<string>(existingEval?.evaluatorNotes ?? existingEval?.notes ?? '');
  const [isSavingEval, setIsSavingEval] = useState<boolean>(false);

  // Direct chat reply state
  const [chatReplyText, setChatReplyText] = useState<string>('');
  const [isSendingReply, setIsSendingReply] = useState<boolean>(false);

  // Document Generator
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [isWorking, setIsWorking] = useState(false);

  useEffect(() => {
    setMeetingUrl(candidate.processMeta?.videoInterview?.meetingUrl || '');
    setMeetingId(candidate.processMeta?.videoInterview?.meetingId || '');
    setPasscode(candidate.processMeta?.videoInterview?.passcode || '');
    setInterviewAt(candidate.processMeta?.videoInterview?.scheduledAt || '');
    setInterviewCoordinator(candidate.processMeta?.videoInterview?.coordinatorName || actor);
    setPreparationNotes(
      candidate.processMeta?.videoInterview?.preparationNotes ||
        'Please have your original passport in hand. Ensure adequate lighting and quiet room for high-definition biometric verification.'
    );
    setCenterLocation(
      candidate.processMeta?.applicationCenter?.location || 'VFS Global Accredited Application Center'
    );
    setAppointmentAt(candidate.processMeta?.applicationCenter?.scheduledAt || '');
    setAppointmentRef(
      candidate.processMeta?.applicationCenter?.referenceCode || `VFS-APP-${Math.floor(100000 + Math.random() * 900000)}`
    );
    setAppointmentNotes(
      candidate.processMeta?.applicationCenter?.documentNotes ||
        'Mandatory: Original Passport, Printed SIRI Biometrics Authorization, 2 passport photos, and printed appointment slip.'
    );
    setCoordinatorNotes(adminCrmMetadata[candidate.id]?.notes || '');
    setPriority(adminCrmMetadata[candidate.id]?.priority || 'Normal');

    if (candidate.processMeta?.evaluation) {
      setCommRating(candidate.processMeta.evaluation.communicationRating);
      setExpRating(candidate.processMeta.evaluation.experienceRating);
      setAuthRating(candidate.processMeta.evaluation.documentAuthenticityRating);
      setReadinessRating(
        candidate.processMeta.evaluation.overallReadinessRating ??
          candidate.processMeta.evaluation.employerReadinessRating ??
          5
      );
      setEvalNotes(candidate.processMeta.evaluation.evaluatorNotes || candidate.processMeta.evaluation.notes || '');
    } else {
      setCommRating(5);
      setExpRating(4);
      setAuthRating(5);
      setReadinessRating(5);
      setEvalNotes('');
    }
    setRejectingDocId(null);
  }, [
    candidate.id,
    candidate.processMeta,
    adminCrmMetadata,
    actor,
  ]);

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setIsWorking(true);
    try {
      await action();
      showToast(successMessage, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save this update.', 'error');
    } finally {
      setIsWorking(false);
    }
  };

  const openSignedStorageFile = async (storagePath?: string) => {
    if (!storagePath) return;
    const opened = window.open('about:blank', '_blank');
    const url = await getSignedDocumentUrl(storagePath);
    if (opened) opened.location.href = url;
  };

  const handleApproveDispatched = async (doc: DocumentRecord) => {
    setIsWorking(true);
    try {
      const { emailPromise } = await reviewDispatchedDocument(candidate.id, doc.id, true, '', actor);
      showToast(`Approved "${doc.title}" — sending notification email...`, 'success');
      if (emailPromise) {
        void emailPromise.then((res) => {
          if (res.emailSent) {
            showToast(`Document "${doc.title}" approved & notification email sent.`, 'success');
          } else {
            showToast(
              `Approved "${doc.title}", but notification email failed (${res.emailError || 'email unavailable'}).`,
              'warning'
            );
          }
        });
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save this update.', 'error');
    } finally {
      setIsWorking(false);
    }
  };

  const handleConfirmRejectDispatched = (doc: DocumentRecord) => {
    if (!rejectReasonText.trim()) {
      showToast('Please enter a reason for requesting re-upload.', 'error');
      return;
    }
    void runAction(async () => {
      await reviewDispatchedDocument(candidate.id, doc.id, false, rejectReasonText.trim(), actor);
      setRejectingDocId(null);
    }, `Requested correction for "${doc.title}". Candidate notified.`);
  };

  const handleDeleteDispatched = async (doc: DocumentRecord) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Delete this dispatched document permanently? The candidate will no longer see it.')
    ) {
      return;
    }
    setDeletingDocId(doc.id);
    try {
      await deleteDispatchedDocument(doc.id, actor);
      showToast(`Deleted dispatched document "${doc.title}".`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to delete dispatched document.', 'error');
    } finally {
      setDeletingDocId(null);
    }
  };

  const saveInterview = () => {
    if (!meetingUrl.startsWith('https://') || !interviewAt) {
      showToast('Enter a valid https:// meeting URL and a scheduled date/time.', 'error');
      return;
    }
    const details = {
      meetingUrl,
      meetingId,
      passcode,
      scheduledAt: interviewAt,
      coordinatorName: interviewCoordinator,
      preparationNotes,
    };
    void runAction(async () => {
      await updateCandidateProcessMeta(candidate.id, { videoInterview: details }, actor);
      await sendCandidateNotification(
        candidate.id,
        'Stage 4 Zoom Facial Verification Scheduled',
        `Your Live Zoom Facial Verification is scheduled for ${new Date(interviewAt).toLocaleString()}. Meeting Link: ${meetingUrl}. Check portal for details.`,
        actor
      );
    }, 'Stage 4 Zoom Facial Interview dispatched to candidate portal.');
  };

  const saveAppointment = () => {
    if (!centerLocation.trim() || !appointmentAt || !appointmentRef.trim()) {
      showToast('Enter the center venue, date/time, and reference code.', 'error');
      return;
    }
    const details = {
      location: centerLocation.trim(),
      scheduledAt: appointmentAt,
      referenceCode: appointmentRef.trim(),
      documentNotes: appointmentNotes.trim(),
    };
    void runAction(async () => {
      await updateCandidateProcessMeta(candidate.id, { applicationCenter: details }, actor);
      await sendCandidateNotification(
        candidate.id,
        'Stage 5 Embassy / VFS Biometrics Scheduled',
        `Your biometric appointment at ${details.location} is set for ${new Date(details.scheduledAt).toLocaleString()}. Ref: ${details.referenceCode}. Bring original passport and appointment slip.`,
        actor
      );
    }, 'Stage 5 Biometrics Appointment saved and candidate notified.');
  };

  const handlePreset = (value: keyof typeof notificationPresets) => {
    setPreset(value);
    setNoticeTitle(value);
    setNoticeMessage(notificationPresets[value]);
  };

  const sendNotice = async () => {
    if (!noticeTitle.trim() || !noticeMessage.trim()) {
      showToast('Enter a notification title and message.', 'error');
      return;
    }
    const phone = (candidate.phone || '').replace(/[^0-9]/g, '');
    const whatsappWindow = phone ? window.open('about:blank', '_blank') : null;
    await runAction(async () => {
      await sendCandidateNotification(candidate.id, noticeTitle.trim(), noticeMessage.trim(), actor);
      if (whatsappWindow && phone) {
        whatsappWindow.location.href = `https://wa.me/${phone}?text=${encodeURIComponent(
          `🇩🇰 Official Update · ${candidate.name}\n\n*${noticeTitle.trim()}*\n${noticeMessage.trim()}\n\nCandidate Portal: https://denmarkrecruiter.netlify.app/`
        )}`;
      }
    }, 'Official notification sent to candidate portal and WhatsApp.');
    if (!phone) showToast('No phone number saved; portal notification sent only.', 'info');
  };

  const saveCrm = () =>
    runAction(
      () =>
        saveAdminCrmMetadata(candidate.id, {
          notes: coordinatorNotes.trim(),
          priority: priority || 'Normal',
        }),
      'Private caseworker CRM notes and priority saved.'
    );

  const copyWelcomeSummary = async () => {
    const summary = `🇩🇰 Danish Immigration & Candidate Portal · Official Onboarding
Candidate: ${candidate.name}
Portal URL: https://denmarkrecruiter.netlify.app/
Registered Email: ${candidate.email}
Case Order ID: ${candidate.siriCaseOrder?.caseOrderId || 'Assigned'}
Sponsor Code: ${candidate.employer?.sponsorCode || '#944135'}
Visa Scheme: ${candidate.jobTitle}
Status: Active in SIRI Caseworker Queue
Please log in to complete your KYC declaration and review official documents.`;
    await navigator.clipboard.writeText(summary);
    showToast('Copied WhatsApp Welcome & Login Card to clipboard!', 'success');
  };

  const showDispatched = activeTab === 'all' || activeTab === 'dispatched';
  const showInterviews = activeTab === 'all' || activeTab === 'interviews';
  const showCrm = activeTab === 'all' || activeTab === 'overview';

  useEffect(() => {
    if (showInterviews && candidate.processMeta?.messages?.some((m) => (m.sender === 'candidate' || m.senderRole === 'candidate') && !m.read)) {
      void markMessagesAsRead(candidate.id, 'coordinator');
    }
  }, [showInterviews, candidate.id, candidate.processMeta?.messages, markMessagesAsRead]);

  const getRecommendation = (score: number) => {
    if (score >= 17) return { text: 'Strongly Recommended', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
    if (score >= 14) return { text: 'Recommend with Reservations', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30' };
    if (score >= 10) return { text: 'Needs Further Review', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30' };
    return { text: 'Not Recommended', color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30' };
  };

  const handleSaveEvaluation = async () => {
    setIsSavingEval(true);
    try {
      const total = commRating + expRating + authRating + readinessRating;
      let rec: 'strongly_recommend' | 'recommend_with_reservations' | 'needs_further_review' | 'not_recommended';
      if (total >= 17) rec = 'strongly_recommend';
      else if (total >= 14) rec = 'recommend_with_reservations';
      else if (total >= 10) rec = 'needs_further_review';
      else rec = 'not_recommended';

      await saveCandidateEvaluation(candidate.id, {
        communicationRating: commRating,
        experienceRating: expRating,
        documentAuthenticityRating: authRating,
        employerReadinessRating: readinessRating,
        overallReadinessRating: readinessRating,
        totalScore: total,
        recommendation: rec,
        evaluatorNotes: evalNotes.trim(),
        notes: evalNotes.trim(),
        evaluatedBy: actor || 'Caseworker Coordinator',
        evaluatedAt: new Date().toISOString(),
      });
      showToast('Candidate evaluation scorecard saved successfully', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save evaluation', 'error');
    } finally {
      setIsSavingEval(false);
    }
  };

  const handleSendChatReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatReplyText.trim() || isSendingReply) return;
    setIsSendingReply(true);
    try {
      await sendDirectMessage(candidate.id, chatReplyText.trim(), 'coordinator', actor || 'Caseworker Coordinator');
      setChatReplyText('');
      showToast('Direct message sent to candidate portal', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to send message', 'error');
    } finally {
      setIsSendingReply(false);
    }
  };

  const dispatchedDocuments = candidate.documents.filter(
    (d) => d.category === 'admin_dispatched' || d.isDispatchedByAdmin
  );

  return (
    <div className="space-y-6">
      {/* Tab 3: Dispatched Docs & Payments Center */}
      {showDispatched && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-500" />
                  <span>Dispatched Documents &amp; Payment Requests ({dispatchedDocuments.length})</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dispatch contracts, offer letters, or fee invoices; inspect candidate signed copies &amp; receipts; approve or request re-upload.
                </p>
              </div>
              {onOpenDispatchModal && (
                <button
                  type="button"
                  onClick={onOpenDispatchModal}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex items-center gap-1.5 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>+ Dispatch Document / Request</span>
                </button>
              )}
            </div>

            {dispatchedDocuments.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 dark:border-white/[0.08] space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  No documents or payment requests dispatched yet
                </div>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Use the button above to send an Employment Contract, Offer Letter, Power of Attorney, or VFS Fee Invoice directly to {candidate.name}&apos;s portal.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {dispatchedDocuments.map((doc) => {
                  const normalizedDocStatus = String(doc.status || '').trim().toLowerCase();
                  const rawWf = String(doc.workflowStatus || '').trim().toLowerCase();
                  const wfStatus =
                    rawWf ||
                    (normalizedDocStatus === 'verified' || normalizedDocStatus === 'approved'
                      ? 'approved'
                      : normalizedDocStatus === 'signed_pending_review'
                      ? 'signed'
                      : normalizedDocStatus === 'rejected'
                      ? 'rejected'
                      : 'dispatched');

                  return (
                    <div
                      key={doc.id}
                      className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-all ${
                        wfStatus === 'signed'
                          ? 'border-emerald-400/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : wfStatus === 'rejected'
                          ? 'border-red-300 dark:border-red-900/60 bg-red-50/30 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-slate-950/40'
                      }`}
                    >
                      {/* Top Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {doc.title}
                            </h3>
                            {doc.paymentAmount && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                                <DollarSign className="w-3 h-3" />
                                <span>Payment: {doc.paymentAmount}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            <strong>Purpose / Instructions:</strong> {doc.purpose || doc.body}
                          </p>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                            <span>Dispatched: {doc.date}</span>
                            {doc.transactionRef && (
                              <>
                                <span>&middot;</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  TX Ref: {doc.transactionRef}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Status Badge & Delete Dispatch Control */}
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {wfStatus === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approved</span>
                            </span>
                          )}
                          {wfStatus === 'signed' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-600 text-white shadow-sm">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Ready for Approval</span>
                            </span>
                          )}
                          {wfStatus === 'rejected' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected / Re-upload Requested</span>
                            </span>
                          )}
                          {wfStatus === 'dispatched' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Awaiting User</span>
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isWorking || deletingDocId === doc.id}
                            onClick={() => void handleDeleteDispatched(doc)}
                            aria-label="Delete dispatched document"
                            title="Delete / Revoke Dispatch"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/70 text-rose-600 dark:text-rose-400 text-[11px] font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{deletingDocId === doc.id ? 'Deleting...' : 'Delete Dispatch'}</span>
                          </button>
                        </div>
                      </div>

                      {doc.rejectionReason && wfStatus === 'rejected' && (
                        <div className="p-2.5 rounded-lg bg-red-100/70 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200">
                          <strong>Requested Correction:</strong> {doc.rejectionReason}
                        </div>
                      )}

                      {/* Side-by-Side 3-File Inspection Strip */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                        {/* File 1: Original Sent Document(s) */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 space-y-2">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            1. Original Sent File{(doc.officialFiles?.length || 0) > 1 ? `s (${doc.officialFiles?.length})` : ''}
                          </span>
                          {(doc.officialFiles && doc.officialFiles.length > 0) ? (
                            <div className="space-y-1.5">
                              {doc.officialFiles.map((fileItem, idx) => (
                                <div key={`${fileItem.storagePath}-${idx}`} className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {(doc.officialFiles?.length || 0) > 1 ? `${idx + 1}. ${fileItem.name}` : fileItem.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void openSignedStorageFile(fileItem.storagePath)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Open</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : doc.storagePath ? (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {doc.filename}
                              </span>
                              <button
                                type="button"
                                onClick={() => void openSignedStorageFile(doc.storagePath)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-slate-500 block">No binary attached</span>
                          )}
                        </div>

                        {/* File 2: Candidate Signed Document(s) */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 space-y-2">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            2. Candidate Signed Cop{(doc.signedFiles?.length || 0) > 1 ? `ies (${doc.signedFiles?.length})` : 'y'}
                          </span>
                          {(doc.signedFiles && doc.signedFiles.length > 0) ? (
                            <div className="space-y-1.5">
                              {doc.signedFiles.map((fileItem, idx) => (
                                <div key={`${fileItem.storagePath}-${idx}`} className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {(doc.signedFiles?.length || 0) > 1 ? `${idx + 1}. ${fileItem.name}` : fileItem.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void openSignedStorageFile(fileItem.storagePath)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 border border-emerald-200 dark:border-emerald-800"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Inspect</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : doc.signedStoragePath ? (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {doc.signedStoragePath.split('/').pop()}
                              </span>
                              <button
                                type="button"
                                onClick={() => void openSignedStorageFile(doc.signedStoragePath)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0 border border-emerald-200 dark:border-emerald-800"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Inspect</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-slate-500 block">
                              {doc.signatureDataUrl ? 'Digital signature attached' : 'Not uploaded yet'}
                            </span>
                          )}
                        </div>

                        {/* File 3: Payment Receipt */}
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              3. Payment Receipt
                            </span>
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate block">
                              {doc.receiptStoragePath
                                ? doc.receiptStoragePath.split('/').pop()
                                : doc.paymentAmount
                                ? 'Awaiting upload'
                                : 'Not required'}
                            </span>
                          </div>
                          {doc.receiptStoragePath && (
                            <button
                              type="button"
                              onClick={() => void openSignedStorageFile(doc.receiptStoragePath)}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 shrink-0 border border-sky-200 dark:border-sky-800"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>Inspect</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 1-Click Approval & Correction Controls */}
                      {wfStatus !== 'approved' && (
                        <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.06] space-y-3">
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isWorking}
                              onClick={() => {
                                setRejectingDocId(rejectingDocId === doc.id ? null : doc.id);
                                setRejectReasonText(DISPATCH_REJECTION_CHIPS[0]);
                              }}
                              className="px-4 py-2 text-xs font-bold rounded-xl border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Request Correction / Re-upload</span>
                            </button>

                            <button
                              type="button"
                              disabled={isWorking}
                              onClick={() => handleApproveDispatched(doc)}
                              className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve Signed Doc &amp; Payment</span>
                            </button>
                          </div>

                          {/* Inline Rejection Prompt */}
                          {rejectingDocId === doc.id && (
                            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800/70 space-y-2.5">
                              <div className="text-[11px] font-bold text-red-700 dark:text-red-300 uppercase">
                                Specify Reason for Correction / Re-upload:
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {DISPATCH_REJECTION_CHIPS.map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => setRejectReasonText(chip)}
                                    className={`px-2 py-1 text-[10px] font-semibold rounded-md border transition-colors ${
                                      rejectReasonText === chip
                                        ? 'bg-red-100 text-red-800 border-red-400 dark:bg-red-950 dark:text-red-200'
                                        : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={rejectReasonText}
                                  onChange={(e) => setRejectReasonText(e.target.value)}
                                  placeholder="Enter exact feedback for candidate..."
                                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  disabled={isWorking}
                                  onClick={() => handleConfirmRejectDispatched(doc)}
                                  className="px-4 py-1.5 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-700 text-white shadow-sm shrink-0"
                                >
                                  Send Request
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 4: Interviews & Support */}
      {showInterviews && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Stage 4 Live Zoom Facial Verification Scheduler */}
            <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
              <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Video className="w-4 h-4 text-blue-500" />
                  <span>Stage 4 Live Zoom Facial Scheduler</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure the candidate&apos;s live biometric identity verification call.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Zoom Meeting Link URL *
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://us05web.zoom.us/j/..."
                    className={inputClass}
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    Meeting ID
                    <input value={meetingId} onChange={(e) => setMeetingId(e.target.value)} className={inputClass} />
                  </label>
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    Passcode
                    <input value={passcode} onChange={(e) => setPasscode(e.target.value)} className={inputClass} />
                  </label>
                </div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Scheduled Date &amp; Time *
                  <input
                    type="datetime-local"
                    value={interviewAt}
                    onChange={(e) => setInterviewAt(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Assigned Caseworker / Officer
                  <input
                    value={interviewCoordinator}
                    onChange={(e) => setInterviewCoordinator(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Preparation Instructions for Candidate
                  <textarea
                    rows={2}
                    value={preparationNotes}
                    onChange={(e) => setPreparationNotes(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <button
                  type="button"
                  disabled={isWorking}
                  onClick={saveInterview}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow-md shadow-blue-950/20 disabled:opacity-50"
                >
                  Save &amp; Dispatch Zoom Facial Schedule
                </button>
              </div>
            </section>

            {/* Stage 5 Embassy / VFS Biometrics Scheduler */}
            <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
              <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <CalendarDays className="w-4 h-4 text-emerald-500" />
                  <span>Stage 5 Application Center (VFS) Scheduler</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Schedule physical passport submission &amp; biometric appointment.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Venue / Application Center Location *
                  <input
                    value={centerLocation}
                    onChange={(e) => setCenterLocation(e.target.value)}
                    placeholder="e.g. VFS Global Application Center (City & Street)"
                    className={inputClass}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Biometrics Appointment Date &amp; Time *
                  <input
                    type="datetime-local"
                    value={appointmentAt}
                    onChange={(e) => setAppointmentAt(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Appointment Reference Code *
                  <input
                    value={appointmentRef}
                    onChange={(e) => setAppointmentRef(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Mandatory Physical Checklist Notes
                  <textarea
                    rows={2}
                    value={appointmentNotes}
                    onChange={(e) => setAppointmentNotes(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <button
                  type="button"
                  disabled={isWorking}
                  onClick={saveAppointment}
                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-xs font-bold transition-all shadow-md shadow-emerald-950/20 disabled:opacity-50"
                >
                  Save &amp; Dispatch Biometrics Appointment
                </button>
              </div>
            </section>
          </div>

          {/* Portal & WhatsApp Notification Dispatcher */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
            <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Send className="w-4 h-4 text-emerald-500" />
                <span>Portal &amp; WhatsApp Notification Dispatcher</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dispatch official recruitment updates to the candidate&apos;s in-app inbox and direct WhatsApp.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Notification Preset Template
                <select
                  value={preset}
                  onChange={(e) => handlePreset(e.target.value as keyof typeof notificationPresets)}
                  className={inputClass}
                >
                  {Object.keys(notificationPresets).map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Notification Title *
                <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} className={inputClass} />
              </label>
              <label className="sm:col-span-2 block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Message Body *
                <textarea
                  rows={3}
                  value={noticeMessage}
                  onChange={(e) => setNoticeMessage(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <button
              type="button"
              disabled={isWorking}
              onClick={() => void sendNotice()}
              className="w-full rounded-xl bg-[#25D366] hover:bg-[#20ba5a] text-white px-4 py-2.5 text-xs font-bold shadow-lg shadow-emerald-950/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send In-App Notification &amp; Open WhatsApp Chat</span>
            </button>
          </section>

          {/* Structured Candidate Evaluation Scorecard */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
            <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>Structured Candidate Evaluation Scorecard</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Assesses placement readiness across 4 standard pillars (Auto-graded out of 20).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="px-3 py-1 rounded-full text-xs font-extrabold border bg-amber-500/10 text-amber-500 dark:text-amber-300 border-amber-500/30 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>Score: {commRating + expRating + authRating + readinessRating} / 20</span>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${getRecommendation(commRating + expRating + authRating + readinessRating).color}`}>
                  {getRecommendation(commRating + expRating + authRating + readinessRating).text}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <RatingSelector
                label="1. Communication & English / Danish Fluency"
                value={commRating}
                onChange={setCommRating}
              />
              <RatingSelector
                label="2. Agricultural Experience & Technical Competence"
                value={expRating}
                onChange={setExpRating}
              />
              <RatingSelector
                label="3. Document Authenticity & Identity Match"
                value={authRating}
                onChange={setAuthRating}
              />
              <RatingSelector
                label="4. Overall Relocation & Adaptation Readiness"
                value={readinessRating}
                onChange={setReadinessRating}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                Evaluator Notes &amp; Recommendation Details
              </label>
              <textarea
                rows={2}
                value={evalNotes}
                onChange={(e) => setEvalNotes(e.target.value)}
                placeholder="e.g. Applicant shows high motivation, verified trade experience, passport authenticated..."
                className={inputClass}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-400">
                {candidate.processMeta?.evaluation?.evaluatedAt ? (
                  <span>
                    Last evaluated by <strong className="text-slate-200">{candidate.processMeta.evaluation.evaluatedBy}</strong> on{' '}
                    {new Date(candidate.processMeta.evaluation.evaluatedAt).toLocaleDateString()}
                  </span>
                ) : (
                  <span>No evaluation recorded yet</span>
                )}
              </div>
              <button
                type="button"
                disabled={isSavingEval}
                onClick={handleSaveEvaluation}
                className="rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 text-xs font-bold transition-all flex items-center gap-1.5 shadow-md shadow-amber-950/20 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isSavingEval ? 'Saving...' : 'Save Evaluation Scorecard'}</span>
              </button>
            </div>
          </section>

          {/* Direct Coordinator Support Desk */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
            <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <MessageSquare className="w-4 h-4 text-emerald-500" />
                  <span>Direct Candidate Support Desk</span>
                  {candidate.processMeta?.messages &&
                    candidate.processMeta.messages.filter((m) => (m.sender === 'candidate' || m.senderRole === 'candidate') && !m.read).length > 0 && (
                      <span className="text-[10px] bg-emerald-500 text-slate-950 font-extrabold px-2 py-0.5 rounded-full">
                        {candidate.processMeta.messages.filter((m) => (m.sender === 'candidate' || m.senderRole === 'candidate') && !m.read).length} Unread
                      </span>
                    )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Two-way direct communication thread with {candidate.name}.
                </p>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-white/5">
              {!candidate.processMeta?.messages || candidate.processMeta.messages.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  No direct messages exchanged yet with this applicant.
                </div>
              ) : (
                candidate.processMeta.messages.map((msg) => {
                  const isCoordinator = msg.sender === 'coordinator' || msg.senderRole === 'coordinator';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCoordinator ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[10px] text-slate-400">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{msg.senderName}</span>
                        <span>·</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {isCoordinator && (
                          <span className="text-emerald-500 text-[9px] font-bold">
                            {msg.read ? '· Read' : '· Sent'}
                          </span>
                        )}
                      </div>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          isCoordinator
                            ? 'bg-emerald-600 text-white rounded-br-none shadow-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none border border-slate-200 dark:border-white/10 shadow-sm'
                        }`}
                      >
                        {msg.text || msg.message}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendChatReply} className="flex gap-2">
              <input
                type="text"
                value={chatReplyText}
                onChange={(e) => setChatReplyText(e.target.value)}
                placeholder={`Type a direct coordinator message to ${candidate.name}...`}
                className="flex-1 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-slate-900/80 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSendingReply || !chatReplyText.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-md shadow-emerald-950/20 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingReply ? 'Sending...' : 'Send'}</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Legacy Overview CRM Block (retained only if activeTab === 'all') */}
      {showCrm && activeTab === 'all' && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm space-y-4">
          <div className="border-b border-slate-100 dark:border-white/[0.08] pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Caseworker CRM Notes &amp; Priority Management</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value as AdminCrmMetadata['priority'])} className={inputClass}>
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </label>
            <label className="sm:col-span-2 block text-[11px] font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Private Coordinator Notes
              <textarea
                rows={2}
                value={coordinatorNotes}
                onChange={(e) => setCoordinatorNotes(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={isWorking}
              onClick={saveCrm}
              className="flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white px-4 py-2.5 text-xs font-bold"
            >
              Save Internal Notes &amp; Priority
            </button>
            <button
              type="button"
              onClick={() => setIsGeneratorOpen(true)}
              className="rounded-xl bg-sky-600 hover:bg-sky-500 text-white px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Generate Official Contract</span>
            </button>
            <button
              type="button"
              onClick={() => void copyWelcomeSummary()}
              className="rounded-xl bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-200 px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Welcome Card</span>
            </button>
          </div>
        </section>
      )}

      {/* Official Contract Generator Modal */}
      <OfficialContractGeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
        candidate={candidate}
        actor={actor}
      />
    </div>
  );
};
