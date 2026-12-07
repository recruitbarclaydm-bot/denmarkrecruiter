import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const createEphemeralSupabaseClient = () =>
  createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export const DOSSIER_BUCKET = 'dossier-documents';

export const buildCandidateStoragePath = (
  candidateId: string,
  fileName: string,
  prefix = ''
): string => {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  return `${candidateId}/${prefix}${uniqueSuffix}_${safeName}`;
};

export const getSignedDocumentUrl = async (storagePath: string): Promise<string> => {
  if (!storagePath) return '';
  if (/^(data:|https?:\/\/|blob:)/i.test(storagePath)) {
    return storagePath;
  }
  if (/^(mock:|fallback\/)/i.test(storagePath)) {
    return '';
  }

  const { data, error } = await supabase.storage
    .from(DOSSIER_BUCKET)
    .createSignedUrl(storagePath, 3600);

  if (error || !data?.signedUrl) {
    console.warn('[Storage] Failed to create signed URL for', storagePath, error?.message);
    return '';
  }

  return data.signedUrl;
};

export const resolveStorageUrlOrThrow = async (storagePath: string): Promise<string> => {
  if (!storagePath) {
    throw new Error('No storage file path is linked to this document.');
  }
  if (/^(data:|https?:\/\/|blob:)/i.test(storagePath)) {
    return storagePath;
  }
  if (/^(mock:|fallback\/)/i.test(storagePath)) {
    throw new Error('This file is a placeholder record and has not been uploaded to storage yet.');
  }

  const { data, error } = await supabase.storage
    .from(DOSSIER_BUCKET)
    .createSignedUrl(storagePath, 3600);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Unable to generate secure download link from Supabase Storage.');
  }

  return data.signedUrl;
};
