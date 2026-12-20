import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  DollarSign,
  Download,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { StressSimulatorTab } from '../components/cashflow/StressSimulatorTab';
import { ExplainBanner } from '../components/ExplainBanner';
import { KpiCard } from '../components/KpiCard';
import { PageHeader, SubTabBar } from '../components/PageHeader';

const MonteCarloRiskTab = lazy(() =>
  import('../components/cashflow/MonteCarloRiskTab').then((m) => ({ default: m.MonteCarloRiskTab }))
);
const ScenarioMatrixTab = lazy(() =>
  import('../components/cashflow/ScenarioMatrixTab').then((m) => ({ default: m.ScenarioMatrixTab }))
);
const CashLedgerTab = lazy(() =>
  import('../components/cashflow/CashLedgerTab').then((m) => ({ default: m.CashLedgerTab }))
);
import { PRODUCTION_MODELS, STRESS_SCENARIO_PRESETS } from '../data/farmData';
import type { ConfidenceBand, StressPresetKey } from '../data/farmTypes';
import { useTranslation } from 'react-i18next';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { formatSignedUsd, formatUsd } from '../utils/calculations';

type CashflowTab = 'simulator' | 'montecarlo' | 'matrix' | 'ledger';

export const CashflowStressView: React.FC = () => {
  const { t: tr } = useTranslation();
  const { truth } = useTruth();
  const {
    enrichedBlocks,
    zones,
    cashflow,
    cashflowBandEnvelope,
    confidenceBand,
    setConfidenceBand,
    stress,
    activeStressPreset,
    applyStressPreset,
    cashLedger,
    weather,
    frozenBlockForecasts,
    stage8WeighIns,
    estateHeadlines,
    activeSubTab,
    setActiveSubTab,
    setExecutiveBriefOpen,
    addToast,
  } = useFarmState();

  const [tab, setTab] = useState<CashflowTab>('simulator');

  useEffect(() => {
    if (
      activeSubTab === 'simulator' ||
      activeSubTab === 'montecarlo' ||
      activeSubTab === 'matrix' ||
      activeSubTab === 'ledger'
    ) {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  const t = cashflow.totals;

  const bandMeta: Record<ConfidenceBand, { label: string; harvestLabel: string }> = {
    P10: { label: 'P10 Cautious', harvestLabel: `${estateHeadlines.p10Tonnes} t estate P10` },
    P50: { label: 'P50 Median', harvestLabel: `${estateHeadlines.p50Tonnes} t estate P50` },
    P90: { label: 'P90 Optimistic', harvestLabel: `${estateHeadlines.p90Tonnes} t estate P90` },
  };

  const handleExport = () => {
    void import('../utils/xlsxExport').then(({ exportMasterExcelWorkbook }) =>
      exportMasterExcelWorkbook({
        blocks: enrichedBlocks,
        zones,
        cashflow,
        models: PRODUCTION_MODELS,
        cashLedger,
        weather,
        stress,
        frozenForecasts: frozenBlockForecasts,
        stage8WeighIns,
        truth,
      })
    );
    addToast(
      'Financial Workbook Ready',
      `Exported ${confidenceBand} stress-test cashflow & P10–P90 workbook (${truth.workbook.base_sheets_count} sheets).`,
      'info'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Treasury & Stress Engine · P10–P90"
        title={tr('nav.cashflow', 'Cashflow Stress')}
        subtitle="Risk-adjusted P10 / P50 / P90 financial envelopes synced to farm-gate pricing, yield shocks, input inflation, and credit terms."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setConfidenceBand('P50');
                applyStressPreset('baseline');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Baseline
            </button>
            <button
              type="button"
              onClick={() => setExecutiveBriefOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D0F24B] px-3 py-2 text-xs font-semibold text-[#17242B] shadow-xs transition-colors hover:bg-[#c5e83d]"
            >
              Boardroom Brief PDF
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Workbook
            </button>
          </>
        }
      />

      {/* Forecast Confidence Band Selector (P10 / P50 / P90) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
              Forecast Confidence Selector
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Switch the active treasury plan across P10 (cautious), P50 (median), and P90 (optimistic) yield uncertainty bands.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(['P10', 'P50', 'P90'] as ConfidenceBand[]).map((band) => {
              const meta = bandMeta[band];
              const bandTotals = cashflowBandEnvelope[band].totals;
              const active = confidenceBand === band;
              return (
                <button
                  key={band}
                  type="button"
                  onClick={() => setConfidenceBand(band)}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    active
                      ? band === 'P10'
                        ? 'border-amber-500 bg-amber-50/80 ring-2 ring-amber-500/20 dark:border-amber-500 dark:bg-amber-950/30'
                        : band === 'P90'
                        ? 'border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/30'
                        : 'border-[#3085D2] bg-[#EFF6FF] ring-2 ring-[#3085D2]/20 dark:border-sky-400 dark:bg-sky-950/40'
                      : 'border-slate-200 bg-slate-50/60 hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {meta.label}
                    </span>
                    <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                      {meta.harvestLabel}
                    </span>
                  </div>
                  <div
                    className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                      bandTotals.netCashflowUsd >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedUsd(bandTotals.netCashflowUsd, true)}{' '}
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      net
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 Clean Equal-Width Financial KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={`Gross Revenue (${confidenceBand})`}
          value={formatUsd(t.accruedRevenueUsd, true)}
          statusLabel={`$${t.blendedGrossPriceKg.toFixed(2)}/kg`}
          contextLine={`${t.salableHarvestTonnes.toLocaleString()} t salable harvest`}
          formulaTooltip="Salable Harvest (kg) × Blended Grade A/B Farm-Gate Price ($/kg), adjusted for active yield shock and spoilage rate."
          tone="sky"
          icon={<DollarSign className="h-4 w-4" />}
        />
        <KpiCard
          label={`Net Operating Profit (${confidenceBand})`}
          value={formatUsd(t.netCashflowUsd, true)}
          statusLabel={`${t.netMarginPct}% Margin`}
          contextLine={`ROI ${t.roiOnCostPct}% · $${Math.round(t.netProfitPerHaUsd).toLocaleString()}/ha`}
          formulaTooltip="Gross Accrued Revenue minus Total Season Cash Outflow (CAPEX, Labor, Fertilizer, Crop Protection, and Harvest Logistics)."
          tone={t.netCashflowUsd >= 0 ? 'emerald' : 'rose'}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Ending Treasury Cash"
          value={formatUsd(t.endingCashUsd, true)}
          statusLabel={`Payback ${t.paybackMonth}`}
          contextLine={`Min ${formatUsd(t.minTreasuryCashUsd, true)} · Trough ${t.workingCapitalTroughMonth}`}
          formulaTooltip="Opening Treasury Cash + Cumulative Monthly Net Cash Inflows under active buyer credit terms (Spot / Net-15 / Net-30)."
          tone={t.minTreasuryCashUsd >= 0 ? 'emerald' : 'rose'}
          icon={<Wallet className="h-4 w-4" />}
        />
        <KpiCard
          label="Break-Even Price"
          value={`$${t.breakEvenPriceKg.toFixed(2)}/kg`}
          statusLabel={`${t.yieldSafetyBuffer}x Buffer`}
          contextLine={`Break-even ${t.breakEvenYieldTHa} t/ha · Soil +${formatUsd(t.soilSavingsUsd, true)}`}
          formulaTooltip="Total Season Operating Outflow ÷ Salable Harvest (kg). Safety buffer = Blended Farm-Gate Price ÷ Break-Even Price."
          tone={t.blendedGrossPriceKg > t.breakEvenPriceKg ? 'emerald' : 'rose'}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'simulator', label: 'P10 / P50 / P90 Stress Simulator' },
          { id: 'montecarlo', label: 'Monte Carlo & Decisions' },
          { id: 'matrix', label: 'Scenario Comparison' },
          { id: 'ledger', label: 'Monthly Cash Ledger', count: cashLedger.length },
        ]}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {(['baseline', 'optimal', 'elnino', 'crash'] as StressPresetKey[]).map((key) => {
              const p = STRESS_SCENARIO_PRESETS[key];
              const active = activeStressPreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyStressPreset(key)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#3085D2] text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.shortLabel}
                </button>
              );
            })}
          </div>
        }
      />

      <ExplainBanner
        title="Risk-Adjusted Treasury & Stress Testing"
        summary="How P10/P50/P90 yield bands, credit terms, and cost shocks determine cash troughs and break-even price."
        points={[
          {
            label: 'P10 / P50 / P90 Cash Envelopes',
            detail:
              `Treasury projections run across the reconciled union envelope: P10 (${truth.reconciliation.reconciled.p10_tonnes.toLocaleString('en-US')} t), P50 (${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t), and P90 (${truth.reconciliation.reconciled.p90_tonnes.toLocaleString('en-US')} t).`,
          },
          {
            label: 'Working Capital & Credit Terms',
            detail:
              'Switching between Spot Cash, Net-15, and Net-30 shifts revenue collection timing across the 10-month crop cycle, exposing peak working-capital financing troughs.',
          },
          {
            label: 'Break-Even & Soil Savings',
            detail:
              `Displays exact farm-gate break-even price ($/kg), safety buffer ratio, and the +${formatUsd(t.soilSavingsUsd, true)} input savings verified by DSSA lab soil testing.`,
          },
        ]}
        referenceNote="Presets: Compare Baseline, Optimal, El Niño Drought, and Price Crash side-by-side in Scenario Comparison."
      />

      {tab === 'simulator' && <StressSimulatorTab />}
      <Suspense fallback={<div role="status" className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />}>
        {tab === 'montecarlo' && <MonteCarloRiskTab />}
        {tab === 'matrix' && <ScenarioMatrixTab onOpenSimulator={() => setTab('simulator')} />}
        {tab === 'ledger' && <CashLedgerTab />}
      </Suspense>
    </div>
  );
};
