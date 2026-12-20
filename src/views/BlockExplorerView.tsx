import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Plus,
  Search,
  SlidersHorizontal,
  Sprout,
} from 'lucide-react';
import { ExplainBanner } from '../components/ExplainBanner';
import { KpiCard } from '../components/KpiCard';
import { PageHeader, SubTabBar } from '../components/PageHeader';

const Stage8VerificationTab = lazy(() =>
  import('../components/blocks/Stage8VerificationTab').then((m) => ({ default: m.Stage8VerificationTab }))
);
import { useTranslation } from 'react-i18next';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { downloadCsvFile } from '../utils/calculations';

type BlocksPillarTab = 'explorer' | 'stage8';
type QuickFilter = 'planted' | 'harvest-ready' | 'high-risk' | 'underperforming' | 'unplanted';
type SortField = 'id' | 'zone' | 'estimatedDat' | 'effectiveSurvivalPct' | 'yieldKgPerHa' | 'pestRiskScore';

export const BlockExplorerView: React.FC = () => {
  const { t } = useTranslation();
  const { truth } = useTruth();
  const {
    enrichedBlocks,
    simulateAllIdle,
    setSimulateAllIdle,
    setSelectedBlockDrawerId,
    stage8Metrics,
    estateHeadlines,
    activeSubTab,
    setActiveSubTab,
    openDailyDataInput,
    addToast,
  } = useFarmState();

  const [tab, setTab] = useState<BlocksPillarTab>('explorer');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('planted');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<SortField>('id');
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    if (activeSubTab === 'explorer' || activeSubTab === 'stage8') {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  const counts = useMemo(() => {
    const planted = enrichedBlocks.filter((b) => b.effectiveStatus !== 'idle').length;
    const harvestReady = enrichedBlocks.filter(
      (b) => b.effectiveStatus !== 'idle' && b.estimatedDat >= 75
    ).length;
    const highRisk = enrichedBlocks.filter(
      (b) => b.effectiveStatus !== 'idle' && b.pestRiskLevel === 'High'
    ).length;
    const underperforming = enrichedBlocks.filter(
      (b) =>
        b.effectiveStatus !== 'idle' &&
        (b.effectiveSurvivalPct < 82 || b.yieldKgPerHa < 4500)
    ).length;
    const unplanted = enrichedBlocks.filter((b) => b.status === 'idle').length;
    return { planted, harvestReady, highRisk, underperforming, unplanted };
  }, [enrichedBlocks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedBlocks
      .filter((b) => {
        if (quickFilter === 'planted' && b.effectiveStatus === 'idle') return false;
        if (
          quickFilter === 'harvest-ready' &&
          !(b.effectiveStatus !== 'idle' && b.estimatedDat >= 75)
        )
          return false;
        if (
          quickFilter === 'high-risk' &&
          !(b.effectiveStatus !== 'idle' && b.pestRiskLevel === 'High')
        )
          return false;
        if (
          quickFilter === 'underperforming' &&
          !(
            b.effectiveStatus !== 'idle' &&
            (b.effectiveSurvivalPct < 82 || b.yieldKgPerHa < 4500)
          )
        )
          return false;
        if (quickFilter === 'unplanted' && b.status !== 'idle') return false;

        if (zoneFilter !== 'ALL' && String(b.zone) !== zoneFilter) return false;

        if (q) {
          return (
            b.id.toLowerCase().includes(q) ||
            `zone ${b.zone}`.includes(q) ||
            b.growthStage.toLowerCase().includes(q) ||
            b.tierCode.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortField];
        const bv = b[sortField];
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
      });
  }, [enrichedBlocks, quickFilter, zoneFilter, search, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((a) => !a);
    } else {
      setSortField(field);
      setSortAsc(field === 'id' || field === 'zone');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
    }
    return sortAsc ? (
      <ArrowUp className="h-3 w-3 text-[#3085D2] dark:text-sky-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#3085D2] dark:text-sky-400" />
    );
  };

  const totalFilteredTonnes = useMemo(
    () =>
      Number(
        (filtered.reduce((sum, b) => sum + b.effectiveHarvestKg, 0) / 1000).toFixed(1)
      ),
    [filtered]
  );

  const modifiedCount = useMemo(
    () => enrichedBlocks.filter((b) => b.hasOverride).length,
    [enrichedBlocks]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Field Operations · ${truth.farm.mapped_blocks} Mapped Blocks`}
        title={t('nav.blocks', 'Blocks & Harvest')}
        subtitle={`Manage all ${truth.farm.mapped_blocks} mapped blocks (${truth.farm.planted_blocks} planted across ${truth.farm.planted_area_ha.toFixed(2)} ha + ${truth.farm.idle_blocks} unplanted pipeline) and verify Stage 8 packhouse scale weigh-ins.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => openDailyDataInput()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Today&apos;s Data
            </button>
            {tab === 'explorer' && (
              <>
                <button
                  type="button"
                  onClick={() => setSimulateAllIdle(!simulateAllIdle)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    simulateAllIdle
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Sprout className="h-3.5 w-3.5" />
                  {simulateAllIdle
                    ? `Simulating ${truth.farm.idle_blocks} Idle Blocks`
                    : `Simulate ${truth.farm.idle_blocks} Idle Blocks`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsvFile(
                      `RedSky86_Blocks_Filtered_${new Date().toISOString().slice(0, 10)}.csv`,
                      [
                        'Block_ID',
                        'Zone',
                        'Category',
                        'Status',
                        'DAT',
                        'Survival_Pct',
                        'Mkt_Fruits',
                        'Yield_Kg_Ha',
                        'Harvest_Kg',
                        'Pest_Risk',
                      ],
                      filtered.map((b) => [
                        b.id,
                        b.zone,
                        b.category,
                        b.effectiveStatus,
                        b.estimatedDat,
                        b.effectiveSurvivalPct,
                        b.effectiveMktFruits,
                        b.yieldKgPerHa,
                        b.effectiveHarvestKg,
                        b.pestRiskLevel,
                      ])
                    );
                    addToast(
                      'CSV Exported',
                      `Downloaded ${filtered.length} filtered block records.`,
                      'info'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Filtered CSV
                </button>
              </>
            )}
          </>
        }
      />

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'explorer',
            label: `Block Explorer (${estateHeadlines.plantedBlocks} Planted / ${estateHeadlines.unplantedBlocks} Unplanted)`,
          },
          {
            id: 'stage8',
            label: 'Stage 8 Harvest Verification',
            count: `${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted}`,
          },
        ]}
      />

      <ExplainBanner
        title="Block Inventory & Stage 8 Calibration"
        summary={`Managing ${truth.farm.planted_blocks} planted + ${truth.farm.idle_blocks} idle blocks, live field overrides, and packhouse scale verification.`}
        points={[
          {
            label: `${truth.farm.mapped_blocks} Mapped Estate Blocks`,
            detail:
              `Tracks ${truth.farm.planted_blocks} active Red Sky 86 F1 blocks (${truth.farm.ha_per_block_exact.toFixed(4)} ha each) plus ${truth.farm.idle_blocks} unplanted reserve blocks that can be toggled into expansion simulations without altering raw baselines.`,
          },
          {
            label: 'Inline Overrides Propagation',
            detail:
              'Editing survival %, marketable fruits, or actual kg on any block recalculates estate tonnage, zone averages, and 10-month treasury cashflow immediately.',
          },
          {
            label: 'Stage 8 Packhouse Verification',
            detail:
              'Switch to Stage 8 to log actual harvest scale weights against frozen pre-harvest P10–P90 forecasts and inspect real-time MAE, bias, and interval coverage.',
          },
        ]}
        referenceNote="Persistence: Edits save locally and can be shared via Data & Reports → Export / Import Workspace Snapshot (.json)."
      />

      {tab === 'explorer' ? (
        <div className="space-y-6">
          {/* 4 Clean Equal-Width KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Active Planted Footprint"
              value={`${counts.planted} / ${truth.farm.mapped_blocks}`}
              statusLabel={`${estateHeadlines.plantedAreaHa} ha`}
              contextLine={`${truth.farm.zones_count} irrigation zones (Z01–Z${String(truth.farm.zones_count).padStart(2, '0')}) · ${truth.farm.idle_blocks} unplanted reserve`}
              tone="emerald"
            />
            <KpiCard
              label="Harvest-Ready Blocks"
              value={String(counts.harvestReady)}
              statusLabel="≥ 75 DAT"
              contextLine="Entering 5-pick commercial harvest window"
              tone="sky"
              onClick={() => setQuickFilter('harvest-ready')}
            />
            <KpiCard
              label="High Pest Risk"
              value={String(counts.highRisk)}
              statusLabel={counts.highRisk > 0 ? 'Scout Priority' : 'All Clear'}
              contextLine={`${estateHeadlines.highRiskBlocksCount} blocks carry soil/weather flags`}
              tone={counts.highRisk > 0 ? 'rose' : 'emerald'}
              onClick={() => setQuickFilter('high-risk')}
            />
            <KpiCard
              label="Session Field Overrides"
              value={String(modifiedCount)}
              statusLabel={modifiedCount > 0 ? 'Live Adjusted' : 'Baseline'}
              contextLine="Click any table row to inspect or edit in drawer"
              tone={modifiedCount > 0 ? 'amber' : 'neutral'}
            />
          </div>

          {/* Quick Filters & Search Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'planted', label: 'All Planted', count: counts.planted },
                  { id: 'harvest-ready', label: 'Harvest-Ready', count: counts.harvestReady },
                  { id: 'high-risk', label: 'High Risk', count: counts.highRisk },
                  { id: 'underperforming', label: 'Underperforming', count: counts.underperforming },
                  { id: 'unplanted', label: 'Unplanted Pipeline', count: counts.unplanted },
                ] as { id: QuickFilter; label: string; count: number }[]
              ).map((chip) => {
                const active = quickFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setQuickFilter(chip.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#3085D2] bg-[#EFF6FF] text-[#256DB0] dark:border-sky-500/70 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span className="font-mono text-[10px] opacity-75">{chip.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter block ID or stage..."
                  className="w-44 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#3085D2] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white sm:w-52"
                />
              </div>
              <div className="relative inline-flex items-center">
                <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  aria-label="Filter by zone"
                  className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-slate-700 focus:border-[#3085D2] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="ALL">All Zones (1–10)</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((z) => (
                    <option key={z} value={String(z)}>
                      Zone {z} ({z % 2 === 1 ? 'Cat A' : 'Cat B'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Enterprise Block Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F172A]/95">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('id')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Block ID {renderSortIcon('id')}
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('zone')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Zone / Cat {renderSortIcon('zone')}
                      </button>
                    </th>
                    <th className="px-4 py-3">Growth Stage</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('estimatedDat')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        DAT {renderSortIcon('estimatedDat')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('effectiveSurvivalPct')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Survival {renderSortIcon('effectiveSurvivalPct')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Mkt Fruits</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('yieldKgPerHa')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Yield (t/ha) {renderSortIcon('yieldKgPerHa')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Harvest (t)</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('pestRiskScore')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Pest Risk {renderSortIcon('pestRiskScore')}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-12 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        No field blocks match your active filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() => setSelectedBlockDrawerId(b.id)}
                        className="cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/45"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {b.id}
                            </span>
                            {b.hasOverride && (
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-emerald-500"
                                aria-label="Modified in session"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          Zone {b.zone}{' '}
                          <span className="text-slate-400 dark:text-slate-500">
                            · Cat {b.category}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              b.effectiveStatus === 'idle'
                                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                : b.effectiveStatus === 'simulated'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                                : b.estimatedDat >= 75
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {b.effectiveStatus === 'idle' ? 'Idle Reserve' : b.growthStage}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {b.estimatedDat}d
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {b.effectiveSurvivalPct}%
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {b.effectiveMktFruits.toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {(b.yieldKgPerHa / 1000).toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {(b.effectiveHarvestKg / 1000).toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              b.pestRiskLevel === 'High'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                : b.pestRiskLevel === 'Moderate'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            }`}
                          >
                            {b.pestRiskLevel} ({b.pestRiskScore})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBlockDrawerId(b.id);
                            }}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              <span>
                Showing <strong className="text-slate-900 dark:text-white">{filtered.length}</strong> of{' '}
                {enrichedBlocks.length} blocks · Click any row to open unified Inspector Drawer
              </span>
              <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                Filtered Total: {totalFilteredTonnes.toLocaleString()} t
              </span>
            </div>
          </div>
        </div>
      ) : (
        <Suspense fallback={<div role="status" className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />}>
          <Stage8VerificationTab />
        </Suspense>
      )}
    </div>
  );
};
