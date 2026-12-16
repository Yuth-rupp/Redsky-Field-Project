import React, { useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { FarmBlock, ZoneMetrics } from '../data/farmTypes';
import { formatUsd } from '../utils/calculations';

interface ZoneDetailDrawerProps {
  zone: ZoneMetrics | null;
  blocks: FarmBlock[];
  onClose: () => void;
  onInspectBlock: (blockId: string) => void;
}

export const ZoneDetailDrawer: React.FC<ZoneDetailDrawerProps> = ({
  zone,
  blocks,
  onClose,
  onInspectBlock,
}) => {
  useEffect(() => {
    if (!zone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [zone, onClose]);

  if (!zone) return null;

  const zoneBlocks = blocks.filter((b) => b.zone === zone.zone);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label={`Zone ${zone.zone} details`}
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Category {zone.category} · {zone.category === 'A' ? 'Odd Zone (ExtraTrees)' : 'Even Zone (RandomForest)'}
            </div>
            <h3 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
              Zone {zone.zone} — {zone.statusLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Plain-English takeaway */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-semibold text-[#0F3D2E] dark:text-emerald-400">
              Agronomic Summary
            </div>
            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {zone.plainSummary}
            </p>
          </div>

          {/* Metrics grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active Harvest</div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                {zone.activeHarvestTonnes.toFixed(1)} t
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {zone.activeAreaHa} ha active
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Gross Revenue</div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatUsd(zone.grossRevenueUsd)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Est. commercial inflow
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">7-DAT Survival</div>
              <div
                className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                  zone.avgSurvivalPct < 85
                    ? 'text-rose-600 dark:text-rose-400'
                    : zone.avgSurvivalPct < 90
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {zone.avgSurvivalPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Target ≥ 90%
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Mkt Fruits / Plant</div>
              <div
                className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                  zone.avgMktFruits < 10
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {zone.avgMktFruits.toFixed(1)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Avg YRI {zone.avgYriPct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Blocks in this zone */}
          <div>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Blocks in Zone {zone.zone} ({zoneBlocks.length})
              </h4>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click any block to log or simulate
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {zoneBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onInspectBlock(b.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {b.id}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {b.status === 'idle' ? 'Idle Reserve' : `${b.survivalPct}% surv`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {b.forecastTier}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {(b.harvestKgBase / 1000).toFixed(1)} t
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
