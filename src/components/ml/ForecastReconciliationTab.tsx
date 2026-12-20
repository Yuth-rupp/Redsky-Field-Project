import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Scale, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { useTruth } from '../../lib/useTruth';
import { formatAreaHa, formatTonnes, formatUsd } from '../../lib/truthLoader';
import { reconcileForecasts } from '../../lib/reconciliation';

function ProvenanceBadge({ external, label }: { external: boolean; label: string }) {
  if (external) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200">
      <CheckCircle2 className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

export function ForecastReconciliationTab() {
  const { truth, source } = useTruth();
  const [localWeight, setLocalWeight] = useState<number>(truth.reconciliation.reconciled.local_weight);

  const live = useMemo(
    () =>
      reconcileForecasts({
        plantedAreaHa: truth.farm.planted_area_ha,
        localBaseTonnes: truth.reconciliation.local_method.tonnes_base,
        localConsTonnes: truth.reconciliation.local_method.tonnes_low,
        localOptTonnes: truth.reconciliation.local_method.tonnes_high,
        localCatATonnes: truth.reconciliation.local_method.cat_a_tonnes,
        localCatBTonnes: truth.reconciliation.local_method.cat_b_tonnes,
        transferP10Tonnes: truth.reconciliation.transfer_method.tonnes_p10,
        transferP50Tonnes: truth.reconciliation.transfer_method.tonnes_p50,
        transferP90Tonnes: truth.reconciliation.transfer_method.tonnes_p90,
        sanityBandLowTHa: truth.reconciliation.sanity_band.low_t_ha,
        sanityBandHighTHa: truth.reconciliation.sanity_band.high_t_ha,
        localWeight,
        openingCashUsd: truth.cashflow_baseline_csv.opening_cash_usd,
      }),
    [truth, localWeight]
  );

  const rec = truth.reconciliation;
  const maxBarTonnes = Math.max(live.reconciledP90Tonnes, rec.local_method.tonnes_high, 1);

  return (
    <div className="space-y-6">
      {/* Headline Reconciled Envelope */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sky-50 text-[#3085D2] dark:bg-sky-950/60 dark:text-sky-300">
                <Scale className="h-4 w-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Reconciled Estate Forecast Envelope
              </h2>
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {live.ratioLocalToTransfer.toFixed(2)}× gap
              </span>
            </div>
            <p className="max-w-3xl text-xs text-slate-600 dark:text-slate-400">
              Both forecasting methods remain visible until Stage 8 packhouse scale weights arrive (currently{' '}
              <span className="font-mono tabular-nums">0 / {truth.farm.planted_blocks}</span> blocks weighed). P50 uses a
              log-space geometric mean; P10–P90 spans the full union of both methods.
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Planted Estate Basis ({truth.farm.planted_blocks}/{truth.farm.mapped_blocks} blocks)
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatAreaHa(truth.farm.planted_area_ha)}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              Truth hash <span className="font-mono">{truth.data_hash}</span> · {source === 'runtime_artifact' ? 'live artifact' : 'bundled artifact'}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-md border border-[#3085D2]/30 bg-sky-50/50 p-4 dark:border-sky-700/50 dark:bg-sky-950/20">
            <div className="text-xs font-medium text-sky-900 dark:text-sky-200">
              Reconciled P50 ({Math.round(live.localWeight * 100)}/{Math.round(live.transferWeight * 100)} blend)
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatTonnes(live.reconciledP50Tonnes)}
            </div>
            <div className="mt-1 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
              {live.reconciledP50THa.toFixed(2)} t/ha across {formatAreaHa(truth.farm.planted_area_ha)}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Widened P10–P90 Envelope</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {Math.round(live.reconciledP10Tonnes).toLocaleString()} – {Math.round(live.reconciledP90Tonnes).toLocaleString()} t
            </div>
            <div className="mt-1 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
              {live.reconciledP10THa.toFixed(2)} – {live.reconciledP90THa.toFixed(2)} t/ha ({live.spreadFactor.toFixed(2)}× spread)
            </div>
          </div>

          <div className="rounded-md border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-amber-900 dark:text-amber-200">Provisional Sanity Band</span>
              <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100">
                {rec.sanity_band.citation_status}
              </span>
            </div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {live.sanityBand.lowTHa} – {live.sanityBand.highTHa} t/ha
            </div>
            <div className="mt-1 text-xs text-amber-900/80 dark:text-amber-200/80">
              Local: {live.sanityBand.localInside ? 'inside' : 'above'} · Transfer:{' '}
              {live.sanityBand.transferInside ? 'inside' : 'below'} · Reconciled P50:{' '}
              {live.sanityBand.reconciledInside ? 'inside' : 'outside'}
            </div>
          </div>
        </div>

        {/* Interactive weight slider */}
        <div className="mt-5 rounded-md border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#3085D2]" />
              Pre-calibration Blend Weight (defaults to 50/50 until ≥30 Stage 8 weigh-ins)
            </div>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
              <span className="text-slate-700 dark:text-slate-200">Local: {Math.round(localWeight * 100)}%</span>
              <span className="text-slate-500">|</span>
              <span className="text-amber-700 dark:text-amber-300">Transfer: {Math.round((1 - localWeight) * 100)}%</span>
              {Math.abs(localWeight - 0.5) > 0.001 && (
                <button
                  type="button"
                  onClick={() => setLocalWeight(0.5)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-sans text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  Reset 50/50
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={localWeight}
            onChange={(e) => setLocalWeight(parseFloat(e.target.value))}
            aria-label="Weight on local decomposed yield method"
            className="mt-2 h-1.5 w-full cursor-pointer accent-[#3085D2]"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span>0% (Transfer prior only)</span>
            <span>50/50 Geometric Mean</span>
            <span>100% (Local workbook only)</span>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Method A — {rec.local_method.label}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Cat A: <span className="font-mono tabular-nums">{formatTonnes(rec.local_method.cat_a_tonnes)}</span> · Cat B:{' '}
                <span className="font-mono tabular-nums">{formatTonnes(rec.local_method.cat_b_tonnes)}</span>
              </p>
            </div>
            <ProvenanceBadge
              external={rec.local_method.provenance.external_benchmark}
              label={rec.local_method.provenance.label}
            />
          </div>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatTonnes(rec.local_method.tonnes_base)}
            </span>
            <span className="font-mono text-sm tabular-nums text-slate-600 dark:text-slate-400">
              {rec.local_method.mean_t_ha.toFixed(2)} t/ha
            </span>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
            Range (cons – opt): {formatTonnes(rec.local_method.tonnes_low)} – {formatTonnes(rec.local_method.tonnes_high)} ·{' '}
            {rec.local_method.density_plants_ha.toLocaleString()} plants/ha assumption
          </div>
          <div className="mt-4">
            <div className="h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
              <div
                className="relative h-full bg-[#3085D2]/30"
                style={{
                  marginLeft: `${(rec.local_method.tonnes_low / maxBarTonnes) * 100}%`,
                  width: `${Math.max(2, ((rec.local_method.tonnes_high - rec.local_method.tonnes_low) / maxBarTonnes) * 100)}%`,
                }}
              >
                <div
                  className="absolute top-0 bottom-0 w-1 bg-[#3085D2]"
                  style={{
                    left: `${
                      ((rec.local_method.tonnes_base - rec.local_method.tonnes_low) /
                        Math.max(1, rec.local_method.tonnes_high - rec.local_method.tonnes_low)) *
                      100
                    }%`,
                  }}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {rec.local_method.provenance.source_note}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200/80 bg-white p-5 shadow-xs dark:border-amber-800/50 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Method B — {rec.transfer_method.label}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                High-risk blocks: <span className="font-mono tabular-nums">{rec.transfer_method.high_risk_blocks}</span> /{' '}
                {truth.farm.planted_blocks} · Next 7d marketable:{' '}
                <span className="font-mono tabular-nums">{formatTonnes(rec.transfer_method.next_7d_marketable_tonnes)}</span>
              </p>
            </div>
            <ProvenanceBadge
              external={rec.transfer_method.provenance.external_benchmark}
              label={rec.transfer_method.provenance.label}
            />
          </div>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatTonnes(rec.transfer_method.tonnes_p50)}
            </span>
            <span className="font-mono text-sm tabular-nums text-slate-600 dark:text-slate-400">
              {rec.transfer_method.mean_t_ha.toFixed(2)} t/ha
            </span>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
            Range (P10 – P90): {formatTonnes(rec.transfer_method.tonnes_p10)} – {formatTonnes(rec.transfer_method.tonnes_p90)}
          </div>
          <div className="mt-4">
            <div className="h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
              <div
                className="relative h-full bg-amber-400/35"
                style={{
                  marginLeft: `${(rec.transfer_method.tonnes_p10 / maxBarTonnes) * 100}%`,
                  width: `${Math.max(2, ((rec.transfer_method.tonnes_p90 - rec.transfer_method.tonnes_p10) / maxBarTonnes) * 100)}%`,
                }}
              >
                <div
                  className="absolute top-0 bottom-0 w-1 bg-amber-600"
                  style={{
                    left: `${
                      ((rec.transfer_method.tonnes_p50 - rec.transfer_method.tonnes_p10) /
                        Math.max(1, rec.transfer_method.tonnes_p90 - rec.transfer_method.tonnes_p10)) *
                      100
                    }%`,
                  }}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {rec.transfer_method.provenance.source_note}
            </p>
          </div>
        </div>
      </div>

      {/* Range Comparison Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Visual Scale & Provisional Sanity Band ({formatAreaHa(truth.farm.planted_area_ha)})
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Info className="h-3.5 w-3.5" />
            Shaded region = {live.sanityBand.lowTHa}–{live.sanityBand.highTHa} t/ha provisional band (needs source)
          </span>
        </div>
        <div className="relative mt-4 space-y-3">
          {[
            {
              label: 'Local Decomposed',
              low: rec.local_method.tonnes_low,
              mid: rec.local_method.tonnes_base,
              high: rec.local_method.tonnes_high,
              barClass: 'bg-[#3085D2]/30',
              dotClass: 'bg-[#3085D2]',
            },
            {
              label: 'WorldVeg Transfer Prior',
              low: rec.transfer_method.tonnes_p10,
              mid: rec.transfer_method.tonnes_p50,
              high: rec.transfer_method.tonnes_p90,
              barClass: 'bg-amber-400/35',
              dotClass: 'bg-amber-600',
            },
            {
              label: 'Reconciled Envelope',
              low: live.reconciledP10Tonnes,
              mid: live.reconciledP50Tonnes,
              high: live.reconciledP90Tonnes,
              barClass: 'bg-emerald-500/25',
              dotClass: 'bg-emerald-600',
            },
          ].map((row) => {
            const sanityLeft = ((live.sanityBand.lowTHa * truth.farm.planted_area_ha) / maxBarTonnes) * 100;
            const sanityWidth =
              (((live.sanityBand.highTHa - live.sanityBand.lowTHa) * truth.farm.planted_area_ha) / maxBarTonnes) * 100;
            const barLeft = (row.low / maxBarTonnes) * 100;
            const barWidth = Math.max(1.5, ((row.high - row.low) / maxBarTonnes) * 100);
            const dotLeft = (row.mid / maxBarTonnes) * 100;

            return (
              <div key={row.label} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[190px_1fr_140px]">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">{row.label}</div>
                <div className="relative h-6 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                  <div
                    className="absolute top-0 bottom-0 border-x border-dashed border-amber-400/70 bg-amber-100/40 dark:bg-amber-900/20"
                    style={{ left: `${Math.min(100, sanityLeft)}%`, width: `${Math.max(0, Math.min(100 - sanityLeft, sanityWidth))}%` }}
                  />
                  <div
                    className={`absolute top-1.5 bottom-1.5 rounded-sm ${row.barClass}`}
                    style={{ left: `${barLeft}%`, width: `${barWidth}%` }}
                  />
                  <div
                    className={`absolute top-0.5 bottom-0.5 w-1.5 -translate-x-1/2 rounded-full ${row.dotClass}`}
                    style={{ left: `${dotLeft}%` }}
                  />
                </div>
                <div className="text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                  {Math.round(row.mid).toLocaleString()} t{' '}
                  <span className="text-[10px] text-slate-500">({Math.round(row.low)}–{Math.round(row.high)})</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Likely Causes Table */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Root-Cause Audit for the {live.ratioLocalToTransfer.toFixed(2)}× Discrepancy
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Factor</th>
                <th className="px-4 py-2.5 font-medium">Local Decomposed</th>
                <th className="px-4 py-2.5 font-medium">Transfer Prior</th>
                <th className="px-4 py-2.5 font-medium">Assessment</th>
                <th className="px-4 py-2.5 font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rec.likely_causes.map((cause) => (
                <tr key={cause.factor} className="align-top">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{cause.factor}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{cause.local_assumption}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{cause.transfer_assumption}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{cause.estimated_share_note}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {cause.evidence_status === 'verified_in_repo' ? (
                      <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                        Verified in repo
                      </span>
                    ) : (
                      <span className="inline-flex rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                        Inferred (needs source)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cashflow Impact Table */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#3085D2]" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recomputed Treasury & Cashflow Impact
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Derived from baseline <span className="font-mono">monthly_cashflow.csv</span> cost & price structure
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Scenario</th>
                <th className="px-4 py-2.5 font-medium">Gross Harvest</th>
                <th className="px-4 py-2.5 font-medium">Salable (96%)</th>
                <th className="px-4 py-2.5 font-medium">Revenue</th>
                <th className="px-4 py-2.5 font-medium">Total Outflow</th>
                <th className="px-4 py-2.5 font-medium">Net Cashflow</th>
                <th className="px-4 py-2.5 font-medium">Ending Cash</th>
                <th className="px-4 py-2.5 font-medium">ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums dark:divide-slate-800">
              {[
                { label: 'Local Baseline Only', row: live.cashflowImpact.localBaselineOnly, highlight: false },
                { label: 'WorldVeg Transfer Prior Only', row: live.cashflowImpact.transferPriorOnly, highlight: false },
                { label: 'Reconciled P10 (Downside)', row: live.cashflowImpact.reconciledEnvelope.P10, highlight: false },
                { label: 'Reconciled P50 (Planning Base)', row: live.cashflowImpact.reconciledEnvelope.P50, highlight: true },
                { label: 'Reconciled P90 (Upside)', row: live.cashflowImpact.reconciledEnvelope.P90, highlight: false },
              ].map(({ label, row, highlight }) => (
                <tr
                  key={label}
                  className={
                    highlight ? 'bg-sky-50/70 font-semibold dark:bg-sky-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="px-4 py-2.5 text-left font-sans text-slate-900 dark:text-slate-100">{label}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{formatTonnes(row.harvest_tonnes)}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{formatTonnes(row.salable_tonnes)}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{formatUsd(row.revenue_usd)}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{formatUsd(row.total_outflow_usd)}</td>
                  <td
                    className={`px-4 py-2.5 ${
                      row.net_cashflow_usd < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatUsd(row.net_cashflow_usd)}
                  </td>
                  <td
                    className={`px-4 py-2.5 ${
                      row.ending_cash_usd < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatUsd(row.ending_cash_usd)}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{row.roi_pct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reproducible Local CV Summary */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Reproducible Local Cross-Validation (<span className="font-mono">data/processed/cv_metrics.csv</span>)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Horizon</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 text-right font-medium">n</th>
                <th className="px-4 py-2.5 text-right font-medium">CV R²</th>
                <th className="px-4 py-2.5 text-right font-medium">CV MAE</th>
                <th className="px-4 py-2.5 text-right font-medium">CV RMSE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums dark:divide-slate-800">
              {truth.local_cv_metrics.map((m) => (
                <tr key={`${m.category}-${m.horizon_code}`}>
                  <td className="px-4 py-2.5 font-sans text-slate-900 dark:text-slate-100">
                    {m.category === 'Category_A' ? 'Category A' : 'Category B'}
                  </td>
                  <td className="px-4 py-2.5 font-sans text-slate-700 dark:text-slate-300">{m.horizon}</td>
                  <td className="px-4 py-2.5 font-sans">
                    {m.is_nowcast ? (
                      <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-200">
                        Mid-season nowcast
                      </span>
                    ) : (
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                        Early forecast
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{m.n_blocks}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-slate-900 dark:text-white">
                    {m.cv_r2.toFixed(3)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{m.cv_mae.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{m.cv_rmse.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
