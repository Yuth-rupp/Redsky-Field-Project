import React from 'react';
import { CheckCircle2, Database, HardDrive, Info, X, AlertCircle } from 'lucide-react';
import type { ToastMessage } from '../data/farmTypes';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === 'postgresql'
            ? 'border-emerald-300 bg-white text-slate-900 dark:border-emerald-700 dark:bg-slate-900 dark:text-white'
            : toast.tone === 'local'
            ? 'border-amber-300 bg-white text-slate-900 dark:border-amber-700 dark:bg-slate-900 dark:text-white'
            : toast.tone === 'error'
            ? 'border-rose-300 bg-white text-slate-900 dark:border-rose-700 dark:bg-slate-900 dark:text-white'
            : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

        const Icon =
          toast.tone === 'postgresql'
            ? Database
            : toast.tone === 'local'
            ? HardDrive
            : toast.tone === 'error'
            ? AlertCircle
            : Info;

        const iconTone =
          toast.tone === 'postgresql'
            ? 'text-emerald-600 dark:text-emerald-400'
            : toast.tone === 'local'
            ? 'text-amber-600 dark:text-amber-400'
            : toast.tone === 'error'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-[#0D9488]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${toneClasses}`}
          >
            <Icon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${iconTone}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <span>{toast.title}</span>
                {toast.tone === 'postgresql' && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              {toast.description && (
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
