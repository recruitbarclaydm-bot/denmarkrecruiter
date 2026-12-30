import { CandidateRecord, CvWorkExperienceEntry } from '@/types';

export interface CandidateTemplateData {
  fullName: string;
  fullNameUpper: string;
  phone: string;
  address: string;
  email: string;
  passportNumber: string;
  sex: string;
  sexTitle: string;
  dob: string;
  nationality: string;
  jobAppliedFor: string;
  jobAppliedForUpper: string;
  jobAppliedForBody: string;
  refCode: string;
  issueDate: string;
  intake: string;
  photoUrl?: string;
  summary?: string;
  workExperience?: CvWorkExperienceEntry[];
  skillsList?: string[];
  educationList?: string[];
  languagesList?: string[];
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatReadableDate = (raw?: string): string => {
  if (!raw) return 'Not Provided';
  const trimmed = raw.trim();
  if (!trimmed) return 'Not Provided';
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const toTitleCase = (val: string): string =>
  val ? val.charAt(0).toUpperCase() + val.slice(1).toLowerCase() : 'Not Specified';

const buildMonogramSvgDataUrl = (fullName: string): string => {
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 2) || 'DM';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280" viewBox="0 0 240 280"><rect width="240" height="280" fill="#EFF4FB"/><rect x="8" y="8" width="224" height="264" fill="none" stroke="#CBD5E1" stroke-width="2"/><circle cx="120" cy="110" r="46" fill="#0E4194"/><text x="120" y="124" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#FFFFFF">${initials}</text><text x="120" y="210" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#475569">CANDIDATE PHOTO</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

export const urlToDataUrl = async (url?: string): Promise<string | undefined> => {
  if (!url || typeof window === 'undefined') return undefined;
  if (url.startsWith('data:')) return url;
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to encode image as data URL.'));
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader error.'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
};

const splitDelimitedList = (raw?: string): string[] => {
  if (!raw) return [];
  return raw
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
};

export const extractTemplateCandidateData = (candidate: CandidateRecord): CandidateTemplateData => {
  const cvApp = candidate.processMeta?.cvApplicationData;
  const fullName = (cvApp?.fullName || candidate.name || 'Candidate Applicant').trim();
  const rawSex = String(cvApp?.gender || candidate.extendedKyc?.gender || 'Male').trim();
  const jobAppliedFor = (cvApp?.targetJobRole || candidate.jobTitle || 'Seasonal Agriculture Worker').trim();
  const cleanCodeSuffix = (candidate.siriCaseOrder?.caseOrderId || candidate.id.slice(0, 6))
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(-4)
    .toUpperCase();

  const parsedSkills = splitDelimitedList(cvApp?.skills || candidate.extendedKyc?.work_skills_summary);
  const parsedEducation = splitDelimitedList(cvApp?.education || candidate.extendedKyc?.education_level);
  const parsedLanguages = splitDelimitedList(cvApp?.languages);

  return {
    fullName,
    fullNameUpper: fullName.toUpperCase(),
    phone: (cvApp?.phone || candidate.phone || 'Not Provided').trim(),
    address: (cvApp?.address || candidate.permanentAddress || 'Not Provided').trim(),
    email: (cvApp?.email || candidate.email || 'Not Provided').trim(),
    passportNumber: (cvApp?.passportNumber || candidate.passportNumber || 'Not Provided').trim().toUpperCase(),
    sex: rawSex.toUpperCase(),
    sexTitle: toTitleCase(rawSex),
    dob: formatReadableDate(cvApp?.dob || candidate.dob),
    nationality: (cvApp?.nationality || candidate.nationality || 'International').trim(),
    jobAppliedFor,
    jobAppliedForUpper: jobAppliedFor.toUpperCase(),
    jobAppliedForBody: jobAppliedFor.toLowerCase(),
    refCode: `BR-SPN-2027-${cleanCodeSuffix || '01'}`,
    issueDate: new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    intake: 'Spring / Summer 2027',
    photoUrl: candidate.cvPhotoUrl || candidate.avatarUrl,
    summary: cvApp?.summary?.trim() || candidate.workExperienceSummary?.trim() || undefined,
    workExperience: cvApp?.workExperience && cvApp.workExperience.length > 0 ? cvApp.workExperience : undefined,
    skillsList: parsedSkills.length > 0 ? parsedSkills : undefined,
    educationList: parsedEducation.length > 0 ? parsedEducation : undefined,
    languagesList: parsedLanguages.length > 0 ? parsedLanguages : undefined,
  };
};

export interface TemplateSignatureOptions {
  photoDataUrl?: string;
  europassLogoDataUrl?: string;
  signatureDataUrl?: string;
  signedDate?: string;
}

const CV_SHARED_STYLES = `
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --navy: #0E4194;
      --navy-dark: #0A3070;
      --gold: #D99B26;
      --sidebar-bg: #F4F7FB;
      --border-soft: #DCE5F2;
      --text-main: #1E293B;
      --text-muted: #334155;
    }
    html, body {
      width: 794px;
      background: #ffffff;
      color: var(--text-main);
      font-family: 'Plus Jakarta Sans', 'Inter', Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      position: relative;
      width: 794px;
      min-height: 1120px;
      background: #ffffff;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .accent-bar-top { width: 100%; flex-shrink: 0; }
    .accent-navy { height: 6.5pt; background: var(--navy); width: 100%; }
    .accent-gold { height: 2.5pt; background: var(--gold); width: 100%; }
    .accent-bar-bottom { width: 100%; flex-shrink: 0; margin-top: auto; }

    .cv-container { flex: 1; display: flex; flex-direction: column; padding: 14pt 24pt 12pt 24pt; }
    .cv-header { display: flex; align-items: center; gap: 16pt; padding-bottom: 10pt; }
    .cv-photo-wrap { width: 92pt; height: 92pt; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 2.5pt solid var(--gold); background: #ffffff; }
    .cv-photo-wrap img, .cl-photo-wrap img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; display: block; }
    .cv-header-info { flex: 1; min-width: 0; }
    .cv-name { font-size: 19pt; font-weight: 800; color: var(--navy); line-height: 1.15; letter-spacing: -0.015em; margin-bottom: 6pt; }
    .cv-contact-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4pt 12pt; }
    .cv-contact-item { display: flex; align-items: center; gap: 6pt; font-size: 8.8pt; font-weight: 600; color: var(--text-main); line-height: 1.25; min-width: 0; }
    .cv-contact-item.full-span { grid-column: 1 / -1; }
    .cv-icon { width: 14pt; height: 14pt; flex-shrink: 0; display: block; }
    .cv-europass-wrap { flex-shrink: 0; align-self: flex-start; padding-top: 2pt; }
    .cv-europass { width: 82pt; height: auto; display: block; object-fit: contain; }

    .cv-meta-strip { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 10pt; background: var(--sidebar-bg); border: 1pt solid var(--border-soft); border-radius: 6pt; padding: 6pt 11pt 6pt 14pt; margin-bottom: 8pt; font-size: 8.2pt; font-weight: 700; color: var(--text-main); letter-spacing: 0.02em; }
    .cv-meta-strip::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3.5pt; background: var(--gold); }
    .cv-meta-sep { color: var(--gold); margin: 0 5pt; font-weight: 800; }

    .cv-job-banner { display: flex; align-items: center; justify-content: space-between; background: var(--navy); color: #ffffff; border-radius: 6pt; padding: 6pt 12pt; margin-bottom: 10pt; }
    .cv-job-label { font-size: 8.5pt; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #E2ECFF; }
    .cv-job-value { font-size: 11pt; font-weight: 800; letter-spacing: 0.04em; color: #ffffff; }

    .cv-body-grid { display: grid; grid-template-columns: 33.5% 1fr; gap: 15pt; flex: 1; align-items: stretch; }
    .cv-sidebar { background: var(--sidebar-bg); border: 1pt solid var(--border-soft); border-radius: 9pt; padding: 12pt 11pt; display: flex; flex-direction: column; gap: 11pt; }
    .cv-section-title { font-size: 10.5pt; font-weight: 800; color: var(--navy); text-transform: uppercase; letter-spacing: 0.05em; padding-bottom: 4pt; margin-bottom: 6pt; border-bottom: 1.5pt solid var(--navy); position: relative; }
    .cv-section-title::after { content: ""; position: absolute; left: 0; bottom: -1.5pt; width: 28pt; height: 1.5pt; background: var(--gold); }
    .cv-sidebar-list { list-style: none; display: flex; flex-direction: column; gap: 5pt; }
    .cv-sidebar-list li { position: relative; padding-left: 10pt; font-size: 8.3pt; font-weight: 500; line-height: 1.35; color: var(--text-main); }
    .cv-sidebar-list li::before { content: ""; position: absolute; left: 0; top: 4.5pt; width: 4pt; height: 4pt; border-radius: 50%; background: var(--gold); }
    .cv-lang-list { gap: 4pt; }

    .cv-main { display: flex; flex-direction: column; gap: 10pt; padding-top: 2pt; }
    .cv-main-heading { font-size: 11.5pt; font-weight: 800; color: var(--navy); letter-spacing: 0.02em; padding-bottom: 3.5pt; margin-bottom: 6pt; border-bottom: 1.25pt solid var(--border-soft); position: relative; }
    .cv-main-heading::after { content: ""; position: absolute; left: 0; bottom: -1.25pt; width: 42pt; height: 1.5pt; background: var(--gold); }
    .cv-summary-text { font-size: 8.6pt; font-weight: 400; line-height: 1.48; color: var(--text-muted); text-align: justify; }
    .cv-exp-company { font-size: 9.3pt; font-weight: 700; color: var(--text-main); margin-bottom: 5pt; }
    .cv-bullet-list { list-style: none; display: flex; flex-direction: column; gap: 3.8pt; }
    .cv-bullet-list li { position: relative; padding-left: 11pt; font-size: 8.5pt; font-weight: 500; line-height: 1.35; color: var(--text-main); }
    .cv-bullet-list li::before { content: ""; position: absolute; left: 0; top: 4.6pt; width: 4pt; height: 4pt; border-radius: 50%; background: var(--navy); }

    .cv-declaration { margin-top: 9pt; padding-top: 8pt; border-top: 1pt solid var(--border-soft); display: flex; align-items: flex-end; justify-content: space-between; gap: 14pt; font-size: 8.2pt; font-weight: 500; line-height: 1.4; color: var(--text-muted); text-align: justify; }
    .cv-declaration-copy { flex: 1; }
    .cv-declaration strong { color: var(--navy); font-weight: 700; }
    .cv-sig-box { width: 146pt; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 2pt; }
    .cv-sig-frame { width: 100%; height: 34pt; border: 1pt dashed #94A3B8; border-radius: 5pt; background: #F8FAFC; display: flex; align-items: center; justify-content: center; padding: 2pt 6pt; overflow: hidden; }
    .cv-sig-frame img { max-height: 28pt; max-width: 100%; object-fit: contain; display: block; }
    .sig-placeholder-text { font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748B; text-align: center; line-height: 1.2; }
    .cv-sig-caption { font-size: 7pt; font-weight: 700; color: var(--navy); text-align: right; }

    .cl-container { flex: 1; display: flex; flex-direction: column; padding: 20pt 32pt 16pt 32pt; }
    .cl-header { position: relative; overflow: hidden; display: flex; align-items: center; gap: 20pt; background: var(--sidebar-bg); border: 1pt solid var(--border-soft); border-radius: 10pt; padding: 14pt 18pt 14pt 20pt; margin-bottom: 18pt; }
    .cl-header::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4.5pt; background: var(--navy); }
    .cl-photo-wrap { width: 104pt; height: 104pt; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 3pt solid var(--gold); background: #ffffff; }
    .cl-header-details { flex: 1; min-width: 0; }
    .cl-name { font-size: 19pt; font-weight: 800; color: var(--navy); line-height: 1.15; letter-spacing: 0.02em; margin-bottom: 7pt; }
    .cl-contact-list { display: flex; flex-direction: column; gap: 4pt; }
    .cl-contact-line { display: flex; align-items: center; gap: 7pt; font-size: 9.8pt; font-weight: 600; line-height: 1.3; color: var(--text-main); word-break: break-word; }
    .cl-contact-label { color: var(--navy); font-weight: 700; }
    .cl-to { font-size: 12.5pt; font-weight: 800; line-height: 1.38; color: var(--navy); letter-spacing: 0.02em; margin-bottom: 14pt; }
    .cl-subject-box { border-bottom: 1.75pt solid var(--navy); padding-bottom: 5pt; margin-bottom: 18pt; position: relative; }
    .cl-subject-box::after { content: ""; position: absolute; left: 0; bottom: -1.75pt; width: 80pt; height: 1.75pt; background: var(--gold); }
    .cl-subject { font-size: 11.5pt; font-weight: 800; color: var(--navy); letter-spacing: 0.02em; }
    .cl-body { display: flex; flex-direction: column; gap: 13pt; font-size: 10.8pt; font-weight: 400; line-height: 1.6; color: var(--text-main); }
    .cl-salutation { font-size: 11.2pt; font-weight: 700; color: var(--navy); }
    .cl-body p { text-align: justify; }
    .cl-closing { margin-top: 6pt; display: flex; flex-direction: column; gap: 10pt; font-size: 10.8pt; line-height: 1.45; }
    .cl-signature-name { font-weight: 800; color: var(--navy); font-size: 11.5pt; }
    .cl-sig-block { display: flex; flex-direction: column; gap: 4pt; width: 185pt; }
    .cl-sig-frame { width: 100%; height: 44pt; border: 1.2pt dashed #94A3B8; border-radius: 6pt; background: #F8FAFC; display: flex; align-items: center; justify-content: center; padding: 4pt 8pt; overflow: hidden; }
    .cl-sig-frame img { max-height: 36pt; max-width: 100%; object-fit: contain; display: block; }
    .cl-sig-date { font-size: 8.6pt; font-weight: 600; color: var(--text-muted); }
`;

const INLINE_ICONS = {
  phone: `<svg class="cv-icon" viewBox="0 0 425.2 425.2" xmlns="http://www.w3.org/2000/svg"><path fill="#D99B26" fill-rule="evenodd" d="M278.87 321.28 C272.09 324.13 257.46 326.35 241.17 322.04 C241.17 322.04 223.30 317.03 218.42 313.89 C201.91 302.17 200.20 306.48 173.79 262.11 C127.66 184.63 128.64 165.24 131.21 142.08 C131.34 138.56 131.84 135.20 132.69 132.03 C132.82 131.49 132.97 130.95 133.13 130.41 C133.16 130.32 133.19 130.23 133.23 130.10 C133.46 129.37 133.68 128.67 133.97 127.94 C134.03 127.72 134.12 127.50 134.20 127.28 C134.32 126.99 134.44 126.71 134.57 126.39 C140.45 111.72 152.51 102.02 158.94 98.69 C170.10 92.92 192.25 121.03 197.92 135.36 C199.47 139.29 199.85 142.14 199.35 144.32 C199.36 144.39 199.37 144.45 199.37 144.52 C199.37 144.52 199.35 144.52 199.31 144.48 C198.18 148.95 193.29 150.57 187.11 153.04 C178.88 156.24 170.38 163.81 168.89 166.47 L231.64 267.44 C234.64 267.98 247.38 269.18 255.12 264.90 C263.86 260.09 269.34 256.41 275.62 267.88 C278.46 273.05 281.26 281.39 283.04 289.97 C283.65 294.79 284.81 304.29 284.73 307.34 L284.81 307.27 C284.61 314.15 282.91 319.57 278.87 321.28 Z M212.60 46.86 C121.06 46.86 46.86 121.06 46.86 212.60 C46.86 304.14 121.06 378.34 212.60 378.34 C304.14 378.34 378.34 304.14 378.34 212.60 C378.34 121.06 304.14 46.86 212.60 46.86 Z" /></svg>`,
  mail: `<svg class="cv-icon" viewBox="0 0 425.2 425.2" xmlns="http://www.w3.org/2000/svg"><path fill="#D99B26" d="M383.98 212.62 C383.98 307.27 307.25 383.97 212.59 383.97 C117.95 383.97 41.22 307.27 41.22 212.62 C41.22 117.96 117.95 41.23 212.59 41.23 C307.25 41.23 383.98 117.96 383.98 212.62 Z" /><path fill="#ffffff" d="M304.30 147.64 L120.90 147.64 C128.25 152.63 211.00 206.96 212.59 207.82 C214.20 206.96 296.95 152.63 304.30 147.64 Z" /><path fill="#ffffff" d="M212.59 215.74 C210.30 214.33 124.95 157.92 119.85 154.86 L119.85 277.55 L305.36 277.55 L305.36 154.86 C300.27 157.92 214.91 214.33 212.59 215.74 Z" /></svg>`,
  pin: `<svg class="cv-icon" viewBox="0 0 453.26 453.26" xmlns="http://www.w3.org/2000/svg"><path fill="#D99B26" d="M226.64 99.71 C196.59 99.71 172.23 124.07 172.23 154.12 C172.23 184.17 196.59 208.54 226.64 208.54 C256.69 208.54 281.05 184.17 281.05 154.12 C281.05 124.07 256.69 99.71 226.64 99.71 Z" /><path fill="#D99B26" fill-rule="evenodd" d="M226.64 365.41 C226.64 365.41 124.52 226.45 124.52 170.05 C124.52 113.66 170.24 67.94 226.64 67.94 C283.04 67.94 328.76 113.66 328.76 170.05 C328.76 226.45 226.64 365.41 226.64 365.41 Z M226.64 0.02 C101.48 0.02 0.02 101.48 0.02 226.64 C0.02 351.80 101.48 453.26 226.64 453.26 C351.80 453.26 453.26 351.80 453.26 226.64 C453.26 101.48 351.80 0.02 226.64 0.02 Z" /></svg>`,
  passport: `<svg class="cv-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="11" fill="#D99B26" /><rect x="7" y="6.2" width="10" height="11.6" rx="1.2" fill="#ffffff" /><circle cx="12" cy="10.8" r="2.1" fill="#D99B26" /><rect x="8.8" y="14.2" width="6.4" height="1.3" rx="0.6" fill="#D99B26" /></svg>`,
};

const renderCvPageSection = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions
): string => {
  const photoSrc = opts.photoDataUrl || buildMonogramSvgDataUrl(data.fullName);
  const europassSrc = opts.europassLogoDataUrl || '/template/europass-logo.png';
  const hasSig = Boolean(opts.signatureDataUrl);
  const signedDateLabel = escapeHtml(opts.signedDate || (hasSig ? formatReadableDate(new Date().toISOString()) : 'Pending'));

  const sigSlotHtml = hasSig && opts.signatureDataUrl
    ? `<img src="${opts.signatureDataUrl}" alt="Applicant Signature" />`
    : `<span class="sig-placeholder-text">Applicant Signature<br/>Pending</span>`;

  return `
  <section class="page page-cv">
    <div class="accent-bar-top">
      <div class="accent-navy"></div>
      <div class="accent-gold"></div>
    </div>
    <div class="cv-container">
      <header class="cv-header">
        <div class="cv-photo-wrap">
          <img src="${photoSrc}" alt="${escapeHtml(data.fullName)}" />
        </div>
        <div class="cv-header-info">
          <div class="cv-name">${escapeHtml(data.fullName)}</div>
          <div class="cv-contact-grid">
            <div class="cv-contact-item">${INLINE_ICONS.phone}<span>${escapeHtml(data.phone)}</span></div>
            <div class="cv-contact-item">${INLINE_ICONS.mail}<span>${escapeHtml(data.email)}</span></div>
            <div class="cv-contact-item full-span">${INLINE_ICONS.pin}<span>${escapeHtml(data.address)}</span></div>
            <div class="cv-contact-item full-span">${INLINE_ICONS.passport}<span>Passport Number: ${escapeHtml(data.passportNumber)}</span></div>
          </div>
        </div>
        <div class="cv-europass-wrap">
          <img class="cv-europass" src="${europassSrc}" alt="Europass" />
        </div>
      </header>

      <div class="cv-meta-strip">
        <div>
          <span>SEX: ${escapeHtml(data.sex)}</span>
          <span class="cv-meta-sep">|</span>
          <span>DATE OF BIRTH: ${escapeHtml(data.dob)}</span>
          <span class="cv-meta-sep">|</span>
          <span>NATIONALITY: ${escapeHtml(data.nationality)}</span>
        </div>
      </div>

      <div class="cv-job-banner">
        <span class="cv-job-label">Job Applied For</span>
        <span class="cv-job-value">${escapeHtml(data.jobAppliedForUpper)}</span>
      </div>

      <div class="cv-body-grid">
        <aside class="cv-sidebar">
          <div>
            <h2 class="cv-section-title">Skills</h2>
            <ul class="cv-sidebar-list">
              ${(data.skillsList && data.skillsList.length > 0
                ? data.skillsList
                : [
                    'Extensive plant nursery care experience',
                    'Excellent proficiency in a variety of nursery plant types',
                    'Strong grasp of sales and inventory computer data systems',
                    'Superior plant identification abilities',
                    'Great verbal and written communication skills',
                  ]
              )
                .slice(0, 7)
                .map((skill) => `<li>${escapeHtml(skill)}</li>`)
                .join('')}
            </ul>
          </div>
          <div>
            <h2 class="cv-section-title">Education</h2>
            <ul class="cv-sidebar-list">
              ${(data.educationList && data.educationList.length > 0
                ? data.educationList
                : [
                    'Diploma in Agriculture (Animal Science)',
                    'Higher School Passed',
                    'Vocational Training on Agricultural Professional Development Training',
                  ]
              )
                .slice(0, 5)
                .map((edu) => `<li>${escapeHtml(edu)}</li>`)
                .join('')}
            </ul>
          </div>
          <div>
            <h2 class="cv-section-title">Languages</h2>
            <ul class="cv-sidebar-list cv-lang-list">
              ${(data.languagesList && data.languagesList.length > 0
                ? data.languagesList
                : ['English', 'Nepali', 'Hindi']
              )
                .slice(0, 6)
                .map((lang) => `<li>${escapeHtml(lang)}</li>`)
                .join('')}
            </ul>
          </div>
        </aside>

        <main class="cv-main">
          <section>
            <h2 class="cv-main-heading">Summary</h2>
            <p class="cv-summary-text">
              ${escapeHtml(
                data.summary ||
                  'Experienced agricultural professional with expertise in crop management and fertilization, farm equipment maintenance and repair, and field cultivation. Excellent ability to apply agricultural skills to practice and yield strong results across dairy farms, vegetable farms, and nursery settings.'
              )}
            </p>
          </section>
          <section>
            <h2 class="cv-main-heading">Experience</h2>
            ${
              data.workExperience && data.workExperience.length > 0
                ? data.workExperience
                    .slice(0, 3)
                    .map((exp) => {
                      const duties = exp.duties
                        .split(/\n+/)
                        .map((d) => d.trim().replace(/^[-*•]\s*/, ''))
                        .filter(Boolean);
                      const headingParts = [exp.role, exp.employer, exp.dates].filter(Boolean).join(' — ');
                      return `
                        <div style="margin-bottom: 6pt;">
                          <div class="cv-exp-company">${escapeHtml(headingParts || 'Work Experience')}</div>
                          ${
                            duties.length > 0
                              ? `<ul class="cv-bullet-list">${duties
                                  .slice(0, 6)
                                  .map((duty) => `<li>${escapeHtml(duty)}</li>`)
                                  .join('')}</ul>`
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')
                : `<div class="cv-exp-company">Agricultural &amp; Seasonal Operations</div>
                   <ul class="cv-bullet-list">
                     <li>Planting, watering, and maintaining flowers, shrubs, vegetables, and nursery plants</li>
                     <li>Preparing soil, mixing fertilizers, and assisting with seed germination</li>
                     <li>Operating and maintaining basic farming and gardening equipment</li>
                     <li>Loading, unloading, and arranging plants, pots, and gardening materials</li>
                     <li>Monitoring plant health and reporting pests or diseases to supervisors</li>
                     <li>Trimming, pruning, and weeding nursery and garden areas</li>
                   </ul>`
            }
          </section>
          <section>
            <h2 class="cv-main-heading">Communication Skills</h2>
            <ul class="cv-bullet-list">
              <li>Able to communicate politely and professionally with customers.</li>
              <li>Physically fit as the job involves a lot of manual labor work.</li>
              <li>Agile and efficient.</li>
              <li>Ability to follow instructions.</li>
              <li>Attention to detail.</li>
              <li>Capable of working for long hours consistently.</li>
              <li>Multi-tasking and empathy.</li>
              <li>Friendliness and respect.</li>
            </ul>
          </section>
        </main>
      </div>

      <footer class="cv-declaration">
        <div class="cv-declaration-copy">
          <strong>Declaration:</strong> I hereby declare that the details and information given above are complete and true to the best of my knowledge.
        </div>
        <div class="cv-sig-box">
          <div class="cv-sig-frame">${sigSlotHtml}</div>
          <div class="cv-sig-caption">Applicant Signature &bull; Date: ${signedDateLabel}</div>
        </div>
      </footer>
    </div>
    <div class="accent-bar-bottom">
      <div class="accent-gold"></div>
      <div class="accent-navy"></div>
    </div>
  </section>`;
};

const renderCoverLetterPageSection = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions
): string => {
  const photoSrc = opts.photoDataUrl || buildMonogramSvgDataUrl(data.fullName);
  const hasSig = Boolean(opts.signatureDataUrl);
  const signedDateLabel = escapeHtml(opts.signedDate || (hasSig ? formatReadableDate(new Date().toISOString()) : 'Pending'));

  const sigSlotHtml = hasSig && opts.signatureDataUrl
    ? `<img src="${opts.signatureDataUrl}" alt="Applicant Signature" />`
    : `<span class="sig-placeholder-text">Applicant Signature<br/>Pending</span>`;

  return `
  <section class="page page-cl">
    <div class="accent-bar-top">
      <div class="accent-navy"></div>
      <div class="accent-gold"></div>
    </div>
    <div class="cl-container">
      <header class="cl-header">
        <div class="cl-photo-wrap">
          <img src="${photoSrc}" alt="${escapeHtml(data.fullName)}" />
        </div>
        <div class="cl-header-details">
          <div class="cl-name">${escapeHtml(data.fullNameUpper)}</div>
          <div class="cl-contact-list">
            <div class="cl-contact-line">${INLINE_ICONS.phone}<span><span class="cl-contact-label">Phone:</span> ${escapeHtml(data.phone)}</span></div>
            <div class="cl-contact-line">${INLINE_ICONS.mail}<span><span class="cl-contact-label">Email:</span> ${escapeHtml(data.email)}</span></div>
            <div class="cl-contact-line">${INLINE_ICONS.pin}<span><span class="cl-contact-label">Address:</span> ${escapeHtml(data.address)}</span></div>
            <div class="cl-contact-line">${INLINE_ICONS.passport}<span><span class="cl-contact-label">Passport Number:</span> ${escapeHtml(data.passportNumber)}</span></div>
          </div>
        </div>
      </header>

      <div class="cl-to">TO,<br />HIRING MANAGER</div>
      <div class="cl-subject-box">
        <div class="cl-subject">SUBJECT: APPLICATION FOR ${escapeHtml(data.jobAppliedForUpper)}</div>
      </div>

      <div class="cl-body">
        <div class="cl-salutation">Dear Hiring Manager,</div>
        <p>
          This is in reference to your vacancy advertisement for the post of ${escapeHtml(data.jobAppliedForBody)}. I want to offer my services to your company because I am a deserving candidate.
        </p>
        <p>
          I am excited to contribute my talents and proficiency in customer service to your team efforts. As an engaging communicator with a proven track record in farm equipment maintenance, my focus on building strong professional relationships has been a beneficial asset throughout my career.
        </p>
        <p>
          I&apos;ve included my resume for a more in-depth illustration of my work history and accomplishments. I would appreciate the opportunity to interview whenever you get a chance. I&apos;m eager to discuss how my personality and background fit this role. Thank you for your time and consideration of my candidacy.
        </p>
        <div class="cl-closing">
          <div>Thank you,</div>
          <div class="cl-sig-block">
            <div>Kind regards,</div>
            <div class="cl-sig-frame">${sigSlotHtml}</div>
            <span class="cl-signature-name">${escapeHtml(data.fullName)}</span>
            <div class="cl-sig-date">Date: ${signedDateLabel}</div>
          </div>
        </div>
      </div>
    </div>
    <div class="accent-bar-bottom">
      <div class="accent-gold"></div>
      <div class="accent-navy"></div>
    </div>
  </section>`;
};

export const buildEuropassCvHtml = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions = {}
): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.fullName)} - Europass CV</title>
  <style>${CV_SHARED_STYLES}</style>
</head>
<body>${renderCvPageSection(data, opts)}</body>
</html>`;

export const buildCoverLetterHtml = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions = {}
): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.fullName)} - Cover Letter</title>
  <style>${CV_SHARED_STYLES}</style>
