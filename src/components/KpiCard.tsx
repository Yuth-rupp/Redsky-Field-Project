import React from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  statusLabel: string;
  contextLine: string;
  tone?: 'neutral' | 'emerald' | 'crimson' | 'rose' | 'amber' | 'sky';
  icon?: React.ReactNode;
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  statusLabel,
  contextLine,
  tone = 'neutral',
  icon,
  onClick,
}) => {
  const pillClass =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
      : tone === 'crimson' || tone === 'rose'
      ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
      : tone === 'amber'
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
      : tone === 'sky'
      ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex w-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors dark:border-slate-800 dark:bg-[#111827] dark:shadow-none ${
        onClick
          ? 'cursor-pointer hover:border-slate-300 dark:hover:border-slate-700'
          : ''
      }`}
    >
      {/* Row 1: Muted label + subtle icon */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {icon && (
          <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>

      {/* Row 2: Crisp primary formatted number in sans + tabular-nums (NEVER rainbow) */}
      <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
        {value}
      </div>

      {/* Row 3: Soft semantic status pill + concise muted context line */}
      <div className="mt-3 flex items-center gap-2 text-[11px]">
        <span
          className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 font-semibold tabular-nums whitespace-nowrap ${pillClass}`}
        >
          {statusLabel}
        </span>
        <span className="truncate text-slate-500 dark:text-slate-400">
          {contextLine}
        </span>
      </div>
    </Comp>
  );
};
