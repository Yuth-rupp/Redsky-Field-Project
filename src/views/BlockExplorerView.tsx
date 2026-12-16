import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Search,
  Sprout,
  X,
} from 'lucide-react';
import { HelpPopover } from '../components/HelpPopover';
import type {
  BlockOverride,
  DensityMode,
  FarmBlock,
  ViewMode,
  YieldScenario,
} from '../data/farmTypes';
import { formatUsd, getScaleMultiplier } from '../utils/calculations';

interface BlockExplorerViewProps {
  blocks: FarmBlock[];
  overrides: Record<string, BlockOverride>;
  onLogHarvest: (blockId: string, actualHarvestKg: number | null, notes: string) => Promise<'postgresql' | 'local'>;
  onToggleIdleBlock: (blockId: string, activate: boolean) => Promise<'postgresql' | 'local'>;
  simulateAllIdle: boolean;
  onToggleSimulateAllIdle: () => void;
  density: DensityMode;
  yieldScenario: YieldScenario;
  blendedGrossPriceKg: number;
  viewMode: ViewMode;
  initialSelectedBlockId: string | null;
  onClearInitialSelectedBlock: () => void;
}

type BlockFilter = 'all' | 'catA' | 'catB' | 'attention' | 'idle';

export const BlockExplorerView: React.FC<BlockExplorerViewProps> = ({
  blocks,
  overrides,
  onLogHarvest,
  onToggleIdleBlock,
  simulateAllIdle,
  onToggleSimulateAllIdle,
  density,
  yieldScenario,
  blendedGrossPriceKg,
  viewMode,
  initialSelectedBlockId,
  onClearInitialSelectedBlock,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BlockFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedBlockId);
  const [harvestInput, setHarvestInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const scale = getScaleMultiplier(density, yieldScenario);
  const effectivePrice = blendedGrossPriceKg > 0 ? blendedGrossPriceKg : 0.782;

  useEffect(() => {
    if (initialSelectedBlockId) {
      setSelectedId(initialSelectedBlockId);
      onClearInitialSelectedBlock();
    }
  }, [initialSelectedBlockId, onClearInitialSelectedBlock]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? null,
    [blocks, selectedId]
  );

  useEffect(() => {
    if (!selectedBlock) return;
    const ov = overrides[selectedBlock.id];
    setHarvestInput(
      typeof ov?.actualHarvestKg === 'number' ? String(Math.round(ov.actualHarvestKg)) : ''
    );
    setNotesInput(ov?.notes ?? '');
    setSaveToast(null);
  }, [selectedBlock, overrides]);

  useEffect(() => {
    if (!selectedBlock) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedBlock]);

  const getBlockVisualState = (b: FarmBlock) => {
    const ov = overrides[b.id];
    if (b.status === 'idle') {
      const sim = simulateAllIdle || Boolean(ov?.simulatePlanting);
      return sim ? 'idle-simulated' : 'idle';
    }
    if (b.zone === 9 || b.zone === 7) return 'benchmark';
    if (b.survivalPct < 85 || b.zone === 1 || b.zone === 8 || b.zone === 10 || b.mktFruits < 10) {
      return 'watch';
    }
    return 'healthy';
  };

  const isAttentionBlock = (b: FarmBlock) =>
    b.status === 'planted' && (b.survivalPct < 85 || b.zone === 1 || b.zone === 8 || b.zone === 10 || b.mktFruits < 10);

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blocks.filter((b) => {
      if (filter === 'catA' && b.category !== 'A') return false;
      if (filter === 'catB' && b.category !== 'B') return false;
      if (filter === 'attention' && !isAttentionBlock(b)) return false;
      if (filter === 'idle' && b.status !== 'idle') return false;
      if (q) {
        const matchId = b.id.toLowerCase().includes(q);
        const matchZone = `zone ${b.zone}`.includes(q) || String(b.zone) === q;
        const matchTier = b.forecastTier.toLowerCase().includes(q);
        return matchId || matchZone || matchTier;
      }
      return true;
    });
  }, [blocks, filter, search]);

  const zones = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  // Summary of simulated idle blocks
  const idleBlocks = blocks.filter((b) => b.status === 'idle');
  const simIdleBlocks = idleBlocks.filter(
    (b) => simulateAllIdle || overrides[b.id]?.simulatePlanting
  );
  const simIdleTonnes = simIdleBlocks.reduce((s, b) => s + (b.harvestKgBase * scale) / 1000, 0);
  const simIdleRevenue = simIdleTonnes * 1000 * effectivePrice;
  const loggedActualCount = blocks.filter(
    (b) => b.status === 'planted' && typeof overrides[b.id]?.actualHarvestKg === 'number' && overrides[b.id]!.actualHarvestKg! > 0
  ).length;

  const handleSaveHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBlock) return;
    setSaving(true);
    const kg = parseFloat(harvestInput);
    if (!Number.isFinite(kg) || kg <= 0) {
      await onLogHarvest(selectedBlock.id, null, '');
      setSaveToast('Cleared actual harvest — reverted to ML forecast.');
      setSaving(false);
      return;
    }
    const target = await onLogHarvest(selectedBlock.id, Math.round(kg), notesInput.trim());
    setSaveToast(
      target === 'postgresql'
        ? `Saved ${Math.round(kg).toLocaleString()} kg to PostgreSQL (harvest_logs).`
        : `Saved ${Math.round(kg).toLocaleString()} kg to Local Session — totals & cashflow updated.`
    );
    setSaving(false);
  };

  const handleToggleSingleIdle = async (block: FarmBlock) => {
    setSaving(true);
    const nextActive = !Boolean(overrides[block.id]?.simulatePlanting);
    const target = await onToggleIdleBlock(block.id, nextActive);
    setSaveToast(
      target === 'postgresql'
        ? `Block ${block.id} updated in PostgreSQL (farm_blocks).`
        : `Block ${block.id} ${nextActive ? 'activated' : 'held idle'} in Local Session.`
    );
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Filter & Search Control Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search + Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search block (e.g. A52, B11*, Zone 9)..."
                className="w-64 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0F3D2E] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {(
              [
                { id: 'all', label: `All (${blocks.length})` },
                { id: 'catA', label: 'Odd Zones · Cat A' },
                { id: 'catB', label: 'Even Zones · Cat B' },
                { id: 'attention', label: 'Needs Attention' },
                { id: 'idle', label: '15 Idle Blocks' },
              ] as { id: BlockFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === f.id
                    ? 'bg-[#0F3D2E] text-white dark:bg-emerald-600'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Live Expansion & Logging Counter */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="font-mono text-slate-600 tabular-nums dark:text-slate-300">
              {simIdleBlocks.length}/15 Idle Simulated:{' '}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                +{simIdleTonnes.toFixed(1)} t / +{formatUsd(simIdleRevenue, true)}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleSimulateAllIdle}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                simulateAllIdle
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F3D2E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Sprout className="h-3.5 w-3.5" />
              <span>{simulateAllIdle ? 'Reset All 15 Idle' : 'Simulate All 15 Idle'}</span>
            </button>
          </div>
        </div>

        {/* Status Legend */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-emerald-600" />
              Benchmark (Zones 7 &amp; 9)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-teal-500/80" />
              Healthy Planted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-amber-400" />
              Watch / Hotspot (Surv &lt;85% or Flower Drop)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs border border-dashed border-slate-400 bg-slate-100 dark:bg-slate-800" />
              Idle Reserve (Click to Simulate)
            </span>
            {loggedActualCount > 0 && (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                · {loggedActualCount} actual harvest{loggedActualCount > 1 ? 's' : ''} logged
              </span>
            )}
          </div>
          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: '113-Block Visual Farm Grid',
              what: 'Every tile represents one 0.885-hectare commercial field block arranged by its irrigation zone (Zones 1–10).',
              why: 'Gives field managers block-level traceability to log actual picking scale tickets or test planting idle reserve blocks.',
              action: 'Click any tile to open the Block Inspector Drawer on the right.',
            }}
          />
        </div>
      </div>

      {/* 10-Zone x 113-Block Spatial Visual Grid */}
      {filteredBlocks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No blocks match "{search}" under this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="mt-3 rounded-lg bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14533E]"
          >
            Reset Search &amp; Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {zones.map((zone) => {
            const zBlocks = filteredBlocks.filter((b) => b.zone === zone);
            if (zBlocks.length === 0) return null;
            const cat = zone % 2 === 1 ? 'A' : 'B';
            const zoneTonnes = zBlocks.reduce((s, b) => {
              const ov = overrides[b.id];
              if (b.status === 'idle' && !(simulateAllIdle || ov?.simulatePlanting)) return s;
              const kg =
                b.status === 'planted' && typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0
                  ? ov.actualHarvestKg
                  : b.harvestKgBase * scale;
              return s + kg / 1000;
            }, 0);

            return (
              <div
                key={zone}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Zone {zone}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · Cat {cat} ({cat === 'A' ? 'Odd' : 'Even'})
                      </span>
                    </div>
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                    {zBlocks.length} blocks · {zoneTonnes.toFixed(1)} t
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {zBlocks.map((b) => {
                    const state = getBlockVisualState(b);
                    const ov = overrides[b.id];
                    const hasActual =
                      b.status === 'planted' &&
                      typeof ov?.actualHarvestKg === 'number' &&
                      ov.actualHarvestKg > 0;
                    const displayTonnes = hasActual
                      ? (ov!.actualHarvestKg! / 1000).toFixed(1)
                      : ((b.harvestKgBase * scale) / 1000).toFixed(1);

                    let tileClass =
                      'border-teal-200 bg-teal-50/70 text-teal-950 hover:border-teal-500 dark:border-teal-800/80 dark:bg-teal-950/35 dark:text-teal-100';
                    if (state === 'benchmark') {
                      tileClass =
                        'border-emerald-300 bg-emerald-100/75 text-emerald-950 hover:border-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/55 dark:text-emerald-100';
                    } else if (state === 'watch') {
                      tileClass =
                        b.survivalPct < 80
                          ? 'border-rose-300 bg-rose-50/90 text-rose-950 hover:border-rose-500 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-100'
                          : 'border-amber-300 bg-amber-50/90 text-amber-950 hover:border-amber-500 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100';
                    } else if (state === 'idle') {
                      tileClass =
                        'border-dashed border-slate-300 bg-slate-50 text-slate-600 hover:border-[#0F3D2E] dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300';
                    } else if (state === 'idle-simulated') {
                      tileClass =
                        'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500/40 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100';
                    }

                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        className={`relative rounded-lg border p-2 text-left transition-all duration-150 ${tileClass} ${
                          selectedId === b.id ? 'ring-2 ring-[#0F3D2E] dark:ring-emerald-400' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-xs font-bold">{b.id}</span>
                          {hasActual && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          )}
                          {state === 'idle-simulated' && (
                            <Sprout className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          )}
                        </div>
                        <div className="mt-1 font-mono text-[11px] font-semibold tabular-nums">
                          {state === 'idle' ? `+${displayTonnes}t` : `${displayTonnes}t`}
                        </div>
                        <div className="truncate text-[10px] opacity-80">
                          {state === 'idle'
                            ? 'Idle'
                            : state === 'idle-simulated'
                            ? 'Sim Plant'
                            : hasActual
                            ? 'Actual kg'
                            : `${b.survivalPct.toFixed(0)}% surv`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-Over Block Inspector Drawer */}
      {selectedBlock && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setSelectedId(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label={`Block ${selectedBlock.id} inspector`}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Zone {selectedBlock.zone} · Category {selectedBlock.category} ({selectedBlock.category === 'A' ? 'Odd' : 'Even'})
                </div>
                <h3 className="mt-0.5 font-mono text-xl font-bold text-slate-900 dark:text-white">
                  Block {selectedBlock.id}
                </h3>
                <div className="mt-1 text-xs font-semibold text-[#0D9488] dark:text-teal-400">
                  {selectedBlock.forecastTier}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close block inspector"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {(() => {
                const ov = overrides[selectedBlock.id];
                const isIdle = selectedBlock.status === 'idle';
                const isSimIdle = isIdle && (simulateAllIdle || Boolean(ov?.simulatePlanting));
                const hasActual =
                  !isIdle && typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0;
                const activeKg = hasActual
                  ? ov!.actualHarvestKg!
                  : selectedBlock.harvestKgBase * scale;
                const estRev = activeKg * effectivePrice;
                const estOpex = selectedBlock.areaHa * 4418 + activeKg * 0.11;
                const estProfit = estRev - estOpex;

                return (
                  <>
                    {/* Key Block Metrics */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Block Area</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {selectedBlock.areaHa.toFixed(3)} ha
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedBlock.plantingDate || 'Not planted yet'}
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">7-DAT Survival</div>
                        <div
                          className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                            selectedBlock.survivalPct < 85
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {selectedBlock.survivalPct.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Band: {selectedBlock.survivalBand}
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {hasActual ? 'Logged Actual Yield' : isIdle ? 'Potential Yield' : 'Forecast Yield'}
                        </div>
                        <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {(activeKg / 1000).toFixed(2)} t
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          {Math.round(activeKg).toLocaleString()} kg
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Net Profit</div>
                        <div
                          className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                            estProfit >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatUsd(estProfit)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          Rev {formatUsd(estRev)}
                        </div>
                      </div>
                    </div>

                    {/* Agronomic Snapshot */}
                    {!isIdle && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="font-bold text-slate-900 dark:text-white">
                          Field Telemetry Snapshot
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-y-2 text-slate-600 dark:text-slate-300 tabular-nums">
                          <div>Mkt Fruits / Plant: <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedBlock.mktFruits.toFixed(1)}</span></div>
                          <div>Single Fruit Vol: <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedBlock.sfvCm3.toFixed(2)} cm³</span></div>
                          <div>Yield Realization: <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedBlock.yriPct.toFixed(1)}%</span></div>
                          <div>Harvest Window: <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedBlock.harvestStart || 'TBD'}</span></div>
                          {viewMode === 'technical' && (
                            <>
                              <div>Plant Height Mean: <span className="font-mono font-semibold">{selectedBlock.heightCm ?? '—'} cm</span></div>
                              <div>QC Issues Repaired: <span className="font-mono font-semibold">{selectedBlock.qcIssues}</span></div>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Interactive Action Control: Idle Block Simulation OR Planted Block Harvest Logger */}
                    {isIdle ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              Simulate Planting Block {selectedBlock.id}
                            </h4>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                              Adds{' '}
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                +{(activeKg / 1000).toFixed(2)} t
                              </span>{' '}
                              and{' '}
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                +{formatUsd(estRev)}
                              </span>{' '}
                              revenue directly into Executive Command and Cashflow.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={simulateAllIdle}
                          onClick={() => handleToggleSingleIdle(selectedBlock)}
                          className={`mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition-colors ${
                            isSimIdle
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'bg-[#0F3D2E] text-white hover:bg-[#14533E]'
                          } disabled:opacity-60`}
                        >
                          <Sprout className="h-4 w-4" />
                          <span>
                            {simulateAllIdle
                              ? 'Included via "Simulate All 15 Idle"'
                              : isSimIdle
                              ? 'Simulated as Planted (Click to Hold Idle)'
                              : 'Simulate Planting This Block'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSaveHarvest}
                        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            Log Actual Harvest (kg)
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Enter real packhouse weight to override the ML forecast ({Math.round(selectedBlock.harvestKgBase * scale).toLocaleString()} kg) and immediately update farm cashflow.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Cumulative Actual Harvest (kg)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={harvestInput}
                            onChange={(e) => setHarvestInput(e.target.value)}
                            placeholder={`e.g. ${Math.round(selectedBlock.harvestKgBase * scale)}`}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[0.9, 1.0, 1.15].map((mult) => {
                            const val = Math.round(selectedBlock.harvestKgBase * scale * mult);
                            return (
                              <button
                                key={mult}
                                type="button"
                                onClick={() => setHarvestInput(String(val))}
                                className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {mult === 0.9 ? '-10%' : mult === 1.0 ? 'Match Forecast' : '+15%'} ({val.toLocaleString()} kg)
                              </button>
                            );
                          })}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Field Supervisor Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={notesInput}
                            onChange={(e) => setNotesInput(e.target.value)}
                            placeholder="e.g. Pick #1–3 scale ticket verified"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          />
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 rounded-lg bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white hover:bg-[#14533E] transition-colors disabled:opacity-60"
                          >
                            {saving ? 'Saving...' : 'Save Actual Harvest'}
                          </button>
                          {hasActual && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={async () => {
                                setSaving(true);
                                await onLogHarvest(selectedBlock.id, null, '');
                                setHarvestInput('');
                                setNotesInput('');
                                setSaveToast('Reverted block to ML forecast.');
                                setSaving(false);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 disabled:opacity-60"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset
                            </button>
                          )}
                        </div>

                        {saveToast && (
                          <div className="rounded-lg bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {saveToast}
                          </div>
                        )}
                      </form>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
