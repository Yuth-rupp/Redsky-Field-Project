import React from 'react';
import { useFarmState } from '../../hooks/useFarmState';
import { formatSignedUsd, formatUsd } from '../../utils/calculations';

export const ScenarioMatrixTab: React.FC = () => {
  const {
    cashflow,
    confidenceBand,
    scenarioComparisons,
    activeStressPreset,
    applyStressPreset,
  } = useFarmState();

  return (
    <div className="space-y-6">
      {/* Side-by-Side Scenario Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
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
                  onClick={() => applyStressPreset(row.key)}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                    activeStressPreset === row.key
                      ? 'bg-rose-50/50 dark:bg-rose-950/20'
                      : ''
                  }`}
                >
                  <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                    {row.label}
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

      {/* 5x5 Yield vs Price Sensitivity Heatmap */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          5 × 5 Yield vs. Price Net Profit Sensitivity Matrix ({confidenceBand})
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Net operating profit across ±20% yield and ±20% farm-gate price shifts.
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
                    return (
                      <td key={cell.priceDeltaPct} className="p-1.5">
                        <div
                          className={`rounded-lg px-2 py-2 font-mono font-semibold tabular-nums ${
                            strong
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : positive
                              ? 'bg-slate-50 text-slate-800 dark:bg-slate-800/80 dark:text-slate-200'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          }`}
                        >
                          {formatSignedUsd(cell.netCashUsd, true)}
                          <div className="text-[10px] font-normal opacity-75">
                            {cell.marginPct}%
                          </div>
                        </div>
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
