import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';

export interface ExplainPoint {
  label: string;
  detail: string;
}

interface ExplainBannerProps {
  title: string;
  summary: string;
  points: ExplainPoint[];
  referenceNote?: string;
  defaultOpen?: boolean;
}

export const ExplainBanner: React.FC<ExplainBannerProps> = ({
  title,
  summary,
  points,
  referenceNote,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      aria-label={`Methodology explanation: ${title}`}
      className="no-print rounded-xl border border-slate-200 bg-white transition-colors dark:border-slate-800 dark:bg-[#111827]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <BookOpen className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">{title}</span>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">·</span>
              <span className="truncate text-slate-500 dark:text-slate-400">{summary}</span>
            </div>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          {open ? 'Hide guide' : 'How to read'}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 py-4 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {points.map((pt) => (
              <div key={pt.label} className="space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {pt.label}
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {pt.detail}
                </p>
              </div>
            ))}
          </div>
          {referenceNote && (
            <div className="mt-3.5 border-t border-slate-100 pt-2.5 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {referenceNote}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
