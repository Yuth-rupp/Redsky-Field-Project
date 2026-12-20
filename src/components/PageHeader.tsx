import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  eyebrow = 'RedSky 86 · DNTY Operations',
  actions,
}) => {
  return (
    <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-[#3085D2]/20 bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.11em] text-[#256DB0] dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3085D2] dark:bg-sky-400" />
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="font-serif text-[28px] font-normal italic leading-[1.08] tracking-[-0.02em] text-[#0F172A] dark:text-white sm:text-[34px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-none text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
          {subtitle}
        </p>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
};

export interface SubTabOption<T extends string> {
  id: T;
  label: string;
  count?: number | string;
}

interface SubTabBarProps<T extends string> {
  tabs: SubTabOption<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  rightSlot?: React.ReactNode;
}

export function SubTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  rightSlot,
}: SubTabBarProps<T>) {
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (tabs.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      onChange(tabs[nextIdx].id);
      const container = e.currentTarget.parentElement;
      const buttons = container?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[nextIdx]?.focus();
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
      <div className="flex items-center gap-1 overflow-x-auto pb-px" role="tablist">
        {tabs.map((tab, idx) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'text-[#0F172A] dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/20 dark:text-sky-300'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#3085D2] dark:bg-sky-400" />
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="pb-2">{rightSlot}</div>}
    </div>
  );
}