</head>
<body>${renderCoverLetterPageSection(data, opts)}</body>
</html>`;

export const buildEuropassCvCoverLetterHtml = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions = {}
): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.fullName)} - CV &amp; Cover Letter</title>
  <style>${CV_SHARED_STYLES}</style>
</head>
<body>${renderCvPageSection(data, opts)}${renderCoverLetterPageSection(data, opts)}</body>
</html>`;

export const buildSponsorshipLetterHtml = (
  data: CandidateTemplateData,
  opts: TemplateSignatureOptions = {}
): string => {
  const photoSlotHtml = opts.photoDataUrl
    ? `<img src="${opts.photoDataUrl}" alt="${escapeHtml(data.fullName)} Passport Photo" />`
    : `<div class="sp-photo-placeholder">Passport<br/>Photo<br/>Placeholder</div>`;

  const hasSig = Boolean(opts.signatureDataUrl);
  const signedDateLabel = escapeHtml(opts.signedDate || (hasSig ? formatReadableDate(new Date().toISOString()) : 'Pending'));
  const signatureSlotHtml = hasSig && opts.signatureDataUrl
    ? `<img src="${opts.signatureDataUrl}" alt="Candidate Signature" />`
    : `<span class="sp-sig-pending">Applicant Signature<br/>Pending</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.fullName)} - Official Sponsorship Letter</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --navy: #0F2744;
      --navy-mid: #163356;
      --gold: #C9922B;
      --gold-soft: #FAF5E6;
      --slate-bg: #F6F8FB;
      --border-table: #CBD5E1;
      --text-main: #1E293B;
      --text-muted: #475569;
    }
    html, body {
      width: 794px;
      background: #ffffff;
      color: var(--text-main);
      font-family: 'Plus Jakarta Sans', 'Inter', Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      position: relative;
      width: 794px;
      min-height: 1120px;
      background: #ffffff;
      padding: 13mm 15mm 9mm 15mm;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .outer-frame { flex: 1; border: 2pt solid var(--navy); padding: 3pt; display: flex; flex-direction: column; }
    .inner-frame { flex: 1; border: 1pt solid var(--gold); padding: 15pt 20pt 14pt 20pt; display: flex; flex-direction: column; }
    .sp-header { display: flex; align-items: center; justify-content: space-between; gap: 12pt; padding-bottom: 10pt; border-bottom: 1pt solid var(--border-table); margin-bottom: 10pt; }
    .sp-brand-wrap { display: flex; align-items: center; gap: 10pt; }
    .sp-monogram { width: 32pt; height: 32pt; background: var(--navy); border: 1.5pt solid var(--gold); display: flex; align-items: center; justify-content: center; color: #E5B95C; font-family: Georgia, serif; font-size: 13pt; font-weight: 700; letter-spacing: 0.04em; flex-shrink: 0; }
    .sp-brand-title { font-family: Georgia, 'Times New Roman', serif; font-size: 15.5pt; font-weight: 700; color: var(--navy); letter-spacing: 0.02em; line-height: 1.15; }
    .sp-brand-sub { font-size: 7.4pt; font-weight: 700; color: var(--gold); letter-spacing: 0.2em; text-transform: uppercase; margin-top: 2.5pt; }
    .sp-doc-meta { border-left: 1pt solid var(--border-table); padding-left: 12pt; text-align: right; flex-shrink: 0; }
    .sp-doc-label { font-size: 8.5pt; font-weight: 800; color: var(--navy); line-height: 1.25; text-transform: uppercase; letter-spacing: 0.03em; }
    .sp-doc-date { font-size: 8.2pt; color: var(--text-muted); margin-top: 2pt; font-weight: 600; }

    .sp-ribbon { background: var(--navy); color: #ffffff; padding: 6.5pt 11pt; display: flex; align-items: center; justify-content: space-between; gap: 10pt; margin-bottom: 13pt; font-size: 8.5pt; }
    .sp-ribbon-pill { background: var(--gold); color: #0F172A; font-weight: 800; font-size: 7.5pt; letter-spacing: 0.05em; text-transform: uppercase; padding: 3pt 8pt; border-radius: 2pt; }
    .sp-ribbon-ref { font-family: 'Courier New', monospace; font-weight: 700; color: #F8FAFC; letter-spacing: 0.04em; }
    .sp-ribbon-intake { font-weight: 600; color: #E2E8F0; }

    .sp-to { font-size: 9.2pt; line-height: 1.48; color: var(--text-main); margin-bottom: 10pt; }
    .sp-to strong { color: var(--navy); font-weight: 800; }
    .sp-title { text-align: center; font-family: Georgia, 'Times New Roman', serif; font-size: 13pt; font-weight: 800; color: var(--navy); text-decoration: underline; text-underline-offset: 3pt; letter-spacing: 0.04em; margin-bottom: 10pt; text-transform: uppercase; }
    .sp-salutation { font-size: 9.2pt; color: var(--text-main); margin-bottom: 7pt; }
    .sp-intro { font-size: 9.2pt; line-height: 1.55; color: var(--text-main); text-align: justify; margin-bottom: 13pt; }

    .sp-sec-heading { display: flex; align-items: center; gap: 6pt; font-size: 9.2pt; font-weight: 800; color: var(--navy); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 7pt; }
    .sp-sec-square { width: 6.5pt; height: 6.5pt; background: var(--gold); display: inline-block; flex-shrink: 0; }

    .sp-profile-table { width: 100%; border-collapse: collapse; margin-bottom: 13pt; font-size: 8.6pt; }
    .sp-profile-table td { border: 1pt solid var(--border-table); padding: 6pt 8.5pt; vertical-align: middle; }
    .sp-profile-label { width: 31%; background: var(--slate-bg); color: var(--navy); font-weight: 700; font-size: 7.7pt; text-transform: uppercase; letter-spacing: 0.04em; }
    .sp-profile-val { width: 44%; color: #0F172A; font-weight: 700; }
    .sp-photo-cell { width: 25%; background: #FAFBFD; text-align: center; vertical-align: middle !important; padding: 8pt !important; }
    .sp-photo-box { width: 90pt; height: 112pt; margin: 0 auto; border: 1pt dashed #94A3B8; background: #ffffff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .sp-photo-box img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; display: block; }
    .sp-photo-placeholder { font-size: 7.5pt; font-weight: 700; color: #64748B; line-height: 1.4; text-transform: uppercase; padding: 6pt; }

    .sp-callout { border: 1pt solid var(--border-table); border-left: 3.5pt solid var(--navy); background: var(--slate-bg); padding: 10pt 12pt; margin-top: auto; }
    .sp-callout-title { font-size: 8.3pt; font-weight: 800; color: var(--navy); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 5pt; }
    .sp-callout-text { font-size: 8.7pt; line-height: 1.5; color: var(--text-main); text-align: justify; }

    .sp-p2-banner { display: flex; align-items: center; justify-content: space-between; padding-bottom: 10pt; border-bottom: 1.5pt solid var(--navy); margin-bottom: 16pt; }
    .sp-scope-intro { font-size: 9.2pt; line-height: 1.52; color: var(--text-main); margin-bottom: 10pt; }
    .sp-undertakings { list-style: none; display: flex; flex-direction: column; gap: 9pt; margin-bottom: 18pt; padding-left: 10pt; }
    .sp-undertakings li { position: relative; padding-left: 18pt; font-size: 9pt; line-height: 1.5; color: var(--text-main); }
    .sp-undertakings li::before { content: "â€¢ âœ“"; position: absolute; left: 0; top: 0; color: var(--gold); font-weight: 800; font-size: 9pt; }
    .sp-undertakings strong { color: var(--navy); font-weight: 800; }
    .sp-declaration-body { font-size: 9.2pt; line-height: 1.55; color: var(--text-main); text-align: justify; margin-bottom: 14pt; }
    .sp-yours { font-size: 9.2pt; color: var(--text-main); margin-bottom: 16pt; }

    .sp-sig-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10pt; margin-top: auto; padding-top: 8pt; }
    .sp-sig-col { display: flex; flex-direction: column; gap: 5pt; }
    .sp-sig-box { height: 54pt; border: 1pt dashed #94A3B8; background: #F1F5F9; display: flex; align-items: center; justify-content: center; padding: 4pt; overflow: hidden; }
    .sp-sig-box img { max-height: 44pt; max-width: 100%; object-fit: contain; display: block; }
    .sp-stamp-box { height: 54pt; border: 1pt dashed var(--gold); background: var(--gold-soft); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4pt; text-align: center; }
    .sp-stamp-seal { border: 1.5pt solid var(--navy); border-radius: 50%; width: 42pt; height: 42pt; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 5.5pt; font-weight: 800; color: var(--navy); letter-spacing: 0.04em; text-transform: uppercase; line-height: 1.15; }
    .sp-sig-heading { font-size: 8pt; font-weight: 800; color: var(--navy); text-transform: uppercase; line-height: 1.25; }
    .sp-sig-meta { font-size: 7.4pt; line-height: 1.35; color: var(--text-muted); word-break: break-word; }
    .sp-sig-pending { font-size: 6.8pt; font-weight: 700; color: #64748B; text-transform: uppercase; text-align: center; line-height: 1.2; }
    .sp-footer { display: flex; align-items: center; justify-content: space-between; font-size: 7.5pt; color: #64748B; padding-top: 5pt; flex-shrink: 0; }
  </style>
</head>
<body>
  <section class="page">
    <div class="outer-frame">
      <div class="inner-frame">
        <header class="sp-header">
          <div class="sp-brand-wrap">
            <div class="sp-monogram">BR</div>
            <div>
              <div class="sp-brand-title">BARCLAYS RECRUITMENT</div>
              <div class="sp-brand-sub">Denmark Seasonal Scheme 2027</div>
            </div>
          </div>
          <div class="sp-doc-meta">
            <div class="sp-doc-label">Official Sponsorship<br />Letter</div>
            <div class="sp-doc-date">Date: ${escapeHtml(data.issueDate)}</div>
          </div>
        </header>

        <div class="sp-ribbon">
          <span class="sp-ribbon-pill">Confirmed Sponsor</span>
          <span class="sp-ribbon-ref">REF: ${escapeHtml(data.refCode)}</span>
          <span class="sp-ribbon-intake">Intake: ${escapeHtml(data.intake)}</span>
        </div>

        <div class="sp-to">
          To:<br />
          The Visa &amp; Immigration Department,<br />
          <strong>Royal Danish Embassy / VFS Global &amp; Consular Authorities</strong><br />
          Denmark Seasonal Work Visa Division
        </div>

        <h1 class="sp-title">Official Letter of Sponsorship</h1>
        <p class="sp-salutation">Dear Sir/Madam,</p>
        <p class="sp-intro">
          We, <strong>Barclays Recruitment</strong>, hereby issue this official letter of sponsorship to formally confirm
          that <strong>${escapeHtml(data.fullName)}</strong> (holder of ${escapeHtml(data.nationality)} Passport Number
          <strong>${escapeHtml(data.passportNumber)}</strong>) has been selected and approved for seasonal placement as an
          <strong>${escapeHtml(data.jobAppliedFor)}</strong> under the <strong>Denmark Seasonal Scheme 2027</strong>.
        </p>

        <div class="sp-sec-heading">
          <span class="sp-sec-square"></span>
          <span>Sponsored Candidate Profile</span>
        </div>

        <table class="sp-profile-table">
          <tbody>
            <tr>
              <td class="sp-profile-label">Full Name</td>
              <td class="sp-profile-val">${escapeHtml(data.fullNameUpper)}</td>
              <td class="sp-photo-cell" rowspan="8">
                <div class="sp-photo-box">${photoSlotHtml}</div>
              </td>
            </tr>
            <tr>
              <td class="sp-profile-label">Passport Number</td>
              <td class="sp-profile-val">${escapeHtml(data.passportNumber)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Date of Birth</td>
              <td class="sp-profile-val">${escapeHtml(data.dob)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Sex / Nationality</td>
              <td class="sp-profile-val">${escapeHtml(data.sexTitle)} / ${escapeHtml(data.nationality)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Job Applied For</td>
              <td class="sp-profile-val">${escapeHtml(data.jobAppliedFor)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Contact Number</td>
              <td class="sp-profile-val">${escapeHtml(data.phone)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Email Address</td>
              <td class="sp-profile-val">${escapeHtml(data.email)}</td>
            </tr>
            <tr>
              <td class="sp-profile-label">Permanent Address</td>
              <td class="sp-profile-val">${escapeHtml(data.address)}</td>
            </tr>
          </tbody>
        </table>

        <div class="sp-callout">
          <div class="sp-callout-title">Financial Sponsorship &amp; Visa Support Confirmation</div>
          <p class="sp-callout-text">
            As the official sponsoring agency for this placement, Barclays Recruitment confirms full sponsorship backing for
            the candidate&apos;s pre-departure formalities, VFS biometric appointment, medical clearance, and initial
            onboarding arrangements in accordance with Danish seasonal labor regulations.
          </p>
        </div>
      </div>
    </div>
    <footer class="sp-footer">
      <span>Official Sponsorship Letter &bull; Barclays Recruitment &bull; Ref: ${escapeHtml(data.refCode)}</span>
      <span>Page 1 of 2</span>
    </footer>
  </section>

  <section class="page">
    <div class="outer-frame">
      <div class="inner-frame">
        <header class="sp-p2-banner">
          <div class="sp-brand-wrap">
            <div class="sp-monogram">BR</div>
            <div>
              <div class="sp-brand-title">BARCLAYS RECRUITMENT</div>
              <div class="sp-brand-sub">Denmark Seasonal Scheme 2027</div>
            </div>
          </div>
          <div class="sp-doc-meta">
            <div class="sp-doc-label">Official Sponsorship<br />Letter</div>
            <div class="sp-doc-date">Ref: ${escapeHtml(data.refCode)}</div>
          </div>
        </header>

        <div class="sp-sec-heading">
          <span class="sp-sec-square"></span>
          <span>Scope of Sponsorship &amp; Undertakings</span>
        </div>

        <p class="sp-scope-intro">
          In accordance with the Denmark Seasonal Scheme 2027 guidelines, our agency undertakes the following responsibilities
          for <strong>${escapeHtml(data.fullName)}</strong> throughout their approved seasonal tenure:
        </p>

        <ul class="sp-undertakings">
          <li>
            <strong>Visa &amp; Documentation Support:</strong> Assistance with embassy verification, VFS appointment
            scheduling, and statutory seasonal work permit processing.
          </li>
          <li>
            <strong>Verified Seasonal Placement:</strong> Confirmed employment placement as an
            <strong>${escapeHtml(data.jobAppliedFor)}</strong> for the scheduled <strong>${escapeHtml(data.intake)}</strong> seasonal intake.
          </li>
          <li>
            <strong>Accommodation &amp; Welfare Standards:</strong> Arrangement of compliant employer-provided housing and
            safe working conditions in Denmark.
          </li>
          <li>
            <strong>Compliance &amp; Repatriation Assurance:</strong> Full adherence to Danish immigration laws and
            scheduled return compliance upon completion of the seasonal contract.
          </li>
        </ul>

        <div class="sp-sec-heading">
          <span class="sp-sec-square"></span>
          <span>Declaration &amp; Official Attestation</span>
        </div>

        <p class="sp-declaration-body">
          We respectfully request the Visa &amp; Immigration Department to accord favorable consideration to the visa
          application of <strong>${escapeHtml(data.fullName)}</strong> (Passport No. <strong>${escapeHtml(data.passportNumber)}</strong>).
          Should any further verification or supporting documentation be required, please contact our compliance office directly.
        </p>

        <p class="sp-yours">Yours faithfully,</p>

        <div class="sp-sig-grid">
          <div class="sp-sig-col">
            <div class="sp-sig-box">
              <span class="sp-sig-pending">Authorized Agency<br />Signatory</span>
            </div>
            <div class="sp-sig-heading">Barclays Recruitment</div>
            <div class="sp-sig-meta">
              Authorized Signatory<br />
              Date: ${escapeHtml(data.issueDate)}
            </div>
          </div>

          <div class="sp-sig-col">
            <div class="sp-sig-box">
              <span class="sp-sig-pending">Embassy / Consular<br />Verification</span>
            </div>
            <div class="sp-sig-heading">Danish Embassy</div>
            <div class="sp-sig-meta">
              Consular / Visa Officer<br />
              Verification Signatory
            </div>
          </div>

          <div class="sp-sig-col">
            <div class="sp-sig-box">${signatureSlotHtml}</div>
            <div class="sp-sig-heading">Client / Candidate</div>
            <div class="sp-sig-meta">
              ${escapeHtml(data.fullName)}<br />
              Passport: ${escapeHtml(data.passportNumber)}<br />
              Date: ${signedDateLabel}
            </div>
          </div>

          <div class="sp-sig-col">
            <div class="sp-stamp-box">
              <div class="sp-stamp-seal">
                <span>Barclays</span>
                <span>Approved</span>
                <span>2027</span>
              </div>
            </div>
            <div class="sp-sig-heading">Official Stamp</div>
            <div class="sp-sig-meta">
              Barclays Recruitment<br />
              Seal &amp; Endorsement
            </div>
          </div>
        </div>
      </div>
    </div>
    <footer class="sp-footer">
      <span>Official Sponsorship Letter &bull; Barclays Recruitment &bull; Ref: ${escapeHtml(data.refCode)}</span>
      <span>Page 2 of 2</span>
    </footer>
  </section>
</body>
</html>`;
};

