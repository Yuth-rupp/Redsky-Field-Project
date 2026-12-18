import React from 'react';
import { AlertTriangle, CheckCircle2, Database, Info, X } from 'lucide-react';
import { useFarmState } from '../hooks/useFarmState';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useFarmState();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {toasts.map((t) => {
        const icon =
          t.tone === 'postgresql' ? (
            <Database className="h-4 w-4 text-emerald-500" />
          ) : t.tone === 'error' ? (
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          ) : t.tone === 'local' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : (
            <Info className="h-4 w-4 text-sky-500" />
          );

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-slate-800 dark:bg-[#0F172A]"
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {t.title}
              </div>
              {t.description && (
                <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
