'use client';

import React from 'react';
import { CandidateRecord, StageNumber } from '@/types';
import { Check, ArrowLeft, ArrowRight } from 'lucide-react';

export interface StageStepperProps {
  candidate: CandidateRecord;
  onSelectStage: (stage: StageNumber) => void;
  onRollback: () => void;
  onAdvance: () => void;
}

const PIPELINE_STEPS: { number: StageNumber; label: string }[] = [
  { number: 1, label: '1. Submitted' },
  { number: 2, label: '2. KYC' },
  { number: 3, label: '3. Docs' },
  { number: 4, label: '4. Zoom' },
  { number: 5, label: '5. Visa' },
  { number: 6, label: '6. Ready' },
];

export const StageStepper: React.FC<StageStepperProps> = ({
  candidate,
  onSelectStage,
  onRollback,
  onAdvance,
}) => {
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';

  return (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
      {/* Connected 6-Stage Horizontal Stepper */}
      <div className="flex items-center w-full overflow-x-auto pb-1">
        {PIPELINE_STEPS.map((step, idx) => {
          const isCompleted = step.number < candidate.currentStage;
          const isCurrent = step.number === candidate.currentStage;
          const isLineCompleted = step.number < candidate.currentStage;

          return (
            <React.Fragment key={step.number}>
              <button
                type="button"
                onClick={() => onSelectStage(step.number)}
                className={`flex items-center gap-2 shrink-0 rounded-lg px-1.5 py-1 transition-colors ${focusRing}`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center transition-all ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-indigo-600 text-white ring-2 ring-indigo-500/40 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : step.number}
                </span>
                <span
                  className={`text-xs whitespace-nowrap ${
                    isCurrent
                      ? 'text-slate-900 dark:text-white font-bold'
                      : isCompleted
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 font-medium'
                  }`}
                >
                  {step.label}
                </span>
              </button>

              {idx < PIPELINE_STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`h-0.5 flex-1 min-w-[16px] mx-1.5 sm:mx-2.5 transition-colors ${
                    isLineCompleted ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Stage Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRollback}
            disabled={candidate.currentStage <= 1}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 transition-colors ${focusRing}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Rollback</span>
          </button>

          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 px-1">
            Current:{' '}
            <strong className="text-slate-900 dark:text-white">
              Stage {candidate.currentStage} of 6 &mdash;{' '}
              {candidate.stages[candidate.currentStage - 1]?.title || PIPELINE_STEPS[candidate.currentStage - 1]?.label}
            </strong>
          </span>

          <button
            type="button"
            onClick={onAdvance}
            disabled={candidate.currentStage >= 6}
            className={`px-2.5 py-1 text-xs font-bold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 flex items-center gap-1 transition-colors ${focusRing}`}
          >
            <span>Advance</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="stage-override-select" className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Set stage:
          </label>
          <select
            id="stage-override-select"
            value={candidate.currentStage}
            onChange={(e) => onSelectStage(parseInt(e.target.value, 10) as StageNumber)}
            className={`text-xs font-semibold py-1 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 ${focusRing}`}
          >
            {candidate.stages.map((st) => (
              <option key={st.number} value={st.number}>
                Stage {st.number}: {st.title} {st.number >= 5 ? '(Gated)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
