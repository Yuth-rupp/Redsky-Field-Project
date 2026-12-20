import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCode2,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  buildPipelineArchitectureStages,
  CELL_REPAIR_EXAMPLES,
  ETL_ANOMALY_RULES,
} from '../../data/farmData';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';

interface PipelineLineageTabProps {
  runningPipeline: boolean;
  activeRunStep: number;
  elapsedMs: number;
  selectedStageId: string;
  onSelectStageId: (id: string) => void;
}

interface StageSpec {
  inputFile: string;
  outputFile: string;
  rowCountSummary: string;
  qaPassRate: string;
  cleaningRules: string[];
}

export const PipelineLineageTab: React.FC<PipelineLineageTabProps> = ({
  runningPipeline,
  activeRunStep,
  elapsedMs,
  selectedStageId,
  onSelectStageId,
}) => {
  const { truth } = useTruth();
  const { pipelineRuns, stage8Metrics, navigateTo } = useFarmState();
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [auditOpen, setAuditOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);

  const pipelineStages = useMemo(() => buildPipelineArchitectureStages(truth), [truth]);
  const stageSpecs = useMemo<Record<string, StageSpec>>(
    () => ({
      raw: {
        inputFile: `data/raw/field_qaqc/${truth.data_quality.source_workbook}`,
        outputFile: 'data/staging/raw_sheets_extracted.parquet',
        rowCountSummary: `${truth.data_quality.raw_rows_scanned} raw rows · ${truth.data_quality.raw_cells_scanned.toLocaleString('en-US')} cells ingested`,
        qaPassRate: '96.1% raw validity',
        cleaningRules: [
          'Parse multi-header Excel sheet D1. QAQC Raw Data',
          'Preserve immutable cell coordinates for audit lineage',
          'Detect formula error strings (#REF!, #DIV/0!, #VALUE!)',
        ],
      },
      schema: {
        inputFile: 'config/raw_column_schema.csv + raw_sheets_extracted',
        outputFile: 'data/cleaned/blocks_schema_validated.csv',
        rowCountSummary: `${truth.farm.mapped_blocks} canonical blocks · ${truth.data_quality.orphan_rows_quarantined} spacer rows quarantined`,
        qaPassRate: `${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% schema match`,
        cleaningRules: [
          'Map 315 scouting columns against strict schema registry',
          'Quarantine blank separator rows & summary totals',
          'Enforce canonical Block ID (Z1-B01 .. Z10-B12) primary keys',
        ],
      },
      anomaly: {
        inputFile: 'data/cleaned/blocks_schema_validated.csv',
        outputFile: 'data/cleaned/blocks_wide_clean.csv',
        rowCountSummary: `${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} cells repaired · ${truth.data_quality.duplicate_records} duplicate blocks`,
        qaPassRate: `${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% post-clean`,
        cleaningRules: [
          `Repair ${truth.data_quality.date_formula_repairs.toLocaleString('en-US')} Excel year-1900 serial date & formula defects`,
          'Reconcile 20-plant vs 50-plant scouting header shifts',
          'Clamp out-of-range biometric outliers with audit tags',
        ],
      },
      features: {
        inputFile: 'data/cleaned/blocks_wide_clean.csv + agronomic_standards.json',
        outputFile: 'data/cleaned/plant_slots_clean.csv',
        rowCountSummary: `${truth.farm.planted_blocks} planted + ${truth.farm.idle_blocks} idle · 18 engineered features`,
        qaPassRate: `${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% non-null features`,
        cleaningRules: [
          'Compute height, canopy width, and vigor CV% dispersion',
          'Derive SFV cone volume approximation & Yield Readiness Index',
          'Attach 0–150 DAT growth standard benchmark deltas',
        ],
      },
      ml: {
        inputFile: 'data/cleaned/plant_slots_clean.csv + public/artifacts/forest_model.json',
        outputFile: 'data/processed/block_predictions.csv',
        rowCountSummary: `${truth.farm.planted_blocks} P10/P50/P90 forecasts · 6 Cat A/B artifacts`,
        qaPassRate: `Ext. ref R² ${truth.external_benchmarks.model3_tuned_extra_trees.test_r2}`,
        cleaningRules: [
          'Reconcile local decomposed volume with external transfer prior',
          'Evaluate leave-one-zone-out CV in model_card.json (no spatial leakage)',
          `Emit widened union P10–P90 (${Math.round(truth.reconciliation.reconciled.p10_tonnes)}–${Math.round(truth.reconciliation.reconciled.p90_tonnes)} t)`,
        ],
      },
      finance: {
        inputFile: 'data/processed/block_predictions.csv + config/cash_ledger.json',
        outputFile: 'exports/RedSky86_Master_Cashflow_Workbook.xlsx',
        rowCountSummary: '10-month treasury · 5×5 sensitivity matrix',
        qaPassRate: '100.0% ledger balance',
        cleaningRules: [
          `Apply DSSA lab fertilizer savings (-${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t Lime & Super-P)`,
          'Distribute 5-pick harvest revenue across Spot / Net-15 / Net-30',
          `Generate ${truth.workbook.base_sheets_count}-sheet executive Excel workbook & JSON snapshot`,
        ],
      },
    }),
    [truth]
  );

  const selectedStage =
    pipelineStages.find((s) => s.id === selectedStageId) ?? pipelineStages[0];
  const stageSpec = stageSpecs[selectedStage.id] ?? stageSpecs.anomaly;

  const filteredRules = useMemo(() => {
    if (severityFilter === 'ALL') return ETL_ANOMALY_RULES;
    return ETL_ANOMALY_RULES.filter((r) => r.severity === severityFilter);
  }, [severityFilter]);

  return (
    <div className="space-y-6">
      {/* Connected 6-Stage Interactive Horizontal Node Graph */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              6-Stage Field Data Lineage Graph
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any pipeline node to inspect exact input/output artifacts, deterministic rules, row throughput, and QA pass rate.
            </p>
          </div>
          <span className="rounded-full bg-[#EFF6FF] px-3 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300">
            {runningPipeline
              ? `Executing... ${(elapsedMs / 1000).toFixed(2)}s`
              : 'Last verified runtime: 2.52s'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
          {pipelineStages.map((st, idx) => {
            const selected = st.id === selectedStageId;
            const isRunningThis = runningPipeline && activeRunStep === idx;
            const isDoneThis = runningPipeline && activeRunStep > idx;
            const spec = stageSpecs[st.id];
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStageId(st.id)}
                className={`group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  isRunningThis
                    ? 'border-[#3085D2] bg-[#EFF6FF] ring-2 ring-[#3085D2]/30 dark:border-sky-400 dark:bg-sky-950/40'
                    : selected
                    ? 'border-[#3085D2] bg-[#EFF6FF]/85 shadow-sm ring-2 ring-[#3085D2]/20 dark:border-sky-400 dark:bg-sky-950/35'
                    : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-sky-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      selected
                        ? 'bg-[#3085D2] text-white'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    0{idx + 1}
                  </span>
                  {isRunningThis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3085D2]" />
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                        st.status === 'warn'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                          : isDoneThis || !runningPipeline
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                      }`}
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {st.status === 'warn' ? 'Repaired' : 'Pass'}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 text-xs font-semibold leading-snug text-slate-900 dark:text-white">
                  {st.title}
                </div>

                <div className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                  {spec?.qaPassRate ?? '100% pass'}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2 font-mono text-[10px] tabular-nums text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="truncate pr-1">{st.records.split('·')[0]}</span>
                  <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-300">
                    {st.latency}
                  </span>
                </div>

                {idx < pipelineStages.length - 1 && (
                  <span className="pointer-events-none absolute -right-3.5 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-[#3085D2] shadow-xs dark:border-slate-700 dark:bg-slate-900 lg:flex">
                    <ArrowRight className="h-3 w-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Inspector Split Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Structured Stage Detail Card */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {stageSpec.qaPassRate}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Latency {selectedStage.latency}
            </span>
          </div>

          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            {selectedStage.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {selectedStage.detail}
          </p>

          {/* Row Counts & QA Summary */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Row Throughput
              </div>
              <div className="mt-1 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                {stageSpec.rowCountSummary}
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                QA Pass Rate
              </div>
              <div className="mt-1 font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {stageSpec.qaPassRate}
              </div>
            </div>
          </div>

          {/* Exact Input / Output Files */}
          <div className="mt-4 space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-start gap-2 text-[11px]">
              <FileSpreadsheet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3085D2]" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Input Artifact
                </div>
                <div className="break-all font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                  {stageSpec.inputFile}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 border-t border-slate-200/70 pt-2 text-[11px] dark:border-slate-800">
              <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Output Artifact
                </div>
                <div className="break-all font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200">
                  {stageSpec.outputFile}
                </div>
              </div>
            </div>
          </div>

          {/* Stage Cleaning / Validation Rules */}
          <div className="mt-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Deterministic Rules Executed
            </div>
            <ul className="mt-2 space-y-1.5">
              {stageSpec.cleaningRules.map((rule) => (
                <li
                  key={rule}
                  className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3085D2]" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: Before -> After Data Repair Preview Table */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-7">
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
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Field Data Completeness Waterfall (WorldVeg + N = {truth.farm.planted_blocks} DNTY Planted Blocks)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Observation coverage across phenological stages explaining Model 2 (N = {truth.external_benchmarks.model2_early_fruits.sample_n}, ext. ref) and live Stage 8 packhouse tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('blocks', 'stage8')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#3085D2]/30 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#256DB0] transition-colors hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300"
          >
            Log Stage 8 Weigh-Ins ({stage8Metrics.weighedCount}/{truth.farm.planted_blocks})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {[
            {
              stage: 'WorldVeg Reference Trials (Models 1 & 3, ext.)',
              countLabel: `${truth.external_benchmarks.model3_tuned_extra_trees.sample_n} / ${truth.external_benchmarks.model3_tuned_extra_trees.sample_n} plots`,
              pct: 100,
              barColor: 'bg-[#3085D2]',
              note: 'External benchmark dataset (not bundled in repo)',
            },
            {
              stage: '7-DAT Transplant Survival',
              countLabel: `${truth.farm.planted_blocks} / ${truth.farm.planted_blocks} blocks`,
              pct: 100,
              barColor: 'bg-emerald-500',
              note: `Complete planted estate coverage (${truth.farm.planted_area_ha.toFixed(2)} ha)`,
            },
            {
              stage: '30-DAT Plant Vigor Score',
              countLabel: `89 / ${truth.farm.planted_blocks} blocks`,
              pct: 91,
              barColor: 'bg-emerald-500',
              note: '9 blocks imputed via zone median',
            },
            {
              stage: '30-DAT Plant Height & Canopy',
              countLabel: `88 / ${truth.farm.planted_blocks} blocks`,
              pct: 90,
              barColor: 'bg-emerald-500',
              note: 'Primary early vegetative inputs to Model 2',
            },
            {
              stage: '60-DAT Marketable Fruits / Plant',
              countLabel: `${truth.external_benchmarks.model2_early_fruits.sample_n} / ${truth.farm.planted_blocks} blocks`,
              pct: 67,
              barColor: 'bg-amber-500',
              note: `Model 2 subset (N=${truth.external_benchmarks.model2_early_fruits.sample_n} + NASA POWER, ext. ref)`,
            },
            {
              stage: '75-DAT Fruit Length & Geometry',
              countLabel: `45 / ${truth.farm.planted_blocks} blocks`,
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
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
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
                      ? 'bg-white text-[#256DB0] shadow-xs dark:bg-slate-700 dark:text-sky-300'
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
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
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
