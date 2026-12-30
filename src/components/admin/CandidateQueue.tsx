'use client';

import React from 'react';
import { CandidateRecord } from '@/types';
import { findCountryByNameOrNationality } from '@/data/countryDialCodes';
import { getKycBadge, getDocBadge } from '@/lib/statusBadges';
import { Search, Globe, Send, RefreshCw, CheckCircle2, FileText, Receipt, ExternalLink } from 'lucide-react';

export type QueueFunnelKey = 'all' | 'needs_kyc' | 'doc_issues' | 'docs_pending' | 'stage4' | 'ready';

export interface CandidateQueueProps {
  candidates: CandidateRecord[];
  filteredCandidates: CandidateRecord[];
  activeCandidateId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFunnel: QueueFunnelKey;
  onFunnelChange: (funnel: QueueFunnelKey) => void;
  funnelCounts: Record<QueueFunnelKey, number>;
  selectedCountryFilter: string;
  onCountryFilterChange: (country: string) => void;
  availableCountries: string[];
  selectedCandidateIds: Set<string>;
  onToggleSelectCandidate: (candidateId: string, e: React.MouseEvent) => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onSelectCandidate: (candidateId: string) => void;
  onNavigateQueue?: (direction: 'up' | 'down') => void;
  onPrepareAndDispatch?: (candidateId: string) => void;
  preparingCandidateId?: string | null;
  onApproveSignedPack?: (candidateId: string, docId: string) => void;
  onOpenStorageFile?: (storagePath: string) => void;
}

