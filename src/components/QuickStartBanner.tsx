import React from 'react';
import { ArrowRight, CheckCircle2, Compass, X } from 'lucide-react';
import type { WorkspaceId } from '../data/farmTypes';

interface QuickStartBannerProps {
  completedSteps: number[];
  onCompleteStep: (step: number) => void;
  onDismiss: () => void;
  onInspectZoneOne: () => void;
  onNavigate: (ws: WorkspaceId) => void;
}

export const QuickStartBanner: React.FC<QuickStartBannerProps> = ({
  completedSteps,
  onCompleteStep,
  onDismiss,
  onInspectZoneOne,
  onNavigate,
}) => {
  const steps = [
    {
      num: 1,
      title: 'Inspect a Zone',
      desc: 'Click Zone 1 or Zone 9 to see survival & yield details.',
      cta: 'Inspect Zone 1',
      action: () => {
        onCompleteStep(1);
        onInspectZoneOne();
      },
    },
    {
      num: 2,
      title: 'Test a Yield Scenario',
      desc: 'Move fruit size & survival sliders to see live profit impact.',
      cta: 'Open ML Simulator',
      action: () => {
        onCompleteStep(2);
        onNavigate('ml');
      },
    },
    {
      num: 3,
      title: 'Simulate Cashflow Stress',
      desc: 'Test $0.64 price drops & 15-day buyer terms in 1 click.',
      cta: 'Open Stress Test',
      action: () => {
        onCompleteStep(3);
        onNavigate('cashflow');
      },
    },
    {
      num: 4,
      title: 'Export Reports',
      desc: 'Download CSV schedules or print an executive summary.',
      cta: 'Open Export Center',
      action: () => {
        onCompleteStep(4);
        onNavigate('sync');
      },
    },
  ];

  return (
    <div className="no-print rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 sm:p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F3D2E] text-white dark:bg-emerald-700">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Quick Start Tour — Master the Platform in 60 Seconds
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              New here? Try these 4 guided actions ({completedSteps.length}/4 completed). You can click any <span className="font-semibold">?</span> icon for a plain-English guide.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Dismiss Quick Start Tour"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s) => {
          const done = completedSteps.includes(s.num);
          return (
            <button
              key={s.num}
              type="button"
              onClick={s.action}
              className={`group flex flex-col justify-between rounded-lg border p-3.5 text-left transition-all duration-150 ${
                done
                  ? 'border-emerald-300 bg-white/90 dark:border-emerald-700 dark:bg-slate-900/90'
                  : 'border-slate-200/90 bg-white hover:border-[#0F3D2E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-500'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Step 0{s.num}
                  </span>
                  {done && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                  {s.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {s.desc}
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] group-hover:translate-x-0.5 transition-transform dark:text-emerald-400">
                <span>{done ? 'Revisit step' : s.cta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
