import React, { useState } from 'react';
import { Info } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  statusLabel: string;
  contextLine: string;
  tone?: 'neutral' | 'emerald' | 'crimson' | 'rose' | 'amber' | 'sky';
  icon?: React.ReactNode;
  formulaTooltip?: string;
  compact?: boolean;
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  statusLabel,
  contextLine,
  tone = 'neutral',
  icon,
  formulaTooltip,
  compact = false,
  onClick,
}) => {
  const [tipOpen, setTipOpen] = useState(false);

  const pillClass =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20'
      : tone === 'crimson' || tone === 'rose'
      ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20'
      : tone === 'amber'
      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20'
      : tone === 'sky'
      ? 'bg-[#EFF6FF] text-[#256DB0] ring-1 ring-inset ring-[#3085D2]/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/20'
      : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';

  const iconTint =
    tone === 'emerald'
      ? 'bg-emerald-50/90 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
      : tone === 'crimson' || tone === 'rose'
      ? 'bg-rose-50/90 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
      : tone === 'amber'
      ? 'bg-amber-50/90 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400'
      : tone === 'sky'
      ? 'bg-[#EFF6FF] text-[#3085D2] dark:bg-sky-500/10 dark:text-sky-400'
      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';

  const innerContent = (
    <>
      {/* Row 1: Uppercase micro-label + optional formula tooltip + subtle icon badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
            {label}
          </span>
          {formulaTooltip && (
            <span
              className="relative inline-flex shrink-0"
              onMouseEnter={() => setTipOpen(true)}
              onMouseLeave={() => setTipOpen(false)}
              onClick={(e) => {
                e.stopPropagation();
                setTipOpen((o) => !o);
              }}
            >
              <span
                role="button"
                tabIndex={0}
                aria-label={`Formula details for ${label}`}
                onFocus={() => setTipOpen(true)}
                onBlur={() => setTipOpen(false)}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-[#EFF6FF] hover:text-[#3085D2] dark:hover:bg-sky-500/15 dark:hover:text-sky-300"
              >
                <Info className="h-3 w-3" />
              </span>
              {tipOpen && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 w-60 -translate-x-1/2 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-[11px] font-normal normal-case leading-snug tracking-normal text-slate-100 shadow-xl dark:border-slate-700 dark:bg-slate-950"
                >
                  {formulaTooltip}
                </span>
              )}
            </span>
          )}
        </div>
        {icon && (
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconTint}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      {/* Row 2: Crisp large tabular figure */}
      <div
        className={`${
          compact ? 'mt-2 text-[26px]' : 'mt-2.5 text-[28px] sm:text-[30px]'
        } font-bold leading-none tracking-[-0.02em] tabular-nums text-[#0F172A] dark:text-white`}
      >
        {value}
      </div>

      {/* Row 3: Status badge pill stacked cleanly above full, unwrapped helper description */}
      <div
        className={`${
          compact ? 'mt-2.5 pt-2' : 'mt-3 pt-2.5'
        } flex flex-col items-start gap-1.5 border-t border-slate-100 dark:border-slate-800/80`}
      >
        <span
          className={`inline-flex w-fit items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${pillClass}`}
        >
          {statusLabel}
        </span>
        <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">
          {contextLine}
        </p>
      </div>
    </>
  );

  const baseClass = `group relative flex w-full flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white ${
    compact ? 'p-4' : 'p-4.5'
  } text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-200 hover:border-sky-300/90 hover:shadow-[0_6px_18px_rgba(48,133,210,0.08)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none dark:hover:border-sky-500/40`;

  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className={`${baseClass} cursor-pointer`}
      >
        {innerContent}
      </div>
    );
  }

  return <div className={baseClass}>{innerContent}</div>;
};
