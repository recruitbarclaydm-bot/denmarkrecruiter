'use client';

import React from 'react';
import { Users, LayoutDashboard, Inbox, Send } from 'lucide-react';

export interface MobileBottomNavProps {
  activeMobileSection: 'queue' | 'overview' | 'dispatched';
  pendingDispatchedCount: number;
  onSelectQueue: () => void;
  onSelectOverview: () => void;
  onSelectDispatched: () => void;
  onOpenDispatch: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeMobileSection,
  pendingDispatchedCount,
  onSelectQueue,
  onSelectOverview,
  onSelectDispatched,
  onOpenDispatch,
}) => {
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <nav
      aria-label="Mobile coordinator navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 px-1"
    >
      <button
        type="button"
        onClick={onSelectQueue}
        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${focusRing} ${
          activeMobileSection === 'queue'
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        <Users className="w-5 h-5" />
        <span>Queue</span>
      </button>

      <button
        type="button"
        onClick={onSelectOverview}
        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${focusRing} ${
          activeMobileSection === 'overview'
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        <LayoutDashboard className="w-5 h-5" />
        <span>Overview</span>
      </button>

      <button
        type="button"
        onClick={onSelectDispatched}
        className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${focusRing} ${
          activeMobileSection === 'dispatched'
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        <div className="relative">
          <Inbox className="w-5 h-5" />
          {pendingDispatchedCount > 0 && (
            <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center justify-center">
              {pendingDispatchedCount}
            </span>
          )}
        </div>
        <span>Dispatched</span>
      </button>

      <button
        type="button"
        onClick={onOpenDispatch}
        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 ${focusRing}`}
      >
        <span className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm">
          <Send className="w-4 h-4" />
        </span>
        <span className="-mt-0.5">+ Dispatch</span>
      </button>
    </nav>
  );
};
