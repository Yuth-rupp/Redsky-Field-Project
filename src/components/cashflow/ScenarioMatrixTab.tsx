import React, { useMemo } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useFarmState } from '../../hooks/useFarmState';
import { formatSignedUsd, formatUsd } from '../../utils/calculations';

interface ScenarioMatrixTabProps {
  onOpenSimulator?: () => void;
}

const PRICE_SHIFTS = [-15, 0, 15] as const;
const YIELD_SHIFTS = [-20, 0, 20] as const;

export const ScenarioMatrixTab: React.FC<ScenarioMatrixTabProps> = ({
  onOpenSimulator,
}) => {
  const {
    cashflow,
    confidenceBand,
    scenarioComparisons,
    activeStressPreset,
    applyStressPreset,
    params,
    setParams,
    stress,
    setStress,
    addToast,
  } = useFarmState();

  // Compute interactive 3×3 Price (-15%, 0%, +15%) × Yield (-20%, 0%, +20%) sensitivity grid
  const quickMatrix = useMemo(() => {
    const baseRevenue = cashflow.totals.accruedRevenueUsd;
    const baseOpex = cashflow.totals.totalOutflowUsd;
    const baseHarvestT = cashflow.totals.salableHarvestTonnes;
    const baseGradeA = params.sellingPriceGradeA;

    return YIELD_SHIFTS.map((yShift) => {
      const yieldFactor = 1 + yShift / 100;
      const tonnes = Number((baseHarvestT * yieldFactor).toFixed(1));
      return {
        yShift,
        tonnes,
        cells: PRICE_SHIFTS.map((pShift) => {
          const priceFactor = 1 + pShift / 100;
          const targetPrice = Number(
            Math.min(1.55, Math.max(0.45, baseGradeA * priceFactor)).toFixed(2)
          );
          const estRev = baseRevenue * yieldFactor * priceFactor;
          // Variable harvest logistics scale gently (~18% of OPEX) with tonnage
          const estOpex = baseOpex * (0.82 + 0.18 * yieldFactor);
          const netUsd = Math.round(estRev - estOpex);
          const marginPct = estRev > 0 ? Math.round((netUsd / estRev) * 100) : 0;
          return {
            pShift,
            yShift,
            targetPrice,
            netUsd,
            marginPct,
          };
        }),
      };
    });
  }, [
    cashflow.totals.accruedRevenueUsd,
    cashflow.totals.totalOutflowUsd,
    cashflow.totals.salableHarvestTonnes,
    params.sellingPriceGradeA,
  ]);

  const handleApplyCell = (targetPrice: number, yieldShockPct: number, label: string) => {
    setParams((prev) => ({
      ...prev,
      sellingPriceGradeA: targetPrice,
    }));
    setStress((prev) => ({
      ...prev,
      yieldShockPct,
    }));
    addToast(
      'Sensitivity Cell Applied',
      `Loaded ${label} ($${targetPrice.toFixed(2)}/kg Grade-A, ${yieldShockPct >= 0 ? '+' : ''}${yieldShockPct}% yield shock).`,
      'info'
    );
    onOpenSimulator?.();
  };

  return (
    <div className="space-y-6">
      {/* Interactive 3×3 Price × Yield Click-to-Simulate Sensitivity Matrix */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#256DB0] dark:text-sky-400">
              <Sparkles className="h-3.5 w-3.5" />
              Interactive Click-to-Simulate Grid
            </div>
            <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              3 × 3 Price × Yield Sensitivity Matrix ({confidenceBand})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any heat-mapped cell to apply its farm-gate price and yield shock directly into the live Cashflow Stress Simulator.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-semibold">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              Strong Profit
            </span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              Thin Margin
            </span>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              Deficit
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-separate border-spacing-2 text-center text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-1.5 pr-3 text-left">Yield Shock \ Price</th>
                {PRICE_SHIFTS.map((p) => {
                  const previewPrice = Math.min(
                    1.55,
                    Math.max(0.45, params.sellingPriceGradeA * (1 + p / 100))
                  );
                  return (
                    <th key={p} className="px-2 py-1.5 font-mono">
                      <div>{p === 0 ? 'Base Price (0%)' : `${p > 0 ? '+' : ''}${p}% Price`}</div>
                      <div className="text-[10px] font-normal text-slate-400">
                        ${previewPrice.toFixed(2)}/kg
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {quickMatrix.map((row) => (
                <tr key={row.yShift}>
                  <td className="whitespace-nowrap pr-3 text-left font-mono font-semibold text-slate-700 dark:text-slate-200">
                    <div>
                      {row.yShift === 0
                        ? 'Baseline (0%)'
                        : `${row.yShift > 0 ? '+' : ''}${row.yShift}% Yield`}
                    </div>
                    <div className="text-[10px] font-normal text-slate-400">
                      {row.tonnes.toLocaleString()} t
                    </div>
                  </td>
                  {row.cells.map((cell) => {
                    const isDeficit = cell.netUsd < 0;
                    const isStrong = cell.netUsd >= 500_000;
                    const isCurrent =
                      Math.abs(params.sellingPriceGradeA - cell.targetPrice) < 0.01 &&
                      stress.yieldShockPct === cell.yShift;

                    const cellClass = isDeficit
                      ? 'border-rose-200 bg-rose-50/85 text-rose-800 hover:border-rose-400 dark:border-rose-500/30 dark:bg-rose-950/35 dark:text-rose-200'
                      : isStrong
                      ? 'border-emerald-200 bg-emerald-50/85 text-emerald-800 hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-200'
                      : 'border-amber-200 bg-amber-50/85 text-amber-800 hover:border-amber-400 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200';

                    return (
                      <td key={`${row.yShift}-${cell.pShift}`} className="p-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyCell(
                              cell.targetPrice,
                              cell.yShift,
                              `Price ${cell.pShift >= 0 ? '+' : ''}${cell.pShift}% × Yield ${cell.yShift >= 0 ? '+' : ''}${cell.yShift}%`
                            )
                          }
                          className={`group flex w-full flex-col items-center justify-center rounded-xl border px-3 py-3 font-mono transition-all hover:scale-[1.01] hover:shadow-sm ${cellClass} ${
                            isCurrent
                              ? 'ring-2 ring-[#3085D2] ring-offset-1 dark:ring-sky-400 dark:ring-offset-slate-900'
                              : ''
                          }`}
                        >
                          <div className="flex items-center gap-1 text-sm font-bold tabular-nums">
                            <span>{formatSignedUsd(cell.netUsd, true)}</span>
                            <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                          </div>
                          <div className="mt-0.5 text-[10px] font-sans opacity-80">
                            {cell.marginPct}% margin · ${cell.targetPrice.toFixed(2)}/kg
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Scenario Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Executive Scenario Comparison
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Click any scenario row to apply its pricing, shock, and credit terms across the platform.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-4">Scenario</th>
                <th className="px-3 py-2.5 text-right">Revenue</th>
                <th className="px-3 py-2.5 text-right">Total OPEX</th>
                <th className="px-3 py-2.5 text-right">Net Profit</th>
                <th className="px-3 py-2.5 text-right">ROI</th>
                <th className="px-3 py-2.5 text-right">Min Cash</th>
                <th className="py-2.5 pl-3 text-right">Payback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {scenarioComparisons.map((row) => (
                <tr
                  key={row.key}
                  onClick={() => {
                    applyStressPreset(row.key);
                    onOpenSimulator?.();
                  }}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                    activeStressPreset === row.key
                      ? 'bg-[#EFF6FF]/75 dark:bg-sky-950/30'
                      : ''
                  }`}
                >
                  <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                    <div className="flex items-center gap-2">
                      <span>{row.label}</span>
                      {activeStressPreset === row.key && (
                        <span className="rounded-full bg-[#3085D2] px-2 py-0.5 text-[10px] font-semibold text-white">
                          Active
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {formatUsd(row.revenueUsd, true)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatUsd(row.totalOpexUsd, true)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                      row.netProfitUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedUsd(row.netProfitUsd, true)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {row.roiPct}%
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatUsd(row.minTreasuryUsd, true)}
                  </td>
                  <td className="py-3 pl-3 text-right font-medium text-slate-700 dark:text-slate-200">
                    {row.breakEvenMonth}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5x5 Granular Yield vs Price Sensitivity Heatmap */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Full 5 × 5 Granular Yield vs. Price Net Profit Sensitivity Matrix ({confidenceBand})
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Net operating profit across ±20% yield and ±20% farm-gate price increments. Click any cell to simulate.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 text-left">Yield \ Price</th>
                {[-20, -10, 0, 10, 20].map((p) => (
                  <th key={p} className="px-2 py-2 font-mono">
                    {p >= 0 ? `+${p}%` : `${p}%`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {cashflow.sensitivityMatrix.map((row) => (
                <tr key={row.yieldDeltaPct}>
                  <td className="py-2.5 pr-3 text-left font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {row.yieldLabel}{' '}
                    <span className="font-normal text-slate-400">({row.tonnes} t)</span>
                  </td>
                  {row.cells.map((cell) => {
                    const positive = cell.netCashUsd >= 0;
                    const strong = cell.netCashUsd >= 500_000;
                    const targetPrice = Number(
                      Math.min(
                        1.55,
                        Math.max(0.45, params.sellingPriceGradeA * (1 + cell.priceDeltaPct / 100))
                      ).toFixed(2)
                    );
                    return (
                      <td key={cell.priceDeltaPct} className="p-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyCell(
                              targetPrice,
                              row.yieldDeltaPct,
                              `Price ${cell.priceDeltaPct >= 0 ? '+' : ''}${cell.priceDeltaPct}% × Yield ${row.yieldLabel}`
                            )
                          }
                          className={`w-full rounded-lg px-2 py-2 font-mono font-semibold tabular-nums transition-transform hover:scale-[1.02] ${
                            strong
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : positive
                              ? 'bg-amber-50/75 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/20 dark:text-rose-300'
                          }`}
                        >
                          {formatSignedUsd(cell.netCashUsd, true)}
                          <div className="text-[10px] font-normal opacity-75">
                            {cell.marginPct}%
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
