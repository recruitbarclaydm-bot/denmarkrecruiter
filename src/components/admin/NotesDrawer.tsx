'use client';

import React from 'react';
import { CandidateRecord } from '@/types';
import { StickyNote, X, CheckCircle } from 'lucide-react';

export type CrmPriorityOption = 'Normal' | 'High' | 'Urgent';

export interface NotesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  candidate: CandidateRecord;
  priority: CrmPriorityOption;
  onPriorityChange: (priority: CrmPriorityOption) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  isSaving: boolean;
  onSave: () => void;
}

export const NotesDrawer: React.FC<NotesDrawerProps> = ({
  isOpen,
  onClose,
  candidate,
  priority,
  onPriorityChange,
  notes,
  onNotesChange,
  isSaving,
  onSave,
}) => {
  if (!isOpen) return null;

  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notes-drawer-title"
    >
      <aside
        className="ml-auto flex h-full w-full max-w-md flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <StickyNote className="w-4 h-4" />
            </span>
            <div>
              <h2 id="notes-drawer-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Coordinator Quick Notes
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Private CRM notes for {candidate.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notes drawer"
            className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 ${focusRing}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 p-5 space-y-5 overflow-y-auto">
          <div className="space-y-1.5">
            <label
              htmlFor="notes-drawer-priority"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Dossier Priority
            </label>
            <select
              id="notes-drawer-priority"
              value={priority}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'High' || val === 'Urgent' || val === 'Normal') {
                  onPriorityChange(val);
                }
              }}
              className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 ${focusRing}`}
            >
              <option value="Normal">Normal</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="notes-drawer-textarea"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Internal Caseworker Notes
            </label>
            <textarea
              id="notes-drawer-textarea"
              rows={10}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="Add employer reference calls, sponsor check remarks, or VFS follow-up reminders..."
              className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 leading-relaxed ${focusRing}`}
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Internal notes are visible only to coordinators and agency staff.
            </p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 ${focusRing}`}
          >
            Close
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onSave}
            className={`px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm flex items-center gap-1.5 disabled:opacity-50 ${focusRing}`}
          >
            <CheckCircle className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save Internal Notes'}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
