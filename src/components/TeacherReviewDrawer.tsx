import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  FileText,
  FlaskConical,
  GraduationCap,
  RotateCcw,
  X,
} from 'lucide-react';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatUsd } from '../utils/calculations';

interface ReviewStep {
  id: string;
  number: string;
  weight: string;
  title: string;
  plainSummary: string;
  evidenceLine: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

const STORAGE_KEY = 'rs86_teacher_review_checks';

export const TeacherReviewDrawer: React.FC = () => {
  const { truth } = useTruth();
  const {
    teacherGuideOpen,
    setTeacherGuideOpen,
    navigateTo,
    setExecutiveBriefOpen,
    loadSampleStage8Batch,
    exportWorkspaceSnapshot,
    cashflow,
    stage8Metrics,
    weather,
  } = useFarmState();

  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, teacherGuideOpen, () => setTeacherGuideOpen(false));

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // ignore
    }
  }, [checkedIds]);

  if (!teacherGuideOpen) return null;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jump = (fn: () => void) => {
    fn();
    setTeacherGuideOpen(false);
  };

  const steps: ReviewStep[] = [
    {
      id: 'step-qaqc',
      number: '01',
      weight: 'Data Engineering · 20%',
      title: 'Field QA/QC Audit & Lineage Pipeline',
      plainSummary:
        `Verifies how ${truth.data_quality.raw_rows_scanned} raw agronomy workbook rows are normalized into ${truth.farm.mapped_blocks} mapped DNTY estate blocks (${truth.farm.planted_blocks} planted across ${truth.farm.planted_area_ha.toFixed(2)} ha + ${truth.farm.idle_blocks} idle reserve) with ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} audited anomaly repairs and ${truth.data_quality.duplicate_records} duplicates.`,
      evidenceLine: `${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% post-clean completeness · ${truth.data_quality.rules_count} validation rules · interactive CSV/Excel import`,
      primaryLabel: 'Inspect 6-Stage Pipeline',
      onPrimary: () => jump(() => navigateTo('data', 'pipeline')),
      secondaryLabel: 'Data & Snapshots',
      onSecondary: () => jump(() => navigateTo('data', 'sync-exports')),
    },
    {
      id: 'step-ml',
      number: '02',
      weight: 'Machine Learning · 25%',
      title: 'Forecast Reconciliation & 3-Model Uncertainty',
      plainSummary:
        `Reconciles local decomposed volume (${truth.reconciliation.local_method.tonnes_base.toLocaleString('en-US')} t) against the external WorldVeg transfer prior (${truth.reconciliation.transfer_method.tonnes_p50} t; reported R² ${truth.external_benchmarks.model3_tuned_extra_trees.test_r2}, CV R² ${truth.external_benchmarks.model3_tuned_extra_trees.cv_r2} — external benchmark, not reproduced here).`,
      evidenceLine: `Reconciled P50 ${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t (${truth.reconciliation.reconciled.p10_tonnes.toLocaleString('en-US')}–${truth.reconciliation.reconciled.p90_tonnes.toLocaleString('en-US')} t union band) · MAE ${truth.external_benchmarks.model3_tuned_extra_trees.mae_kg_ha.toLocaleString('en-US')} kg/ha (ext. ref)`,
      primaryLabel: 'Forecast Reconciliation',
      onPrimary: () => jump(() => navigateTo('ml', 'reconciliation')),
      secondaryLabel: '8-Model Benchmarks',
      onSecondary: () => jump(() => navigateTo('ml', 'benchmarks')),
    },
    {
      id: 'step-soil',
      number: '03',
      weight: 'Agronomy & Spatial · 15%',
      title: 'DSSA Soil Lab, SoilGrids & Open-Meteo Risk',
      plainSummary:
        `Contrasts inner-zone DSSA lab soil chemistry (avoiding ${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t of excess Lime & Super-P) against SoilGrids 250m outer-zone acidity/clay drainage hazards (Zones 8 & 10) and live Open-Meteo Pursat weather.`,
      evidenceLine: `Soil savings +${formatUsd(cashflow.totals.soilSavingsUsd, true)} · Live site ${weather.current.tempC}°C / ${weather.current.humidityPct}% RH`,
      primaryLabel: 'Soil Lab Diagnostics',
      onPrimary: () => jump(() => navigateTo('ml', 'diagnostics')),
      secondaryLabel: 'Spatial Map & Weather',
      onSecondary: () => jump(() => navigateTo('executive', 'spatial')),
    },
    {
      id: 'step-stage8',
      number: '04',
      weight: 'Model Calibration · 20%',
      title: 'Stage 8 Packhouse Harvest Verification',
      plainSummary:
        'Tests post-harvest accountability by comparing real packhouse scale weights against frozen pre-harvest P10–P90 block forecasts, computing live MAE, bias, and interval coverage.',
      evidenceLine: `${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted} blocks weighed · Supports .json workspace snapshots`,
      primaryLabel: 'Open Stage 8 Tracker',
      onPrimary: () => jump(() => navigateTo('blocks', 'stage8')),
      secondaryLabel: 'Load 12-Block Sample',
      onSecondary: () =>
        jump(() => {
          loadSampleStage8Batch();
          navigateTo('blocks', 'stage8');
        }),
    },
    {
      id: 'step-finance',
      number: '05',
      weight: 'Decision Impact · 20%',
      title: 'P10–P90 Cashflow Stress & Executive Brief',
      plainSummary:
        'Translates agronomic uncertainty directly into working capital troughs, break-even farm-gate prices, credit-term sensitivity, scientific reality-check caveats, and a print-ready boardroom PDF brief.',
      evidenceLine: `Net ${formatUsd(cashflow.totals.netCashflowUsd, true)} · Break-even $${cashflow.totals.breakEvenPriceKg.toFixed(2)}/kg · Payback ${cashflow.totals.paybackMonth}`,
      primaryLabel: 'Open Stress Engine',
      onPrimary: () => jump(() => navigateTo('cashflow', 'simulator')),
      secondaryLabel: 'Preview Print Brief',
      onSecondary: () => jump(() => setExecutiveBriefOpen(true)),
    },
  ];

  const completedCount = steps.filter((s) => checkedIds[s.id]).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={() => setTeacherGuideOpen(false)}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0D1422]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Teacher Review Guide"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Academic &amp; Portfolio Evaluation
              </div>
              <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                Teacher Review Guide (5-Step Walkthrough)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Verify methodology, scientific honesty, ML validation, and financial stress testing in 5 minutes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTeacherGuideOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close Teacher Review Guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Strip */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Evaluation Progress
            </span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
              {completedCount} / {steps.length} verified ({progressPct}%)
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Zero synthetic sensor drift</span>
            <span aria-hidden="true">·</span>
            <span>Real Open-Meteo Pursat feed</span>
            <span aria-hidden="true">·</span>
            <span>Standalone verified DNTY baseline</span>
          </div>
        </div>

        {/* 5-Step Checklist Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-5">
          {steps.map((step) => {
            const done = Boolean(checkedIds[step.id]);
            return (
              <div
                key={step.id}
                className={`rounded-xl border p-4 transition-colors ${
                  done
                    ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-950/15'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {step.number}.
                      </span>
                      <span>{step.weight}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCheck(step.id)}
                    aria-pressed={done}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      done
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    {done ? 'Reviewed' : 'Mark Done'}
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {step.plainSummary}
                </p>

                <div className="mt-2.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {step.evidenceLine}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={step.onPrimary}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                  >
                    <span>{step.primaryLabel}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  {step.secondaryLabel && step.onSecondary && (
                    <button
                      type="button"
                      onClick={step.onSecondary}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {step.secondaryLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Scientific Honesty & Reality Check Quick Link */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <FlaskConical className="h-4 w-4 text-amber-500" />
                Scientific Caveats &amp; Limitations
              </div>
              <button
                type="button"
                onClick={() => jump(() => navigateTo('ml', 'reality'))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                Read Reality Check
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Model 2 is reported on {truth.external_benchmarks.model2_early_fruits.sample_n} DNTY plots (external benchmark R² {truth.external_benchmarks.model2_early_fruits.r2}, not reproduced here); pre-harvest forecasts carry the widened P10–P90 union envelope until Stage 8 packhouse scale logs are entered.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportWorkspaceSnapshot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export .json Snapshot
            </button>
            <button
              type="button"
              onClick={() => jump(() => setExecutiveBriefOpen(true))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileText className="h-3.5 w-3.5" />
              Print Brief
            </button>
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => setCheckedIds({})}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