const extractRenderableDom = (fullHtml: string): HTMLDivElement => {
  const host = document.createElement('div');
  host.id = `dmrec-pdf-render-host-${Date.now()}`;
  host.style.cssText =
    'position: fixed; top: 0; left: 0; width: 794px; background: #ffffff; opacity: 1; z-index: 99999; pointer-events: none;';

  const parser = new DOMParser();
  const parsed = parser.parseFromString(fullHtml, 'text/html');

  const combinedStyles = Array.from(parsed.querySelectorAll('style'))
    .map((styleEl) => styleEl.textContent || '')
    .join('\n')
    .replace(/\bhtml\s*,\s*body\b/gi, `#${host.id}`)
    .replace(/\bbody\b/gi, `#${host.id}`);

  if (combinedStyles.trim()) {
    const styleEl = document.createElement('style');
    styleEl.textContent = combinedStyles;
    host.appendChild(styleEl);
  }

  const contentWrapper = document.createElement('div');
  contentWrapper.innerHTML = parsed.body.innerHTML;
  host.appendChild(contentWrapper);

  return host;
};

const waitForImages = async (root: HTMLElement): Promise<void> => {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          if (img.complete && img.src.startsWith('data:')) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 5000);
        })
    )
  );
};

const waitForAnimationFrames = async (): Promise<void> => {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
};

