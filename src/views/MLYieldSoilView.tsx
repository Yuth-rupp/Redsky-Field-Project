import React, { useMemo, useState } from 'react';
import {
  Beaker,
  CheckCircle2,
  Cpu,
  Lightbulb,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HelpPopover } from '../components/HelpPopover';
import {
  CV_METRICS,
  FEATURE_IMPORTANCE,
  SOIL_LAB_EVIDENCE,
} from '../data/farmData';
import type { DensityMode, ViewMode } from '../data/farmTypes';
import { apiClient, type PredictResponse } from '../services/apiClient';
import { formatUsd, simulateWhatIfYield } from '../utils/calculations';

interface MLYieldSoilViewProps {
  viewMode: ViewMode;
  darkMode: boolean;
  density: DensityMode;
  blendedGrossPriceKg: number;
  soilAdjusted: boolean;
  onToggleSoilAdjusted: () => void;
  apiUrl: string;
  isLiveConnected: boolean;
  onNotify: (title: string, description: string, tone: 'postgresql' | 'local' | 'info') => void;
}

const DEFAULT_SIM = {
  category: 'A' as 'A' | 'B',
  areaHa: 10.62, // Zone 9 scale
  survivalPct: 90,
  youngFruitsPerPlant: 24,
  trueToTypePct: 88,
  fruitLengthMm: 66,
  fruitDiameterMm: 10.2,
};