export const CandidateQueue: React.FC<CandidateQueueProps> = ({
  candidates,
  filteredCandidates,
  activeCandidateId,
  searchQuery,
  onSearchChange,
  activeFunnel,
  onFunnelChange,
  funnelCounts,
  selectedCountryFilter,
  onCountryFilterChange,
  availableCountries,
  selectedCandidateIds,
  onToggleSelectCandidate,
  onSelectAllFiltered,
  onClearSelection,
  onSelectCandidate,
  onNavigateQueue,
  onPrepareAndDispatch,
  preparingCandidateId,
  onApproveSignedPack,
  onOpenStorageFile,
}) => {
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  const handleCardKeyDown = (e: React.KeyboardEvent, candidateId: string) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onNavigateQueue?.('down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onNavigateQueue?.('up');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectCandidate(candidateId);
    }
  };

  return (
    <div className="flex flex-col space-y-3">
      {/* Sticky Filter Pills & Country Dropdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-sm space-y-3">
        {/* Mobile Quick Search */}
        <div className="relative sm:hidden">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Filter candidates"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, passport, phone, Case ID..."
            className={`w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 ${focusRing}`}
          />
        </div>

        {/* Strict Decoupled Pipeline Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Candidate queue filters">
          {([
            ['all', 'All', funnelCounts.all],
            ['needs_kyc', 'Needs KYC', funnelCounts.needs_kyc],
            ['doc_issues', 'Doc Issues', funnelCounts.doc_issues],
            ['docs_pending', 'Docs Pending', funnelCounts.docs_pending],
            ['stage4', 'Zoom / Stage 4', funnelCounts.stage4],
            ['ready', 'Ready', funnelCounts.ready],
          ] as [QueueFunnelKey, string, number][]).map(([key, label, count]) => {
            const isActive = activeFunnel === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onFunnelChange(key)}
                className={`px-2 py-1 text-[11px] font-semibold rounded-lg border transition-colors flex items-center gap-1.5 ${focusRing} ${
                  isActive
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : key === 'doc_issues' && count > 0
                    ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-950/50'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Country Dropdown */}
        <div className="relative flex items-center">
          <Globe className="w-3.5 h-3.5 text-indigo-500 absolute left-2.5 pointer-events-none" />
          <select
            aria-label="Filter candidates by country or nationality"
            value={selectedCountryFilter}
            onChange={(e) => onCountryFilterChange(e.target.value)}
            className={`w-full pl-8 pr-6 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 appearance-none cursor-pointer ${focusRing}`}
          >
            <option value="all">All Countries ({candidates.length})</option>
            {availableCountries.map((countryName) => {
              const matched = findCountryByNameOrNationality(countryName);
              const count = candidates.filter(
                (c) => (c.nationality || '').trim().toLowerCase() === countryName.toLowerCase()
              ).length;
              return (
                <option key={countryName} value={countryName}>
                  {matched ? `${matched.flag} ${countryName}` : countryName} ({count})
                </option>
              );
            })}
          </select>
        </div>

        {/* Multi-Select Queue Header Toggle */}
        <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className={`flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 font-semibold rounded px-1 py-0.5 ${focusRing}`}
          >
            <input
              type="checkbox"
              readOnly
              tabIndex={-1}
              checked={filteredCandidates.length > 0 && selectedCandidateIds.size === filteredCandidates.length}
              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 pointer-events-none"
            />
            <span>Select All ({filteredCandidates.length})</span>
          </button>
          <span className="text-[10px] text-slate-400 hidden lg:inline">Use ↑↓ keys</span>
          {selectedCandidateIds.size > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className={`text-xs text-rose-600 dark:text-rose-400 font-bold rounded px-1 ${focusRing}`}
            >
              Clear ({selectedCandidateIds.size})
            </button>
          )}
        </div>
      </div>

      {/* Scrollable 2-Line Candidate Cards */}
      <div className="space-y-1.5 max-h-[calc(100vh-290px)] overflow-y-auto pr-1 custom-scrollbar">
        {filteredCandidates.map((c) => {
          const isSelected = c.id === activeCandidateId;
          const isChecked = selectedCandidateIds.has(c.id);
          const kycBadge = getKycBadge(c);
          const docBadge = getDocBadge(c);
          const countryFlag =
            c.nationality && c.nationality.toLowerCase() !== 'pending'
              ? findCountryByNameOrNationality(c.nationality)?.flag
              : undefined;

          return (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelectCandidate(c.id)}
              onKeyDown={(e) => handleCardKeyDown(e, c.id)}
              className={`p-3 rounded-xl border transition-all cursor-pointer ${focusRing} ${
                isSelected
                  ? 'bg-indigo-50/70 dark:bg-slate-800/95 border-indigo-500 ring-1 ring-indigo-500/30 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Line 1: Checkbox + Avatar + Name + Stg X Pill */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    aria-label={`Select ${c.name}`}
                    onChange={() => {}}
                    onClick={(e) => onToggleSelectCandidate(c.id, e)}
                    className={`w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 cursor-pointer shrink-0 ${focusRing}`}
                  />
                  <div className="h-7 w-7 shrink-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                    {c.avatarUrl ? (
                      <img src={c.avatarUrl} alt={`${c.name} avatar`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {c.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex items-center gap-1.5">
                    {countryFlag && <span className="text-xs shrink-0" aria-hidden="true">{countryFlag}</span>}
                    <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                      {c.name}
                    </span>
                  </div>
                </div>

                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0">
                  Stg {c.currentStage}
                </span>
              </div>

              {/* Line 2: Two Separate Side-by-Side Badges (KYC | Doc) */}
              <div className="flex items-center gap-1.5 flex-wrap mt-2 pl-5">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${kycBadge.badgeClass}`}>
                  {kycBadge.label}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${docBadge.badgeClass}`}>
                  {docBadge.label}
                </span>
              </div>

              {/* Line 3: Review Signed Docs + €15 Receipt + Approve OR Prepare & Dispatch */}
              {(() => {
                const pendingReviewDoc = c.documents.find(
                  (d) =>
                    (d.category === 'admin_dispatched' || d.isDispatchedByAdmin) &&
                    (d.status === 'signed_pending_review' || d.workflowStatus === 'signed')
                );

                if (pendingReviewDoc && onApproveSignedPack) {
                  const signedList =
                    pendingReviewDoc.signedFiles && pendingReviewDoc.signedFiles.length > 0
                      ? pendingReviewDoc.signedFiles
                      : pendingReviewDoc.signedStoragePath
                      ? [{ name: 'Signed Doc', storagePath: pendingReviewDoc.signedStoragePath }]
                      : [];
                  const slotLabels = [
                    'Signed CV',
                    'Signed Cover Letter',
                    'Signed Sponsor Letter',
                  ];

                  return (
                    <div className="mt-2.5 pl-5 pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1 flex-wrap">
                          {onOpenStorageFile &&
                            signedList.map((sf, idx) => (
                              <button
                                key={`${sf.storagePath}-${idx}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenStorageFile(sf.storagePath);
                                }}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800 text-[10px] font-bold ${focusRing}`}
                              >
                                <FileText className="w-2.5 h-2.5" />
                                <span>{slotLabels[idx] || sf.name}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            ))}
                          {pendingReviewDoc.externalSignedStoragePath && onOpenStorageFile && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenStorageFile(pendingReviewDoc.externalSignedStoragePath || '');
                              }}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 text-[10px] font-bold ${focusRing}`}
                            >
                              <FileText className="w-2.5 h-2.5" />
                              <span>Ext PDF</span>
                            </button>
                          )}
                          {pendingReviewDoc.receiptStoragePath && onOpenStorageFile && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenStorageFile(pendingReviewDoc.receiptStoragePath || '');
                              }}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 text-[10px] font-bold ${focusRing}`}
                            >
                              <Receipt className="w-2.5 h-2.5" />
                              <span>€15 Receipt</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApproveSignedPack(c.id, pendingReviewDoc.id);
                          }}
                          className={`px-2.5 py-1 text-[10px] font-bold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1 transition-colors shrink-0 ${focusRing}`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                if (
                  onPrepareAndDispatch &&
                  ['submitted', 'verified', 'approved'].includes(String(c.kycStatus || '').trim().toLowerCase())
                ) {
                  const packDoc = c.documents.find(
                    (d) => d.workflowMeta?.documentKind === 'onboarding_signature_pack'
                  );
                  const isPreparing = preparingCandidateId === c.id;
                  return (
                    <div className="mt-2.5 pl-5 flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {packDoc
                          ? packDoc.workflowStatus === 'approved' || packDoc.status === 'verified'
                            ? 'Pack Approved'
                            : 'Pack Dispatched'
                          : 'KYC Ready for Pack'}
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(preparingCandidateId)}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPrepareAndDispatch(c.id);
                        }}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded-md flex items-center gap-1 transition-colors disabled:opacity-50 ${focusRing} ${
                          packDoc
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                        }`}
                      >
                        {isPreparing ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : packDoc ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>{isPreparing ? 'Preparing...' : packDoc ? 'Re-Dispatch' : 'Prepare & Dispatch'}</span>
                      </button>
                    </div>
                  );
                }

                return null;
              })()}
            </div>
          );
        })}

        {filteredCandidates.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No applicants match this filter.
          </div>
        )}
      </div>
    </div>
  );
};
