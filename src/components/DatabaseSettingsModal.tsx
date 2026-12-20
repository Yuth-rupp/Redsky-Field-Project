import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Database, RefreshCw, Server, X } from 'lucide-react';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';

export const DatabaseSettingsModal: React.FC = () => {
  const {
    dbModalOpen,
    setDbModalOpen,
    apiUrl,
    updateApiUrl,
    isLiveConnected,
    lastLatencyMs,
    pollingIntervalSec,
    setPollingIntervalSec,
    tableStats,
  } = useFarmState();

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, dbModalOpen, () => setDbModalOpen(false));

  const [inputUrl, setInputUrl] = useState(apiUrl);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setInputUrl(apiUrl);
  }, [apiUrl, dbModalOpen]);

  if (!dbModalOpen) return null;

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    await updateApiUrl(inputUrl);
    setTesting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div
        ref={dialogRef}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F172A]"
        role="dialog"
        aria-modal="true"
        aria-label="Database & API Connection Settings"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                PostgreSQL &amp; FastAPI Sync Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dual-mode engine: connects to live /api/v1 backend or runs standalone real-time telemetry.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDbModalOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleTestAndSave} className="space-y-4 p-5">
          {/* Status Row */}
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center gap-2.5">
              <Server
                className={`h-4 w-4 ${
                  isLiveConnected ? 'text-emerald-500' : 'text-amber-500'
                }`}
              />
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  {isLiveConnected
                    ? 'Connected to Live PostgreSQL / FastAPI'
                    : 'Standalone Real-Time Engine (Browser LocalStorage)'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isLiveConnected
                    ? `Endpoint responsive · Last RTT ${lastLatencyMs ?? 0}ms`
                    : 'Local Python server not detected; all edits persist in browser storage.'}
                </div>
              </div>
            </div>
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                isLiveConnected ? 'text-emerald-500' : 'text-slate-400'
              }`}
            />
          </div>

          {/* API Base URL */}
          <div>
            <label
              htmlFor="db-api-url"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Backend REST API Base URL (/api/v1)
            </label>
            <div className="flex gap-2">
              <input
                id="db-api-url"
                type="url"
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder="http://127.0.0.1:8050/api/v1"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#3085D2] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                {testing ? 'Testing...' : 'Test & Save'}
              </button>
            </div>
          </div>

          {/* Polling Interval */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Real-Time Polling Cadence
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Background check interval when backend API is reachable.
              </div>
            </div>
            <select
              value={pollingIntervalSec}
              onChange={(e) => setPollingIntervalSec(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value={5}>5 seconds</option>
              <option value={15}>15 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>60 seconds</option>
            </select>
          </div>

          {/* 6 PostgreSQL Schema Tables */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              Synchronized Schema Tables (6)
            </div>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800/80 dark:border-slate-800">
              {tableStats.map((t) => (
                <div
                  key={t.tableName}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {t.tableName}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {t.label}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {t.rowCount.toLocaleString()} rows
                  </span>
                </div>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