export const renderHtmlToPdfFile = async (html: string, filename: string): Promise<File> => {
  if (typeof window === 'undefined') {
    throw new Error('PDF rendering requires a browser environment.');
  }

  const html2pdfModule = await import('html2pdf.js');
  const html2pdf = html2pdfModule.default;
  const host = extractRenderableDom(html);
  document.body.appendChild(host);

  try {
    await waitForImages(host);
    if ('fonts' in document && document.fonts?.ready) {
      await document.fonts.ready;
    }
    await waitForAnimationFrames();

    const targetEl = (host.querySelector('div') as HTMLElement | null) || host;

    const pdfBlob: Blob = await html2pdf()
      .set({
        margin: [0, 0, 0, 0],
        filename,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          scrollX: 0,
          scrollY: 0,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] },
      })
      .from(targetEl)
      .outputPdf('blob');

    return new File([pdfBlob], filename, { type: 'application/pdf' });
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
};

export const generateOnboardingDocumentPack = async (
  candidate: CandidateRecord,
  signatureOpts?: { signatureDataUrl?: string; signedDate?: string }
): Promise<{
  cvFile: File;
  sponsorshipFile: File;
  cvHtml: string;
  sponsorshipHtml: string;
}> => {
  const data = extractTemplateCandidateData(candidate);
  const [photoDataUrl, europassLogoDataUrl] = await Promise.all([
    urlToDataUrl(data.photoUrl),
    urlToDataUrl('/template/europass-logo.png'),
  ]);

  const templateOpts: TemplateSignatureOptions = {
    photoDataUrl,
    europassLogoDataUrl,
    signatureDataUrl: signatureOpts?.signatureDataUrl,
    signedDate: signatureOpts?.signedDate,
  };

  const cvHtml = buildEuropassCvCoverLetterHtml(data, templateOpts);
  const sponsorshipHtml = buildSponsorshipLetterHtml(data, templateOpts);

  const safeSlug = (data.passportNumber && data.passportNumber !== 'NOT PROVIDED'
    ? data.passportNumber
    : data.fullName
  )
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const suffix = signatureOpts?.signatureDataUrl ? '_SIGNED' : '';

  const cvFile = await renderHtmlToPdfFile(cvHtml, `Europass_CV_Cover_Letter_${safeSlug}${suffix}.pdf`);
  const sponsorshipFile = await renderHtmlToPdfFile(
    sponsorshipHtml,
    `Official_Sponsorship_Letter_${safeSlug}${suffix}.pdf`
  );

  return {
    cvFile,
    sponsorshipFile,
    cvHtml,
    sponsorshipHtml,
  };
};

