import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { DailyFieldEntryInput } from '../data/farmTypes';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useTruth } from '../lib/useTruth';
import { formatSignedUsd, formatUsd } from '../utils/calculations';

type InputMode = 'scouting' | 'weighin';

export const DailyDataInputModal: React.FC = () => {
  const { truth } = useTruth();
  const {
    dailyInputModalOpen,
    setDailyInputModalOpen,
    dailyInputInitialBlockId,
    enrichedBlocks,
    frozenBlockForecasts,
    stage8WeighIns,
    overrides,
    params,
    previewDailyFieldEntry,
    applyDailyFieldEntry,
  } = useFarmState();

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, dailyInputModalOpen, () => setDailyInputModalOpen(false));

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [entryDate, setEntryDate] = useState(todayIso);
  const [selectedBlockId, setSelectedBlockId] = useState('A52');
  const [mode, setMode] = useState<InputMode>('scouting');

  // Searchable block combobox state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [blockQuery, setBlockQuery] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  // Scouting inputs
  const [dat, setDat] = useState('41');
  const [canopyHeightCm, setCanopyHeightCm] = useState('31.3');
  const [stemDiameterMm, setStemDiameterMm] = useState('10.3');
  const [survivalPct, setSurvivalPct] = useState('95.0');
  const [pestPct, setPestPct] = useState('28');
  const [soilMoisturePct, setSoilMoisturePct] = useState('58');

  // Packhouse weigh-in inputs
  const [actualHarvestKg, setActualHarvestKg] = useState('');
  const [gradeASharePct, setGradeASharePct] = useState(String(params.gradeASharePct));
  const [notes, setNotes] = useState('');

  // Initialize selected block when modal opens
  useEffect(() => {
    if (!dailyInputModalOpen) return;
    setEntryDate(new Date().toISOString().slice(0, 10));
    setPickerOpen(false);
    setBlockQuery('');
    const fallbackId =
      dailyInputInitialBlockId ||
      enrichedBlocks.find((b) => b.id === 'A52')?.id ||
      enrichedBlocks.find((b) => b.status === 'planted')?.id ||
      enrichedBlocks[0]?.id ||
      'A52';
    setSelectedBlockId(fallbackId);
  }, [dailyInputModalOpen, dailyInputInitialBlockId, enrichedBlocks]);

  // Pre-fill current block telemetry whenever selectedBlockId or modal open state changes
  const selectedBlock = useMemo(
    () => enrichedBlocks.find((b) => b.id === selectedBlockId) ?? enrichedBlocks[0],
    [enrichedBlocks, selectedBlockId]
  );

  const selectedFrozen = useMemo(
    () => frozenBlockForecasts.find((f) => f.blockId === selectedBlockId) ?? null,
    [frozenBlockForecasts, selectedBlockId]
  );

  useEffect(() => {
    if (!dailyInputModalOpen || !selectedBlock) return;
    const savedWeighIn = stage8WeighIns[selectedBlock.id];
    const savedOv = overrides[selectedBlock.id];

    setDat(String(selectedBlock.estimatedDat || 30));
    setCanopyHeightCm(String(selectedBlock.effectiveHeightCm));
    setStemDiameterMm(String(selectedBlock.effectiveStemDiameterMm));
    setSurvivalPct(String(selectedBlock.effectiveSurvivalPct));
    setPestPct(String(selectedBlock.pestRiskScore));
    setSoilMoisturePct(String(selectedBlock.effectiveSoilMoisturePct));

    const prefillKg =
      savedWeighIn?.actualHarvestKg ??
      savedOv?.actualHarvestKg ??
      selectedFrozen?.p50Kg ??
      Math.round(selectedBlock.areaHa * truth.reconciliation.reconciled.p50_mean_t_ha * 1000);
    setActualHarvestKg(String(Math.round(prefillKg)));
    setGradeASharePct(String(savedOv?.gradeASharePct ?? params.gradeASharePct));
    setNotes(savedOv?.notes ?? '');
  }, [
    dailyInputModalOpen,
    overrides,
    params.gradeASharePct,
    selectedBlock,
    selectedFrozen,
    stage8WeighIns,
    truth.reconciliation.reconciled.p50_mean_t_ha,
  ]);

  // Close block selector dropdown on outside click
  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  const filteredBlocks = useMemo(() => {
    const q = blockQuery.trim().toLowerCase();
    const sorted = [...enrichedBlocks].sort((a, b) => {
      if (a.effectiveStatus === 'idle' && b.effectiveStatus !== 'idle') return 1;
      if (a.effectiveStatus !== 'idle' && b.effectiveStatus === 'idle') return -1;
      return a.id.localeCompare(b.id);
    });
    if (!q) return sorted;
    return sorted.filter(
      (b) =>
        b.id.toLowerCase().includes(q) ||
        `zone ${b.zone}`.includes(q) ||
        `z${String(b.zone).padStart(2, '0')}`.includes(q) ||
        (b.effectiveStatus === 'idle' ? 'unplanted idle pipeline' : 'planted active').includes(q)
    );
  }, [blockQuery, enrichedBlocks]);

  const draftEntry = useMemo<DailyFieldEntryInput>(() => {
    const numOrUndef = (v: string) => {
      const trimmed = v.trim();
      if (!trimmed) return undefined;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : undefined;
    };

    return {
      blockId: selectedBlock?.id ?? 'A52',
      date: entryDate || todayIso,
      mode,
      dat: numOrUndef(dat),
      canopyHeightCm: numOrUndef(canopyHeightCm),
      stemDiameterMm: numOrUndef(stemDiameterMm),
      survivalPct: numOrUndef(survivalPct),
      pestPct: numOrUndef(pestPct),
      soilMoisturePct: numOrUndef(soilMoisturePct),
      actualHarvestKg: numOrUndef(actualHarvestKg),
      gradeASharePct: numOrUndef(gradeASharePct),
      notes: notes.trim() || undefined,
    };
  }, [
    actualHarvestKg,
    canopyHeightCm,
    dat,
    entryDate,
    gradeASharePct,
    mode,
    notes,
    pestPct,
    selectedBlock?.id,
    soilMoisturePct,
    stemDiameterMm,
    survivalPct,
    todayIso,
  ]);

  const preview = useMemo(
    () => (dailyInputModalOpen && selectedBlock ? previewDailyFieldEntry(draftEntry) : null),
    [dailyInputModalOpen, draftEntry, previewDailyFieldEntry, selectedBlock]
  );

  if (!dailyInputModalOpen || !selectedBlock || !preview) return null;

  const canSave =
    mode === 'scouting' ||
    (typeof draftEntry.actualHarvestKg === 'number' && draftEntry.actualHarvestKg > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    applyDailyFieldEntry(draftEntry);
    setDailyInputModalOpen(false);
  };

  const formatSignedTonnes = (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(2)} t`;
  const formatSignedPct = (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;

  const weighInBandStatus =
    mode === 'weighin' && selectedFrozen && draftEntry.actualHarvestKg
      ? draftEntry.actualHarvestKg >= selectedFrozen.p10Kg &&
        draftEntry.actualHarvestKg <= selectedFrozen.p90Kg
        ? 'Inside Frozen P10–P90 Band'
        : draftEntry.actualHarvestKg > selectedFrozen.p90Kg
        ? 'Above P90 (Outperformed Forecast)'
        : 'Below P10 (Under-Delivered Forecast)'
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={() => setDailyInputModalOpen(false)}
    >
      <div
        ref={dialogRef}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Log Today's Field Data"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Log Today&apos;s Field Data
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Update block scouting metrics or packhouse weigh-ins to re-analyze estate KPIs, spatial maps, Stage 8 calibration, and cashflow live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDailyInputModalOpen(false)}
            aria-label="Close daily data input modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {/* Row 1: Date Picker + Searchable Block Selector */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label
                  htmlFor="daily-entry-date"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Observation Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="daily-entry-date"
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="sm:col-span-8" ref={pickerRef}>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Estate Block ({truth.farm.planted_blocks} Planted + {truth.farm.idle_blocks} Unplanted)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPickerOpen((o) => !o)}
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 text-left text-xs text-slate-900 transition-colors hover:border-[#3085D2]/60 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono font-bold text-[#3085D2] dark:text-sky-400">
                        {selectedBlock.id}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="truncate text-slate-600 dark:text-slate-300">
                        Zone {selectedBlock.zone} (Cat {selectedBlock.category}) ·{' '}
                        {selectedBlock.effectiveStatus === 'idle'
                          ? 'Unplanted Pipeline'
                          : `${selectedBlock.estimatedDat} DAT · ${selectedBlock.effectiveSurvivalPct}% surv`}
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>

                  {pickerOpen && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-700 dark:bg-[#0F172A]">
                      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                        <Search className="h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={blockQuery}
                          onChange={(e) => setBlockQuery(e.target.value)}
                          placeholder="Search A52, Zone 9, or unplanted..."
                          autoFocus
                          className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
                        />
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                        {filteredBlocks.length === 0 ? (
                          <div className="px-3 py-5 text-center text-xs text-slate-500">
                            No blocks match &ldquo;{blockQuery}&rdquo;
                          </div>
                        ) : (
                          filteredBlocks.map((b) => {
                            const active = b.id === selectedBlock.id;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => {
                                  setSelectedBlockId(b.id);
                                  setPickerOpen(false);
                                  setBlockQuery('');
                                }}
                                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                                  active
                                    ? 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300'
                                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="w-10 font-mono font-bold">{b.id}</span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    Zone {b.zone} · Cat {b.category}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                                  <span
                                    className={
                                      b.effectiveStatus === 'idle'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {b.effectiveStatus === 'idle'
                                      ? 'Unplanted'
                                      : `${b.estimatedDat}d · ${b.effectiveSurvivalPct}%`}
                                  </span>
                                  {active && <Check className="h-3.5 w-3.5 text-[#3085D2]" />}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {preview.activatesIdleBlock && (
              <div className="rounded-lg border border-[#3085D2]/30 bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#256DB0] dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-300">
                Block <strong className="font-mono">{selectedBlock.id}</strong> is currently in the unplanted pipeline. Saving today&apos;s data will activate it as a planted block across all estate views.
              </div>
            )}

            {/* Mode Segmented Tabs */}
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setMode('scouting')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === 'scouting'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1E293B] dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5 text-[#3085D2] dark:text-sky-400" />
                Field QA/QC Scouting
              </button>
              <button
                type="button"
                onClick={() => setMode('weighin')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === 'weighin'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1E293B] dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Scale className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Packhouse Harvest Weigh-In
              </button>
            </div>

            {/* Mode 1: Field QA/QC Scouting */}
            {mode === 'scouting' ? (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-dat" className="font-semibold text-slate-700 dark:text-slate-300">
                      DAT (Days)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.estimatedDat}d
                    </span>
                  </div>
                  <input
                    id="f-dat"
                    type="number"
                    min={0}
                    max={180}
                    step={1}
                    value={dat}
                    onChange={(e) => setDat(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-height" className="font-semibold text-slate-700 dark:text-slate-300">
                      Canopy Height (cm)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.effectiveHeightCm}
                    </span>
                  </div>
                  <input
                    id="f-height"
                    type="number"
                    min={5}
                    max={160}
                    step={0.5}
                    value={canopyHeightCm}
                    onChange={(e) => setCanopyHeightCm(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-stem" className="font-semibold text-slate-700 dark:text-slate-300">
                      Stem Diameter (mm)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.effectiveStemDiameterMm}
                    </span>
                  </div>
                  <input
                    id="f-stem"
                    type="number"
                    min={1}
                    max={35}
                    step={0.1}
                    value={stemDiameterMm}
                    onChange={(e) => setStemDiameterMm(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-surv" className="font-semibold text-slate-700 dark:text-slate-300">
                      Plant Survival (%)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.effectiveSurvivalPct}%
                    </span>
                  </div>
                  <input
                    id="f-surv"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={survivalPct}
                    onChange={(e) => setSurvivalPct(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-pest" className="font-semibold text-slate-700 dark:text-slate-300">
                      Weekly Pest Pressure (%)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.pestRiskScore}%
                    </span>
                  </div>
                  <input
                    id="f-pest"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={pestPct}
                    onChange={(e) => setPestPct(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label htmlFor="f-moist" className="font-semibold text-slate-700 dark:text-slate-300">
                      Soil Moisture (%)
                    </label>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      Now: {selectedBlock.effectiveSoilMoisturePct}%
                    </span>
                  </div>
                  <input
                    id="f-moist"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={soilMoisturePct}
                    onChange={(e) => setSoilMoisturePct(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              /* Mode 2: Packhouse Harvest Weigh-In */
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <label htmlFor="w-kg" className="font-semibold text-slate-700 dark:text-slate-300">
                        Actual Weighed Harvest (kg)
                      </label>
                      {selectedFrozen && (
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          Frozen P50: {selectedFrozen.p50Kg.toLocaleString()} kg
                        </span>
                      )}
                    </div>
                    <input
                      id="w-kg"
                      type="number"
                      min={1}
                      step={25}
                      value={actualHarvestKg}
                      onChange={(e) => setActualHarvestKg(e.target.value)}
                      placeholder="e.g., 4250"
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <label htmlFor="w-gradea" className="font-semibold text-slate-700 dark:text-slate-300">
                        Grade A Marketable (%)
                      </label>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        Baseline: {params.gradeASharePct}%
                      </span>
                    </div>
                    <input
                      id="w-gradea"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={gradeASharePct}
                      onChange={(e) => setGradeASharePct(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {selectedFrozen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                    <span className="font-mono text-[11px] tabular-nums">
                      Frozen Stage 8 Band · P10 {selectedFrozen.p10Kg.toLocaleString()} kg · P50{' '}
                      {selectedFrozen.p50Kg.toLocaleString()} kg · P90 {selectedFrozen.p90Kg.toLocaleString()} kg
                    </span>
                    {weighInBandStatus && (
                      <span
                        className={`font-semibold ${
                          weighInBandStatus.startsWith('Inside')
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {weighInBandStatus}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Optional Field Note */}
            <div>
              <label
                htmlFor="daily-note"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Agronomist Note (optional)
              </label>
              <input
                id="daily-note"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Foliar Ca(NO3)2 applied, thrips scouted along east row..."
                className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {/* Live "Before vs. After" Impact Preview Box */}
            <div className="rounded-xl border border-[#3085D2]/30 bg-[#EFF6FF]/65 p-4 dark:border-sky-500/30 dark:bg-sky-950/25">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] dark:text-sky-200">
                  <Sparkles className="h-3.5 w-3.5 text-[#3085D2] dark:text-sky-400" />
                  Live Before vs. After Impact Preview
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Updates instantaneously as you type
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#3085D2]/15 pt-3 sm:grid-cols-3 sm:divide-x sm:divide-[#3085D2]/15 dark:border-sky-500/20 dark:sm:divide-sky-500/20">
                <div className="sm:pr-3">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Block {preview.blockId} Predicted Yield
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    <span>{preview.blockBeforeTonnes.toFixed(2)} t</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span>{preview.blockAfterTonnes.toFixed(2)} t</span>
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      preview.blockDeltaPct > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : preview.blockDeltaPct < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatSignedPct(preview.blockDeltaPct)}
                    {preview.blockBeforeRisk !== preview.blockAfterRisk
                      ? ` · Risk ${preview.blockBeforeRisk} → ${preview.blockAfterRisk}`
                      : ` · Risk ${preview.blockAfterRisk}`}
                  </div>
                </div>

                <div className="sm:px-3">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Farm P50 Harvest
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    <span>{preview.farmBeforeP50Tonnes} t</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span>{preview.farmAfterP50Tonnes} t</span>
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      preview.farmYieldDeltaTonnes > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : preview.farmYieldDeltaTonnes < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatSignedTonnes(preview.farmYieldDeltaTonnes)} estate delta
                  </div>
                </div>

                <div className="sm:pl-3">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Risk-Adjusted Net
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    <span>{formatUsd(preview.farmBeforeNetUsd, true)}</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span>{formatUsd(preview.farmAfterNetUsd, true)}</span>
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      preview.farmNetDeltaUsd > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : preview.farmNetDeltaUsd < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatSignedUsd(preview.farmNetDeltaUsd)} cashflow impact
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Persists locally &amp; appends to the Daily Audit Trail
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDailyInputModalOpen(false)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0] disabled:opacity-50"
              >
                Save &amp; Re-Analyze Farm
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
