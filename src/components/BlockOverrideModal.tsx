import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, X } from 'lucide-react';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';

export const BlockOverrideModal: React.FC = () => {
  const {
    editingBlockId,
    setEditingBlockId,
    enrichedBlocks,
    overrides,
    updateBlockOverride,
    clearBlockOverride,
  } = useFarmState();

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, Boolean(editingBlockId), () => setEditingBlockId(null));

  const block = enrichedBlocks.find((b) => b.id === editingBlockId);
  const existing = editingBlockId ? overrides[editingBlockId] : undefined;

  const [survivalPct, setSurvivalPct] = useState<number>(90);
  const [mktFruits, setMktFruits] = useState<number>(18);
  const [pestScore, setPestScore] = useState<number>(25);
  const [statusChoice, setStatusChoice] = useState<'planted' | 'idle'>('planted');
  const [actualHarvestKg, setActualHarvestKg] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (!block) return;
    setSurvivalPct(block.effectiveSurvivalPct);
    setMktFruits(block.effectiveMktFruits);
    setPestScore(block.pestRiskScore);
    setStatusChoice(block.effectiveStatus === 'idle' ? 'idle' : 'planted');
    setActualHarvestKg(
      typeof existing?.actualHarvestKg === 'number' && existing.actualHarvestKg > 0
        ? String(Math.round(existing.actualHarvestKg))
        : ''
    );
    setNotes(existing?.notes ?? '');
  }, [block, existing]);

  if (!editingBlockId || !block) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedHarvest = Number(actualHarvestKg);
    await updateBlockOverride(block.id, {
      survivalPct,
      mktFruits,
      pestScore,
      statusOverride: statusChoice,
      simulatePlanting: statusChoice === 'planted' && block.status === 'idle',
      actualHarvestKg:
        actualHarvestKg.trim() !== '' && !Number.isNaN(parsedHarvest) && parsedHarvest > 0
          ? parsedHarvest
          : undefined,
      notes: notes.trim() || undefined,
    });
    setEditingBlockId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div
        ref={dialogRef}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F172A]"
        role="dialog"
        aria-modal="true"
        aria-label={`Edit Block ${block.id}`}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
              Live QA/QC Override · Zone {block.zone} (Cat {block.category})
            </div>
            <h2 className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
              Block {block.id}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Changes immediately recalculate estate yield, ML projections &amp; 10-month cashflow.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingBlockId(null)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {/* Planting Status */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Block Operational Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['planted', 'idle'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusChoice(st)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    statusChoice === st
                      ? 'border-rose-600 bg-rose-50 text-rose-700 dark:border-rose-500 dark:bg-rose-500/15 dark:text-rose-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {st === 'planted' ? 'Active Planted Block' : 'Idle Reserve (Unplanted)'}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Plant Survival (%)</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {survivalPct.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                step={0.5}
                value={survivalPct}
                onChange={(e) => setSurvivalPct(Number(e.target.value))}
                className="ag-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Marketable Fruits / Plt</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {mktFruits.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={42}
                step={0.5}
                value={mktFruits}
                onChange={(e) => setMktFruits(Number(e.target.value))}
                className="ag-slider w-full"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Pest / Fungal Risk Score</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  pestScore >= 55
                    ? 'text-rose-600 dark:text-rose-400'
                    : pestScore >= 32
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {pestScore}/100 ({pestScore >= 55 ? 'High' : pestScore >= 32 ? 'Moderate' : 'Low'})
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              step={1}
              value={pestScore}
              onChange={(e) => setPestScore(Number(e.target.value))}
              className="ag-slider w-full"
            />
          </div>

          {/* Direct Harvest Weight Override */}
          <div>
            <label
              htmlFor="override-harvest-kg"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Actual Packhouse Harvest Weight Override (kg) — Optional
            </label>
            <input
              id="override-harvest-kg"
              type="number"
              min={0}
              step={100}
              value={actualHarvestKg}
              onChange={(e) => setActualHarvestKg(e.target.value)}
              placeholder={`Baseline ML forecast: ${Math.round(block.harvestKgBase).toLocaleString()} kg`}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="override-notes"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Field Scout QA/QC Note
            </label>
            <input
              id="override-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Foliar Ca(NO3)2 applied after 75-DAT pick #1"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            {block.hasOverride ? (
              <button
                type="button"
                onClick={() => {
                  clearBlockOverride(block.id);
                  setEditingBlockId(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Revert Baseline
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Base area: {block.areaHa} ha
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingBlockId(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
              >
                <Save className="h-3.5 w-3.5" />
                Apply Live Override
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
