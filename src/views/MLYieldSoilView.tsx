import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  FlaskConical,
  Scale,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExplainBanner } from '../components/ExplainBanner';
import { KpiCard } from '../components/KpiCard';
import { ForecastReconciliationTab } from '../components/ml/ForecastReconciliationTab';
import { PageHeader, SubTabBar } from '../components/PageHeader';
import { buildEightModelBenchmarks, buildRealityCheckCaveats } from '../data/scientificData';
import { useFarmState } from '../hooks/useFarmState';
import { useTruth } from '../lib/useTruth';
import { formatUsd } from '../utils/calculations';

const ModelCardTab = lazy(() =>
  import('../components/ml/ModelCardTab').then((m) => ({ default: m.ModelCardTab }))
);
const ThreeModelSimulatorTab = lazy(() =>
  import('../components/ml/ThreeModelSimulatorTab').then((m) => ({ default: m.ThreeModelSimulatorTab }))
);
const BenchmarksLossTab = lazy(() =>
  import('../components/ml/BenchmarksLossTab').then((m) => ({ default: m.BenchmarksLossTab }))
);
const DiagnosticsSoilTab = lazy(() =>
  import('../components/ml/DiagnosticsSoilTab').then((m) => ({ default: m.DiagnosticsSoilTab }))
);
const RealityCheckTab = lazy(() =>
  import('../components/ml/RealityCheckTab').then((m) => ({ default: m.RealityCheckTab }))
);

const TabFallback: React.FC = () => (
  <div role="status" className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/50" />
);

type MLPillarTab = 'reconciliation' | 'model-card' | 'simulator' | 'benchmarks' | 'diagnostics' | 'reality';