export const generateSeparateOnboardingPdfPack = async (
  candidate: CandidateRecord,
  signatureOpts?: { signatureDataUrl?: string; signedDate?: string }
): Promise<{
  cvFile: File;
  coverLetterFile: File;
  sponsorshipFile: File;
  cvHtml: string;
  coverLetterHtml: string;
  sponsorshipHtml: string;
}> => {
  const data = extractTemplateCandidateData(candidate);
  const [photoDataUrl, europassLogoDataUrl] = await Promise.all([
    urlToDataUrl(data.photoUrl),
    urlToDataUrl('/template/europass-logo.png'),
  ]);

  const templateOpts: TemplateSignatureOptions = {
    photoDataUrl,
    europassLogoDataUrl,
    signatureDataUrl: signatureOpts?.signatureDataUrl,
    signedDate: signatureOpts?.signedDate,
  };

  const cvHtml = buildEuropassCvHtml(data, templateOpts);
  const coverLetterHtml = buildCoverLetterHtml(data, templateOpts);
  const sponsorshipHtml = buildSponsorshipLetterHtml(data, templateOpts);

  const safeSlug = (data.passportNumber && data.passportNumber !== 'NOT PROVIDED'
    ? data.passportNumber
    : data.fullName
  )
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const suffix = signatureOpts?.signatureDataUrl ? '_SIGNED' : '';

  const cvFile = await renderHtmlToPdfFile(cvHtml, `Europass_CV_${safeSlug}${suffix}.pdf`);
  const coverLetterFile = await renderHtmlToPdfFile(coverLetterHtml, `Cover_Letter_${safeSlug}${suffix}.pdf`);
  const sponsorshipFile = await renderHtmlToPdfFile(
    sponsorshipHtml,
    `Official_Sponsorship_Letter_${safeSlug}${suffix}.pdf`
  );

  return {
    cvFile,
    coverLetterFile,
    sponsorshipFile,
    cvHtml,
    coverLetterHtml,
    sponsorshipHtml,
  };
};

