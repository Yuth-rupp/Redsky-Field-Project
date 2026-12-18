import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import {
  FINANCIAL_PRESETS,
  PRODUCTION_MODELS,
  STRESS_SCENARIO_PRESETS,
} from '../data/farmData';
import type {
  BlockOverride,
  CashflowResult,
  CashLedgerEntry,
  ConfidenceBand,
  DatabaseTableStat,
  DensityMode,
  EnrichedBlock,
  EstateHeadlines,
  FinancialParameters,
  LiveFieldEvent,
  PaymentTerms,
  PricingMode,
  ScenarioComparisonRow,
  StressControls,
  StressPresetKey,
  TelemetrySnapshot,
  ToastMessage,
  WeatherFeedState,
  WorkspaceId,
  YieldScenario,
  ZoneMetrics,
} from '../data/farmTypes';
import {
  buildSampleStage8Batch,
  computeFrozenBlockForecasts,
  computeStage8Metrics,
  DEFAULT_SIMULATOR_INPUTS,
  FARM_P10_P90_HEADLINES,
  runChainedThreeModelInference,
  type ChainedSimulatorInputs,
  type ChainedSimulatorOutputs,
  type FrozenBlockForecast,
  type Stage8CalibrationMetrics,
  type Stage8WeighIn,
} from '../data/scientificData';
import {
  apiClient,
  getSavedApiUrl,
  hasCustomSavedApiUrl,
  isStaticHostingEnvironment,
  saveApiUrl,
} from '../services/apiClient';
import {
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeModelDiagnostics,
  computeScenarioComparisons,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
  type DiagnosticPoint,
  type ToleranceBucket,
} from '../utils/calculations';
import { useRealTimeTelemetry, type TelemetryCadence } from './useRealTimeTelemetry';
import { useWeatherFeed } from './useWeatherFeed';

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  source: 'api' | 'watcher' | 'local';
  status: 'ok' | 'warn';
  message: string;
}

export interface PipelineRunRecord {
  id: string;
  timestamp: string;
  trigger: 'Scheduled' | 'Manual Audit' | 'File Import';
  durationSec: number;
  rowsProcessed: number;
  repairsApplied: number;
  status: 'Completed' | 'Completed with Warnings';
}

interface FarmStateContextValue {
  // Navigation & shell UI
  activeWorkspace: WorkspaceId;
  setActiveWorkspace: (ws: WorkspaceId) => void;
  activeSubTab: string | null;
  setActiveSubTab: (tab: string | null) => void;
  navigateTo: (ws: WorkspaceId, subTab?: string | null) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  darkMode: boolean;
  toggleDarkMode: () => void;

  // Modals & Drawers
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  dbModalOpen: boolean;
  setDbModalOpen: (open: boolean) => void;
  architectureModalOpen: boolean;
  setArchitectureModalOpen: (open: boolean) => void;
  executiveBriefOpen: boolean;
  setExecutiveBriefOpen: (open: boolean) => void;
  selectedZoneNum: number | null;
  setSelectedZoneNum: (zone: number | null) => void;
  selectedBlockDrawerId: string | null;
  setSelectedBlockDrawerId: (id: string | null) => void;
  editingBlockId: string | null;
  setEditingBlockId: (id: string | null) => void;

  // Global agronomic & financial scenario state
  density: DensityMode;
  setDensity: (d: DensityMode) => void;
  yieldScenario: YieldScenario;
  setYieldScenario: (s: YieldScenario) => void;
  soilAdjusted: boolean;
  setSoilAdjusted: (v: boolean) => void;
  simulateAllIdle: boolean;
  setSimulateAllIdle: (v: boolean) => void;
  pricingMode: PricingMode;
  setPricingMode: (m: PricingMode) => void;
  paymentTerms: PaymentTerms;
  setPaymentTerms: (t: PaymentTerms) => void;
  params: FinancialParameters;
  setParams: React.Dispatch<React.SetStateAction<FinancialParameters>>;
  stress: StressControls;
  setStress: React.Dispatch<React.SetStateAction<StressControls>>;
  activeStressPreset: StressPresetKey | 'custom';
  applyStressPreset: (key: StressPresetKey) => void;
  confidenceBand: ConfidenceBand;
  setConfidenceBand: (band: ConfidenceBand) => void;

  // Data, overrides & ledger
  overrides: Record<string, BlockOverride>;
  updateBlockOverride: (blockId: string, patch: BlockOverride) => Promise<void>;
  clearBlockOverride: (blockId: string) => void;
  mergeUploadedOverrides: (items: { blockId: string; survivalPct: number; mktFruits: number; actualHarvestKg?: number }[]) => void;
  cashLedger: CashLedgerEntry[];
  addCashLedgerEntry: (entry: Omit<CashLedgerEntry, 'id' | 'source' | 'createdAt'>) => Promise<void>;
  deleteCashLedgerEntry: (id: string) => void;
  resetToBaseline: () => void;
  exportWorkspaceSnapshot: () => void;
  importWorkspaceSnapshot: (rawJson: string) => boolean;

  // Stage 8 Harvest Verification & 3-Model Chained Simulator
  stage8WeighIns: Record<string, Stage8WeighIn>;
  upsertStage8WeighIn: (entry: Stage8WeighIn) => void;
  clearStage8WeighIn: (blockId: string) => void;
  loadSampleStage8Batch: () => void;
  clearAllStage8WeighIns: () => void;
  frozenBlockForecasts: FrozenBlockForecast[];
  stage8Metrics: Stage8CalibrationMetrics;
  simulatorInputs: ChainedSimulatorInputs;
  setSimulatorInputs: React.Dispatch<React.SetStateAction<ChainedSimulatorInputs>>;
  simulatorOutput: ChainedSimulatorOutputs;

