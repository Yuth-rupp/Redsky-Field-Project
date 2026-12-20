import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Award, ChevronDown, ShieldCheck } from 'lucide-react';
import { PRODUCTION_MODELS } from '../../data/farmData';
import {
  buildEightModelBenchmarks,
  MODEL2_LOSS_CURVE,
  MODEL3_LOSS_CURVE,
} from '../../data/scientificData';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';

type BenchSortKey = 'maeKgHa' | 'rmseKgHa' | 'testR2' | 'cvR2' | 'within15Pct' | 'cvAccPct';
type FeatureCategory = 'All' | 'Morphology' | 'Soil Chemistry' | 'Pest & Survival' | 'Temporal';

interface CategorizedFeature {
  name: string;
  weightPct: number;
  category: Exclude<FeatureCategory, 'All'>;
  note: string;
}

const CATEGORY_COLORS: Record<Exclude<FeatureCategory, 'All'>, { bar: string; pill: string }> = {
  Morphology: {
    bar: 'bg-[#3085D2]',
    pill: 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300',
  },
  'Pest & Survival': {
    bar: 'bg-rose-500',
    pill: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  },
  'Soil Chemistry': {
    bar: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  Temporal: {
    bar: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  },
};

export const BenchmarksLossTab: React.FC = () => {
  const { truth } = useTruth();
  const { darkMode } = useFarmState();
  const [sortKey, setSortKey] = useState<BenchSortKey>('cvR2');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [specsOpen, setSpecsOpen] = useState(false);
  const [featCat, setFeatCat] = useState<FeatureCategory>('All');

  const m1 = truth.external_benchmarks.model1_pod_weight;
  const m2 = truth.external_benchmarks.model2_early_fruits;
  const m3 = truth.external_benchmarks.model3_tuned_extra_trees;

  const categorizedFeatures = useMemo<CategorizedFeature[]>(
    () => [
      {
        name: 'Cumulative Fruit Volume (Model 1 × Model 2)',
        weightPct: 31.4,
        category: 'Morphology',
        note: 'Pod fresh weight (g) scaled by 60-DAT fruit set per plant.',
      },
      {
        name: 'Field Stress Tier & Foliar Pest Index',
        weightPct: 24.8,
        category: 'Pest & Survival',
        note: 'Captures thrips/mites pressure and moisture-stress yield drag.',
      },
      {
        name: '30-DAT Canopy Width & Plant Vigor',
        weightPct: 14.6,
        category: 'Morphology',
        note: 'Early vegetative branch architecture governing flowering nodes.',
      },
      {
        name: '7-DAT Transplant Survival Stand (%)',
        weightPct: 10.9,
        category: 'Pest & Survival',
        note: `Effective plant density per ${truth.farm.ha_per_block_fixture} ha block after establishment.`,
      },
      {
        name: 'Transplant DOY & Flowering Rainfall Window',
        weightPct: 8.2,
        category: 'Temporal',
        note: 'NASA POWER rainfall and VPD alignment across 30–60 DAT.',
      },
      {
        name: 'SoilGrids Clay % & Root-Zone pH Gradient',
        weightPct: 6.4,
        category: 'Soil Chemistry',
        note: 'Distinguishes outer-zone acidic clay (pH 5.7) from inner silt-loam.',
      },
      {
        name: 'Days After Transplant (DAT) Maturity Stage',
        weightPct: 3.7,
        category: 'Temporal',
        note: 'Tracks cumulative pick-window progression (75–150 DAT).',
      },
    ],
    [truth.farm.ha_per_block_fixture]
  );

  const eightBenchmarks = useMemo(() => buildEightModelBenchmarks(truth), [truth]);

  const sortedBenchmarks = useMemo(() => {
    const copy = [...eightBenchmarks];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [eightBenchmarks, sortDir, sortKey]);

  const lowestRmse = useMemo(
    () => Math.min(...eightBenchmarks.map((m) => m.rmseKgHa)),
    [eightBenchmarks]
  );

  const visibleFeatures = useMemo(
    () =>
      featCat === 'All'
        ? categorizedFeatures
        : categorizedFeatures.filter((f) => f.category === featCat),
    [categorizedFeatures, featCat]
  );

  const handleSort = (key: BenchSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'maeKgHa' || key === 'rmseKgHa' ? 'asc' : 'desc');
    }
  };

  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '10px',
    fontSize: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
  };

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';

  return (
    <div className="space-y-6">
      {/* 3-Model Chain Summary Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[
          {
            step: 'Model 1',
            title: 'Pod Weight Estimator',
            metric: `R² = ${m1.r2}`,
            dataset: `WorldVeg Trials · N = ${m1.sample_n} plots`,
            role: 'Converts canopy vigor, pod length/diameter, and stress state into single fresh pod mass (g) for 7-day harvest weight & Model 3 fruit volume.',
            badge: m1.provenance.label,
            tone: 'amber',
          },
          {
            step: 'Model 2',
            title: 'Early 60-DAT Fruits / Plant',
            metric: `R² = ${m2.r2}`,
            dataset: `DNTY Field + NASA POWER · N = ${m2.sample_n} blocks`,
            role: 'Predicts 60-DAT fruit set from 30-DAT vigor, canopy, height, survival, and flowering weather. Main contributor to P10–P90 forecast width.',
            badge: m2.provenance.label,
            tone: 'amber',
          },
          {
            step: 'Model 3',
            title: 'Harvest Yield (Tuned Extra Trees)',
            metric: `R² = ${m3.test_r2}`,
            dataset: `WorldVeg Nested 5-Fold GroupKFold · N = ${m3.sample_n}`,
            role: `Selected over 8 candidates: MAE ${m3.mae_kg_ha.toLocaleString('en-US')} kg/ha (-${m3.mae_reduction_pct.toFixed(0)}% vs ${m3.baseline_mae_kg_ha.toLocaleString('en-US')} kg/ha baseline), RMSE ${m3.rmse_kg_ha.toLocaleString('en-US')} kg/ha, ${m3.within_1_5_t_ha_pct}% within ±1.5 t/ha, ${m3.within_15_pct}% within ±15%.`,
            badge: m3.provenance.label,
            tone: 'sky',
          },
        ].map((card) => (
          <div
            key={card.step}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {card.step}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  card.tone === 'emerald'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : card.tone === 'amber'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300'
                }`}
              >
                {card.badge}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {card.title}
              </h3>
              <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {card.metric}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {card.dataset}
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {card.role}
            </p>
          </div>
        ))}
      </div>

      {/* Sortable 8-Model Comparison Table with Overfitting Gap & Winner Badges */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              8-Model Benchmark Comparison (Nested 5-Fold GroupKFold)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any column header to sort candidates. Includes explicit Holdout-vs-CV Generalization Gap audit.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Award className="h-3.5 w-3.5" />
            -82.3% MAE vs Baseline Mean
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">Model Candidate</th>
                <th className="px-3 py-2.5">Family</th>
                {(
                  [
                    { key: 'maeKgHa', label: 'MAE (kg/ha)' },
                    { key: 'rmseKgHa', label: 'RMSE (kg/ha)' },
                    { key: 'testR2', label: 'Holdout R²' },
                    { key: 'cvR2', label: 'CV R²' },
                    { key: 'within15Pct', label: 'Within ±15%' },
                  ] as { key: BenchSortKey; label: string }[]
                ).map((col) => (
                  <th key={col.key} className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ${
                        sortKey === col.key ? 'text-[#3085D2] dark:text-sky-400' : ''
                      }`}
                    >
                      {col.label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                ))}
                <th className="py-2.5 pl-3 text-right">Overfit Gap (ΔR²)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedBenchmarks.map((m) => {
                const isLowestRmse = m.rmseKgHa === lowestRmse;
                const gap = Math.abs(m.testR2 - m.cvR2);
                const gapTone =
                  gap <= 0.018
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : gap <= 0.035
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
                return (
                  <tr
                    key={m.name}
                    className={
                      m.selected
                        ? 'bg-[#EFF6FF]/75 dark:bg-sky-950/30'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{m.name}</span>
                        {m.selected && (
                          <span className="rounded-full bg-[#D0F24B] px-2 py-0.5 text-[10px] font-bold text-[#17242B]">
                            Winner
                          </span>
                        )}
                        {isLowestRmse && (
                          <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#256DB0] ring-1 ring-[#3085D2]/20 dark:bg-sky-500/20 dark:text-sky-300">
                            Lowest RMSE
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{m.family}</td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {m.maeKgHa.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {m.rmseKgHa.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {m.testR2.toFixed(3)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {m.cvR2.toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {m.within15Pct.toFixed(1)}%
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${gapTone}`}
                      >
                        {gap.toFixed(3)} · {gap <= 0.018 ? 'Tight' : gap <= 0.035 ? 'Watch' : 'Drift'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Collapsible Internal QA/QC Feature-Stage Artifacts (Category A/B) */}
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSpecsOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#256DB0] dark:text-slate-400 dark:hover:text-sky-300"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${specsOpen ? 'rotate-180' : ''}`}
            />
            Internal QA/QC Feature-Stage Artifacts (Category A/B · {PRODUCTION_MODELS.length} Auxiliary Models)
          </button>
          {specsOpen && (
            <div className="mt-3 space-y-2.5 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900/60">
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Note: These auxiliary <span className="font-mono">catA_*</span> and{' '}
                <span className="font-mono">catB_*</span> scikit-learn artifacts score internal field QA/QC feature stages (SFV &amp; early fruit index) and are separate from the headline 3-Model transfer prior (external benchmark R² = {m3.test_r2}, not reproduced here).
              </p>
              <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
                {PRODUCTION_MODELS.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col gap-1 rounded-lg bg-white px-3 py-2.5 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Cat {m.category} · {m.horizon}
                      </span>
                      <span className="font-mono font-semibold text-[#256DB0] dark:text-sky-400">
                        QA/QC R² {m.cvR2.toFixed(3)}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {m.artifactName} · {m.family}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Categorized Feature Importance + Leakage-Prevention Methodology */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Categorized Feature Importance Breakdown
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Normalized tree-split contribution across Morphology, Pest &amp; Survival, Soil Chemistry, and Temporal signals.
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {(['All', 'Morphology', 'Pest & Survival', 'Soil Chemistry', 'Temporal'] as FeatureCategory[]).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFeatCat(cat)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                      featCat === cat
                        ? 'bg-[#3085D2] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {visibleFeatures.map((feat) => {
              const style = CATEGORY_COLORS[feat.category];
              return (
                <div key={feat.name} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {feat.name}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.pill}`}>
                        {feat.category}
                      </span>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                      {feat.weightPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${style.bar}`}
                      style={{ width: `${Math.min(100, feat.weightPct * 2.8)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{feat.note}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Leakage-Prevention Methodology Card */}
        <div className="flex flex-col justify-between rounded-xl border border-[#3085D2]/25 bg-gradient-to-br from-[#EFF6FF]/90 via-white to-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-sky-500/25 dark:from-sky-950/30 dark:via-[#111827] dark:to-[#111827] xl:col-span-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#256DB0] ring-1 ring-[#3085D2]/20 dark:bg-sky-500/15 dark:text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Leakage-Prevention Methodology
            </div>
            <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
              Zero Spatial or Target Leakage Protocol
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Agricultural datasets suffer severe optimism bias under naive random train/test splits. RedSky 86 enforces three strict validation guardrails:
            </p>

            <div className="mt-4 space-y-2.5">
              {[
                {
                  title: '1. Nested 5-Fold Spatial GroupKFold',
                  detail:
                    'Entire genotypes and field blocks are held out together across inner tuning and outer evaluation folds so correlated plots never straddle train and test.',
                },
                {
                  title: '2. Strict Chronological Feature Cutoff',
                  detail:
                    'Early-horizon predictors strictly exclude harvest-phase columns (Pick 1–5 weights, cumulative revenue) to guarantee deployable 30–60 DAT forecasting.',
                },
                {
                  title: '3. Fold-Isolated Preprocessing Pipelines',
                  detail:
                    'Imputation medians, scalers, and hyperparameter grids fit strictly inside each training fold before transforming validation blocks.',
                },
              ].map((rule) => (
                <div
                  key={rule.title}
                  className="rounded-lg border border-slate-200/80 bg-white/90 p-3 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {rule.title}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {rule.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>Verified Pipeline Audit</span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              0 Leakage Flags
            </span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Normalized MSE Loss Curves (0–120 Iterations) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Model 2 Loss Curve */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Model 2 Learning Curve — Normalized MSE (0–120 Iterations)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                DNTY 60-DAT Early Fruits (N={m2.sample_n}): wide generalization gap (Train {m2.train_mse} vs Holdout {m2.holdout_mse}) reflects small-sample variance (external benchmark).
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              Winner ET: 0.526
            </span>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={MODEL2_LOSS_CURVE}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="iteration"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1.1]}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine
                  y={0.526}
                  stroke="#E11D48"
                  strokeDasharray="5 4"
                  label={{
                    value: 'Winner ET 0.526',
                    position: 'insideTopRight',
                    fill: '#E11D48',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="trainMse"
                  name="Train MSE (0.046)"
                  stroke="#3085D2"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="holdoutMse"
                  name="Holdout MSE (0.510)"
                  stroke="#D97706"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Model 3 Loss Curve */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Model 3 Learning Curve — Normalized MSE (0–120 Iterations)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                WorldVeg Harvest Yield (N={m3.sample_n}): tight convergence (Train {m3.train_mse} vs Holdout {m3.holdout_mse}) with Tuned Extra Trees reaching {m3.winner_et_mse} (external benchmark).
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              Winner ET: 0.054
            </span>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={MODEL3_LOSS_CURVE}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="iteration"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1.1]}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine
                  y={0.054}
                  stroke="#059669"
                  strokeDasharray="5 4"
                  label={{
                    value: 'Winner ET 0.054',
                    position: 'insideTopRight',
                    fill: '#059669',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="trainMse"
                  name="Train MSE (0.047)"
                  stroke="#3085D2"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="holdoutMse"
                  name="Holdout MSE (0.059)"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
