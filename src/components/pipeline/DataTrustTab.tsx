import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileJson,
  GitCompareArrows,
  History,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ETL_ANOMALY_RULES } from '../../data/farmData';
import { useFarmState } from '../../hooks/useFarmState';
import {
  ANOMALY_ALERT_THRESHOLD_PCT,
  computeRunDiff,
  evaluateRuleAnomalyRates,
  type OverrideAuditAction,
} from '../../lib/dataTrust';
import { useTruth } from '../../lib/useTruth';
import { downloadCsvFile } from '../../utils/calculations';

type RuleSortKey = 'cellRatePct' | 'blockRatePct' | 'severity' | 'code';

const SEVERITY_RANK: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const ACTION_LABELS: Record<OverrideAuditAction, { label: string; cls: string }> = {
  override_set: {
    label: 'Override Set',
    cls: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300',
  },
  override_cleared: {
    label: 'Override Cleared',
    cls: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  stage8_weighin: {
    label: 'Stage 8 Weigh-In',
    cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300',
  },
  stage8_cleared: {
    label: 'Weigh-In Cleared',
    cls: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300',
  },
  csv_batch: {
    label: 'CSV Batch',
    cls: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-300',
  },
  baseline_reset: {
    label: 'Baseline Reset',
    cls: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300',
  },
};

export const DataTrustTab: React.FC = () => {
  const { truth } = useTruth();
  const { pipelineRuns, overrideAuditLog, exportAuditLogJson, addToast } = useFarmState();

  const [ruleSort, setRuleSort] = useState<RuleSortKey>('cellRatePct');
  const [baseRunId, setBaseRunId] = useState<string>(
    pipelineRuns[Math.min(1, pipelineRuns.length - 1)]?.id ?? pipelineRuns[0]?.id ?? ''
  );
  const [compareRunId, setCompareRunId] = useState<string>(pipelineRuns[0]?.id ?? '');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState<'ALL' | OverrideAuditAction>('ALL');

  const ruleEvaluations = useMemo(
    () =>
      evaluateRuleAnomalyRates(
        ETL_ANOMALY_RULES,
        truth.data_quality.raw_cells_scanned,
        truth.farm.mapped_blocks,
        ANOMALY_ALERT_THRESHOLD_PCT
      ),
    [truth]
  );

  const sortedRules = useMemo(() => {
    const copy = [...ruleEvaluations];
    copy.sort((a, b) => {
      if (ruleSort === 'code') return a.code.localeCompare(b.code);
      if (ruleSort === 'severity') return SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      return b[ruleSort] - a[ruleSort];
    });
    return copy;
  }, [ruleEvaluations, ruleSort]);

  const elevatedCellCount = useMemo(
    () => ruleEvaluations.filter((r) => r.elevatedCellAlert).length,
    [ruleEvaluations]
  );
  const elevatedAnyCount = useMemo(
    () => ruleEvaluations.filter((r) => r.elevatedCellAlert || r.elevatedBlockAlert).length,
    [ruleEvaluations]
  );

  const chartData = useMemo(
    () =>
      [...ruleEvaluations]
        .sort((a, b) => b.cellRatePct - a.cellRatePct)
        .slice(0, 10)
        .map((r) => ({
          name: r.code.length > 16 ? `${r.code.slice(0, 15)}…` : r.code,
          fullCode: r.code,
          title: r.title,
          cellRatePct: r.cellRatePct,
          blockRatePct: r.blockRatePct,
          elevatedCellAlert: r.elevatedCellAlert,
        })),
    [ruleEvaluations]
  );

  const baseRun = useMemo(
    () => pipelineRuns.find((r) => r.id === baseRunId) ?? pipelineRuns[pipelineRuns.length - 1],
    [baseRunId, pipelineRuns]
  );
  const compareRun = useMemo(
    () => pipelineRuns.find((r) => r.id === compareRunId) ?? pipelineRuns[0],
    [compareRunId, pipelineRuns]
  );

  const runDiff = useMemo(() => {
    if (!baseRun || !compareRun) return null;
    return computeRunDiff(baseRun, compareRun);
  }, [baseRun, compareRun]);

  const filteredAuditLog = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return overrideAuditLog.filter((entry) => {
      if (auditFilter !== 'ALL' && entry.action !== auditFilter) return false;
      if (!q) return true;
      return (
        entry.blockId.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q)
      );
    });
  }, [auditFilter, auditSearch, overrideAuditLog]);

  const handleExportAuditCsv = () => {
    downloadCsvFile(
      `RedSky86_Override_Audit_Log_${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Timestamp', 'Actor', 'Action', 'Block_ID', 'Summary', 'Reason', 'Before', 'After'],
      filteredAuditLog.map((e) => [
        e.id,
        e.timestamp,
        e.actor,
        e.action,
        e.blockId,
        e.summary,
        e.reason ?? '',
        e.beforeValue ?? '',
        e.afterValue ?? '',
      ])
    );
    addToast('Audit Log CSV Exported', `Exported ${filteredAuditLog.length} append-only entries.`, 'info');
  };

  const handleExportAuditJson = () => {
    exportAuditLogJson();
    addToast('Audit Log JSON Exported', `Exported ${overrideAuditLog.length} append-only entries.`, 'info');
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-GB', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso.slice(0, 19);
    }
  };

  const statusBadgeClass = (status: 'UNCHANGED' | 'IMPROVED' | 'REGRESSED' | 'CHANGED') => {
    if (status === 'IMPROVED') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300';
    }
    if (status === 'REGRESSED') {
      return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300';
    }
    if (status === 'CHANGED') {
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300';
    }
    return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  };

  return (
    <div className="space-y-6">
      {/* Compact Trust KPI Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Per-Rule &gt;{ANOMALY_ALERT_THRESHOLD_PCT}% Watchlist</span>
            {elevatedAnyCount > 0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {elevatedAnyCount} / {ruleEvaluations.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {elevatedCellCount} rule{elevatedCellCount === 1 ? '' : 's'} exceed {ANOMALY_ALERT_THRESHOLD_PCT}% of{' '}
            {truth.data_quality.raw_cells_scanned.toLocaleString('en-US')} raw cells
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Canonical Artifact Hash</span>
            <GitCompareArrows className="h-4 w-4 text-[#3085D2]" />
          </div>
          <div className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            {truth.data_hash}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {pipelineRuns.length} lineage snapshot{pipelineRuns.length === 1 ? '' : 's'} ready for diff
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Append-Only Audit Log</span>
            <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {overrideAuditLog.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Persisted in browser storage · retained across baseline resets
          </div>
        </div>
      </div>

      {/* Section 1: Per-Rule >2% Anomaly Watchlist */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Per-Rule Anomaly Rate Monitor (&gt;{ANOMALY_ALERT_THRESHOLD_PCT}% Threshold)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Flags any QA/QC rule affecting more than {ANOMALY_ALERT_THRESHOLD_PCT}% of raw scanned cells (
              {truth.data_quality.raw_cells_scanned.toLocaleString('en-US')}) or mapped blocks (
              {truth.farm.mapped_blocks}).
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="rule-sort" className="font-medium text-slate-500 dark:text-slate-400">
              Sort:
            </label>
            <select
              id="rule-sort"
              value={ruleSort}
              onChange={(e) => setRuleSort(e.target.value as RuleSortKey)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="cellRatePct">Cell Rate (%)</option>
              <option value="blockRatePct">Block Rate (%)</option>
              <option value="severity">Severity</option>
              <option value="code">Rule Code</option>
            </select>
          </div>
        </div>

        <div className="mt-4 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: '#64748B' }}
                angle={-25}
                textAnchor="end"
                interval={0}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                formatter={(value: number) => [`${value.toFixed(2)}% of raw cells`, 'Cell Anomaly Rate']}
                labelFormatter={(_, payload) => {
                  const row = payload?.[0]?.payload as { fullCode?: string; title?: string } | undefined;
                  return row ? `${row.fullCode} — ${row.title}` : '';
                }}
              />
              <ReferenceLine
                y={ANOMALY_ALERT_THRESHOLD_PCT}
                stroke="#E11D48"
                strokeDasharray="4 4"
                label={{
                  value: `${ANOMALY_ALERT_THRESHOLD_PCT}% Alert`,
                  position: 'insideTopRight',
                  fill: '#E11D48',
                  fontSize: 11,
                }}
              />
              <Bar dataKey="cellRatePct" radius={[4, 4, 0, 0]}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.fullCode}
                    fill={entry.elevatedCellAlert ? '#E11D48' : '#3085D2'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Rule Code</th>
                <th className="px-3 py-2.5">Description</th>
                <th className="px-3 py-2.5">Before → After</th>
                <th className="px-3 py-2.5">Severity</th>
                <th className="px-3 py-2.5 text-right">Cells</th>
                <th className="px-3 py-2.5 text-right">Cell %</th>
                <th className="px-3 py-2.5 text-right">Block %</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedRules.map((rule) => (
                <tr
                  key={rule.code}
                  className={
                    rule.elevatedCellAlert
                      ? 'bg-rose-50/50 dark:bg-rose-950/15'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    {rule.code}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{rule.title}</td>
                  <td className="max-w-[260px] px-3 py-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <div className="truncate text-rose-700/90 dark:text-rose-300/90">
                      {rule.beforeExample ?? '—'}
                    </div>
                    <div className="truncate text-emerald-700 dark:text-emerald-300">
                      → {rule.afterExample ?? '—'}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                        rule.severity === 'HIGH'
                          ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300'
                          : rule.severity === 'MEDIUM'
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {rule.severity}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {rule.affectedCells.toLocaleString('en-US')}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                      rule.elevatedCellAlert
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {rule.cellRatePct.toFixed(2)}%
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      rule.elevatedBlockAlert
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {rule.blockRatePct.toFixed(1)}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`inline-flex w-fit rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          rule.flagLabel === 'ALERT >2% CELLS'
                            ? 'border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-300'
                            : rule.flagLabel === 'ALERT >2% BLOCKS'
                            ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300'
                        }`}
                      >
                        {rule.flagLabel}
                      </span>
                      {rule.highImpact && (
                        <span className="inline-flex w-fit rounded-sm bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                          High-Impact Repair (&gt;2%)
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Run-to-Run Lineage Diff Viewer */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <GitCompareArrows className="h-4 w-4 text-[#3085D2]" />
              Run-to-Run Lineage Diff Viewer
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Compare any two pipeline runs to verify data hash stability, repair deltas, duplicates, and P50 tonnage shift.
            </p>
          </div>
          {runDiff && (
            <span
              className={`inline-flex rounded-md border px-2.5 py-1 text-[11px] font-bold tracking-wide ${statusBadgeClass(runDiff.status)}`}
            >
              {runDiff.status}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
          <div>
            <label
              htmlFor="base-run-select"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              Baseline Run A
            </label>
            <select
              id="base-run-select"
              value={baseRun?.id ?? ''}
              onChange={(e) => setBaseRunId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {pipelineRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.trigger} · {r.dataHash}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden pb-2 text-slate-400 md:block">
            <ArrowRight className="h-4 w-4" />
          </div>

          <div>
            <label
              htmlFor="compare-run-select"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              Compare Run B
            </label>
            <select
              id="compare-run-select"
              value={compareRun?.id ?? ''}
              onChange={(e) => setCompareRunId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {pipelineRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.trigger} · {r.dataHash}
                </option>
              ))}
            </select>
          </div>
        </div>

        {runDiff && baseRun && compareRun && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {[
                {
                  label: 'Rows',
                  delta: `${runDiff.rowsDelta >= 0 ? '+' : ''}${runDiff.rowsDelta}`,
                  sub: `${baseRun.rowsProcessed} → ${compareRun.rowsProcessed}`,
                  bad: false,
                },
                {
                  label: 'Repairs',
                  delta: `${runDiff.repairsDelta >= 0 ? '+' : ''}${runDiff.repairsDelta}`,
                  sub: `${baseRun.repairsApplied} → ${compareRun.repairsApplied}`,
                  bad: runDiff.repairsDelta > 0,
                },
                {
                  label: 'Completeness',
                  delta: `${runDiff.completenessDeltaPct >= 0 ? '+' : ''}${runDiff.completenessDeltaPct.toFixed(2)}%`,
                  sub: `${baseRun.completenessPct}% → ${compareRun.completenessPct}%`,
                  bad: runDiff.completenessDeltaPct < 0,
                },
                {
                  label: 'Duplicates',
                  delta: `${runDiff.duplicateDelta >= 0 ? '+' : ''}${runDiff.duplicateDelta}`,
                  sub: `${baseRun.duplicateCount} → ${compareRun.duplicateCount}`,
                  bad: runDiff.duplicateDelta > 0,
                },
                {
                  label: 'P50 Tonnes',
                  delta: `${runDiff.p50TonnesDelta >= 0 ? '+' : ''}${runDiff.p50TonnesDelta.toFixed(1)} t`,
                  sub: `${baseRun.p50Tonnes} → ${compareRun.p50Tonnes}`,
                  bad: false,
                },
                {
                  label: 'Rules >2%',
                  delta: `${runDiff.elevatedRulesDelta >= 0 ? '+' : ''}${runDiff.elevatedRulesDelta}`,
                  sub: `${baseRun.elevatedRulesCount} → ${compareRun.elevatedRulesCount}`,
                  bad: runDiff.elevatedRulesDelta > 0,
                },
                {
                  label: 'Hash Changed',
                  delta: runDiff.hashChanged ? 'YES' : 'NO',
                  sub: runDiff.hashChanged ? `${baseRun.dataHash.slice(0, 6)}≠${compareRun.dataHash.slice(0, 6)}` : baseRun.dataHash.slice(0, 10),
                  bad: runDiff.hashChanged,
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`rounded-lg border p-3 ${
                    card.bad
                      ? 'border-rose-200 bg-rose-50/50 dark:border-rose-500/30 dark:bg-rose-950/20'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {card.label}
                  </div>
                  <div
                    className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                      card.bad
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {card.delta}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {card.sub}
                  </div>
                </div>
              ))}
            </div>

            {runDiff.changedBlocks.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  Blocks Whose Forecast Shifted &gt;5% ({runDiff.changedBlocks.length})
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/60 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Block</th>
                      <th className="px-3 py-2 text-right">Run A (kg)</th>
                      <th className="px-3 py-2 text-right">Run B (kg)</th>
                      <th className="px-3 py-2 text-right">Delta %</th>
                      <th className="px-3 py-2">Why Changed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {runDiff.changedBlocks.map((cb) => (
                      <tr key={cb.blockId}>
                        <td className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                          {cb.blockId}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {cb.beforeKg.toLocaleString('en-US')}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {cb.afterKg.toLocaleString('en-US')}
                        </td>
                        <td
                          className={`px-3 py-1.5 text-right font-mono font-semibold tabular-nums ${
                            cb.deltaPct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {cb.deltaPct >= 0 ? '+' : ''}
                          {cb.deltaPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {cb.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Section 3: Append-Only Override & Harvest Audit Log */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-[#3085D2]" />
              Append-Only Override &amp; Harvest Audit Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Immutable session trail recording every manual override, Stage 8 weigh-in, CSV batch, and baseline reset.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportAuditJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search block ID, actor, or summary..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            />
          </div>
          <select
            aria-label="Filter audit action"
            value={auditFilter}
            onChange={(e) => setAuditFilter(e.target.value as 'ALL' | OverrideAuditAction)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Actions</option>
            <option value="override_set">Override Set</option>
            <option value="override_cleared">Override Cleared</option>
            <option value="stage8_weighin">Stage 8 Weigh-In</option>
            <option value="stage8_cleared">Weigh-In Cleared</option>
            <option value="csv_batch">CSV Batch</option>
            <option value="baseline_reset">Baseline Reset</option>
          </select>
        </div>

        {filteredAuditLog.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            {overrideAuditLog.length === 0
              ? 'No audit entries yet. Edit any block override, log a Stage 8 weigh-in, apply a daily CSV batch, or reset to baseline to see immutable history recorded here.'
              : 'No audit entries match the current search or action filter.'}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Block</th>
                  <th className="px-3 py-2.5">Summary</th>
                  <th className="px-3 py-2.5">Reason</th>
                  <th className="px-3 py-2.5">Before → After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAuditLog.map((entry) => {
                  const meta = ACTION_LABELS[entry.action];
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatTimestamp(entry.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-300">
                        {entry.actor}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-semibold text-slate-900 dark:text-white">
                        {entry.blockId}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{entry.summary}</td>
                      <td className="px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.reason || '—'}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {entry.beforeValue || '—'} → {entry.afterValue || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