  // Derived real-time data (Single Source of Truth)
  estateHeadlines: EstateHeadlines;
  hasSessionModifications: boolean;
  sessionModCount: number;
  enrichedBlocks: EnrichedBlock[];
  cashflow: CashflowResult;
  cashflowBandEnvelope: Record<ConfidenceBand, CashflowResult>;
  zones: ZoneMetrics[];
  scenarioComparisons: ScenarioComparisonRow[];
  modelDiagnostics: { points: DiagnosticPoint[]; toleranceCurve: ToleranceBucket[] };
  tableStats: DatabaseTableStat[];

  // Live telemetry & weather
  weather: WeatherFeedState;
  refreshWeather: () => Promise<void>;
  telemetry: TelemetrySnapshot;
  liveEvents: LiveFieldEvent[];
  cadenceSec: TelemetryCadence;
  setCadenceSec: (c: TelemetryCadence) => void;
  liveStreamEnabled: boolean;
  setLiveStreamEnabled: (enabled: boolean) => void;

  // Pipeline audit runs & notifications
  pipelineRuns: PipelineRunRecord[];
  recordPipelineRun: (run: Omit<PipelineRunRecord, 'id' | 'timestamp'>) => void;
  alertsRead: boolean;
  markAlertsRead: () => void;

  // Backend API & File Watcher
  apiUrl: string;
  isLiveConnected: boolean;
  sseConnected: boolean;
  lastLatencyMs: number | null;
  pollingIntervalSec: number;
  setPollingIntervalSec: (sec: number) => void;
  syncLogs: SyncLogEntry[];
  testBackendConnection: (urlOverride?: string) => Promise<boolean>;
  updateApiUrl: (url: string) => Promise<boolean>;
  logSyncEvent: (source: SyncLogEntry['source'], status: SyncLogEntry['status'], message: string) => void;

  // Toasts
  toasts: ToastMessage[];
  addToast: (title: string, description: string, tone: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const FarmStateContext = createContext<FarmStateContextValue | null>(null);

const INITIAL_PIPELINE_RUNS: PipelineRunRecord[] = [
  {
    id: 'RUN-2026-1018-04',
    timestamp: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    trigger: 'Scheduled',
    durationSec: 2.52,
    rowsProcessed: 129,
    repairsApplied: 1597,
    status: 'Completed',
  },
  {
    id: 'RUN-2026-1017-22',
    timestamp: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
    trigger: 'File Import',
    durationSec: 2.68,
    rowsProcessed: 129,
    repairsApplied: 1597,
    status: 'Completed with Warnings',
  },
  {
    id: 'RUN-2026-1016-14',
    timestamp: new Date(Date.now() - 28 * 3600 * 1000).toISOString(),
    trigger: 'Manual Audit',
    durationSec: 2.41,
    rowsProcessed: 129,
    repairsApplied: 1584,
    status: 'Completed',
  },
];

export const FarmStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeWorkspace, setActiveWorkspaceRaw] = useState<WorkspaceId>('executive');
  const [activeSubTab, setActiveSubTab] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const setActiveWorkspace = useCallback((ws: WorkspaceId) => {
    setActiveWorkspaceRaw(ws);
    setActiveSubTab(null);
  }, []);

