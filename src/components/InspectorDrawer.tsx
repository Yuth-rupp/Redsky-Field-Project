import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  FlaskConical,
  RotateCcw,
  Save,
  Sprout,
  X,
} from 'lucide-react';
import { GROWTH_STANDARD_CURVE, SOIL_LAB_FULL_PROFILES } from '../data/farmData';
import {
  buildZoneForecastsFromTruth,
  SOILGRIDS_DNTY_PROFILE,
} from '../data/scientificData';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatUsd } from '../utils/calculations';

type InspectorTab = 'overview' | 'agronomy' | 'edit';

export const InspectorDrawer: React.FC = () => {
  const { truth } = useTruth();
  const {
    selectedBlockDrawerId,
    setSelectedBlockDrawerId,
    selectedZoneNum,
    setSelectedZoneNum,
    enrichedBlocks,
    zones,
    frozenBlockForecasts,
    stage8WeighIns,
    overrides,
    updateBlockOverride,
    clearBlockOverride,
    upsertStage8WeighIn,
    darkMode,
  } = useFarmState();

  const [tab, setTab] = useState<InspectorTab>('overview');

  const isBlockMode = Boolean(selectedBlockDrawerId);
  const isZoneMode = !isBlockMode && selectedZoneNum !== null;
  const isOpen = isBlockMode || isZoneMode;

  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(drawerRef, isOpen, () => {
    setSelectedBlockDrawerId(null);
    setSelectedZoneNum(null);
  });

  const block = useMemo(
    () =>
      selectedBlockDrawerId
        ? enrichedBlocks.find((b) => b.id === selectedBlockDrawerId) ?? null
        : null,
    [enrichedBlocks, selectedBlockDrawerId]
  );

  const blockFrozen = useMemo(
    () =>
      block
        ? frozenBlockForecasts.find((f) => f.blockId === block.id) ?? null
        : null,
    [block, frozenBlockForecasts]
  );

  const activeZoneNum = block ? block.zone : selectedZoneNum;
  const zone = useMemo(
    () => (activeZoneNum !== null ? zones.find((z) => z.zone === activeZoneNum) ?? null : null),
    [activeZoneNum, zones]
  );
  const zoneForecasts = useMemo(() => buildZoneForecastsFromTruth(truth), [truth]);
  const zoneP10P90 = useMemo(
    () =>
      activeZoneNum !== null
        ? zoneForecasts.find((z) => z.zone === activeZoneNum) ?? null
        : null,
    [activeZoneNum, zoneForecasts]
  );
  const zoneBlocks = useMemo(
    () =>
      activeZoneNum !== null
        ? enrichedBlocks.filter((b) => b.zone === activeZoneNum)
        : [],
    [activeZoneNum, enrichedBlocks]
  );

  // Edit state for block mode
  const [survivalInput, setSurvivalInput] = useState('');
  const [fruitsInput, setFruitsInput] = useState('');
  const [pestInput, setPestInput] = useState('');
  const [actualKgInput, setActualKgInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  // Quick edit state for zone mode (idle activation)
  const [zoneBlockActuals, setZoneBlockActuals] = useState<Record<string, string>>({});

  useEffect(() => {
    setTab('overview');
    if (block) {
      const ov = overrides[block.id];
      const s8 = stage8WeighIns[block.id];
      setSurvivalInput(String(ov?.survivalPct ?? block.effectiveSurvivalPct));
      setFruitsInput(String(ov?.mktFruits ?? block.effectiveMktFruits));
      setPestInput(String(ov?.pestScore ?? block.pestRiskScore));
      setActualKgInput(
        s8?.actualHarvestKg
          ? String(s8.actualHarvestKg)
          : ov?.actualHarvestKg
          ? String(ov.actualHarvestKg)
          : ''
      );
      setNotesInput(ov?.notes ?? '');
    }
  }, [block, overrides, selectedZoneNum, stage8WeighIns]);

  const handleClose = () => {
    setSelectedBlockDrawerId(null);
    setSelectedZoneNum(null);
  };

  if (!isOpen) return null;

  const blockCurveData = block
    ? GROWTH_STANDARD_CURVE.map((pt) => ({
        dat: `${pt.dat}d`,
        standard: pt.standardHeightCm,
        projected:
          pt.dat <= Math.max(30, block.estimatedDat)
            ? Number(
                (
                  pt.standardHeightCm *
                  (block.effectiveSurvivalPct / 95) *
                  (block.category === 'A' ? 0.96 : 0.99)
                ).toFixed(1)
              )
            : null,
      }))
    : [];

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!block) return;
    const actualKg = actualKgInput.trim() ? Number(actualKgInput) : undefined;
    await updateBlockOverride(block.id, {
      survivalPct: Number(survivalInput) || block.survivalPct,
      mktFruits: Number(fruitsInput) || block.mktFruits,
      pestScore: Number(pestInput),
      actualHarvestKg: actualKg && actualKg > 0 ? actualKg : undefined,
      notes: notesInput.trim() || undefined,
    });
    if (actualKg && actualKg > 0 && block.status === 'planted') {
      upsertStage8WeighIn({
        blockId: block.id,
        actualHarvestKg: Math.round(actualKg),
        harvestDate: new Date().toISOString().slice(0, 10),
        notes: notesInput.trim() || 'Logged from Block Inspector',
      });
    }
  };

  const handleToggleIdleBlock = async (blockId: string, currentlySimulated: boolean) => {
    await updateBlockOverride(blockId, {
      simulatePlanting: !currentlySimulated,
      notes: !currentlySimulated
        ? 'Activated for expansion simulation'
        : 'Returned to idle reserve',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        ref={drawerRef}
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0D1422]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={block ? `Inspect block ${block.id}` : `Inspect zone ${activeZoneNum}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                {block ? block.id : `Zone ${activeZoneNum}`}
              </span>
              {block && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Zone {block.zone} · Cat {block.category}
                </span>
              )}
              {!block && zone && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Cat {zone.category} · {zone.statusLabel}
                </span>
              )}
              {block?.hasOverride && (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  Modified
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {block
                ? `${block.growthStage} · ${block.estimatedDat} DAT · ${block.areaHa.toFixed(2)} ha`
                : zoneP10P90
                ? `${zoneP10P90.plantedBlocks} planted blocks · ${zoneP10P90.areaHa} ha · ${zoneP10P90.primaryHazard}`
                : 'Zone inspection & block management'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Consistent Tabs */}
        <div className="flex border-b border-slate-200 px-6 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'agronomy', label: 'Agronomy & Soil' },
              { id: 'edit', label: 'Quick Edit' },
            ] as { id: InspectorTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'border-rose-600 text-rose-600 dark:border-rose-400 dark:text-rose-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && block && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Frozen P50 Forecast</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {blockFrozen ? `${(blockFrozen.p50Kg / 1000).toFixed(2)} t` : 'Idle Reserve'}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    {blockFrozen
                      ? `P10–P90: ${(blockFrozen.p10Kg / 1000).toFixed(1)}–${(blockFrozen.p90Kg / 1000).toFixed(1)} t`
                      : 'Unplanted pipeline'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">7-DAT Survival</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {block.effectiveSurvivalPct}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {block.effectiveMktFruits.toFixed(1)} mkt fruits/plant
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Pest &amp; Risk Index</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {block.pestRiskScore} / 100
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {block.pestRiskLevel} · {blockFrozen?.riskDriver ?? 'Nominal'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Stage 8 Actual</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {stage8WeighIns[block.id]
                      ? `${stage8WeighIns[block.id].actualHarvestKg.toLocaleString()} kg`
                      : 'Unverified'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {stage8WeighIns[block.id]
                      ? stage8WeighIns[block.id].harvestDate
                      : 'Log scale weight in Quick Edit'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Block Canopy Height vs. Red Sky 86 Standard (0–150 DAT)
                </div>
                <div className="mt-3 h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={blockCurveData}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                      />
                      <XAxis
                        dataKey="dat"
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                        unit="cm"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                          borderColor: darkMode ? '#334155' : '#e2e8f0',
                          borderRadius: '8px',
                          fontSize: '11px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="standard"
                        name="Standard (cm)"
                        stroke="#94A3B8"
                        strokeDasharray="4 4"
                        fill="#94A3B8"
                        fillOpacity={0.08}
                      />
                      <Area
                        type="monotone"
                        dataKey="projected"
                        name={`${block.id} Observed`}
                        stroke="#E11D48"
                        fill="#E11D48"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {tab === 'overview' && !block && zone && zoneP10P90 && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Zone P50 Forecast</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {zoneP10P90.p50Tonnes} t ({zoneP10P90.p50THa} t/ha)
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    P10–P90: {zoneP10P90.p10Tonnes}–{zoneP10P90.p90Tonnes} t
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Planted Footprint</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {zoneP10P90.plantedBlocks} Blocks · {zoneP10P90.areaHa} ha
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {zone.idleBlocks} idle reserve blocks
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">High-Risk Blocks</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {zoneP10P90.highRiskBlocks} / {zoneP10P90.plantedBlocks}
                  </div>
                  <div className="text-[11px] text-slate-500">Avg survival {zone.avgSurvivalPct}%</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-[11px] font-medium text-slate-500">Commercial Value</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatUsd(zone.grossRevenueUsd, true)}
                  </div>
                  <div className="text-[11px] text-slate-500">Avg {zone.avgDat} DAT</div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Blocks in Zone {zone.zone} ({zoneBlocks.length})
                  </span>
                  <span className="text-[11px] text-slate-500">Click any block to inspect</span>
                </div>
                <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {zoneBlocks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBlockDrawerId(b.id)}
                      className="flex w-full items-center justify-between py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {b.id}
                        </span>
                        <span className="text-slate-500">
                          {b.effectiveStatus === 'idle' ? 'Idle Reserve' : `${b.growthStage} · ${b.estimatedDat}d`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                        <span>{b.effectiveSurvivalPct}%</span>
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: AGRONOMY & SOIL */}
          {tab === 'agronomy' && (
            <div className="space-y-4">
              {zoneP10P90 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-950/20">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Zone {zoneP10P90.zone} Primary Risk Driver
                  </div>
                  <p className="mt-1 text-xs text-amber-900/90 dark:text-amber-200/80">
                    {zoneP10P90.primaryHazard}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <FlaskConical className="h-4 w-4 text-emerald-500" />
                  SoilGrids Regional vs. DSSA Lab Chemistry
                </div>
                <div className="mt-3 space-y-2.5">
                  {SOILGRIDS_DNTY_PROFILE.map((row) => (
                    <div
                      key={row.metric}
                      className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-900/60"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                        <span>{row.metric}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          SG: {row.soilGrids} · Lab: {row.dssaLab}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {row.note}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Modeling Provenance
                </div>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  Headline transfer priors reference the <strong>3-Model WorldVeg-to-DNTY Chain</strong> (external benchmark R² = {truth.external_benchmarks.model3_tuned_extra_trees.test_r2}, MAE {truth.external_benchmarks.model3_tuned_extra_trees.mae_kg_ha.toLocaleString('en-US')} kg/ha, not reproduced here). Legacy Category {zone?.category ?? 'A'} feature-stage models are retained separately as <strong>Internal QA/QC Feature-Stage Artifacts (Category A/B)</strong>.
                </p>
                <div className="mt-2 font-mono text-[11px] text-slate-500">
                  DSSA Lab Ref: {SOIL_LAB_FULL_PROFILES.labId} · Texture A1/A2 Silty-Clay Loam
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: QUICK EDIT */}
          {tab === 'edit' && block && (
            <form onSubmit={handleSaveBlock} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Survival Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={survivalInput}
                    onChange={(e) => setSurvivalInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Marketable Fruits / Plant
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    step={0.5}
                    value={fruitsInput}
                    onChange={(e) => setFruitsInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pest Risk Score (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={pestInput}
                    onChange={(e) => setPestInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Stage 8 Actual Harvest (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={actualKgInput}
                    onChange={(e) => setActualKgInput(e.target.value)}
                    placeholder={blockFrozen ? `${blockFrozen.p50Kg} kg` : 'Optional'}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Agronomist Scouting Notes
                </label>
                <textarea
                  rows={3}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Field check, foliar Ca(NO3)2 spray, or packhouse batch notes..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {block.hasOverride ? (
                  <button
                    type="button"
                    onClick={() => clearBlockOverride(block.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore Baseline
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Edits propagate live to estate KPIs &amp; cashflow
                  </span>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
                >
                  <Save className="h-3.5 w-3.5" />
                  Commit Override
                </button>
              </div>
            </form>
          )}

          {tab === 'edit' && !block && zone && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Activate idle reserve blocks in Zone {zone.zone} or log a quick packhouse harvest weight.
              </p>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {zoneBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {b.id}
                      </span>
                      <span className="ml-2 text-[11px] text-slate-500">
                        {b.status === 'idle' ? 'Idle Reserve' : `${b.estimatedDat} DAT`}
                      </span>
                    </div>
                    {b.status === 'idle' ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleIdleBlock(b.id, b.effectiveStatus === 'simulated')
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          b.effectiveStatus === 'simulated'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Sprout className="h-3 w-3" />
                        {b.effectiveStatus === 'simulated' ? 'Simulated Active' : 'Simulate Plant'}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={50}
                          placeholder="Actual kg"
                          value={zoneBlockActuals[b.id] ?? ''}
                          onChange={(e) =>
                            setZoneBlockActuals((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                          className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const kg = Number(zoneBlockActuals[b.id]);
                            if (!Number.isFinite(kg) || kg <= 0) return;
                            upsertStage8WeighIn({
                              blockId: b.id,
                              actualHarvestKg: Math.round(kg),
                              harvestDate: new Date().toISOString().slice(0, 10),
                            });
                          }}
                          className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#3085D2] dark:hover:bg-[#256DB0]"
                        >
                          Log
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