export const MLYieldSoilView: React.FC = () => {
  const { t } = useTranslation();
  const {
    cashflow,
    stage8Metrics,
    activeSubTab,
    setActiveSubTab,
    navigateTo,
    setCopilotOpen,
  } = useFarmState();
  const { truth } = useTruth();
  const benchmarks = useMemo(() => buildEightModelBenchmarks(truth), [truth]);
  const caveats = useMemo(() => buildRealityCheckCaveats(truth), [truth]);

  const [tab, setTab] = useState<MLPillarTab>('reconciliation');

  useEffect(() => {
    if (
      activeSubTab === 'reconciliation' ||
      activeSubTab === 'model-card' ||
      activeSubTab === 'simulator' ||
      activeSubTab === 'benchmarks' ||
      activeSubTab === 'diagnostics' ||
      activeSubTab === 'reality'
    ) {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  const m1 = truth.external_benchmarks.model1_pod_weight;
  const m2 = truth.external_benchmarks.model2_early_fruits;
  const m3 = truth.external_benchmarks.model3_tuned_extra_trees;
  const rec = truth.reconciliation;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Agronomic Machine Learning · Reconciled Forecast"
        title={t('nav.ml', 'Yield ML & Simulator')}
        subtitle="Side-by-side Forecast Reconciliation, live 3-Model Simulator, GroupKFold benchmarks, SoilGrids + DSSA chemistry, and scientific caveats."
        actions={
          <>
            <button
              type="button"
              onClick={() => navigateTo('blocks', 'stage8')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Scale className="h-3.5 w-3.5" />
              Stage 8 Verification ({stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted})
            </button>
            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] dark:bg-sky-500/20 dark:text-sky-100 dark:ring-1 dark:ring-sky-400/30"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
              Ask Red Sky AI
            </button>
          </>
        }
      />

      {/* 4 Clean Equal-Width ML KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t('kpi.reconciledP50', 'Reconciled Estate P50')}
          value={`${rec.reconciled.p50_tonnes.toLocaleString('en-US')} t`}
          statusLabel={`${rec.ratio_local_to_transfer.toFixed(2)}× Gap`}
          contextLine={`Union band ${Math.round(rec.reconciled.p10_tonnes)}–${Math.round(rec.reconciled.p90_tonnes)} t (${rec.reconciled.p50_mean_t_ha.toFixed(2)} t/ha)`}
          formulaTooltip={`50/50 log-space geometric mean between local decomposed (${rec.local_method.tonnes_base.toLocaleString('en-US')} t) and external transfer prior (${rec.transfer_method.tonnes_p50} t) across ${truth.farm.planted_area_ha.toFixed(2)} ha.`}
          tone="sky"
          icon={<Scale className="h-4 w-4" />}
          onClick={() => setTab('reconciliation')}
        />
        <KpiCard
          label="Model 3 Holdout R²"
          value={`${m3.test_r2}`}
          statusLabel="Ext. Benchmark"
          contextLine={`CV R² ${m3.cv_r2} · MAE ${m3.mae_kg_ha.toLocaleString('en-US')} kg/ha (not reproduced here)`}
          formulaTooltip={`Reported external benchmark metrics (not reproduced in repo): Tuned Extra Trees CV R² = ${m3.cv_r2}, holdout R² = ${m3.test_r2}, MAE ${m3.mae_kg_ha.toLocaleString('en-US')} kg/ha.`}
          tone="amber"
          icon={<BrainCircuit className="h-4 w-4" />}
          onClick={() => setTab('benchmarks')}
        />
        <KpiCard
          label="Model 2 Early Fruits"
          value={`R² ${m2.r2}`}
          statusLabel="Ext. Benchmark"
          contextLine={`${m3.within_1_5_t_ha_pct}% within ±1.5 t/ha · ${m3.within_15_pct}% within ±15%`}
          formulaTooltip={`External reference chain: Model 1 pod mass R² ${m1.r2} (N=${m1.sample_n}) → Model 2 early fruits R² ${m2.r2} (N=${m2.sample_n}).`}
          tone="amber"
          icon={<TrendingUp className="h-4 w-4" />}
          onClick={() => setTab('diagnostics')}
        />
        <KpiCard
          label="Soil Lab Savings"
          value={`${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t`}
          statusLabel={`-${truth.data_quality.soil_avoided_pct}% Lime & P`}
          contextLine={`+${formatUsd(cashflow.totals.soilSavingsUsd, true)} · SoilGrids pH/clay watch`}
          formulaTooltip={`MAFF/GDA DSSA lab audit (pH 7.11–7.16, Bray-II P 155–173 ppm) eliminates ${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t of unneeded basal Lime & Super-P across ${truth.farm.planted_area_ha.toFixed(2)} ha.`}
          tone="emerald"
          icon={<FlaskConical className="h-4 w-4" />}
          onClick={() => setTab('diagnostics')}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'reconciliation', label: 'Forecast Reconciliation' },
          { id: 'model-card', label: 'Model Card & Calibration' },
          { id: 'simulator', label: 'Live 3-Model Simulator' },
          { id: 'benchmarks', label: 'Model Benchmarks & Loss', count: benchmarks.length },
          { id: 'diagnostics', label: 'Diagnostics & Soil Lab' },
          { id: 'reality', label: 'Reality Check', count: caveats.length },
        ]}
      />

      <ExplainBanner
        title="Forecast Reconciliation & Scientific Honesty"
        summary="How local decomposed volume and external transfer benchmarks are presented side-by-side without hiding uncertainty."
        points={[
          {
            label: 'Single Source of Truth',
            detail: `All headline metrics flow from validated public/artifacts/truth.json (hash ${truth.data_hash}), fixing the legacy rounded block-area mismatch to ${truth.farm.planted_area_ha.toFixed(2)} ha.`,
          },
          {
            label: 'External Benchmark Transparency',
            detail: `Reported WorldVeg metrics (R² ${m3.test_r2}, CV R² ${m3.cv_r2}, MAE ${m3.mae_kg_ha.toLocaleString('en-US')} kg/ha) are badged as external benchmarks until raw trial CSVs are reproduced locally.`,
          },
          {
            label: 'Soil Lab vs. SoilGrids Contrast',
            detail: `Inner-zone DSSA lab tests avoid ${truth.data_quality.soil_avoided_tonnes.toFixed(1)} t of unnecessary Lime & Super-P, while SoilGrids 250m highlights outer-zone acidity (pH 5.7–5.8) and 31–36% clay drainage risk.`,
          },
        ]}
        referenceNote={`Scientific Honesty: Review Forecast Reconciliation for the ${rec.ratio_local_to_transfer.toFixed(2)}× gap and Reality Check for all ${caveats.length} caveats.`}
      />

      {tab === 'reconciliation' && <ForecastReconciliationTab />}
      <Suspense fallback={<TabFallback />}>
        {tab === 'model-card' && <ModelCardTab />}
        {tab === 'simulator' && (
          <ThreeModelSimulatorTab onOpenBenchmarks={() => setTab('benchmarks')} />
        )}
        {tab === 'benchmarks' && <BenchmarksLossTab />}
        {tab === 'diagnostics' && <DiagnosticsSoilTab />}
        {tab === 'reality' && <RealityCheckTab />}
      </Suspense>
    </div>
  );
};
