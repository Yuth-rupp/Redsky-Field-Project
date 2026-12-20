import React, { useMemo, useRef } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  Database,
  DollarSign,
  Scale,
  X,
} from 'lucide-react';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTruth } from '../lib/useTruth';

export const ArchitectureModal: React.FC = () => {
  const { architectureModalOpen, setArchitectureModalOpen, navigateTo } = useFarmState();
  const { truth } = useTruth();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, architectureModalOpen, () => setArchitectureModalOpen(false));

  const architectureSteps = useMemo(
    () => [
      {
        step: '01',
        title: 'Raw QA/QC & Climate Ingestion',
        subtitle: `${truth.data_quality.raw_cells_scanned.toLocaleString('en-US')} cells audited · ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} anomalies repaired · NASA POWER + SoilGrids`,
        icon: Database,
        points: [
          `Deterministic ${truth.data_quality.rules_count}-rule pipeline normalizes ${truth.data_quality.raw_rows_scanned} raw field sheet rows into ${truth.farm.mapped_blocks} mapped blocks (${truth.farm.planted_blocks} planted across ${truth.farm.planted_area_ha.toFixed(2)} ha + ${truth.farm.idle_blocks} unplanted reserve).`,
          'Repairs year-1900 pest dates, off-by-one formulas, #REF! errors, and 20-vs-50 fruit sampling mismatches.',
          'Joins Open-Meteo live weather, NASA POWER historical/DOY climatology, SoilGrids 0–30 cm, and MAFF/DSSA soil lab chemistry.',
        ],
        targetWs: 'data' as const,
        targetSub: 'pipeline',
        cta: 'Inspect Data Pipeline',
      },
      {
        step: '02',
        title: 'Forecast Reconciliation & Chained Inference',
        subtitle: `Local ${truth.reconciliation.local_method.tonnes_base.toLocaleString('en-US')} t vs. Transfer Prior ${truth.reconciliation.transfer_method.tonnes_p50.toLocaleString('en-US')} t (ext. benchmark)`,
        icon: BrainCircuit,
        points: [
          `External benchmark chain: Model 1 (R² ${truth.external_benchmarks.model1_pod_weight.r2}) → Model 2 (R² ${truth.external_benchmarks.model2_early_fruits.r2}) → Model 3 Tuned Extra Trees (R² ${truth.external_benchmarks.model3_tuned_extra_trees.test_r2}, CV R² ${truth.external_benchmarks.model3_tuned_extra_trees.cv_r2}, MAE ${truth.external_benchmarks.model3_tuned_extra_trees.mae_kg_ha.toLocaleString('en-US')} kg/ha — not reproduced here).`,
          `Transfer prior totals ${truth.reconciliation.transfer_method.tonnes_p50} t (${truth.reconciliation.transfer_method.tonnes_p10}–${truth.reconciliation.transfer_method.tonnes_p90} t, ${truth.reconciliation.transfer_method.mean_t_ha} t/ha) vs local decomposed ${truth.reconciliation.local_method.tonnes_base.toLocaleString('en-US')} t (${truth.reconciliation.local_method.mean_t_ha} t/ha).`,
          `Reconciled 50/50 baseline: ${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t P50 (${truth.reconciliation.reconciled.p10_tonnes.toLocaleString('en-US')}–${truth.reconciliation.reconciled.p90_tonnes.toLocaleString('en-US')} t union envelope).`,
        ],
        targetWs: 'ml' as const,
        targetSub: 'reconciliation',
        cta: 'Open Forecast Reconciliation',
      },
      {
        step: '03',
        title: 'Cashflow Stress & Stage 8 Calibration',
        subtitle: 'Risk-adjusted treasury + Packhouse scale verification loop',
        icon: DollarSign,
        points: [
          'Maps P10 Cautious, P50 Median, and P90 Optimistic harvest curves into 10-month working-capital cashflow, break-even pricing, and 5×5 sensitivity.',
          `Integrates ${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t avoided Lime & Super-P input savings from DSSA soil lab evidence.`,
          `Stage 8 Harvest Verification tracks packhouse weigh-ins (0/${truth.farm.planted_blocks} baseline → target ≥30 blocks) against frozen P10–P90 bands to drive local retraining.`,
        ],
        targetWs: 'blocks' as const,
        targetSub: 'stage8',
        cta: 'Open Stage 8 Verification',
      },
    ],
    [truth]
  );

  if (!architectureModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={() => setArchitectureModalOpen(false)}
    >
      <div
        ref={dialogRef}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="How Red Sky 86 Decision Intelligence Works"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              System Architecture Overview
            </div>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              How Red Sky 86 Decision Intelligence Works
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              End-to-end agritech workflow from raw Damnak Troyoeung (DNTY) field logs to P10–P90 financial stress testing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setArchitectureModalOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close system architecture modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {architectureSteps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                        STEP {item.step}
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-2xs dark:bg-slate-800 dark:text-slate-200">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.points.map((pt, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-500" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setArchitectureModalOpen(false);
                      navigateTo(item.targetWs, item.targetSub);
                    }}
                    className="mt-4 inline-flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-rose-500/50"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-100">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Scientific Transparency:</strong> External WorldVeg trial accuracy (reported R² {truth.external_benchmarks.model3_tuned_extra_trees.test_r2}, not reproduced here) has not yet been locally verified until Stage 8 packhouse scale weights arrive (baseline 0 / {truth.farm.planted_blocks} weighed).
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setArchitectureModalOpen(false);
                navigateTo('ml', 'reality');
              }}
              className="font-semibold text-amber-900 underline hover:opacity-80 dark:text-amber-300"
            >
              Read Reality Check
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
