import { AuditLogEntry, CandidateRecord, DocumentRecord } from '@/types';

export type BadgeTone = 'emerald' | 'amber' | 'rose' | 'slate' | 'indigo';

export interface StatusBadgeMeta {
  code: string;
  label: string;
  shortLabel: string;
  tone: BadgeTone;
  badgeClass: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
  rose:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
  indigo:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/80',
  slate:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export function isKycApproved(candidate: CandidateRecord): boolean {
  const normalized = String(candidate.kycStatus || '').trim().toLowerCase();
  return normalized === 'verified' || normalized === 'approved';
}

export function getKycBadge(candidate: CandidateRecord): StatusBadgeMeta {
  const normalized = String(candidate.kycStatus || '').trim().toLowerCase();
  if (normalized === 'verified' || normalized === 'approved') {
    return {
      code: 'verified',
      label: 'KYC: Verified',
      shortLabel: 'Verified',
      tone: 'emerald',
      badgeClass: TONE_CLASSES.emerald,
    };
  }
  if (normalized === 'submitted') {
    return {
      code: 'submitted',
      label: 'KYC: Needs Review',
      shortLabel: 'Needs Review',
      tone: 'amber',
      badgeClass: TONE_CLASSES.amber,
    };
  }
  if (normalized === 'rejected') {
    return {
      code: 'rejected',
      label: 'KYC: Rejected',
      shortLabel: 'Rejected',
      tone: 'rose',
      badgeClass: TONE_CLASSES.rose,
    };
  }
  return {
    code: 'pending',
    label: 'KYC: Pending',
    shortLabel: 'Pending',
    tone: 'slate',
    badgeClass: TONE_CLASSES.slate,
  };
}

function isDocVerifiedStatus(doc: DocumentRecord): boolean {
  const status = String(doc.status || '').trim().toLowerCase();
  const wf = String(doc.workflowStatus || '').trim().toLowerCase();
  return status === 'verified' || status === 'approved' || wf === 'approved' || wf === 'verified';
}

function isDocRejectedStatus(doc: DocumentRecord): boolean {
  const status = String(doc.status || '').trim().toLowerCase();
  const wf = String(doc.workflowStatus || '').trim().toLowerCase();
  return status === 'rejected' || wf === 'rejected';
}

function isDocPendingStatus(doc: DocumentRecord): boolean {
  if (isDocVerifiedStatus(doc) || isDocRejectedStatus(doc)) return false;
  const status = String(doc.status || '').trim().toLowerCase();
  const wf = String(doc.workflowStatus || '').trim().toLowerCase();
  return (
    status === 'pending' ||
    status === 'signed_pending_review' ||
    status === 'action_required' ||
    status === 'flagged' ||
    wf === 'dispatched' ||
    wf === 'signed'
  );
}

function isUploadedOrDispatchedDoc(doc: DocumentRecord): boolean {
  return Boolean(doc.storagePath || doc.signedStoragePath || doc.fileUrl || doc.fileData);
}

export function getDocBadge(candidate: CandidateRecord): StatusBadgeMeta {
  const docs = candidate.documents || [];
  const hasRejected = docs.some(isDocRejectedStatus);
  if (hasRejected) {
    return {
      code: 'not_verified',
      label: 'Doc: Not Verified',
      shortLabel: 'Not Verified',
      tone: 'rose',
      badgeClass: TONE_CLASSES.rose,
    };
  }

  const candidateUploadedDocs = docs.filter(
    (doc) => !(doc.category === 'admin_dispatched' || doc.isDispatchedByAdmin)
  );
  const withBinary = docs.filter(isUploadedOrDispatchedDoc);

  if (docs.length === 0 || (withBinary.length === 0 && !docs.some(isDocVerifiedStatus))) {
    return {
      code: 'no_docs',
      label: 'Doc: No Docs',
      shortLabel: 'No Docs',
      tone: 'slate',
      badgeClass: TONE_CLASSES.slate,
    };
  }

  const hasPending = docs.some(isDocPendingStatus);
  if (hasPending) {
    return {
      code: 'pending',
      label: 'Doc: Pending',
      shortLabel: 'Pending',
      tone: 'amber',
      badgeClass: TONE_CLASSES.amber,
    };
  }

  const allVerified =
    (candidateUploadedDocs.length > 0 || docs.length > 0) &&
    docs.every(isDocVerifiedStatus);
  if (allVerified) {
    return {
      code: 'all_verified',
      label: 'Doc: All Verified',
      shortLabel: 'All Verified',
      tone: 'emerald',
      badgeClass: TONE_CLASSES.emerald,
    };
  }

  return {
    code: 'pending',
    label: 'Doc: Pending',
    shortLabel: 'Pending',
    tone: 'amber',
    badgeClass: TONE_CLASSES.amber,
  };
}

export function candidateNeedsKyc(candidate: CandidateRecord): boolean {
  return !isKycApproved(candidate);
}

export function candidateHasDocIssues(candidate: CandidateRecord): boolean {
  return (candidate.documents || []).some(isDocRejectedStatus);
}

export function candidateHasDocsPending(candidate: CandidateRecord): boolean {
  return (candidate.documents || []).some(isDocPendingStatus);
}

export interface FormattedAuditEntry {
  title: string;
  summary: string;
  actor: string;
  timestampLabel: string;
}

function tryParseJsonRecord(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return { itemsCount: parsed.length };
    }
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatAuditEntry(entry: AuditLogEntry): FormattedAuditEntry {
  const action = String(entry.action || 'Activity Update').trim();
  const rawDetails = String(entry.details || '').trim();
  const actor = String(entry.actor || 'System').trim();

  let timestampLabel = 'Recently';
  if (entry.timestamp) {
    const d = new Date(entry.timestamp);
    if (!Number.isNaN(d.getTime())) {
      timestampLabel = d.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    }
  }

  if (action === 'Biometric Canvas Signature Recorded') {
    return {
      title: 'Biometric Signature Recorded',
      summary: 'Biometric signature captured and saved.',
      actor,
      timestampLabel,
    };
  }

  if (action === 'Checklist State') {
    return {
      title: 'Preparation Checklist Updated',
      summary: 'Applicant updated pre-biometric preparation checklist items.',
      actor,
      timestampLabel,
    };
  }

  const parsed = tryParseJsonRecord(rawDetails);
  if (parsed) {
    if (typeof parsed.storage_path === 'string') {
      return {
        title: action,
        summary: 'File capture recorded and secured in private storage.',
        actor,
        timestampLabel,
      };
    }
    if (typeof parsed.purpose === 'string') {
      return {
        title: action,
        summary: parsed.purpose,
        actor,
        timestampLabel,
      };
    }
    if (typeof parsed.itemsCount === 'number') {
      return {
        title: action,
        summary: `${parsed.itemsCount} item(s) updated.`,
        actor,
        timestampLabel,
      };
    }
    return {
      title: action,
      summary: 'Structured dossier metadata updated.',
      actor,
      timestampLabel,
    };
  }

  return {
    title: action,
    summary: rawDetails || 'Case record updated.',
    actor,
    timestampLabel,
  };
}
