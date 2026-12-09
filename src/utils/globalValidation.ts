import { COUNTRY_DIAL_CODES } from '@/data/countryDialCodes';

const COMMON_EMAIL_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'protonmal.com': 'protonmail.com',
  'pm.m': 'pm.me',
};

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
  typoSuggestion?: string;
}

export const validateEmailWithTypoCheck = (rawEmail: string): EmailValidationResult => {
  const normalized = rawEmail.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Email address is required.' };
  }

  // RFC 5322 pragmatic validation
  const rfcRegex =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
  if (!rfcRegex.test(normalized) || normalized.length > 254) {
    return { valid: false, normalized, error: 'Enter a valid email address (e.g. name@domain.com).' };
  }

  const [localPart, domain] = normalized.split('@');
  const suggestedDomain = domain ? COMMON_EMAIL_DOMAIN_TYPOS[domain] : undefined;
  const typoSuggestion = suggestedDomain ? `${localPart}@${suggestedDomain}` : undefined;

  return {
    valid: true,
    normalized,
    typoSuggestion,
  };
};

export interface PhoneValidationResult {
  valid: boolean;
  e164: string;
  nationalDigits: string;
  error?: string;
}

export const normalizeAndValidatePhone = (
  dialCode: string,
  rawNumber: string
): PhoneValidationResult => {
  const cleanDialDigits = dialCode.replace(/\D/g, '');
  // Strip spaces, dashes, punctuation and leading trunk '0's
  const strippedDigits = rawNumber.replace(/\D/g, '').replace(/^0+/, '');

  if (!cleanDialDigits) {
    return {
      valid: false,
      e164: '',
      nationalDigits: strippedDigits,
      error: 'Select an international country dialing code.',
    };
  }

  if (!strippedDigits) {
    return {
      valid: false,
      e164: '',
      nationalDigits: '',
      error: 'Mobile phone number is required.',
    };
  }

  const fullDigits = `${cleanDialDigits}${strippedDigits}`;
  const e164 = `+${fullDigits}`;

  // E.164 requires 7 to 15 digits total after '+'
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) {
    return {
      valid: false,
      e164,
      nationalDigits: strippedDigits,
      error: 'Enter a valid international mobile number (7–15 digits in E.164 format).',
    };
  }

  return {
    valid: true,
    e164,
    nationalDigits: strippedDigits,
  };
};

export const splitPhoneToE164Parts = (fullPhone?: string): { dialCode: string; number: string } => {
  if (!fullPhone || !fullPhone.trim()) {
    return { dialCode: '+45', number: '' };
  }
  const clean = fullPhone.trim().replace(/[\s()-]+/g, '');
  // Sort dial codes longest-first so +1876 matches before +1, +977 before +9, etc.
  const sorted = [...COUNTRY_DIAL_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const item of sorted) {
    if (clean.startsWith(item.code)) {
      const rest = clean.slice(item.code.length).replace(/\D/g, '').replace(/^0+/, '');
      return { dialCode: item.code, number: rest };
    }
  }
  return { dialCode: '+45', number: clean.replace(/\D/g, '').replace(/^0+/, '') };
};

export const validatePassportNumber = (raw: string): { valid: boolean; normalized: string; error?: string } => {
  const normalized = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) {
    return { valid: false, normalized, error: 'Passport number is required.' };
  }
  if (!/^[A-Z0-9]{6,12}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Passport number must be 6–12 alphanumeric characters (A–Z, 0–9).',
    };
  }
  return { valid: true, normalized };
};

export const validatePassportExpiry = (dateStr: string): { valid: boolean; error?: string } => {
  if (!dateStr || !dateStr.trim()) {
    return { valid: false, error: 'Passport expiry date is required.' };
  }
  const expiry = new Date(`${dateStr.trim()}T00:00:00`);
  if (isNaN(expiry.getTime())) {
    return { valid: false, error: 'Enter a valid passport expiry date.' };
  }
  const minValidDate = new Date();
  minValidDate.setHours(0, 0, 0, 0);
  minValidDate.setMonth(minValidDate.getMonth() + 6);

  if (expiry < minValidDate) {
    return {
      valid: false,
      error: 'Passport must be valid for at least 6 months from today.',
    };
  }
  return { valid: true };
};

export const formatAuthErrorMessage = (rawError: unknown, context: 'login' | 'otp' | 'reset' = 'login'): string => {
  const raw = rawError instanceof Error ? rawError.message : String(rawError || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('429') ||
    lower.includes('security purposes') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'Too many attempts detected. Please wait 60 seconds before trying again.';
  }

  if (
    lower.includes('otp_expired') ||
    lower.includes('expired') ||
    lower.includes('token') && lower.includes('invalid')
  ) {
    return 'This 6-digit verification code is invalid or has expired. Please request a new code and try again.';
  }

  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Check your credentials or use "Forgot password?" to reset.';
  }

  if (lower.includes('email not confirmed')) {
    return 'Your email address is not verified yet. Complete OTP verification or reset your password.';
  }

  if (raw.trim()) return raw;

  if (context === 'otp') return 'Unable to verify your 6-digit OTP code. Please try again.';
  if (context === 'reset') return 'Unable to complete password recovery. Please request a fresh OTP.';
  return 'Invalid credentials. Please verify your email and password.';
};

export const formatGlobalSchedule = (
  isoOrDateString?: string
): { localDisplay: string; cetDisplay: string; timezoneSummary: string } => {
  if (!isoOrDateString) {
    return {
      localDisplay: 'Pending Schedule',
      cetDisplay: 'Pending Schedule (CET / UTC+1)',
      timezoneSummary: 'CET (UTC+1) / Local Time',
    };
  }

  const parsed = new Date(isoOrDateString);
  if (isNaN(parsed.getTime())) {
    return {
      localDisplay: isoOrDateString,
      cetDisplay: `${isoOrDateString} (CET / UTC+1)`,
      timezoneSummary: 'CET (UTC+1)',
    };
  }

  const localDisplay = parsed.toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  const cetDisplay = parsed.toLocaleString('en-GB', {
    timeZone: 'Europe/Copenhagen',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  return {
    localDisplay,
    cetDisplay: `${cetDisplay} (Copenhagen)`,
    timezoneSummary: `${cetDisplay} · Your local time: ${localDisplay}`,
  };
};

export const formatProcessingFeeBadge = (
  paymentAmount?: string | null,
  numericAmount?: number | null,
  currency?: string | null
): string => {
  if (numericAmount && numericAmount > 0) {
    const numStr = Number.isInteger(numericAmount) ? String(numericAmount) : numericAmount.toFixed(2);
    const cur = (currency || 'EUR').toUpperCase();
    if (cur === 'EUR') return `Processing Fee: €${numStr} EUR`;
    return `Processing Fee: ${cur} ${numStr}`;
  }
  if (!paymentAmount) return '';
  const trimmed = paymentAmount.trim();
  const match = trimmed.match(/^(?:EUR|€)\s*([0-9]+(?:\.[0-9]+)?)$/i) || trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*(?:EUR|€)$/i);
  if (match) {
    return `Processing Fee: €${match[1]} EUR`;
  }
  return `Processing Fee: ${trimmed}`;
};