export const generateCvAndCoverLetterPack = async (
  candidate: CandidateRecord,
  signatureOpts?: { signatureDataUrl?: string; signedDate?: string }
): Promise<{
  cvFile: File;
  coverLetterFile: File;
  cvHtml: string;
  coverLetterHtml: string;
}> => {
  const data = extractTemplateCandidateData(candidate);
  const [photoDataUrl, europassLogoDataUrl] = await Promise.all([
    urlToDataUrl(data.photoUrl),
    urlToDataUrl('/template/europass-logo.png'),
  ]);

  const templateOpts: TemplateSignatureOptions = {
    photoDataUrl,
    europassLogoDataUrl,
    signatureDataUrl: signatureOpts?.signatureDataUrl,
    signedDate: signatureOpts?.signedDate,
  };

  const cvHtml = buildEuropassCvHtml(data, templateOpts);
  const coverLetterHtml = buildCoverLetterHtml(data, templateOpts);

  const safeSlug = (data.passportNumber && data.passportNumber !== 'NOT PROVIDED'
    ? data.passportNumber
    : data.fullName
  )
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const suffix = signatureOpts?.signatureDataUrl ? '_SIGNED' : '';

  const cvFile = await renderHtmlToPdfFile(cvHtml, `Europass_CV_${safeSlug}${suffix}.pdf`);
  const coverLetterFile = await renderHtmlToPdfFile(coverLetterHtml, `Cover_Letter_${safeSlug}${suffix}.pdf`);

  return {
    cvFile,
    coverLetterFile,
    cvHtml,
    coverLetterHtml,
  };
};
