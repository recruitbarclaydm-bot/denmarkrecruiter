-- ============================================================================
-- DMREC Candidate Portal: End-to-End KYC, Profile Upsert & Storage RLS Fix
-- Safe / idempotent to run in Supabase SQL Editor.
-- ============================================================================

-- 1. Ensure expected columns exist on public.candidates
ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS kyc_note text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS passport_number text,
  ADD COLUMN IF NOT EXISTS passport_expiry text,
  ADD COLUMN IF NOT EXISTS dob text,
  ADD COLUMN IF NOT EXISTS nationality text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS phone text;

-- 2. Non-recursive admin helper function (prevents 42P17 RLS infinite recursion)
CREATE OR REPLACE FUNCTION public.is_dmrec_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.candidates
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_dmrec_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_dmrec_admin() TO authenticated;

-- 3. RLS Policies on public.candidates
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "candidates_select_own" ON public.candidates;
DROP POLICY IF EXISTS "candidates_insert_own" ON public.candidates;
DROP POLICY IF EXISTS "candidates_update_own_unverified" ON public.candidates;
DROP POLICY IF EXISTS "candidates_admin_all" ON public.candidates;
DROP POLICY IF EXISTS "Candidates can view own profile" ON public.candidates;
DROP POLICY IF EXISTS "Candidates can insert own profile" ON public.candidates;
DROP POLICY IF EXISTS "Candidates can update own profile" ON public.candidates;
DROP POLICY IF EXISTS "Admins can manage all candidates" ON public.candidates;

-- Candidates can read their own row
CREATE POLICY "candidates_select_own"
  ON public.candidates
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Candidates can insert/upsert their own row when not verified/approved
CREATE POLICY "candidates_insert_own"
  ON public.candidates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(role, 'candidate') = 'candidate'
    AND COALESCE(LOWER(kyc_status), 'pending') NOT IN ('verified', 'approved')
  );

-- Candidates can update their own profile & KYC data whenever kyc_status is NOT verified/approved
CREATE POLICY "candidates_update_own_unverified"
  ON public.candidates
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = id
    AND COALESCE(LOWER(kyc_status), 'pending') NOT IN ('verified', 'approved')
  )
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(role, 'candidate') = 'candidate'
    AND COALESCE(LOWER(kyc_status), 'pending') NOT IN ('verified', 'approved')
  );

-- Admins have full read/write access across all candidates
CREATE POLICY "candidates_admin_all"
  ON public.candidates
  FOR ALL
  TO authenticated
  USING (public.is_dmrec_admin())
  WITH CHECK (public.is_dmrec_admin());

-- 4. RLS Policies on public.dossier_documents
ALTER TABLE public.dossier_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dossier_docs_select_own" ON public.dossier_documents;
DROP POLICY IF EXISTS "dossier_docs_insert_own" ON public.dossier_documents;
DROP POLICY IF EXISTS "dossier_docs_update_own" ON public.dossier_documents;
DROP POLICY IF EXISTS "dossier_docs_admin_all" ON public.dossier_documents;

CREATE POLICY "dossier_docs_select_own"
  ON public.dossier_documents
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

CREATE POLICY "dossier_docs_insert_own"
  ON public.dossier_documents
  FOR INSERT
  TO authenticated
  WITH CHECK (candidate_id = auth.uid());

CREATE POLICY "dossier_docs_update_own"
  ON public.dossier_documents
  FOR UPDATE
  TO authenticated
  USING (candidate_id = auth.uid())
  WITH CHECK (candidate_id = auth.uid());

CREATE POLICY "dossier_docs_admin_all"
  ON public.dossier_documents
  FOR ALL
  TO authenticated
  USING (public.is_dmrec_admin())
  WITH CHECK (public.is_dmrec_admin());

-- 5. RLS Policies on public.notifications & public.audit_logs
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_insert_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
DROP POLICY IF EXISTS "notifications_admin_all" ON public.notifications;

CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

CREATE POLICY "notifications_insert_own"
  ON public.notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (candidate_id = auth.uid());

CREATE POLICY "notifications_update_own"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (candidate_id = auth.uid())
  WITH CHECK (candidate_id = auth.uid());

CREATE POLICY "notifications_admin_all"
  ON public.notifications
  FOR ALL
  TO authenticated
  USING (public.is_dmrec_admin())
  WITH CHECK (public.is_dmrec_admin());

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_select_own" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert_own" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_admin_all" ON public.audit_logs;

CREATE POLICY "audit_logs_select_own"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (candidate_id = auth.uid());

CREATE POLICY "audit_logs_insert_own"
  ON public.audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (candidate_id = auth.uid());

CREATE POLICY "audit_logs_admin_all"
  ON public.audit_logs
  FOR ALL
  TO authenticated
  USING (public.is_dmrec_admin())
  WITH CHECK (public.is_dmrec_admin());

-- 6. Storage Bucket ('dossier-documents') & storage.objects RLS Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dossier-documents',
  'dossier-documents',
  false,
  15728640,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/html']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = GREATEST(COALESCE(storage.buckets.file_size_limit, 0), 15728640),
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/html'];

DROP POLICY IF EXISTS "dossier_storage_select_own" ON storage.objects;
DROP POLICY IF EXISTS "dossier_storage_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "dossier_storage_update_own" ON storage.objects;
DROP POLICY IF EXISTS "dossier_storage_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "dossier_storage_admin_all" ON storage.objects;

CREATE POLICY "dossier_storage_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'dossier-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "dossier_storage_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'dossier-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "dossier_storage_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'dossier-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'dossier-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "dossier_storage_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'dossier-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "dossier_storage_admin_all"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'dossier-documents'
    AND public.is_dmrec_admin()
  )
  WITH CHECK (
    bucket_id = 'dossier-documents'
    AND public.is_dmrec_admin()
  );
