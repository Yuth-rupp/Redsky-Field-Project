import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
} from 'lucide-react';
import {
  CELL_REPAIR_EXAMPLES,
  ETL_ANOMALY_RULES,
  PIPELINE_ARCHITECTURE_STAGES,
} from '../../data/farmData';
import { useFarmState } from '../../hooks/useFarmState';

interface PipelineLineageTabProps {
  runningPipeline: boolean;
  activeRunStep: number;
  elapsedMs: number;
  selectedStageId: string;
  onSelectStageId: (id: string) => void;
}

export const PipelineLineageTab: React.FC<PipelineLineageTabProps> = ({
  runningPipeline,
  activeRunStep,
  elapsedMs,
  selectedStageId,
  onSelectStageId,
}) => {
  const { pipelineRuns, stage8Metrics, navigateTo } = useFarmState();
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [specsOpen, setSpecsOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);

  const selectedStage =
    PIPELINE_ARCHITECTURE_STAGES.find((s) => s.id === selectedStageId) ??
    PIPELINE_ARCHITECTURE_STAGES[0];

  const filteredRules = useMemo(() => {
    if (severityFilter === 'ALL') return ETL_ANOMALY_RULES;
    return ETL_ANOMALY_RULES.filter((r) => r.severity === severityFilter);
  }, [severityFilter]);

  return (
    <div className="space-y-6">
      {/* Connected 6-Stage Lineage Flow */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              6-Stage Field Data Lineage
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Select any stage to inspect validation rules, throughput latency, and before/after cell repairs.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {runningPipeline
              ? `Executing... ${(elapsedMs / 1000).toFixed(2)}s`
              : 'Last verified runtime: 2.52s'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {PIPELINE_ARCHITECTURE_STAGES.map((st, idx) => {
            const selected = st.id === selectedStageId;
            const isRunningThis = runningPipeline && activeRunStep === idx;
            const isDoneThis = runningPipeline && activeRunStep > idx;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStageId(st.id)}
                className={`relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  isRunningThis
                    ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20 dark:border-rose-500 dark:bg-rose-950/30'
                    : selected
                    ? 'border-slate-900 bg-slate-50 dark:border-rose-500/70 dark:bg-slate-800/80'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    0{idx + 1}
                  </span>
                  {isRunningThis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                  ) : (
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${
                        isDoneThis || !runningPipeline
                          ? 'text-emerald-500'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  )}
                </div>
                <div className="mt-2.5 text-xs font-semibold leading-snug text-slate-900 dark:text-white">
                  {st.title}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[10px] tabular-nums text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>{st.records}</span>
                  <span>{st.latency}</span>
                </div>
                {idx < PIPELINE_ARCHITECTURE_STAGES.length - 1 && (
                  <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-slate-300 dark:text-slate-700 lg:block" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Inspector Split Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Rules, Throughput & Latency Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              Stage Verified
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {selectedStage.latency} · {selectedStage.records}
            </span>
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            {selectedStage.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {selectedStage.detail}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">Throughput</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {selectedStage.records}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">Execution Latency</div>
              <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {selectedStage.latency}
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSpecsOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${specsOpen ? 'rotate-180' : ''}`}
              />
              Technical Specifications
            </button>
            {specsOpen && (
              <div className="mt-2.5 space-y-1.5 rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-600 dark:bg-slate-900/60 dark:text-slate-400">
                <div>Stage ID: {selectedStage.id}</div>
                <div>Pipeline Engine: Deterministic Schema &amp; Repair Suite (15 Rules)</div>
                <div>Source Artifact: data/raw/field_qaqc/QA_QC-Management_DNTY-UKMAC.xlsx</div>
                <div>Output Snapshot: data/cleaned/blocks_wide_clean.csv</div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Before -> After Data Repair Preview Table */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Before → After Data Repair Preview
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Audited cell transformations showing original field workbook defects and clean outputs.
            </p>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Block / Cell</th>
                  <th className="px-2.5 py-2">Field</th>
                  <th className="px-2.5 py-2">Raw Value</th>
                  <th className="px-2.5 py-2">Repaired Value</th>
                  <th className="py-2 pl-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {CELL_REPAIR_EXAMPLES.slice(0, 7).map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {ex.blockId}{' '}
                      <span className="font-normal text-slate-400">({ex.cellRef})</span>
                    </td>
                    <td className="px-2.5 py-2.5 text-slate-600 dark:text-slate-300">
                      {ex.fieldLabel}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px] text-rose-600 dark:text-rose-400">
                      {ex.rawValue}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {ex.cleanedValue}
                    </td>
                    <td className="py-2.5 pl-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          ex.status === 'Critical'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            : ex.status === 'Warning'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {ex.status === 'Critical'
                          ? 'Quarantined'
                          : ex.status === 'Warning'
                          ? 'Verified'
                          : 'Repaired'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Field Data Completeness Waterfall */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Field Data Completeness Waterfall (WorldVeg + N = 98 DNTY Planted Blocks)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Observation coverage across phenological stages explaining Model 2 (N = 66) and live Stage 8 packhouse tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('blocks', 'stage8')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
          >
            Log Stage 8 Weigh-Ins ({stage8Metrics.weighedCount}/98)
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {[
            {
              stage: 'WorldVeg Reference Trials (Models 1 & 3)',
              countLabel: '899 / 899 plots',
              pct: 100,
              barColor: 'bg-sky-500',
              note: 'Multi-genotype research calibration dataset',
            },
            {
              stage: '7-DAT Transplant Survival',
              countLabel: '98 / 98 blocks',
              pct: 100,
              barColor: 'bg-emerald-500',
              note: 'Complete planted estate coverage (87.22 ha)',
            },
            {
              stage: '30-DAT Plant Vigor Score',
              countLabel: '89 / 98 blocks',
              pct: 91,
              barColor: 'bg-emerald-500',
              note: '9 blocks imputed via zone median',
            },
            {
              stage: '30-DAT Plant Height & Canopy',
              countLabel: '88 / 98 blocks',
              pct: 90,
              barColor: 'bg-emerald-500',
              note: 'Primary early vegetative inputs to Model 2',
            },
            {
              stage: '60-DAT Marketable Fruits / Plant',
              countLabel: '66 / 98 blocks',
              pct: 67,
              barColor: 'bg-amber-500',
              note: 'Model 2 training subset (N=66 + NASA POWER)',
            },
            {
              stage: '75-DAT Fruit Length & Geometry',
              countLabel: '45 / 98 blocks',
              pct: 46,
              barColor: 'bg-amber-500',
              note: 'Supplemented by Model 1 pod weight estimator',
            },
            {
              stage: 'Stage 8 Weighed Final Harvest (Packhouse)',
              countLabel: `${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted} blocks`,
              pct: Math.round(
                (stage8Metrics.weighedCount / Math.max(1, stage8Metrics.totalPlanted)) * 100
              ),
              barColor: stage8Metrics.weighedCount >= 30 ? 'bg-emerald-500' : 'bg-rose-500',
              note:
                stage8Metrics.weighedCount === 0
                  ? 'Pending harvest weigh-ins · target ≥30 blocks for local retraining'
                  : `${stage8Metrics.totalActualTonnes} t weighed · MAE ${stage8Metrics.maeKgHa?.toLocaleString() ?? '—'} kg/ha`,
            },
          ].map((row) => (
            <div key={row.stage} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {row.stage}
                  </span>
                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                    · {row.note}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">{row.countLabel}</span>
                  <span className="w-10 text-right font-bold text-slate-900 dark:text-white">
                    {row.pct}%
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${row.barColor}`}
                  style={{ width: `${Math.max(row.pct > 0 ? 3 : 0, row.pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible 15-Rule Anomaly Audit Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setAuditOpen((o) => !o)}
            className="flex items-center gap-2 text-left"
          >
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${auditOpen ? 'rotate-180' : ''}`}
            />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Automated Anomaly Detection &amp; Repair Rules ({ETL_ANOMALY_RULES.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Complete inventory of formula defects, date shifts, header mismatches, and structural repairs.
              </p>
            </div>
          </button>
          {auditOpen && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    severityFilter === sev
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          )}
        </div>

        {auditOpen && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Rule</th>
                  <th className="px-3 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Description</th>
                  <th className="px-3 py-2.5 text-right">Cells</th>
                  <th className="px-3 py-2.5 text-right">Blocks</th>
                  <th className="py-2.5 pl-3">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredRules.map((rule) => (
                  <tr key={rule.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap py-3 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {rule.code}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rule.severity === 'HIGH'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                            : rule.severity === 'MEDIUM'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {rule.severity}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {rule.plainTitle}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {rule.plainExplanation}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {rule.affectedCells.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {rule.affectedBlocks}
                    </td>
                    <td className="py-3 pl-3 text-[11px] text-slate-600 dark:text-slate-300">
                      {rule.technicalAction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collapsible Run History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <button
          type="button"
          onClick={() => setHistoryOpen((o) => !o)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${historyOpen ? 'rotate-180' : ''}`}
            />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pipeline Execution History ({pipelineRuns.length} Runs)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Chronological audit log of automated schedules, manual runs, and scouting file imports.
              </p>
            </div>
          </div>
          <Clock className="h-4 w-4 text-slate-400" />
        </button>

        {historyOpen && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Run ID</th>
                  <th className="px-3 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Trigger</th>
                  <th className="px-3 py-2.5 text-right">Duration</th>
                  <th className="px-3 py-2.5 text-right">Rows</th>
                  <th className="px-3 py-2.5 text-right">Repairs</th>
                  <th className="py-2.5 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {pipelineRuns.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {run.id}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {new Date(run.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-slate-700 dark:text-slate-200">
                      {run.trigger}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {run.durationSec.toFixed(2)}s
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {run.rowsProcessed}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {run.repairsApplied.toLocaleString()}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          run.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
