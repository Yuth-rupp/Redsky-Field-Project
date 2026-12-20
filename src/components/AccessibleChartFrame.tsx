import React, { useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface AccessibleChartColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
}

interface AccessibleChartFrameProps {
  title: string;
  caption: string;
  ariaLabel: string;
  columns?: AccessibleChartColumn[];
  rows?: Array<Record<string, string | number | null | undefined>>;
  children: React.ReactNode;
  className?: string;
}

/**
 * Wraps Recharts/custom charts with WCAG aria-label, a plain-language
 * "In simple words:" caption, and a keyboard-accessible data-table toggle.
 */
export const AccessibleChartFrame: React.FC<AccessibleChartFrameProps> = ({
  title,
  caption,
  ariaLabel,
  columns = [],
  rows = [],
  children,
  className = '',
}) => {
  const { t } = useTranslation();
  const [showTable, setShowTable] = useState(false);
  const hasTableData = columns.length > 0 && rows.length > 0;

  return (
    <figure
      aria-label={ariaLabel}
      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          <figcaption className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {t('charts.inSimpleWords')}{' '}
            </span>
            {caption}
          </figcaption>
        </div>
        {hasTableData && (
          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            aria-pressed={showTable}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {showTable ? (
              <>
                <BarChart3 className="h-3.5 w-3.5" />
                {t('charts.viewChart')}
              </>
            ) : (
              <>
                <Table2 className="h-3.5 w-3.5" />
                {t('charts.viewTable')}
              </>
            )}
          </button>
        )}
      </div>

      {showTable && hasTableData ? (
        <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3 py-2 ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.slice(0, 50).map((row, idx) => (
                <tr key={idx}>
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-1.5 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200 ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {row[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-3">{children}</div>
      )}
    </figure>
  );
};
