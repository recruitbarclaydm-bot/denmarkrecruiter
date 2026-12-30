'use client';

import React, { useEffect, useState } from 'react';
import { CandidateRecord, CvWorkExperienceEntry } from '@/types';
import { usePortalStore } from '@/context/PortalStoreContext';
import { useToast } from '@/context/ToastContext';
import { CountrySearchSelect } from '@/components/shared/CountrySearchSelect';
import {
  FileText,
  X,
  Upload,
  CheckCircle2,
  Plus,
  Trash2,
  RefreshCw,
  Info,
  AlertCircle,
  User,
} from 'lucide-react';

interface CvApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: CandidateRecord;
}

const toDateInputFormat = (raw?: string): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
};

export const CvApplicationModal: React.FC<CvApplicationModalProps> = ({
  isOpen,
  onClose,
  candidate,
}) => {
  const { submitCvApplication } = usePortalStore();
  const { showToast } = useToast();

  const existing = candidate.processMeta?.cvApplicationData;

  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [nationality, setNationality] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [passportExpiry, setPassportExpiry] = useState('');

  const [targetJobRole, setTargetJobRole] = useState('');
  const [summary, setSummary] = useState('');
  const [workExperience, setWorkExperience] = useState<CvWorkExperienceEntry[]>([]);
  const [education, setEducation] = useState('');
  const [languages, setLanguages] = useState('');
  const [skills, setSkills] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [inlineError, setInlineError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setInlineError('');
    setPhotoFile(null);

    setFullName(existing?.fullName || candidate.name || '');
    setDob(toDateInputFormat(existing?.dob || candidate.dob));
    setGender(existing?.gender || candidate.extendedKyc?.gender || 'Male');
    setNationality(existing?.nationality || candidate.nationality || '');
    setEmail(existing?.email || candidate.email || '');
    setPhone(existing?.phone || candidate.phone || '');
    setAddress(existing?.address || candidate.permanentAddress || '');
    setPassportNumber(existing?.passportNumber || candidate.passportNumber || '');
    setPassportExpiry(toDateInputFormat(existing?.passportExpiry || candidate.passportExpiry));

    setTargetJobRole(existing?.targetJobRole || candidate.jobTitle || 'Seasonal Agriculture Worker');
    setSummary(existing?.summary || candidate.workExperienceSummary || '');
    setWorkExperience(
      existing?.workExperience && existing.workExperience.length > 0
        ? existing.workExperience
        : [
            {
              id: `exp-${Date.now()}`,
              role: candidate.jobTitle || 'Agricultural Worker',
              employer: '',
              dates: '',
              duties: '',
            },
          ]
    );
    setEducation(existing?.education || candidate.extendedKyc?.education_level || '');
    setLanguages(existing?.languages || 'English');
    setSkills(existing?.skills || candidate.extendedKyc?.work_skills_summary || '');
    setPhotoPreviewUrl(candidate.cvPhotoUrl || candidate.avatarUrl);
  }, [isOpen, candidate, existing]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  if (!isOpen) return null;

  const handlePhotoPick = (file: File | null) => {
    if (!file) return;
    const validMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
      file.type.toLowerCase()
    );
    const validExt = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!validMime && !validExt) {
      setInlineError('Please select a JPG or PNG image for your passport-size CV photo.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setInlineError('Passport photo must be smaller than 10 MB.');
      return;
    }
    setInlineError('');
    setPhotoFile(file);
    const blobUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl(blobUrl);
  };

  const handleAddExperience = () => {
    setWorkExperience((prev) => [
      ...prev,
      {
        id: `exp-${Date.now()}-${prev.length}`,
        role: '',
        employer: '',
        dates: '',
        duties: '',
      },
    ]);
  };

  const handleUpdateExperience = (
    id: string,
    field: keyof Omit<CvWorkExperienceEntry, 'id'>,
    value: string
  ) => {
    setWorkExperience((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveExperience = (id: string) => {
    setWorkExperience((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!fullName.trim() || !email.trim() || !phone.trim() || !address.trim() || !passportNumber.trim()) {
      setInlineError(
        'Please complete all required Personal, Contact, Residential Address, and Passport Number fields.'
      );
      return;
    }

    if (!photoFile && !candidate.processMeta?.cvPhotoStoragePath && !candidate.cvPhotoUrl && !candidate.avatarUrl) {
      setInlineError('Please upload a passport-size photo (JPG or PNG) for your Europass CV.');
      return;
    }

    const cleanedExperience = workExperience
      .map((item) => ({
        ...item,
        role: item.role.trim(),
        employer: item.employer.trim(),
        dates: item.dates.trim(),
        duties: item.duties.trim(),
      }))
      .filter((item) => item.role || item.employer || item.duties);

    setInlineError('');
    setIsSaving(true);
    try {
      const result = await submitCvApplication(
        candidate.id,
        {
          fullName: fullName.trim(),
          dob: dob.trim(),
          gender: gender.trim() || 'Male',
          nationality: nationality.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          address: address.trim(),
          passportNumber: passportNumber.trim().toUpperCase(),
          passportExpiry: passportExpiry.trim() || undefined,
          targetJobRole: targetJobRole.trim() || 'Seasonal Agriculture Worker',
          summary: summary.trim(),
          workExperience: cleanedExperience,
          education: education.trim(),
          languages: languages.trim(),
          skills: skills.trim(),
        },
        photoFile
      );

      if (!result.submitted) {
        setInlineError(result.error || 'Failed to save your CV application details.');
        showToast(result.error || 'Failed to save your CV details.', 'error');
        return;
      }

      showToast(
        'CV & Cover Letter Details Submitted — Ready for Admin Dispatch.',
        'success'
      );
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-application-modal-title"
    >
      <div className="relative w-full max-w-3xl my-6 rounded-2xl border border-white/10 bg-slate-900/95 backdrop-blur-xl text-slate-100 shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10 bg-slate-950/60">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 id="cv-application-modal-title" className="text-base sm:text-lg font-bold text-white">
                Apply for Europass CV &amp; Cover Letter
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Provide your structured career and contact profile so your coordinator can generate and dispatch your Europass CV &amp; Cover Letter.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close CV application modal"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Purpose Disclaimer */}
        <div className="mx-5 mt-4 p-3 rounded-xl bg-indigo-500/10 border border-indigo-400/30 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
          <p className="text-xs text-indigo-100 leading-relaxed">
            <strong>Europass CV &amp; Cover Letter Preparation Only:</strong> Information entered here is used strictly for preparing your official Europass CV &amp; Cover Letter package. Your statutory KYC documents remain separate in your Documents Vault.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* 1. Personal & Contact Details */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              1. Personal &amp; Contact Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="As shown on your Passport"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Date of Birth *</label>
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Gender *</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Nationality *</label>
                <CountrySearchSelect
                  value={nationality}
                  onChange={setNationality}
                  placeholder="Select nationality..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Phone / WhatsApp Number *</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+977 98XXXXXXXX"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Full Residential Address (City, Country) *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street / Municipality, City, Country"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </section>

          {/* 2. Passport & Photo */}
          <section className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              2. Passport &amp; CV Photo Upload
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Passport Number *</label>
                <input
                  type="text"
                  required
                  value={passportNumber}
                  onChange={(e) => setPassportNumber(e.target.value.toUpperCase())}
                  placeholder="PA1234567"
                  className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Passport Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={passportExpiry}
                  onChange={(e) => setPassportExpiry(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Passport-Size Photo (JPG/PNG) *
                </label>
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl overflow-hidden border border-white/15 bg-slate-950 flex items-center justify-center shrink-0">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="CV Photo Preview" className="h-full w-full object-cover" />
                    ) : (
                      <User className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <label className="flex-1 cursor-pointer px-3 py-2 rounded-xl border border-dashed border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5 transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{photoFile ? 'Change Photo' : photoPreviewUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        handlePhotoPick(f);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Profile, Experience, Education, Skills & Languages */}
          <section className="space-y-4 pt-2 border-t border-white/10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              3. Profile, Experience &amp; Qualifications
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">Target Job Role *</label>
                <input
                  type="text"
                  required
                  value={targetJobRole}
                  onChange={(e) => setTargetJobRole(e.target.value)}
                  placeholder="e.g. Seasonal Agriculture Worker / Nursery Worker"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Short Summary / About Me *
                </label>
                <textarea
                  rows={3}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Briefly summarize your work background, strengths, physical readiness, and key skills..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Dynamic Work Experience Entries */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-300">Work Experience Entries</label>
                <button
                  type="button"
                  onClick={handleAddExperience}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-emerald-300 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Experience</span>
                </button>
              </div>

              <div className="space-y-3">
                {workExperience.map((exp, idx) => (
                  <div
                    key={exp.id}
                    className="p-3.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Experience #{idx + 1}
                      </span>
                      {workExperience.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveExperience(exp.id)}
                          className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={exp.role}
                        onChange={(e) => handleUpdateExperience(exp.id, 'role', e.target.value)}
                        placeholder="Role (e.g. Nursery Worker)"
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={exp.employer}
                        onChange={(e) => handleUpdateExperience(exp.id, 'employer', e.target.value)}
                        placeholder="Employer / Farm Name"
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={exp.dates}
                        onChange={(e) => handleUpdateExperience(exp.id, 'dates', e.target.value)}
                        placeholder="Dates (e.g. 2022 - 2025)"
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={exp.duties}
                      onChange={(e) => handleUpdateExperience(exp.id, 'duties', e.target.value)}
                      placeholder="Key duties (one per line, e.g. Crop cultivation, irrigation, greenhouse maintenance)"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-900 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Education / Qualification *
                </label>
                <textarea
                  rows={2}
                  required
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="e.g. Higher Secondary Passed, Diploma in Agriculture"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Languages *</label>
                <textarea
                  rows={2}
                  required
                  value={languages}
                  onChange={(e) => setLanguages(e.target.value)}
                  placeholder="e.g. English, Nepali, Hindi"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">Key Skills *</label>
                <textarea
                  rows={2}
                  required
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="e.g. Greenhouse crop management, equipment maintenance, teamwork, physical stamina"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-950/80 border border-white/10 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </section>

          {inlineError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{inlineError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-xs font-semibold text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isSaving
                  ? 'Saving CV Application...'
                  : existing
                  ? 'Update & Resubmit CV Details'
                  : 'Submit for Europass CV & Cover Letter'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
