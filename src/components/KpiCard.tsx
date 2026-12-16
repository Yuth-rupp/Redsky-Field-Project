import React from 'react';
import type { HelpGuideContent, ViewMode } from '../data/farmTypes';
import { HelpPopover } from './HelpPopover';

interface KpiCardProps {
  title: string;
  value: string;
  sublabel: string;
  secondaryLine?: string;
  statusText?: string;
  statusTone?: 'emerald' | 'amber' | 'rose' | 'teal' | 'slate';
  highlighted?: boolean;
  dimmed?: boolean;
  guide: HelpGuideContent;
  viewMode: ViewMode;
  technicalNote?: string;
}

const TONE_MAP = {
  emerald: 'text-emerald-700 dark:text-emerald-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
  teal: 'text-teal-700 dark:text-teal-400',
  slate: 'text-slate-600 dark:text-slate-400',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  sublabel,
  secondaryLine,
  statusText,
  statusTone = 'emerald',
  highlighted = false,
  dimmed = false,
  guide,
  viewMode,
  technicalNote,
}) => {
  return (
    <div
      className={`rounded-xl border bg-white p-5 transition-all duration-150 dark:bg-slate-900 ${
        highlighted
          ? 'border-[#0F3D2E] ring-2 ring-[#0F3D2E]/15 dark:border-emerald-500 dark:ring-emerald-500/20'
          : 'border-slate-200 dark:border-slate-800'
      } ${dimmed ? 'opacity-60' : 'opacity-100'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {title}
        </span>
        <HelpPopover guide={guide} viewMode={viewMode} />
      </div>

      <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
        {value}
      </div>

      <div className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
        {sublabel}
      </div>

      {(secondaryLine || statusText) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
          {statusText && (
            <span className={`font-semibold ${TONE_MAP[statusTone]}`}>{statusText}</span>
          )}
          {statusText && secondaryLine && (
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
          )}
          {secondaryLine && (
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {secondaryLine}
            </span>
          )}
        </div>
      )}

      {viewMode === 'technical' && technicalNote && (
        <div className="mt-2 rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          {technicalNote}
        </div>
      )}
    </div>
  );
};
