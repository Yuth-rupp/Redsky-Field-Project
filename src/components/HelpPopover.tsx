import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { HelpGuideContent, ViewMode } from '../data/farmTypes';

interface HelpPopoverProps {
  guide: HelpGuideContent;
  viewMode?: ViewMode;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  label?: string;
}

export const HelpPopover: React.FC<HelpPopoverProps> = ({
  guide,
  viewMode = 'executive',
  align = 'right',
  size = 'sm',
  label,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div className="relative inline-flex items-center" ref={containerRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`How ${guide.title} works`}
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-[#0F3D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-emerald-400 ${
          label
            ? 'border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            : size === 'sm'
            ? 'p-1'
            : 'p-1.5'
        }`}
      >
        <HelpCircle className={size === 'sm' ? 'h-4 w-4 shrink-0' : 'h-4.5 w-4.5 shrink-0'} />
        {label && <span className="whitespace-nowrap">{label}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={guide.title}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full z-50 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#0D9488] dark:text-teal-400">
                Plain-English Guide
              </p>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{guide.title}</h4>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Close guide"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <div>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                1. What am I looking at?{' '}
              </span>
              {guide.what}
            </div>
            <div>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                2. Why does it matter?{' '}
              </span>
              {guide.why}
            </div>
            <div className="rounded-lg bg-emerald-50/80 p-2.5 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-200">
              <span className="font-semibold">3. What action should I take? </span>
              {guide.action}
            </div>

            {viewMode === 'technical' && guide.technicalFormula && (
              <div className="rounded-lg bg-slate-100 p-2.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800/90 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">Formula / Rule: </span>
                {guide.technicalFormula}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