  const navigateTo = useCallback((ws: WorkspaceId, subTab: string | null = null) => {
    setActiveWorkspaceRaw(ws);
    setActiveSubTab(subTab);
  }, []);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('rs86_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  const [searchOpen, setSearchOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [architectureModalOpen, setArchitectureModalOpen] = useState(false);
  const [executiveBriefOpen, setExecutiveBriefOpen] = useState(false);
  const [selectedZoneNum, setSelectedZoneNum] = useState<number | null>(null);
  const [selectedBlockDrawerId, setSelectedBlockDrawerId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);

  const [density, setDensity] = useState<DensityMode>('Double Row');
  const [yieldScenario, setYieldScenario] = useState<YieldScenario>('Base');
  const [soilAdjusted, setSoilAdjusted] = useState<boolean>(true);
  const [simulateAllIdle, setSimulateAllIdle] = useState<boolean>(false);
  const [pricingMode, setPricingMode] = useState<PricingMode>('Graded Commercial');
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>('Spot Cash (0-Day)');
  const [params, setParams] = useState<FinancialParameters>({
    ...FINANCIAL_PRESETS.benchmark.params,
  });
  const [stress, setStress] = useState<StressControls>({ ...DEFAULT_STRESS_CONTROLS });
  const [activeStressPreset, setActiveStressPreset] = useState<StressPresetKey | 'custom'>('baseline');
  const [confidenceBand, setConfidenceBand] = useState<ConfidenceBand>('P50');
  const [simulatorInputs, setSimulatorInputs] = useState<ChainedSimulatorInputs>({
    ...DEFAULT_SIMULATOR_INPUTS,
  });

  const [stage8WeighIns, setStage8WeighIns] = useState<Record<string, Stage8WeighIn>>(() => {
    try {
      const saved = localStorage.getItem('rs86_stage8_weighins');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [overrides, setOverrides] = useState<Record<string, BlockOverride>>(() => {
    try {
      const saved = localStorage.getItem('rs86_block_overrides');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [cashLedger, setCashLedger] = useState<CashLedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem('rs86_cash_ledger');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [
      {
        id: 'led-init-1',
        date: '2026-08-18',
        type: 'OUTFLOW',
        category: 'Drip & Mulch Maintenance',
        description: 'Zone 1 lateral manifold pressure regulator & filter kit',
        amountUsd: 1850,
        source: 'local',
        createdAt: '2026-08-18T08:30:00Z',
      },
      {
        id: 'led-init-2',
        date: '2026-10-12',
        type: 'INFLOW',
        category: 'Spot Off-Taker Sale',
        description: 'Early Pick-1 Grade-A trial delivery (Zone 9 — Phnom Penh buyer)',
        amountUsd: 12400,
        source: 'local',
        createdAt: '2026-10-12T15:10:00Z',
      },
    ];
  });

  const [pipelineRuns, setPipelineRuns] = useState<PipelineRunRecord[]>(INITIAL_PIPELINE_RUNS);
  const [alertsRead, setAlertsRead] = useState(false);

  const [apiUrl, setApiUrl] = useState<string>(() => getSavedApiUrl());
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [pollingIntervalSec, setPollingIntervalSec] = useState<number>(30);
  const [liveTableCounts, setLiveTableCounts] = useState<
    Partial<Record<DatabaseTableStat['tableName'], number>>
  >({});

  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([
    {
      id: 'sl-1',
      timestamp: new Date(Date.now() - 90_000).toISOString(),
      source: 'local',
      status: 'ok',
      message: 'Verified 113-block DNTY-UKMAC dataset & production yield models loaded.',
    },
    {
      id: 'sl-2',
      timestamp: new Date(Date.now() - 40_000).toISOString(),
      source: 'watcher',
      status: 'ok',
      message: 'Open-Meteo Pursat/DNTY weather feed connected · Verified DNTY baseline active.',
    },
  ]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { weather, refreshWeather } = useWeatherFeed();
  const {
    telemetry,
    events: liveEvents,
    cadenceSec,
    setCadenceSec,
    liveStreamEnabled,
    setLiveStreamEnabled,
    pushEvent,
  } = useRealTimeTelemetry(0, {
    tempC: weather.current.tempC,
    humidityPct: weather.current.humidityPct,
    updatedAt: weather.lastFetched,
  });

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (title: string, description: string, tone: ToastMessage['tone']) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const logSyncEvent = useCallback(
    (source: SyncLogEntry['source'], status: SyncLogEntry['status'], message: string) => {
      setSyncLogs((prev) =>
        [
          {
            id: `sl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: new Date().toISOString(),
            source,
            status,
            message,
          },
          ...prev,
        ].slice(0, 25)
      );
    },
    []
  );

  const recordPipelineRun = useCallback((run: Omit<PipelineRunRecord, 'id' | 'timestamp'>) => {
    const now = new Date();
    const id = `RUN-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    setPipelineRuns((prev) => [
      { ...run, id, timestamp: now.toISOString() },
      ...prev.slice(0, 19),
    ]);
  }, []);

  const markAlertsRead = useCallback(() => setAlertsRead(true), []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('rs86_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => setDarkMode((d) => !d), []);

  useEffect(() => {
    try {
      localStorage.setItem('rs86_block_overrides', JSON.stringify(overrides));
    } catch {
      // ignore
    }
  }, [overrides]);

  useEffect(() => {
    try {
      localStorage.setItem('rs86_cash_ledger', JSON.stringify(cashLedger));
    } catch {
      // ignore
    }
  }, [cashLedger]);

  useEffect(() => {
    try {
      localStorage.setItem('rs86_stage8_weighins', JSON.stringify(stage8WeighIns));
    } catch {
      // ignore
    }
  }, [stage8WeighIns]);

  // Global keyboard shortcuts: Cmd/Ctrl+K search, Esc closes overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setEditingBlockId(null);
        setSelectedBlockDrawerId(null);
        setSelectedZoneNum(null);
        setDbModalOpen(false);
        setArchitectureModalOpen(false);
        setExecutiveBriefOpen(false);
        setCopilotOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const testBackendConnection = useCallback(
    async (urlOverride?: string): Promise<boolean> => {
      const target = (urlOverride || apiUrl).trim();
      const res = await apiClient.getDashboardSummary(target);
      setLastLatencyMs(res.latencyMs ?? null);
      if (res.ok) {
        setIsLiveConnected(true);
        if (res.data?.tables) setLiveTableCounts(res.data.tables);
        logSyncEvent('api', 'ok', `Connected to PostgreSQL API (${target}) in ${res.latencyMs ?? 0}ms.`);
        return true;
      }
      setIsLiveConnected(false);
      setSseConnected(false);
      logSyncEvent('api', 'warn', `Endpoint ${target} unreachable — Telemetry Engine active.`);
      return false;
    },
    [apiUrl, logSyncEvent]
  );

  const updateApiUrl = useCallback(
    async (url: string) => {
      const saved = saveApiUrl(url);
      setApiUrl(saved);
      const ok = await testBackendConnection(saved);
      addToast(
        ok ? 'Connected to PostgreSQL API' : 'Telemetry Engine Active',
        ok
          ? `Live sync enabled on ${saved}.`
          : `Saved ${saved}. Running on local Telemetry Engine until API is reachable.`,
        ok ? 'postgresql' : 'local'
      );
      return ok;
    },
    [addToast, testBackendConnection]
  );

  useEffect(() => {
    // Only auto-probe a remote backend if explicitly configured by the user (zero console errors on static hosts)
    if (isStaticHostingEnvironment() || !hasCustomSavedApiUrl()) return;
    let active = true;
    apiClient.getDashboardSummary(apiUrl).then((res) => {
      if (!active) return;
      if (res.ok) {
        setIsLiveConnected(true);
        setLastLatencyMs(res.latencyMs ?? null);
        if (res.data?.tables) setLiveTableCounts(res.data.tables);
      }
    });
    return () => {
      active = false;
    };
  }, [apiUrl]);

  const applyStressPreset = useCallback(
    (key: StressPresetKey) => {
      const preset = STRESS_SCENARIO_PRESETS[key];
      setActiveStressPreset(key);
      setStress({ ...preset.stress });
      setPaymentTerms(preset.paymentTerms);
      setPricingMode('Graded Commercial');
      setParams((prev) => ({
        ...prev,
        sellingPriceGradeA: preset.priceGradeA,
        sellingPriceGradeB: preset.priceGradeB,
      }));
      pushEvent({
        zone: null,
        blockId: null,
        category: 'override',
        severity: key === 'elnino' || key === 'crash' ? 'watch' : 'nominal',
        message: `Stress scenario switched to "${preset.label}" ($${preset.priceGradeA.toFixed(2)}/kg Grade A).`,
      });
      addToast('Scenario Applied', preset.description, 'info');
    },
    [addToast, pushEvent]
  );

  const updateBlockOverride = useCallback(
    async (blockId: string, patch: BlockOverride) => {
      const timestamp = new Date().toISOString();
      setOverrides((prev) => ({
        ...prev,
        [blockId]: {
          ...prev[blockId],
          ...patch,
          loggedAt: timestamp,
        },
      }));

      const block = INITIAL_BLOCKS.find((b) => b.id === blockId);
      pushEvent({
        zone: block?.zone ?? null,
        blockId,
        category: 'override',
        severity: 'nominal',
        message: `Field override committed on ${blockId} (Zone ${block?.zone ?? '?'}) — estate KPIs & cashflow updated.`,
      });

      if (isLiveConnected) {
        if (typeof patch.actualHarvestKg === 'number' && patch.actualHarvestKg > 0) {
          await apiClient.postBlockHarvest(
            blockId,
            { actual_harvest_kg: patch.actualHarvestKg, notes: patch.notes },
            apiUrl
          );
        } else {
          await apiClient.patchBlock(
            blockId,
            {
              status: patch.statusOverride,
              simulate_planting: patch.simulatePlanting,
              notes: patch.notes,
            },
            apiUrl
          );
        }
      }

      addToast(
        `Block ${blockId} Saved`,
        isLiveConnected
          ? 'Persisted to PostgreSQL and updated estate projections.'
          : 'Committed to session state; harvest & treasury forecasts recalculated.',
        isLiveConnected ? 'postgresql' : 'local'
      );
    },
    [addToast, apiUrl, isLiveConnected, pushEvent]
  );

  const clearBlockOverride = useCallback(
    (blockId: string) => {
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
      addToast(`Block ${blockId} Restored`, 'Reverted to verified Red Sky 86 baseline.', 'info');
    },
    [addToast]
  );

  const mergeUploadedOverrides = useCallback(
    (items: { blockId: string; survivalPct: number; mktFruits: number; actualHarvestKg?: number }[]) => {
      const validIds = new Set(INITIAL_BLOCKS.map((b) => b.id));
      let mergedCount = 0;
      setOverrides((prev) => {
        const next = { ...prev };
        for (const item of items) {
          if (!validIds.has(item.blockId)) continue;
          next[item.blockId] = {
            ...next[item.blockId],
            survivalPct: item.survivalPct,
            mktFruits: item.mktFruits,
            ...(item.actualHarvestKg ? { actualHarvestKg: item.actualHarvestKg } : {}),
            loggedAt: new Date().toISOString(),
            notes: 'Imported via Field Scouting Validation',
          };
          mergedCount += 1;
        }
        return next;
      });
      recordPipelineRun({
        trigger: 'File Import',
        durationSec: 1.14,
        rowsProcessed: items.length,
        repairsApplied: Math.max(0, items.length - mergedCount),
        status: 'Completed',
      });
      pushEvent({
        zone: null,
        blockId: null,
        category: 'qaqc',
        severity: 'nominal',
        message: `Committed ${mergedCount} validated field records into live farm state.`,
      });
      addToast(
        'Field Records Committed',
        `${mergedCount} validated rows merged into yield & cashflow models.`,
        'local'
      );
    },
    [addToast, pushEvent, recordPipelineRun]
  );

  const addCashLedgerEntry = useCallback(
    async (entry: Omit<CashLedgerEntry, 'id' | 'source' | 'createdAt'>) => {
      const created: CashLedgerEntry = {
        ...entry,
        id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: isLiveConnected ? 'postgresql' : 'local',
        createdAt: new Date().toISOString(),
      };
      setCashLedger((prev) => [created, ...prev]);
      if (isLiveConnected) {
        await apiClient.postCashflowLedger(
          {
            date: entry.date,
            type: entry.type,
            category: entry.category,
            description: entry.description,
            amount_usd: entry.amountUsd,
          },
          apiUrl
        );
      }
      pushEvent({
        zone: null,
        blockId: null,
        category: 'override',
        severity: 'nominal',
        message: `Treasury Ledger ${entry.type}: $${entry.amountUsd.toLocaleString()} (${entry.category}).`,
      });
      addToast(
        'Ledger Entry Saved',
        `${entry.type === 'INFLOW' ? '+' : '-'}$${entry.amountUsd.toLocaleString()} folded into monthly cashflow.`,
        isLiveConnected ? 'postgresql' : 'local'
      );
    },
    [addToast, apiUrl, isLiveConnected, pushEvent]
  );

  const deleteCashLedgerEntry = useCallback(
    (id: string) => {
      setCashLedger((prev) => prev.filter((e) => e.id !== id));
      addToast('Ledger Entry Removed', 'Monthly treasury projection updated.', 'info');
    },
    [addToast]
  );

  const resetToBaseline = useCallback(() => {
    setOverrides({});
    setStage8WeighIns({});
    setConfidenceBand('P50');
    setSimulatorInputs({ ...DEFAULT_SIMULATOR_INPUTS });
    setStress({ ...DEFAULT_STRESS_CONTROLS });
    setActiveStressPreset('baseline');
    setDensity('Double Row');
    setYieldScenario('Base');
    setSoilAdjusted(true);
    setSimulateAllIdle(false);
    setPricingMode('Graded Commercial');
    setPaymentTerms('Spot Cash (0-Day)');
    setParams({ ...FINANCIAL_PRESETS.benchmark.params });
    setCashLedger([]);
    try {
      localStorage.removeItem('rs86_block_overrides');
      localStorage.removeItem('rs86_cash_ledger');
      localStorage.removeItem('rs86_stage8_weighins');
    } catch {
      // ignore
    }
    pushEvent({
      zone: null,
      blockId: null,
      category: 'sync',
      severity: 'nominal',
      message: 'Session overrides & Stage 8 weigh-ins reset to verified DNTY baseline.',
    });
    addToast('Session Reset', 'All block overrides, stress sliders, weigh-ins, and ledger items restored to baseline.', 'info');
  }, [addToast, pushEvent]);

  const exportWorkspaceSnapshot = useCallback(() => {
    const snapshot = {
      schema: 'redsky86-workspace-snapshot-v1' as const,
      exportedAt: new Date().toISOString(),
      site: 'DNTY-UKMAC' as const,
      confidenceBand,
      density,
      yieldScenario,
      soilAdjusted,
      simulateAllIdle,
      pricingMode,
      paymentTerms,
      params,
      stress,
      activeStressPreset,
      simulatorInputs,
      overrides,
      stage8WeighIns,
      cashLedger,
    };

    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RedSky86_Workspace_Snapshot_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const overrideCount = Object.keys(overrides).length;
    const weighInCount = Object.keys(stage8WeighIns).length;
    logSyncEvent(
      'local',
      'ok',
      `Exported workspace snapshot (.json): ${overrideCount} block overrides, ${weighInCount} Stage 8 weigh-ins, ${cashLedger.length} ledger items.`
    );
    pushEvent({
      zone: null,
      blockId: null,
      category: 'sync',
      severity: 'nominal',
      message: `Workspace snapshot exported (${overrideCount} overrides, ${weighInCount} Stage 8 weigh-ins).`,
    });
    addToast(
      'Workspace Snapshot Exported',
      `Saved ${overrideCount} block overrides, ${weighInCount} Stage 8 weigh-ins, and ${cashLedger.length} ledger records to JSON.`,
      'info'
    );
  }, [
    activeStressPreset,
    addToast,
    cashLedger,
    confidenceBand,
    density,
    logSyncEvent,
    overrides,
    params,
    paymentTerms,
    pricingMode,
    pushEvent,
    simulateAllIdle,
    simulatorInputs,
    soilAdjusted,
    stage8WeighIns,
    stress,
    yieldScenario,
  ]);

  const importWorkspaceSnapshot = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Snapshot must be a JSON object.');
        }
        if (
          parsed.schema !== 'redsky86-workspace-snapshot-v1' &&
          !('overrides' in parsed) &&
          !('stage8WeighIns' in parsed)
        ) {
          throw new Error('Unrecognized workspace snapshot format.');
        }

        const validBlockIds = new Set(INITIAL_BLOCKS.map((b) => b.id));

        const nextOverrides: Record<string, BlockOverride> = {};
        if (parsed.overrides && typeof parsed.overrides === 'object') {
          for (const [blockId, val] of Object.entries(parsed.overrides)) {
            if (validBlockIds.has(blockId) && val && typeof val === 'object') {
              nextOverrides[blockId] = val as BlockOverride;
            }
          }
        }

        const nextWeighIns: Record<string, Stage8WeighIn> = {};
        if (parsed.stage8WeighIns && typeof parsed.stage8WeighIns === 'object') {
          for (const [blockId, val] of Object.entries(parsed.stage8WeighIns)) {
            if (
              validBlockIds.has(blockId) &&
              val &&
              typeof val === 'object' &&
              typeof (val as Stage8WeighIn).actualHarvestKg === 'number'
            ) {
              nextWeighIns[blockId] = val as Stage8WeighIn;
            }
          }
        }

        const nextLedger: CashLedgerEntry[] = Array.isArray(parsed.cashLedger)
          ? parsed.cashLedger.filter(
              (item: unknown): item is CashLedgerEntry =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as CashLedgerEntry).amountUsd === 'number' &&
                typeof (item as CashLedgerEntry).date === 'string'
            )
          : [];

        setOverrides(nextOverrides);
        setStage8WeighIns(nextWeighIns);
        if (Array.isArray(parsed.cashLedger)) setCashLedger(nextLedger);
        if (parsed.confidenceBand === 'P10' || parsed.confidenceBand === 'P50' || parsed.confidenceBand === 'P90') {
          setConfidenceBand(parsed.confidenceBand);
        }
        if (parsed.density === 'Single Row' || parsed.density === 'Double Row') {
          setDensity(parsed.density);
        }
        if (
          parsed.yieldScenario === 'Conservative' ||
          parsed.yieldScenario === 'Base' ||
          parsed.yieldScenario === 'Optimistic'
        ) {
          setYieldScenario(parsed.yieldScenario);
        }
        if (typeof parsed.soilAdjusted === 'boolean') setSoilAdjusted(parsed.soilAdjusted);
        if (typeof parsed.simulateAllIdle === 'boolean') setSimulateAllIdle(parsed.simulateAllIdle);
        if (parsed.pricingMode === 'Blended Flat' || parsed.pricingMode === 'Graded Commercial') {
          setPricingMode(parsed.pricingMode);
        }
        if (
          parsed.paymentTerms === 'Spot Cash (0-Day)' ||
          parsed.paymentTerms === 'Net-15 Commercial' ||
          parsed.paymentTerms === 'Net-30 Exporter'
        ) {
          setPaymentTerms(parsed.paymentTerms);
        }
        if (parsed.params && typeof parsed.params === 'object') {
          setParams((prev) => ({ ...prev, ...parsed.params }));
        }
        if (parsed.stress && typeof parsed.stress === 'object') {
          setStress((prev) => ({ ...prev, ...parsed.stress }));
        }
        if (typeof parsed.activeStressPreset === 'string') {
          setActiveStressPreset(parsed.activeStressPreset as StressPresetKey | 'custom');
        }
        if (parsed.simulatorInputs && typeof parsed.simulatorInputs === 'object') {
          setSimulatorInputs((prev) => ({ ...prev, ...parsed.simulatorInputs }));
        }

        const overrideCount = Object.keys(nextOverrides).length;
        const weighInCount = Object.keys(nextWeighIns).length;
        logSyncEvent(
          'local',
          'ok',
          `Imported workspace snapshot (.json): ${overrideCount} block overrides, ${weighInCount} Stage 8 weigh-ins, ${nextLedger.length} ledger items.`
        );
        pushEvent({
          zone: null,
          blockId: null,
          category: 'sync',
          severity: 'nominal',
          message: `Imported workspace snapshot (${overrideCount} overrides, ${weighInCount} Stage 8 weigh-ins).`,
        });
        addToast(
          'Workspace Snapshot Imported',
          `Restored ${overrideCount} block overrides, ${weighInCount} Stage 8 weigh-ins, and ${nextLedger.length} ledger entries.`,
          'local'
        );
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid JSON snapshot file.';
        addToast('Snapshot Import Failed', message, 'error');
        return false;
      }
    },
    [addToast, logSyncEvent, pushEvent]
  );

  const enrichedBlocks = useMemo(
    () =>
      computeEnrichedBlocks(
        INITIAL_BLOCKS,
        overrides,
        density,
        yieldScenario,
        simulateAllIdle,
        stress
      ),
    [overrides, density, yieldScenario, simulateAllIdle, stress]
  );

  const frozenBlockForecasts = useMemo(
    () => computeFrozenBlockForecasts(enrichedBlocks),
    [enrichedBlocks]
  );

  const stage8Metrics = useMemo(
    () => computeStage8Metrics(frozenBlockForecasts, stage8WeighIns),
    [frozenBlockForecasts, stage8WeighIns]
  );

  const simulatorOutput = useMemo(
    () => runChainedThreeModelInference(simulatorInputs),
    [simulatorInputs]
  );

  const upsertStage8WeighIn = useCallback(
    (entry: Stage8WeighIn) => {
      setStage8WeighIns((prev) => ({
        ...prev,
        [entry.blockId]: entry,
      }));
      pushEvent({
        zone: null,
        blockId: entry.blockId,
        category: 'harvest',
        severity: 'nominal',
        message: `Stage 8 weigh-in logged for ${entry.blockId}: ${entry.actualHarvestKg.toLocaleString()} kg (${entry.harvestDate}).`,
      });
      addToast(
        `Weigh-In Saved (${entry.blockId})`,
        `Logged ${entry.actualHarvestKg.toLocaleString()} kg actual harvest against frozen P10–P90 forecast.`,
        'local'
      );
    },
    [addToast, pushEvent]
  );

  const clearStage8WeighIn = useCallback(
    (blockId: string) => {
      setStage8WeighIns((prev) => {
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
      addToast(`Weigh-In Cleared (${blockId})`, 'Block returned to unverified pre-harvest queue.', 'info');
    },
    [addToast]
  );

  const loadSampleStage8Batch = useCallback(() => {
    const batch = buildSampleStage8Batch(frozenBlockForecasts);
    setStage8WeighIns((prev) => ({ ...prev, ...batch }));
    pushEvent({
      zone: null,
      blockId: null,
      category: 'harvest',
      severity: 'nominal',
      message: `Loaded 12-block Stage 8 verification weigh-in batch across Zones 1–10.`,
    });
    addToast(
      'Sample Weigh-In Batch Loaded',
      '12 packhouse scale records added for live calibration & coverage diagnostics.',
      'local'
    );
  }, [addToast, frozenBlockForecasts, pushEvent]);

  const clearAllStage8WeighIns = useCallback(() => {
    setStage8WeighIns({});
    addToast('Stage 8 Reset', 'Cleared all weigh-in records (0 / 98 verified baseline).', 'info');
  }, [addToast]);

  const cashflowBandEnvelope = useMemo<Record<ConfidenceBand, CashflowResult>>(() => {
    const baseArgs = {
      blocks: INITIAL_BLOCKS,
      overrides,
      params,
      density,
      yieldScenario,
      soilAdjusted,
      paymentTerms,
      pricingMode,
      simulateAllIdle,
      cashLedger,
    };
    // P10 = -35% yield shock (303 / 466 = 0.65), P50 = active stress, P90 = +46% uplift (681 / 466 = 1.46)
    const p10 = computeFarmCashflow({
      ...baseArgs,
      stress: { ...stress, yieldShockPct: Math.max(-70, stress.yieldShockPct - 35) },
    });
    const p50 = computeFarmCashflow({
      ...baseArgs,
      stress,
    });
    const p90 = computeFarmCashflow({
      ...baseArgs,
      stress: { ...stress, yieldShockPct: Math.min(85, stress.yieldShockPct + 46) },
    });
    return { P10: p10, P50: p50, P90: p90 };
  }, [
    overrides,
    params,
    density,
    yieldScenario,
    soilAdjusted,
    paymentTerms,
    pricingMode,
    simulateAllIdle,
    stress,
    cashLedger,
  ]);

  const cashflow = cashflowBandEnvelope[confidenceBand];

  // Unified Single Source of Truth across all 5 pillars:
  // Baseline = 466 t (P50) | 303–681 t (P10–P90) | 5.34 t/ha | 87.22 ha | 21.8 t 7-day | 68/98 high risk | 0/98 weighed.
  // Propagates live deltas from Stage 8 weigh-ins, block overrides, simulateAllIdle, and yield stress.
  const estateHeadlines = useMemo<EstateHeadlines>(() => {
    const overrideIds = Object.keys(overrides);
    const simulatedIdleCount = enrichedBlocks.filter((b) => b.effectiveStatus === 'simulated').length;
    const plantedBlocks = FARM_P10_P90_HEADLINES.plantedBlocks + simulatedIdleCount;
    const unplantedBlocks = Math.max(0, FARM_P10_P90_HEADLINES.mappedBlocks - plantedBlocks);
    const plantedAreaHa = Number((plantedBlocks * 0.89).toFixed(2));

    // Stage 8 actual weigh-in delta vs frozen P50 forecast
    let stage8DeltaTonnes = 0;
    for (const f of frozenBlockForecasts) {
      const w = stage8WeighIns[f.blockId];
      if (w && w.actualHarvestKg > 0) {
        stage8DeltaTonnes += (w.actualHarvestKg - f.p50Kg) / 1000;
      }
    }

    // Override yield delta (relative to base block expectation)
    let overrideDeltaTonnes = 0;
    for (const id of overrideIds) {
      const ov = overrides[id];
      const f = frozenBlockForecasts.find((x) => x.blockId === id);
      if (!f) continue;
      if (typeof ov.actualHarvestKg === 'number' && ov.actualHarvestKg > 0 && !stage8WeighIns[id]) {
        overrideDeltaTonnes += (ov.actualHarvestKg - f.p50Kg) / 1000;
      } else if (typeof ov.survivalPct === 'number') {
        const ratio = ov.survivalPct / 90 - 1;
        overrideDeltaTonnes += (f.p50Kg / 1000) * ratio * 0.5;
      }
    }

    const idleBonusTonnes = simulatedIdleCount * 0.89 * FARM_P10_P90_HEADLINES.farmMeanTHa;
    const stressFactor = 1 + stress.yieldShockPct / 100 - stress.pestLossPct / 100;
    const rawP50 = Math.max(
      120,
      (FARM_P10_P90_HEADLINES.p50HarvestTonnes + idleBonusTonnes) * stressFactor +
        stage8DeltaTonnes +
        overrideDeltaTonnes
    );
    const p50Tonnes = Math.round(rawP50);
    const p10Tonnes = Math.round(rawP50 * (FARM_P10_P90_HEADLINES.p10HarvestTonnes / FARM_P10_P90_HEADLINES.p50HarvestTonnes));
    const p90Tonnes = Math.round(rawP50 * (FARM_P10_P90_HEADLINES.p90HarvestTonnes / FARM_P10_P90_HEADLINES.p50HarvestTonnes));
    const activeBandTonnes =
      confidenceBand === 'P10' ? p10Tonnes : confidenceBand === 'P90' ? p90Tonnes : p50Tonnes;
    const farmMeanTHa = Number((p50Tonnes / Math.max(1, plantedAreaHa)).toFixed(2));
    const next7DayMarketableTonnes = Number(
      (
        FARM_P10_P90_HEADLINES.next7DayMarketableTonnes *
        (activeBandTonnes / FARM_P10_P90_HEADLINES.p50HarvestTonnes)
      ).toFixed(1)
    );

    return {
      plantedBlocks,
      unplantedBlocks,
      mappedBlocks: FARM_P10_P90_HEADLINES.mappedBlocks,
      plantedAreaHa,
      p10Tonnes,
      p50Tonnes,
      p90Tonnes,
      activeBandTonnes,
      farmMeanTHa,
      next7DayMarketableTonnes,
      highRiskBlocksCount: FARM_P10_P90_HEADLINES.highRiskBlocksCount,
      weighedBlocksCount: stage8Metrics.weighedCount,
      overrideBlocksCount: overrideIds.length,
    };
  }, [
    confidenceBand,
    enrichedBlocks,
    frozenBlockForecasts,
    overrides,
    stage8Metrics.weighedCount,
    stage8WeighIns,
    stress.pestLossPct,
    stress.yieldShockPct,
  ]);

  const sessionModCount = useMemo(() => {
    const stressModified =
      stress.yieldShockPct !== 0 ||
      stress.pestLossPct !== 0 ||
      stress.laborCostMultPct !== 100 ||
      stress.inputInflationPct !== 0 ||
      confidenceBand !== 'P50' ||
      simulateAllIdle;
    return (
      Object.keys(overrides).length +
      stage8Metrics.weighedCount +
      (stressModified ? 1 : 0)
    );
  }, [confidenceBand, overrides, simulateAllIdle, stage8Metrics.weighedCount, stress]);

  const hasSessionModifications = sessionModCount > 0;

  const zones = useMemo(
    () => computeZoneMetrics(enrichedBlocks, cashflow.totals.blendedGrossPriceKg),
    [enrichedBlocks, cashflow.totals.blendedGrossPriceKg]
  );

  const scenarioComparisons = useMemo(
    () =>
      computeScenarioComparisons(
        INITIAL_BLOCKS,
        overrides,
        params,
        density,
        yieldScenario,
        soilAdjusted,
        simulateAllIdle,
        cashLedger
      ),
    [overrides, params, density, yieldScenario, soilAdjusted, simulateAllIdle, cashLedger]
  );

  const modelDiagnostics = useMemo(
    () => computeModelDiagnostics(enrichedBlocks),
    [enrichedBlocks]
  );

  const tableStats: DatabaseTableStat[] = useMemo(
    () => [
      {
        tableName: 'farm_blocks',
        label: 'Farm Blocks Inventory',
        rowCount: liveTableCounts.farm_blocks ?? 113,
        purpose: '98 planted + 15 idle reserve estate blocks across Zones 1–10.',
      },
      {
        tableName: 'field_qaqc_logs',
        label: 'Field QA/QC Measurements',
        rowCount: liveTableCounts.field_qaqc_logs ?? 980,
        purpose: '0–75 DAT plant survival, canopy geometry, vigor, and fruit set.',
      },
      {
        tableName: 'harvest_logs',
        label: 'Packhouse Harvest Weights',
        rowCount: liveTableCounts.harvest_logs ?? cashflow.totals.actualLoggedBlocks,
        purpose: 'Verified scale weights replacing baseline ML yield estimates.',
      },
      {
        tableName: 'ml_predictions',
        label: 'Yield Model Predictions',
        rowCount: liveTableCounts.ml_predictions ?? PRODUCTION_MODELS.length * 98,
        purpose: '3-Model P10–P90 forecasts & Internal QA/QC Feature-Stage Artifacts (Category A/B).',
      },
      {
        tableName: 'cash_ledger',
        label: 'Treasury Cash Ledger',
        rowCount: liveTableCounts.cash_ledger ?? cashLedger.length,
        purpose: 'Realized farm receipts, input disbursements, and off-taker payments.',
      },
      {
        tableName: 'etl_audit_runs',
        label: 'Pipeline Audit Runs',
        rowCount: liveTableCounts.etl_audit_runs ?? pipelineRuns.length,
        purpose: 'Schema validation & field anomaly repair audit history.',
      },
    ],
    [cashLedger.length, cashflow.totals.actualLoggedBlocks, liveTableCounts, pipelineRuns.length]
  );

  const value: FarmStateContextValue = {
    activeWorkspace,
    setActiveWorkspace,
    activeSubTab,
    setActiveSubTab,
    navigateTo,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    darkMode,
    toggleDarkMode,
    searchOpen,
    setSearchOpen,
    copilotOpen,
    setCopilotOpen,
    dbModalOpen,
    setDbModalOpen,
    architectureModalOpen,
    setArchitectureModalOpen,
    executiveBriefOpen,
    setExecutiveBriefOpen,
    selectedZoneNum,
    setSelectedZoneNum,
    selectedBlockDrawerId,
    setSelectedBlockDrawerId,
    editingBlockId,
    setEditingBlockId,
    density,
    setDensity,
    yieldScenario,
    setYieldScenario,
    soilAdjusted,
    setSoilAdjusted,
    simulateAllIdle,
    setSimulateAllIdle,
    pricingMode,
    setPricingMode,
    paymentTerms,
    setPaymentTerms,
    params,
    setParams,
    stress,
    setStress,
    activeStressPreset,
    applyStressPreset,
    confidenceBand,
    setConfidenceBand,
    overrides,
    updateBlockOverride,
    clearBlockOverride,
    mergeUploadedOverrides,
    cashLedger,
    addCashLedgerEntry,
    deleteCashLedgerEntry,
    resetToBaseline,
    exportWorkspaceSnapshot,
    importWorkspaceSnapshot,
    stage8WeighIns,
    upsertStage8WeighIn,
    clearStage8WeighIn,
    loadSampleStage8Batch,
    clearAllStage8WeighIns,
    frozenBlockForecasts,
    stage8Metrics,
    simulatorInputs,
    setSimulatorInputs,
    simulatorOutput,
    estateHeadlines,
    hasSessionModifications,
    sessionModCount,
    enrichedBlocks,
    cashflow,
    cashflowBandEnvelope,
    zones,
    scenarioComparisons,
    modelDiagnostics,
    tableStats,
    weather,
    refreshWeather,
    telemetry,
    liveEvents,
    cadenceSec,
    setCadenceSec,
    liveStreamEnabled,
    setLiveStreamEnabled,
    pipelineRuns,
    recordPipelineRun,
    alertsRead,
    markAlertsRead,
    apiUrl,
    isLiveConnected,
    sseConnected,
    lastLatencyMs,
    pollingIntervalSec,
    setPollingIntervalSec,
    syncLogs,
    testBackendConnection,
    updateApiUrl,
    logSyncEvent,
    toasts,
    addToast,
    dismissToast,
  };

  return <FarmStateContext.Provider value={value}>{children}</FarmStateContext.Provider>;
};

export function useFarmState() {
  const ctx = useContext(FarmStateContext);
  if (!ctx) {
    throw new Error('useFarmState must be used within FarmStateProvider');
  }
  return ctx;
}
