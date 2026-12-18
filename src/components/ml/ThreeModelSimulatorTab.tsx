import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CloudSun,
  DollarSign,
  RotateCcw,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import {
  DEFAULT_SIMULATOR_INPUTS,
  SIMULATOR_PRESETS,
} from '../../data/scientificData';
import { useFarmState } from '../../hooks/useFarmState';
import { formatSignedUsd, formatUsd } from '../../utils/calculations';

interface ThreeModelSimulatorTabProps {
  onOpenBenchmarks: () => void;
}

export const ThreeModelSimulatorTab: React.FC<ThreeModelSimulatorTabProps> = ({
  onOpenBenchmarks,
}) => {
  const {
    simulatorInputs: inp,
    setSimulatorInputs: setInp,
    simulatorOutput: out,
    addToast,
  } = useFarmState();

  const applyPreset = (key: keyof typeof SIMULATOR_PRESETS) => {
    const preset = SIMULATOR_PRESETS[key];
    setInp({ ...preset.inputs });
    addToast('Simulator Preset Applied', `${preset.label} loaded into 3-model chain.`, 'info');
  };

  const rangeMax = Math.max(out.p90YieldKgHa * 1.08, 12000);
  const p10Pos = Math.min(95, Math.max(4, (out.p10YieldKgHa / rangeMax) * 100));
  const p50Pos = Math.min(96, Math.max(6, (out.p50YieldKgHa / rangeMax) * 100));
  const p90Pos = Math.min(98, Math.max(10, (out.p90YieldKgHa / rangeMax) * 100));

  return (
    <div className="space-y-6">
      {/* One-Click Presets + Reset */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(Object.keys(SIMULATOR_PRESETS) as (keyof typeof SIMULATOR_PRESETS)[]).map((k) => {
          const p = SIMULATOR_PRESETS[k];
          return (
            <button
              key={k}
              type="button"
              onClick={() => applyPreset(k)}
              className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-rose-300 hover:bg-rose-50/30 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-rose-500/50 dark:hover:bg-rose-950/15"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {p.label}
                </span>
                <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                  Load Preset
                </span>
              </div>
              <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {p.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Split-Screen Simulator */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT PANEL: Block, Agronomic & Climate Inputs */}
        <div className="space-y-5 xl:col-span-5">
          {/* 1. Block Setup & Establishment */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                1. Block Setup &amp; Establishment
              </h2>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    out.climateMode === 'historical'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                  }`}
                >
                  <CloudSun className="h-3 w-3" />
                  {out.climateMode === 'historical' ? 'NASA Historical' : '4-Yr DOY Climatology'}
                </span>
                <button
                  type="button"
                  onClick={() => setInp({ ...DEFAULT_SIMULATOR_INPUTS })}
                  title="Reset simulator inputs"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    Transplant Date
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {out.climateSourceLabel}
                  </span>
                </label>
                <input
                  type="date"
                  value={inp.transplantDate}
                  onChange={(e) =>
                    setInp((prev) => ({ ...prev, transplantDate: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Planted Area
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {inp.areaHa.toFixed(2)} ha
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={5.0}
                    step={0.01}
                    value={inp.areaHa}
                    onChange={(e) =>
                      setInp((prev) => ({ ...prev, areaHa: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      7-DAT Survival
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {inp.survivalPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={1}
                    value={inp.survivalPct}
                    onChange={(e) =>
                      setInp((prev) => ({ ...prev, survivalPct: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    30-DAT Plant Vigor Score (1–5)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {inp.vigor30Dat.toFixed(1)} / 5.0
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={5.0}
                  step={0.1}
                  value={inp.vigor30Dat}
                  onChange={(e) =>
                    setInp((prev) => ({ ...prev, vigor30Dat: Number(e.target.value) }))
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* 2. Canopy, Fruit & Stress Biometrics */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              2. Canopy, Fruit &amp; Economic Inputs
            </h2>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      30-DAT Canopy Width
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {inp.canopyCm30Dat.toFixed(1)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={36}
                    step={0.5}
                    value={inp.canopyCm30Dat}
                    onChange={(e) =>
                      setInp((prev) => ({ ...prev, canopyCm30Dat: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      30-DAT Plant Height
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {inp.heightCm30Dat.toFixed(1)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={60}
                    step={0.5}
                    value={inp.heightCm30Dat}
                    onChange={(e) =>
                      setInp((prev) => ({ ...prev, heightCm30Dat: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>
              </div>

              {/* Optional 60-DAT Fruits/Plant */}
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Optional 60-DAT Fruits / Plant
                  </label>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      out.model2IsManual
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {out.model2IsManual
                      ? 'Manual Scouting Override'
                      : 'Auto-predicted by Model 2'}
                  </span>
                </div>
                <input
                  type="number"
                  min={1}
                  max={60}
                  step={0.5}
                  value={inp.manualFruits60Dat}
                  onChange={(e) =>
                    setInp((prev) => ({ ...prev, manualFruits60Dat: e.target.value }))
                  }
                  placeholder={`Leave blank for Model 2 prediction (${out.model2FruitsPerPlant} fruits/plant)`}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {/* Expected Stress Level */}
              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Expected Field Stress Level (WorldVeg Treatment Tier)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { val: 0 as const, label: 'Control (0)', sub: 'Nominal' },
                    { val: 1 as const, label: 'Moderate (1)', sub: '-44% to -67%' },
                    { val: 2 as const, label: 'Severe (2)', sub: 'Extreme Stress' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setInp((prev) => ({ ...prev, stressLevel: opt.val }))}
                      className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        inp.stressLevel === opt.val
                          ? opt.val === 0
                            ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-200'
                            : opt.val === 1
                            ? 'border-amber-500 bg-amber-50/70 text-amber-900 dark:border-amber-500 dark:bg-amber-950/30 dark:text-amber-200'
                            : 'border-rose-500 bg-rose-50/70 text-rose-900 dark:border-rose-500 dark:bg-rose-950/30 dark:text-rose-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[10px] opacity-75">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Editable Economics */}
              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Farmgate Chili Price ($/kg)
                  </label>
                  <input
                    type="number"
                    min={0.2}
                    max={3.0}
                    step={0.05}
                    value={inp.pricePerKg}
                    onChange={(e) =>
                      setInp((prev) => ({
                        ...prev,
                        pricePerKg: Math.max(0.1, Number(e.target.value) || 0.85),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Block Production Cost ($/ha)
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={12000}
                    step={50}
                    value={inp.costPerHa}
                    onChange={(e) =>
                      setInp((prev) => ({
                        ...prev,
                        costPerHa: Math.max(200, Number(e.target.value) || 3150),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Real-Time Chained Inference Output */}
        <div className="space-y-5 xl:col-span-7">
          {/* Visual 3-Model Chain Flow Diagram */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  3-Model Chained Inference Flow
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Live propagation from pod morphology and 60-DAT fruiting to harvest tonnage.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenBenchmarks}
                className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                Inspect 8-Model Benchmarks →
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* Model 1 */}
              <div className="relative rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                    Model 1 · Pod Weight
                  </span>
                  <span className="rounded-full bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    R² 0.97
                  </span>
                </div>
                <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.model1PodWeightG} <span className="text-sm font-medium text-slate-400">g/pod</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  WorldVeg N=899 morphology chain
                </div>
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-slate-300 dark:text-slate-700 md:block" />
              </div>

              {/* Model 2 */}
              <div className="relative rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
                    Model 2 · 60-DAT Fruit
                  </span>
                  <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    {out.model2IsManual ? 'Manual' : 'R² 0.69'}
                  </span>
                </div>
                <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.model2FruitsPerPlant}{' '}
                  <span className="text-sm font-medium text-slate-400">fruits/plt</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {out.model2IsManual
                    ? 'User field count (narrower band)'
                    : 'DNTY + NASA POWER (N=66)'}
                </div>
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-slate-300 dark:text-slate-700 md:block" />
              </div>

              {/* Model 3 */}
              <div className="rounded-xl bg-rose-50/70 p-4 dark:bg-rose-950/25">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">
                    Model 3 · Tuned ET
                  </span>
                  <span className="rounded-full bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                    R² 0.948
                  </span>
                </div>
                <div className="mt-2.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.p50YieldKgHa.toLocaleString()}{' '}
                  <span className="text-sm font-medium text-slate-400">kg/ha</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  Block P50: <strong>{out.p50Tonnes} t</strong> across {inp.areaHa.toFixed(2)} ha
                </div>
              </div>
            </div>
          </div>

          {/* P10 / P50 / P90 Forecast Band Cards + Visual Range Bar */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  P10 / P50 / P90 Yield &amp; Block Cashflow Range
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Plan working capital across the full uncertainty envelope rather than a single point estimate.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                Block Cost: {formatUsd(out.blockCostUsd)}
              </span>
            </div>

            {/* 3 Band Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* P10 */}
              <div className="rounded-xl bg-amber-50/60 p-4 dark:bg-amber-950/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    P10 · Cautious
                  </span>
                  <Sprout className="h-3.5 w-3.5 text-amber-500" />
                </div>
                <div className="mt-2 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.p10YieldKgHa.toLocaleString()} kg/ha
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {out.p10Tonnes} t total · Rev {formatUsd(out.p10RevenueUsd)}
                </div>
                <div className="mt-3 border-t border-amber-200/60 pt-2.5 dark:border-amber-500/20">
                  <div className="text-[10px] font-medium uppercase text-slate-500">
                    Block Net Profit
                  </div>
                  <div
                    className={`mt-0.5 text-base font-bold tabular-nums ${
                      out.p10NetProfitUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedUsd(out.p10NetProfitUsd)}
                  </div>
                </div>
              </div>

              {/* P50 */}
              <div className="rounded-xl border border-rose-300 bg-rose-50/40 p-4 dark:border-rose-500/50 dark:bg-rose-950/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    P50 · Median Plan
                  </span>
                  <DollarSign className="h-3.5 w-3.5 text-rose-500" />
                </div>
                <div className="mt-2 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.p50YieldKgHa.toLocaleString()} kg/ha
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {out.p50Tonnes} t total · Rev {formatUsd(out.p50RevenueUsd)}
                </div>
                <div className="mt-3 border-t border-rose-200/60 pt-2.5 dark:border-rose-500/20">
                  <div className="text-[10px] font-medium uppercase text-slate-500">
                    Block Net Profit
                  </div>
                  <div
                    className={`mt-0.5 text-base font-bold tabular-nums ${
                      out.p50NetProfitUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedUsd(out.p50NetProfitUsd)}
                  </div>
                </div>
              </div>

              {/* P90 */}
              <div className="rounded-xl bg-emerald-50/60 p-4 dark:bg-emerald-950/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    P90 · Optimistic
                  </span>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                </div>
                <div className="mt-2 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {out.p90YieldKgHa.toLocaleString()} kg/ha
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {out.p90Tonnes} t total · Rev {formatUsd(out.p90RevenueUsd)}
                </div>
                <div className="mt-3 border-t border-emerald-200/60 pt-2.5 dark:border-emerald-500/20">
                  <div className="text-[10px] font-medium uppercase text-slate-500">
                    Block Net Profit
                  </div>
                  <div className="mt-0.5 text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatSignedUsd(out.p90NetProfitUsd)}
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Range Bar */}
            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>P10–P90 Yield Probability Spread</span>
                <span className="font-mono tabular-nums">
                  {(out.p10YieldKgHa / 1000).toFixed(1)} – {(out.p90YieldKgHa / 1000).toFixed(1)} t/ha
                </span>
              </div>
              <div className="relative h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="absolute bottom-0 top-0 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-emerald-500 opacity-85"
                  style={{
                    left: `${p10Pos}%`,
                    width: `${Math.max(6, p90Pos - p10Pos)}%`,
                  }}
                />
                <div
                  className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900 ring-2 ring-white dark:bg-white dark:ring-slate-900"
                  style={{ left: `${p50Pos}%` }}
                  title={`P50 Median: ${out.p50YieldKgHa} kg/ha`}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-slate-400">
                <span>0 t/ha</span>
                <span>P10: {(out.p10YieldKgHa / 1000).toFixed(1)} t/ha</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  P50: {(out.p50YieldKgHa / 1000).toFixed(1)} t/ha
                </span>
                <span>P90: {(out.p90YieldKgHa / 1000).toFixed(1)} t/ha</span>
              </div>
            </div>
          </div>

          {/* Automated SoilGrids & Weather Risk Alerts */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Automated SoilGrids &amp; Climate Risk Alerts
              </h2>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {out.riskAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`rounded-xl p-3.5 ${
                    alert.severity === 'high'
                      ? 'bg-rose-50/70 dark:bg-rose-950/25'
                      : 'bg-amber-50/70 dark:bg-amber-950/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 ${
                          alert.severity === 'high' ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {alert.title}
                      </span>
                    </div>
                    {alert.correlation && (
                      <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        NASA POWER {alert.correlation}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{alert.detail}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-800 dark:text-slate-200">
                    Mitigation: {alert.mitigation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