export const MLYieldSoilView: React.FC<MLYieldSoilViewProps> = ({
  viewMode,
  darkMode,
  density,
  blendedGrossPriceKg,
  soilAdjusted,
  onToggleSoilAdjusted,
  apiUrl,
  isLiveConnected,
  onNotify,
}) => {
  const [sim, setSim] = useState(DEFAULT_SIM);
  const [apiOverride, setApiOverride] = useState<PredictResponse | null>(null);
  const [predicting, setPredicting] = useState(false);

  const localOutput = useMemo(
    () =>
      simulateWhatIfYield({
        ...sim,
        density,
        blendedGrossPriceKg,
      }),
    [sim, density, blendedGrossPriceKg]
  );

  const output = useMemo(() => {
    if (!apiOverride) return localOutput;
    return {
      ...localOutput,
      mktFruitsPerPlant: apiOverride.mkt_fruits_per_plant ?? localOutput.mktFruitsPerPlant,
      singleFruitVolCm3: apiOverride.single_fruit_vol_cm3 ?? localOutput.singleFruitVolCm3,
      yriPct: apiOverride.yri_pct ?? localOutput.yriPct,
      predictedHarvestTonnes: apiOverride.predicted_harvest_tonnes ?? localOutput.predictedHarvestTonnes,
      estimatedNetProfitUsd: apiOverride.estimated_net_profit_usd ?? localOutput.estimatedNetProfitUsd,
    };
  }, [localOutput, apiOverride]);

  const handleRunLiveInference = async () => {
    setPredicting(true);
    const res = await apiClient.postPredict(
      {
        category: sim.category,
        area_ha: sim.areaHa,
        survival_pct: sim.survivalPct,
        young_fruits_per_plant: sim.youngFruitsPerPlant,
        true_to_type_pct: sim.trueToTypePct,
        fruit_length_mm: sim.fruitLengthMm,
        fruit_diameter_mm: sim.fruitDiameterMm,
        density,
      },
      apiUrl
    );
    if (res.ok && res.data) {
      setApiOverride(res.data);
      onNotify(
        'Saved to PostgreSQL',
        `Live ${sim.category === 'A' ? 'ExtraTrees' : 'RandomForest'} inference completed via POST /predict (${res.latencyMs ?? 0} ms).`,
        'postgresql'
      );
    } else {
      setApiOverride(null);
      onNotify(
        'Saved to Local Session',
        'FastAPI /predict unreachable — using verified browser yield engine.',
        'local'
      );
    }
    setPredicting(false);
  };

  const cvComparisonData = [
    {
      horizon: 'H3 Mid-Season (60 DAT)',
      catA: 0.9,
      catB: 0.995,
    },
    {
      horizon: 'H1 Early (Mkt Fruits)',
      catA: 0.478,
      catB: 0.583,
    },
    {
      horizon: 'H2 Early (0–45 DAT Vol)',
      catA: 0.236,
      catB: 0.452,
    },
  ];

  const soilComparisonData = [
    {
      input: 'Basal Lime',
      seedGuide: 95.4,
      soilAdjusted: 0,
    },
    {
      input: 'Super Phosphate',
      seedGuide: 34.7,
      soilAdjusted: 0,
    },
    {
      input: 'Urea + NPK + DAP + KCl',
      seedGuide: 118.4,
      soilAdjusted: 118.4,
    },
  ];

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Split-Screen Interactive What-If Yield Simulator */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-teal-400">
              <Sliders className="h-4 w-4" />
              <span>Interactive Agronomic What-If Lab</span>
            </div>
            <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              ML Yield &amp; Profit Simulator (Move Any Slider to Test Field Impact)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunLiveInference}
              disabled={predicting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3D2E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14533E] transition-colors disabled:opacity-60"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>
                {predicting
                  ? 'Running /predict...'
                  : isLiveConnected
                  ? 'Run Live ML API (/predict)'
                  : 'Test /predict Inference'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSim(DEFAULT_SIM);
                setApiOverride(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'ML What-If Yield Simulator',
                what: 'Lets you adjust field traits (survival, fruit set, fruit length & diameter) and immediately see predicted tonnage and profit.',
                why: 'Demonstrates which field interventions move the needle most—for instance, fruit diameter scales with D², meaning small pod-sizing gains drive huge tonnage.',
                action: 'Try sliding Fruit Diameter from 10 mm to 11.5 mm or lowering Survival to 78% (Zone 1) to compare profit swings.',
                technicalFormula: 'V_fruit = (π/12) × D² × L; YRI = (N_mkt × V_fruit) / 79.22 cm³; Harvest = Live_Plants × 1.55 × YRI',
              }}
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Panel: Interactive Agronomic Sliders */}
          <div className="lg:col-span-6 space-y-4">
            {/* Category & Quick Area Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                {(['A', 'B'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setApiOverride(null);
                      setSim((s) => ({ ...s, category: cat }));
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      sim.category === cat
                        ? 'bg-white text-[#0F3D2E] shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {cat === 'A' ? 'Category A · Odd Zones' : 'Category B · Even Zones'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                {[
                  { label: '1 Block', ha: 0.885 },
                  { label: '1 Zone', ha: 10.62 },
                  { label: '86.7 ha', ha: 86.73 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setApiOverride(null);
                      setSim((s) => ({ ...s, areaHa: preset.ha }));
                    }}
                    className={`rounded-md px-2 py-1 font-semibold transition-colors ${
                      Math.abs(sim.areaHa - preset.ha) < 0.1
                        ? 'bg-[#0F3D2E] text-white dark:bg-emerald-600'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            {[
              {
                key: 'areaHa' as const,
                label: 'Simulated Area',
                unit: 'ha',
                min: 0.88,
                max: 100,
                step: 0.25,
                rec: '0.885 ha/block · 86.73 ha active',
                val: sim.areaHa.toFixed(2),
              },
              {
                key: 'survivalPct' as const,
                label: '7-DAT Transplant Survival',
                unit: '%',
                min: 55,
                max: 100,
                step: 1,
                rec: 'Target ≥ 90% (Zone 1 is 77.9%)',
                val: `${sim.survivalPct}%`,
              },
              {
                key: 'youngFruitsPerPlant' as const,
                label: '60-DAT Young Fruits / Plant',
                unit: 'fruits',
                min: 5,
                max: 40,
                step: 0.5,
                rec: 'Optimal 20–32 (Zones 8/10 are 7.5)',
                val: sim.youngFruitsPerPlant.toFixed(1),
              },
              {
                key: 'trueToTypePct' as const,
                label: 'True-to-Type Shape Quality',
                unit: '%',
                min: 60,
                max: 100,
                step: 1,
                rec: 'Target ≥ 85% (20-fruit QA sample)',
                val: `${sim.trueToTypePct}%`,
              },
              {
                key: 'fruitLengthMm' as const,
                label: '75-DAT Fruit Length (L)',
                unit: 'mm',
                min: 45,
                max: 85,
                step: 1,
                rec: 'Red Sky 86 Guide: 65–78 mm',
                val: `${sim.fruitLengthMm} mm`,
              },
              {
                key: 'fruitDiameterMm' as const,
                label: '75-DAT Fruit Diameter (D)',
                unit: 'mm',
                min: 7.0,
                max: 14.0,
                step: 0.1,
                rec: 'Red Sky 86 Guide: 11.0–12.0 mm (V ∝ D²)',
                val: `${sim.fruitDiameterMm.toFixed(1)} mm`,
              },
            ].map((s) => (
              <div key={s.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{s.label}</span>
                  <span className="font-mono font-bold text-[#0F3D2E] tabular-nums dark:text-emerald-400">
                    {s.val}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={sim[s.key]}
                  onChange={(e) => {
                    setApiOverride(null);
                    setSim((prev) => ({ ...prev, [s.key]: parseFloat(e.target.value) }));
                  }}
                  className="ag-slider w-full"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                  <span>{s.min}</span>
                  <span className="text-slate-500 dark:text-slate-400">{s.rec}</span>
                  <span>{s.max}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Right Panel: Real-Time Calculated Outputs */}
          <div className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Live Decomposed ML Output ({density})
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {output.livePlants.toLocaleString()} live plants
                </span>
              </div>

              {/* Hero Predicted Harvest & Profit */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Predicted Harvest</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                    {output.predictedHarvestTonnes.toFixed(1)} t
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {(output.predictedHarvestTonnes / Math.max(sim.areaHa, 0.01)).toFixed(2)} t/ha · {output.kgPerPlant.toFixed(3)} kg/plt
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Estimated Net Profit</div>
                  <div
                    className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                      output.estimatedNetProfitUsd >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatUsd(output.estimatedNetProfitUsd)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {output.marginPct.toFixed(1)}% margin · Rev {formatUsd(output.estimatedRevenueUsd, true)}
                  </div>
                </div>
              </div>

              {/* Decomposed Biological Formula Strip */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Mkt Fruits (N_mkt)</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                    {output.mktFruitsPerPlant.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-slate-500">fruits / plant</div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Fruit Vol (V_fruit)</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#0D9488] tabular-nums dark:text-teal-400">
                    {output.singleFruitVolCm3.toFixed(2)} cm³
                  </div>
                  <div className="text-[10px] text-slate-500">(π/12) × D² × L</div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Yield Index (YRI)</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                    {output.yriPct.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-slate-500">vs. 79.2 cm³ ref</div>
                </div>
              </div>

              {viewMode === 'technical' && (
                <div className="mt-3 rounded-lg bg-slate-200/70 p-2.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Mkt_Vol = {output.mktFruitsPerPlant.toFixed(2)} × {output.singleFruitVolCm3.toFixed(2)} ={' '}
                  <span className="font-bold">{output.mktYieldVolCm3.toFixed(2)} cm³/plt</span> · Ref = 79.22 cm³
                </div>
              )}
            </div>

            {/* Plain-English Agronomic Recommendation */}
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-300">
                <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Agronomic Action Tip</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-800 dark:text-emerald-100">
                {output.topLeverTip}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Model Accuracy Proof Panel */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                5-Fold Cross-Validation Accuracy Proof (Cat A vs. Cat B)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Why Odd &amp; Even zones are modeled separately — and how 60-DAT fruit counts unlock R² ≥ 0.90
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'ML Model Accuracy Proof (5-Fold CV)',
                what: 'Shows out-of-sample R² accuracy across 3 prediction horizons for Odd Zones (ExtraTrees) and Even Zones (RandomForest).',
                why: 'Early 0–45 DAT estimates (H2) are directional placeholders before pods form. The moment 60-DAT fruit counts are recorded, accuracy jumps to R² = 0.900 (Cat A) and 0.995 (Cat B).',
                action: 'Trust H3 & Tier-0 blocks for bankable revenue budgets, and prioritize 60-DAT scouting for younger blocks.',
              }}
            />
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cvComparisonData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="horizon" tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                <YAxis domain={[0, 1]} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `R² ${v}`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number, name: string) => [
                    `R² = ${v.toFixed(3)}`,
                    name === 'catA' ? 'Cat A · Odd Zones (ExtraTrees)' : 'Cat B · Even Zones (RandomForest)',
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="catA" name="Cat A · Odd (ExtraTrees)" fill="#0F3D2E" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="catB" name="Cat B · Even (RandomForest)" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Category</th>
                  <th className="py-2 pr-3 font-semibold">Horizon</th>
                  <th className="py-2 pr-3 font-semibold">Algorithm</th>
                  <th className="py-2 pr-3 font-semibold text-right">5-Fold R²</th>
                  {viewMode === 'technical' && (
                    <th className="py-2 font-semibold text-right">MAE / RMSE</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {CV_METRICS.map((m) => (
                  <tr key={`${m.category}-${m.horizonShort}`}>
                    <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">
                      Cat {m.category} ({m.category === 'A' ? 'Odd' : 'Even'})
                    </td>
                    <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{m.horizonShort}</td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {m.algorithm}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-mono font-bold tabular-nums ${
                        m.cvR2 >= 0.9
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : m.cvR2 >= 0.45
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {m.cvR2.toFixed(3)}
                    </td>
                    {viewMode === 'technical' && (
                      <td className="py-2 text-right font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                        {m.cvMae.toFixed(2)} / {m.cvRmse.toFixed(2)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Plain-English Why Separate Models + Feature Importance */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Why Odd &amp; Even Zones Have Separate Models
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              In our estate layout, <span className="font-semibold text-slate-900 dark:text-white">Odd Zones (Cat A: 1, 3, 5, 7, 9)</span> and{' '}
              <span className="font-semibold text-slate-900 dark:text-white">Even Zones (Cat B: 2, 4, 6, 8, 10)</span> were transplanted on distinct schedules and show different fruit sizing patterns (Cat B pods average <span className="font-mono font-semibold">1.63 cm³</span> vs. Cat A <span className="font-mono font-semibold">1.46 cm³</span>). Modeling them separately prevents cross-zone bias and raises 60-DAT precision to <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">R² = 0.900–0.995</span>.
            </p>

            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Top Early-Season Yield Predictors (% Importance)
              </div>
              <div className="mt-3 space-y-2.5">
                {FEATURE_IMPORTANCE.slice(0, 6).map((f) => (
                  <div key={f.feature} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">
                        {viewMode === 'technical' ? f.feature : f.plainLabel}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        A: {f.catAPct}% · B: {f.catBPct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-[#0F3D2E] dark:bg-emerald-500" style={{ width: `${Math.min(100, f.catAPct * 2.5)}%` }} />
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-[#0D9488]" style={{ width: `${Math.min(100, f.catBPct)}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">Automatic Upgrade: </span>
            As soon as a block passes 60 DAT and scouts enter young fruit counts, its prediction automatically upgrades from H2 Early to H3 Mid-Season (<span className="font-mono font-semibold">R² ≥ 0.90</span>).
          </div>
        </div>
      </section>

      {/* MAFF/GDA Soil Lab Optimization Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Beaker className="h-4 w-4" />
              <span>MAFF / GDA Official Soil Lab Optimization (RUPP Lab #11/23)</span>
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              Seed Guide Prescription vs. Actual Soil Lab — $26,538 &amp; 130.1 t (-52.4%) Saved
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Fields A1 &amp; A2 tested at pH 7.11–7.16 (neutral-alkaline) and Available P 155–173 ppm (very high) — eliminating Lime &amp; Super-P while focusing spend on KCl &amp; foliar Ca(NO₃)₂
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSoilAdjusted}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                soilAdjusted
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{soilAdjusted ? 'Soil-Adjusted Active (-52.4%)' : 'Seed Guide Default (Click to Optimize)'}</span>
            </button>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'MAFF/GDA Soil Lab Optimization',
                what: 'Compares the generic seed packet fertilizer guide against what our actual Cambodian soil lab report says our land needs.',
                why: 'Generic guides assume acidic, low-phosphorus soil. Our soil already has pH 7.11–7.16 and 155–173 ppm P—cutting Lime & Super-P saves $26,538 and avoids micronutrient lockup.',
                action: 'Keep "Soil-Adjusted Active" turned on and schedule KCl + foliar Ca(NO₃)₂ sprays at 75–80+ DAT.',
              }}
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Tonnage Bar Comparison */}
          <div className="lg:col-span-5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Dry Fertilizer Tonnage across 86.73 ha (Tonnes)
            </div>
            <div className="mt-3 h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={soilComparisonData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="input" tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}t`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                      borderColor: darkMode ? '#334155' : '#e2e8f0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    formatter={(v: number, name: string) => [
                      `${v.toFixed(1)} tonnes`,
                      name === 'seedGuide' ? 'Generic Seed Guide' : 'Soil-Lab Adjusted',
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="seedGuide" name="Generic Seed Guide (248.5 t)" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={34} />
                  <Bar dataKey="soilAdjusted" name="Soil-Lab Adjusted (118.4 t)" fill="#0F3D2E" radius={[4, 4, 0, 0]} maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4 Lab Parameter Evidence Cards */}
          <div className="lg:col-span-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SOIL_LAB_EVIDENCE.map((item) => (
              <div
                key={item.param}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{item.param}</span>
                  <span
                    className={`text-[11px] font-bold ${
                      item.status === 'excess'
                        ? 'text-rose-700 dark:text-rose-400'
                        : item.status === 'priority'
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {item.status === 'excess'
                      ? 'Eliminate'
                      : item.status === 'priority'
                      ? 'Prioritize'
                      : 'Retain'}
                  </span>
                </div>
                <div className="mt-1.5 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                  A1: {item.a1} · A2: {item.a2}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.action}
                </p>
                <div className="mt-2 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  {item.saving}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
