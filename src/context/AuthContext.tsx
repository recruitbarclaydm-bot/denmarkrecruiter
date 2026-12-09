'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { User, CandidateRecord, StageNumber, DocumentStatus, DocumentRecord, Role, AccountStatus } from '@/types';
import { usePortalStore } from './PortalStoreContext';
import { supabase } from '@/lib/supabase';

interface AuthContextType {
  user: User | null;
  isAuthInitialized: boolean;
  candidate: CandidateRecord | null;
  allCandidates: CandidateRecord[];
  login: (
    email: string,
    pass: string,
    roleRestriction?: Role
  ) => Promise<{ success: boolean; role?: Role; accountStatus?: AccountStatus; errorReason?: string }>;
  refreshAuthUser: () => Promise<User | null>;
  logout: () => void;
  selectCandidate: (id: string) => void;
  advanceCandidateStage: (candidateId: string) => void;
  rollbackCandidateStage: (candidateId: string) => void;
  setCandidateStage: (candidateId: string, stage: StageNumber) => void;
  updateDocumentStatus: (candidateId: string, docId: string, status: DocumentStatus, notes?: string) => void;
  addCandidateDocument: (candidateId: string, doc: DocumentRecord) => void;
  saveCandidateSignature: (candidateId: string, signatureDataUrl: string) => void;
  toggleChecklistItem: (candidateId: string, checkId: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const portalStore = usePortalStore();

  const [user, setUser] = useState<User | null>(null);
  const [isAuthInitialized, setIsAuthInitialized] = useState(false);
  const currentUserIdRef = useRef<string | null>(null);

  const ensureCandidateProfileRow = async (authUserId: string) => {
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser || authUser.id !== authUserId) return null;

    const meta = authUser.user_metadata || {};
    const derivedName = [meta.first_name, meta.last_name].filter(Boolean).join(' ').trim()
      || meta.full_name
      || authUser.email?.split('@')[0]
      || 'Candidate';

    const { data: created, error: upsertError } = await supabase
      .from('candidates')
      .upsert(
        {
          id: authUser.id,
          email: (authUser.email || '').trim().toLowerCase(),
          full_name: derivedName,
          role: 'candidate',
          account_status: 'approved',
          kyc_status: 'pending',
          kyc_note: JSON.stringify({ schema: 'siri_kyc_v1', rejectionNote: '', extended: {}, process: {} }),
          current_stage: 1,
          phone: typeof meta.phone === 'string' ? meta.phone : '',
          nationality: typeof meta.nationality === 'string' ? meta.nationality : '',
          scheme: 'seasonal_agriculture',
          case_order_id: `SB6-${Math.floor(100000 + Math.random() * 900000)}-2026`,
          sponsor_code: '#944135',
          employer_name: 'Denmark Seasonal Agricultural Scheme',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .maybeSingle();

    if (upsertError || !created) return null;
    return created;
  };

  const loadProfile = async (authUserId: string, preserveOnTransientError = false): Promise<User | null> => {
    const { data, error } = await supabase.from('candidates').select('*').eq('id', authUserId).maybeSingle();
    let profileRow = data;
    if (!error && !profileRow) {
      const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
      if (!isAdminPath) {
        profileRow = await ensureCandidateProfileRow(authUserId);
      }
    }
    if (error || !profileRow) {
      if (preserveOnTransientError && error && currentUserIdRef.current === authUserId) {
        setIsAuthInitialized(true);
        return null;
      }
      currentUserIdRef.current = null;
      setUser(null);
      setIsAuthInitialized(true);
      return null;
    }
    const nextUser: User = {
      id: profileRow.id,
      email: profileRow.email,
      name: profileRow.full_name,
      role: profileRow.role,
      candidateId: profileRow.role === 'candidate' ? profileRow.id : undefined,
      department: profileRow.role === 'admin' ? 'SIRI Caseworker Division' : undefined,
    };
    currentUserIdRef.current = nextUser.id;
    setUser((prev) => {
      if (
        prev &&
        prev.id === nextUser.id &&
        prev.email === nextUser.email &&
        prev.name === nextUser.name &&
        prev.role === nextUser.role
      ) {
        return prev;
      }
      return nextUser;
    });
    setIsAuthInitialized(true);
    if (nextUser.candidateId) portalStore.selectCandidate(nextUser.candidateId);
    return nextUser;
  };

  const refreshAuthUser = async (): Promise<User | null> => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user?.id) {
      return await loadProfile(data.session.user.id, true);
    }
    currentUserIdRef.current = null;
    setUser(null);
    setIsAuthInitialized(true);
    return null;
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.id) {
        void loadProfile(data.session.user.id);
      } else {
        currentUserIdRef.current = null;
        setUser(null);
        setIsAuthInitialized(true);
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      queueMicrotask(() => {
        if (event === 'SIGNED_OUT' || !session?.user?.id) {
          currentUserIdRef.current = null;
          setUser(null);
          setIsAuthInitialized(true);
          return;
        }
        // Ignore background token refreshes or duplicate SIGNED_IN focus events for the same user
        if (
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED' ||
          session.user.id === currentUserIdRef.current
        ) {
          setIsAuthInitialized(true);
          return;
        }
        void loadProfile(session.user.id, true);
      });
    });
    return () => subscription.unsubscribe();
  }, [portalStore.selectCandidate]);

  const login = async (
    email: string,
    pass: string,
    roleRestriction?: Role
  ): Promise<{ success: boolean; role?: Role; accountStatus?: AccountStatus; errorReason?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: pass });
    if (authError || !authData.user) {
      return { success: false, errorReason: 'Invalid credentials. Please verify your email and password.' };
    }

    const { data: initialProfile, error: profileError } = await supabase
      .from('candidates')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();
    const profile = !profileError && !initialProfile && roleRestriction !== 'admin'
      ? await ensureCandidateProfileRow(authData.user.id)
      : initialProfile;
    if (profileError || !profile || (profile.role !== 'candidate' && profile.role !== 'admin')) {
      await supabase.auth.signOut();
      return { success: false, errorReason: 'Unable to verify this account profile.' };
    }

    if (roleRestriction && profile.role !== roleRestriction) {
      await supabase.auth.signOut();
      const errorReason = profile.role === 'admin'
        ? 'Administrative staff must sign in via the authorized Caseworker gateway.'
        : 'Candidate accounts cannot access the administrative console. Please use the candidate portal.';
      return { success: false, errorReason };
    }

    const signedInUser: User = {
      id: profile.id,
      email: profile.email,
      name: profile.full_name,
      role: profile.role,
      candidateId: profile.role === 'candidate' ? profile.id : undefined,
      department: profile.role === 'admin' ? 'SIRI Caseworker Division' : undefined,
    };
    currentUserIdRef.current = signedInUser.id;
    setUser(signedInUser);
    setIsAuthInitialized(true);
    if (signedInUser.candidateId) portalStore.selectCandidate(signedInUser.candidateId);
    await portalStore.refreshStore();
    return { success: true, role: profile.role, accountStatus: profile.account_status };
  };

  const logout = () => {
    if (typeof window !== 'undefined') {
      if (user?.id) {
        sessionStorage.removeItem(`dmrec_kyc_popup_seen_${user.id}`);
        sessionStorage.removeItem(`dmrec_portal_kyc_draft_${user.id}`);
        sessionStorage.removeItem(`dmrec_portal_active_tab_${user.id}`);
      }
      sessionStorage.removeItem('dmrec_welcome_mode');
      sessionStorage.removeItem('dmrec_admin_dispatch_open_candidate');
    }
    currentUserIdRef.current = null;
    setUser(null);
    void supabase.auth.signOut();
    router.push('/');
  };

  const selectCandidate = (id: string) => {
    portalStore.selectCandidate(id);
  };

  const advanceCandidateStage = (candidateId: string) => {
    const c = portalStore.candidates.find((cand) => cand.id === candidateId);
    if (c && c.currentStage < 6) {
      portalStore.setCandidateStage(candidateId, (c.currentStage + 1) as StageNumber);
    }
  };

  const rollbackCandidateStage = (candidateId: string) => {
    const c = portalStore.candidates.find((cand) => cand.id === candidateId);
    if (c && c.currentStage > 1) {
      portalStore.setCandidateStage(candidateId, (c.currentStage - 1) as StageNumber);
    }
  };

  const setCandidateStage = (candidateId: string, stage: StageNumber) => {
    portalStore.setCandidateStage(candidateId, stage);
  };

  const updateDocumentStatus = (
    candidateId: string,
    docId: string,
    status: DocumentStatus,
    notes?: string
  ) => {
    if (status === 'verified') {
      portalStore.verifyDocument(candidateId, docId);
    } else if (status === 'rejected') {
      portalStore.rejectDocument(candidateId, docId, notes || 'Rejected by caseworker review');
    }
  };

  const addCandidateDocument = (candidateId: string, doc: DocumentRecord) => {
    portalStore.dispatchAdminDocument(candidateId, doc.title, doc.category || 'General', doc.body, false);
  };

  const saveCandidateSignature = (candidateId: string, signatureDataUrl: string) => {
    portalStore.saveCandidateSignature(candidateId, signatureDataUrl);
  };

  const toggleChecklistItem = (candidateId: string, checkId: string) => {
    portalStore.toggleChecklistItem(candidateId, checkId);
  };

  const activeCandidate =
    user?.role === 'candidate'
      ? portalStore.candidates.find((c) => c.id === user.candidateId || c.email.toLowerCase() === user.email.toLowerCase()) ||
        portalStore.candidates[0] ||
        null
      : portalStore.selectedCandidate;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthInitialized,
        candidate: activeCandidate,
        allCandidates: portalStore.candidates,
        login,
        refreshAuthUser,
        logout,
        selectCandidate,
        advanceCandidateStage,
        rollbackCandidateStage,
        setCandidateStage,
        updateDocumentStatus,
        addCandidateDocument,
        saveCandidateSignature,
        toggleChecklistItem,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
