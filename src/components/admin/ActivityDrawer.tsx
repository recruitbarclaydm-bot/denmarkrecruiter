'use client';

import React, { useState } from 'react';
import { AuditLogEntry, CandidateRecord } from '@/types';
import { formatAuditEntry } from '@/lib/statusBadges';
import { Activity, X } from 'lucide-react';

export interface ActivityDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeCandidate: CandidateRecord;
  globalActivity: { candidate: CandidateRecord; log: AuditLogEntry }[];
  onSelectCandidate: (candidateId: string) => void;
}

export const ActivityDrawer: React.FC<ActivityDrawerProps> = ({
  isOpen,
  onClose,
  activeCandidate,
  globalActivity,
  onSelectCandidate,
}) => {
  const [scope, setScope] = useState<'candidate' | 'global'>('candidate');

  if (!isOpen) return null;

  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  const candidateLogs = activeCandidate.auditLog || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-drawer-title"
    >
      <aside
        className="ml-auto flex h-full w-full max-w-md flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Activity className="w-4 h-4" />
            </span>
            <div>
              <h2 id="activity-drawer-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Activity Timeline
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sanitized dossier and workspace events
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity drawer"
            className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${focusRing}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scope Toggle */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScope('candidate')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${focusRing} ${
              scope === 'candidate'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {activeCandidate.name.split(' ')[0]} ({candidateLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${focusRing} ${
              scope === 'global'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            All Candidates ({globalActivity.length})
          </button>
        </div>

        {/* Timeline Content */}
        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
          {scope === 'candidate' ? (
            candidateLogs.length > 0 ? (
              <ol className="relative border-l border-slate-200 dark:border-slate-700 ml-2 pl-5 space-y-5">
                {candidateLogs.map((log) => {
                  const formatted = formatAuditEntry(log);
                  return (
                    <li key={log.id} className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 ring-4 ring-white dark:ring-slate-900 absolute -left-[25px] top-1" />
                      <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                        {formatted.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {formatted.summary}
                      </p>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                        {formatted.timestampLabel} &bull; {formatted.actor}
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                No audit events recorded for this candidate yet.
              </div>
            )
          ) : globalActivity.length > 0 ? (
            <div className="space-y-2.5">
              {globalActivity.map(({ candidate, log }) => {
                const formatted = formatAuditEntry(log);
                return (
                  <button
                    key={`${candidate.id}-${log.id}`}
                    type="button"
                    onClick={() => {
                      onSelectCandidate(candidate.id);
                      onClose();
                    }}
                    className={`w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 text-left hover:border-indigo-500 transition-colors ${focusRing}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-xs text-slate-900 dark:text-white">{formatted.title}</strong>
                      <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                        {formatted.timestampLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">{candidate.name}</span> &middot;{' '}
                      {formatted.summary}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      Coordinator: {formatted.actor}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No global activity has been recorded yet.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
