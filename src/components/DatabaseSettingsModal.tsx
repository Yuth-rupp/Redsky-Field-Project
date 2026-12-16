import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  WifiOff,
  X,
} from 'lucide-react';
import type { DatabaseTableStat } from '../data/farmTypes';
import { DEFAULT_API_URL } from '../services/apiClient';

interface DatabaseSettingsModalProps {
  open: boolean;
  onClose: () => void;
  apiUrl: string;
  onChangeApiUrl: (url: string) => void;
  isLiveConnected: boolean;
  sseConnected: boolean;
  lastLatencyMs: number | null;
  lastSyncMessage: string;
  tableStats: DatabaseTableStat[];
  onTestConnection: (overrideUrl?: string) => Promise<boolean>;
}

export const DatabaseSettingsModal: React.FC<DatabaseSettingsModalProps> = ({
  open,
  onClose,
  apiUrl,
  onChangeApiUrl,
  isLiveConnected,
  sseConnected,
  lastLatencyMs,
  lastSyncMessage,
  tableStats,
  onTestConnection,
}) => {
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setDraftUrl(apiUrl);
  }, [apiUrl, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleTest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = draftUrl.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
    onChangeApiUrl(cleaned);
    setTesting(true);
    await onTestConnection(cleaned);
    setTesting(false);
  };

  const handleReset = () => {
    setDraftUrl(DEFAULT_API_URL);
    onChangeApiUrl(DEFAULT_API_URL);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="PostgreSQL and FastAPI Database Settings"
        className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isLiveConnected
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400'
              }`}
            >
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                PostgreSQL &amp; FastAPI Connection Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure your FastAPI endpoint (`VITE_API_URL`) or inspect offline fallback tables
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close database settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Status Summary Strip */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
              isLiveConnected
                ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40'
                : 'border-amber-200 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isLiveConnected ? (
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <WifiOff className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {isLiveConnected ? 'PostgreSQL Connected' : 'Offline Snapshot Active'}
                  {lastLatencyMs !== null && isLiveConnected ? ` · ${lastLatencyMs} ms` : ''}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {lastSyncMessage}
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <Radio
                className={`h-3.5 w-3.5 ${
                  sseConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                }`}
              />
              <span>SSE Stream: {sseConnected ? 'Listening (/events)' : 'Standby'}</span>
            </div>
          </div>

          {/* Editable Backend API URL Form */}
          <form onSubmit={handleTest} className="space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Server className="h-3.5 w-3.5 text-slate-400" />
              <span>Backend API Base URL (VITE_API_URL)</span>
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="http://127.0.0.1:8050/api/v1"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#14533E] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                <span>{testing ? 'Testing...' : 'Test Connection'}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset to default http://127.0.0.1:8050/api/v1"
                className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Probes <span className="font-mono">/dashboard/summary</span> and subscribes to{' '}
              <span className="font-mono">/events</span> (SSE). If unreachable, edits save safely to your Local Session.
            </p>
          </form>

          {/* 6 PostgreSQL Tables Schema & Row Counts */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                PostgreSQL Schema Tables (6 Core Tables)
              </h3>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Source: {isLiveConnected ? 'Live PostgreSQL' : 'Local Snapshot Mirror'}
              </span>
            </div>

            <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    <th className="px-3.5 py-2 font-semibold">Table Name</th>
                    <th className="px-3.5 py-2 font-semibold">Purpose</th>
                    <th className="px-3.5 py-2 text-right font-semibold">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tableStats.map((t) => (
                    <tr key={t.tableName} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#0F3D2E] dark:text-emerald-400">
                        {t.tableName}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        {t.purpose}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                        {t.rowCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            10 REST/SSE endpoints wired · Automatic offline fallback
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
