import React, { useEffect, useState } from 'react';
import {
  BrainCircuit,
  FlaskConical,
  Scale,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import { BenchmarksLossTab } from '../components/ml/BenchmarksLossTab';
import { DiagnosticsSoilTab } from '../components/ml/DiagnosticsSoilTab';
import { RealityCheckTab } from '../components/ml/RealityCheckTab';
import { ThreeModelSimulatorTab } from '../components/ml/ThreeModelSimulatorTab';
import { PageHeader, SubTabBar } from '../components/PageHeader';
import { EIGHT_MODEL_BENCHMARKS, REALITY_CHECK_CAVEATS } from '../data/scientificData';
import { useFarmState } from '../hooks/useFarmState';
import { formatUsd } from '../utils/calculations';

type MLPillarTab = 'simulator' | 'benchmarks' | 'diagnostics' | 'reality';

export const MLYieldSoilView: React.FC = () => {
  const {
    cashflow,
    stage8Metrics,
    activeSubTab,
    setActiveSubTab,
    navigateTo,
    setCopilotOpen,
  } = useFarmState();

  const [tab, setTab] = useState<MLPillarTab>('simulator');

  useEffect(() => {
    if (
      activeSubTab === 'simulator' ||
      activeSubTab === 'benchmarks' ||
      activeSubTab === 'diagnostics' ||
      activeSubTab === 'reality'
    ) {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Yield ML & Simulator"
        subtitle="Live 3-Model Chained Inference (P10 / P50 / P90), 8-model GroupKFold benchmarks, SoilGrids + DSSA chemistry, and scientific caveats."
        actions={
          <>
            <button
              type="button"
              onClick={() => navigateTo('blocks', 'stage8')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Scale className="h-3.5 w-3.5" />
              Stage 8 Verification ({stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted})
            </button>
            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask Red Sky AI
            </button>
          </>
        }
      />

      {/* 4 Clean Equal-Width ML KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Model 3 Holdout R²"
          value="0.948"
          statusLabel="CV R² 0.9344"
          contextLine="Tuned Extra Trees · MAE 1,110 kg/ha (-82% vs baseline)"
          tone="emerald"
          icon={<BrainCircuit className="h-4 w-4" />}
          onClick={() => setTab('benchmarks')}
        />
        <KpiCard
          label="Model 1 Pod Weight"
          value="R² 0.97"
          statusLabel="WorldVeg N=899"
          contextLine="Pod geometry → fresh mass · RMSE 0.41 g/pod"
          tone="sky"
          icon={<Sparkles className="h-4 w-4" />}
          onClick={() => setTab('simulator')}
        />
        <KpiCard
          label="Model 2 Early Fruits"
          value="R² 0.69"
          statusLabel="DNTY + NASA N=66"
          contextLine="86.2% within ±1.5 t/ha · 50.3% within ±15%"
          tone="amber"
          icon={<TrendingUp className="h-4 w-4" />}
          onClick={() => setTab('diagnostics')}
        />
        <KpiCard
          label="Soil Lab Savings"
          value="130.1 t"
          statusLabel="-52.4% Lime & P"
          contextLine={`+${formatUsd(cashflow.totals.soilSavingsUsd, true)} · SoilGrids pH/clay watch`}
          tone="emerald"
          icon={<FlaskConical className="h-4 w-4" />}
          onClick={() => setTab('diagnostics')}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'simulator', label: 'Live 3-Model Simulator' },
          { id: 'benchmarks', label: 'Model Benchmarks & Loss', count: EIGHT_MODEL_BENCHMARKS.length },
          { id: 'diagnostics', label: 'Diagnostics & Soil Lab' },
          { id: 'reality', label: 'Reality Check', count: REALITY_CHECK_CAVEATS.length },
        ]}
      />

      {tab === 'simulator' && (
        <ThreeModelSimulatorTab onOpenBenchmarks={() => setTab('benchmarks')} />
      )}
      {tab === 'benchmarks' && <BenchmarksLossTab />}
      {tab === 'diagnostics' && <DiagnosticsSoilTab />}
      {tab === 'reality' && <RealityCheckTab />}
    </div>
  );
};
