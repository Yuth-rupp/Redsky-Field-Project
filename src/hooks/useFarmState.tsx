import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTruth } from '../lib/useTruth';
import type { TruthArtifact } from '../lib/truthSchema';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import {
  ETL_ANOMALY_RULES,
  FINANCIAL_PRESETS,
  PRODUCTION_MODELS,
  STRESS_SCENARIO_PRESETS,
} from '../data/farmData';
import {
  createAuditEntry,
  evaluateRuleAnomalyRates,
  type OverrideAuditEntry,
} from '../lib/dataTrust';
import type {
  BlockOverride,
  BulkBatchImpactPreview,
  BulkCsvBatchRow,
  CashflowResult,
  CashLedgerEntry,
  ConfidenceBand,
  DailyFieldEntryInput,
  DailyImpactPreview,
  DailyUpdateRecord,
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
  buildEstateHeadlinesFromTruth,
  buildSampleStage8Batch,
  computeFrozenBlockForecasts,
  computeStage8Metrics,
  DEFAULT_SIMULATOR_INPUTS,
  runChainedThreeModelInference,
  type ChainedSimulatorInputs,
  type ChainedSimulatorOutputs,
  type FrozenBlockForecast,
  type Stage8CalibrationMetrics,
  type Stage8WeighIn,
} from '../data/scientificData';
import {
  computeCalibrationSummary,
  createFrozenForecastSnapshot,
  DEFAULT_CALIBRATION_PARAMS,
  Stage8BackupSchema,
  type CalibrationParams,
  type CalibrationSummary,
  type FrozenForecastSnapshot,
  type Stage8WeighInRecord,
} from '../lib/calibration';
import {
  dbClearWeighIns,
  dbDeleteSnapshot,
  dbDeleteWeighIn,
  dbPutSnapshot,
  dbPutWeighIn,
  dbPutWeighInsBatch,
  dbSetActiveSnapshotId,
  dbSetCalibrationParams,
  type Stage8StorageMode,
} from '../lib/stage8Db';
import { stage8Storage } from '../services/storage';
import {
  apiClient,
  getSavedApiUrl,
  hasCustomSavedApiUrl,
  isStaticHostingEnvironment,
  saveApiUrl,
} from '../services/apiClient';
import {
  computeBaselinePestScore,
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeModelDiagnostics,
  computeScenarioComparisons,
  computeScoutingYieldMultiplier,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
  formatSignedUsd,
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
  dataHash: string;
  completenessPct: number;
  duplicateCount: number;
  elevatedRulesCount: number;
  p50Tonnes: number;
  blockForecastsKg?: Record<string, number>;
  blockChangeReasons?: Record<string, string>;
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
  teacherGuideOpen: boolean;
  setTeacherGuideOpen: (open: boolean) => void;
  dailyInputModalOpen: boolean;
  setDailyInputModalOpen: (open: boolean) => void;
  dailyInputInitialBlockId: string | null;
  openDailyDataInput: (blockId?: string) => void;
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

  // Data, overrides, daily updates & ledger
  overrides: Record<string, BlockOverride>;
  updateBlockOverride: (blockId: string, patch: BlockOverride) => Promise<void>;
  clearBlockOverride: (blockId: string) => void;
  mergeUploadedOverrides: (items: { blockId: string; survivalPct: number; mktFruits: number; actualHarvestKg?: number }[]) => void;
  dailyUpdateLog: DailyUpdateRecord[];
  lastDataUpdateDate: string | null;
  previewDailyFieldEntry: (entry: DailyFieldEntryInput) => DailyImpactPreview;
  previewBulkCsvBatch: (rows: BulkCsvBatchRow[]) => BulkBatchImpactPreview;
  applyDailyFieldEntry: (entry: DailyFieldEntryInput) => DailyUpdateRecord;
  applyBulkCsvBatch: (rows: BulkCsvBatchRow[], fileName: string) => DailyUpdateRecord;
  resetToVerifiedBaseline: () => void;
  cashLedger: CashLedgerEntry[];
  addCashLedgerEntry: (entry: Omit<CashLedgerEntry, 'id' | 'source' | 'createdAt'>) => Promise<void>;
  deleteCashLedgerEntry: (id: string) => void;
  resetToBaseline: () => void;
  exportWorkspaceSnapshot: () => void;
  importWorkspaceSnapshot: (rawJson: string) => boolean;

  // Stage 8 Harvest Verification & 3-Model Chained Simulator
  stage8WeighIns: Record<string, Stage8WeighIn>;
  upsertStage8WeighIn: (entry: Stage8WeighIn, source?: Stage8WeighInRecord['source']) => void;
  clearStage8WeighIn: (blockId: string) => void;
  loadSampleStage8Batch: () => void;
  clearAllStage8WeighIns: () => void;
  frozenBlockForecasts: FrozenBlockForecast[];
  stage8Metrics: Stage8CalibrationMetrics;
  stage8StorageMode: Stage8StorageMode;
  stage8DbReady: boolean;
  pendingOfflineCount: number;
  frozenSnapshots: FrozenForecastSnapshot[];
  activeFrozenSnapshot: FrozenForecastSnapshot | null;
  freezeCurrentForecast: (label?: string, note?: string) => FrozenForecastSnapshot;
  activateFrozenSnapshot: (snapshotId: string | null) => void;
  deleteFrozenSnapshot: (snapshotId: string) => void;
  calibrationParams: CalibrationParams;
  setCalibrationParams: React.Dispatch<React.SetStateAction<CalibrationParams>>;
  calibrationSummary: CalibrationSummary;
  exportStage8JsonBackup: () => void;
  importStage8JsonBackup: (rawJson: string) => boolean;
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

  // Pipeline audit runs, append-only override audit log & notifications
  pipelineRuns: PipelineRunRecord[];
  recordPipelineRun: (
    run: Omit<
      PipelineRunRecord,
      'id' | 'timestamp' | 'dataHash' | 'completenessPct' | 'duplicateCount' | 'elevatedRulesCount' | 'p50Tonnes'
    > &
      Partial<
        Pick<
          PipelineRunRecord,
          'dataHash' | 'completenessPct' | 'duplicateCount' | 'elevatedRulesCount' | 'p50Tonnes'
        >
      >
  ) => void;
  overrideAuditLog: OverrideAuditEntry[];
  exportAuditLogJson: () => void;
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

const DAILY_UPDATES_STORAGE_KEY = 'redsky86_daily_updates_v1';
const OVERRIDE_AUDIT_STORAGE_KEY = 'redsky86_override_audit_v1';

function getBaselineElevatedRulesCount(truth: TruthArtifact): number {
  const evals = evaluateRuleAnomalyRates(
    ETL_ANOMALY_RULES,
    truth.data_quality.raw_cells_scanned,
    truth.farm.mapped_blocks
  );
  return evals.filter((r) => r.elevatedCellAlert || r.elevatedBlockAlert).length;
}

function buildInitialPipelineRuns(truth: TruthArtifact): PipelineRunRecord[] {
  const elevatedCount = getBaselineElevatedRulesCount(truth);
  const scale =
    truth.reconciliation.reconciled.p50_tonnes /
    Math.max(1, truth.reconciliation.local_method.tonnes_base);
  const currentForecasts: Record<string, number> = {};
  const priorForecasts: Record<string, number> = {};
  const changeReasons: Record<string, string> = {};

  for (const b of INITIAL_BLOCKS) {
    if (b.status !== 'planted' || b.harvestKgBase <= 0) continue;
    const baseKg = Math.round(b.harvestKgBase * scale);
    currentForecasts[b.id] = baseKg;
    if (b.id === 'A01' || b.id === 'A02') {
      priorForecasts[b.id] = Math.round(baseKg * 0.91);
      changeReasons[b.id] = 'STAGE_DATE_WRONG_ROW_FORMULA repair shifted DAT window';
    } else if (b.id === 'A56') {
      priorForecasts[b.id] = Math.round(baseKg * 1.09);
      changeReasons[b.id] = 'STAGE_DATE_FORMULA_ERROR (#REF!) rebuilt from planting_date';
    } else if (b.id === 'B11*' || b.id === 'B34') {
      priorForecasts[b.id] = Math.round(baseKg * 0.93);
      changeReasons[b.id] = 'FRUIT_SAMPLE_SUM_20_VS_HEADER_50 denominator normalized';
    } else {
      priorForecasts[b.id] = baseKg;
    }
  }

  return [
    {
      id: 'RUN-2026-1018-04',
      timestamp: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
      trigger: 'Scheduled',
      durationSec: 2.52,
      rowsProcessed: truth.data_quality.raw_rows_scanned,
      repairsApplied: truth.data_quality.anomalies_repaired,
      status: 'Completed',
      dataHash: truth.data_hash,
      completenessPct: truth.data_quality.post_clean_completeness_pct,
      duplicateCount: truth.data_quality.duplicate_records,
      elevatedRulesCount: elevatedCount,
      p50Tonnes: truth.reconciliation.reconciled.p50_tonnes,
      blockForecastsKg: currentForecasts,
      blockChangeReasons: changeReasons,
    },
    {
      id: 'RUN-2026-1017-22',
      timestamp: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      trigger: 'File Import',
      durationSec: 2.68,
      rowsProcessed: truth.data_quality.raw_rows_scanned,
      repairsApplied: truth.data_quality.anomalies_repaired,
      status: 'Completed with Warnings',
      dataHash: truth.data_hash,
      completenessPct: truth.data_quality.post_clean_completeness_pct,
      duplicateCount: truth.data_quality.duplicate_records,
      elevatedRulesCount: elevatedCount,
      p50Tonnes: truth.reconciliation.reconciled.p50_tonnes,
      blockForecastsKg: currentForecasts,
    },
    {
      id: 'RUN-2026-1016-14',
      timestamp: new Date(Date.now() - 28 * 3600 * 1000).toISOString(),
      trigger: 'Manual Audit',
      durationSec: 2.41,
      rowsProcessed: truth.data_quality.raw_rows_scanned,
      repairsApplied: truth.data_quality.anomalies_repaired + 12,
      status: 'Completed',
      dataHash: `${truth.data_hash.slice(0, 12)}prev`,
      completenessPct: truth.data_quality.post_clean_completeness_pct,
      duplicateCount: truth.data_quality.duplicate_records,
      elevatedRulesCount: elevatedCount,
      p50Tonnes: Number((truth.reconciliation.reconciled.p50_tonnes - 1.2).toFixed(1)),
      blockForecastsKg: priorForecasts,
    },
  ];
}

export const FarmStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { truth } = useTruth();
  const truthBaselineHeadlines = useMemo(() => buildEstateHeadlinesFromTruth(truth), [truth]);
  const yieldScaleFactors = useMemo(() => {
    const localBase = Math.max(1, truth.reconciliation.local_method.tonnes_base);
    return {
      p10: truth.reconciliation.reconciled.p10_tonnes / localBase,
      p50: truth.reconciliation.reconciled.p50_tonnes / localBase,
      p90: truth.reconciliation.reconciled.p90_tonnes / localBase,
    };
  }, [truth]);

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
  const [teacherGuideOpen, setTeacherGuideOpen] = useState(false);
  const [dailyInputModalOpen, setDailyInputModalOpen] = useState(false);
  const [dailyInputInitialBlockId, setDailyInputInitialBlockId] = useState<string | null>(null);
  const [selectedZoneNum, setSelectedZoneNum] = useState<number | null>(null);
  const [selectedBlockDrawerId, setSelectedBlockDrawerId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);

  const openDailyDataInput = useCallback((blockId?: string) => {
    setDailyInputInitialBlockId(blockId ?? null);
    setDailyInputModalOpen(true);
  }, []);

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
  const [stage8StorageMode, setStage8StorageMode] = useState<Stage8StorageMode>('localstorage');
  const [stage8DbReady, setStage8DbReady] = useState<boolean>(false);
  const [frozenSnapshots, setFrozenSnapshots] = useState<FrozenForecastSnapshot[]>([]);
  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(null);
  const [calibrationParams, setCalibrationParams] = useState<CalibrationParams>(
    DEFAULT_CALIBRATION_PARAMS
  );

  const [overrides, setOverrides] = useState<Record<string, BlockOverride>>(() => {
    try {
      const saved = localStorage.getItem('rs86_block_overrides');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [dailyUpdateLog, setDailyUpdateLog] = useState<DailyUpdateRecord[]>(() => {
    try {
      const saved = localStorage.getItem(DAILY_UPDATES_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const lastDataUpdateDate = dailyUpdateLog[0]?.date ?? null;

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

  const [pipelineRuns, setPipelineRuns] = useState<PipelineRunRecord[]>(() =>
    buildInitialPipelineRuns(truth)
  );
  useEffect(() => {
    setPipelineRuns((prev) => {
      if (prev.length === 3 && prev[0]?.id === 'RUN-2026-1018-04') {
        return buildInitialPipelineRuns(truth);
      }
      return prev;
    });
  }, [truth]);
  const [overrideAuditLog, setOverrideAuditLog] = useState<OverrideAuditEntry[]>(() => {
    try {
      const raw = localStorage.getItem(OVERRIDE_AUDIT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as OverrideAuditEntry[];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [alertsRead, setAlertsRead] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(OVERRIDE_AUDIT_STORAGE_KEY, JSON.stringify(overrideAuditLog.slice(0, 250)));
    } catch {
      // ignore storage errors
    }
  }, [overrideAuditLog]);

  const appendAuditEntry = useCallback(
    (entry: Omit<OverrideAuditEntry, 'id' | 'timestamp'>) => {
      const created = createAuditEntry(entry);
      setOverrideAuditLog((prev) => [created, ...prev].slice(0, 250));
    },
    []
  );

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

  const recordPipelineRun = useCallback(
    (
      run: Omit<
        PipelineRunRecord,
        'id' | 'timestamp' | 'dataHash' | 'completenessPct' | 'duplicateCount' | 'elevatedRulesCount' | 'p50Tonnes'
      > &
        Partial<
          Pick<
            PipelineRunRecord,
            'dataHash' | 'completenessPct' | 'duplicateCount' | 'elevatedRulesCount' | 'p50Tonnes'
          >
        >
    ) => {
      const now = new Date();
      const id = `RUN-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
      setPipelineRuns((prev) => [
        {
          ...run,
          id,
          timestamp: now.toISOString(),
          dataHash: run.dataHash ?? truth.data_hash,
          completenessPct: run.completenessPct ?? truth.data_quality.post_clean_completeness_pct,
          duplicateCount: run.duplicateCount ?? truth.data_quality.duplicate_records,
          elevatedRulesCount: run.elevatedRulesCount ?? getBaselineElevatedRulesCount(truth),
          p50Tonnes: run.p50Tonnes ?? truth.reconciliation.reconciled.p50_tonnes,
        },
        ...prev.slice(0, 19),
      ]);
    },
    [truth]
  );

  const exportAuditLogJson = useCallback(() => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        dataHash: truth.data_hash,
        totalEntries: overrideAuditLog.length,
        entries: overrideAuditLog,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RedSky86_Override_Audit_Log_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [overrideAuditLog, truth.data_hash]);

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

  // Hydrate offline-first Stage 8 storage adapter (Firestore REST or IndexedDB/localStorage)
  useEffect(() => {
    let mounted = true;
    stage8Storage.hydrate().then((hydrated) => {
      if (!mounted) return;
      setStage8StorageMode(stage8Storage.mode === 'firestore' ? 'firestore' : hydrated.storageMode);
      setStage8WeighIns(hydrated.weighIns);
      setFrozenSnapshots(hydrated.frozenSnapshots);
      setActiveSnapshotId(hydrated.activeSnapshotId);
      setCalibrationParams(hydrated.params);
      setStage8DbReady(true);
    });
    const onOnline = () => {
      void stage8Storage.flushSyncQueue();
    };
    window.addEventListener('online', onOnline);
    return () => {
      mounted = false;
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (!stage8DbReady) return;
    void dbSetCalibrationParams(calibrationParams);
  }, [calibrationParams, stage8DbReady]);

  useEffect(() => {
    try {
      localStorage.setItem(DAILY_UPDATES_STORAGE_KEY, JSON.stringify(dailyUpdateLog));
    } catch {
      // ignore
    }
  }, [dailyUpdateLog]);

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
        setTeacherGuideOpen(false);
        setDailyInputModalOpen(false);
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
      const prevOverride = overrides[blockId];
      setOverrides((prev) => ({
        ...prev,
        [blockId]: {
          ...prev[blockId],
          ...patch,
          loggedAt: timestamp,
        },
      }));

      appendAuditEntry({
        actor: isLiveConnected ? 'Operator (Synced)' : 'Field Operator (Local)',
        action: 'override_set',
        blockId,
        summary: patch.notes?.trim() || `Updated override fields: ${Object.keys(patch).filter((k) => k !== 'loggedAt').join(', ')}`,
        beforeValue: prevOverride
          ? JSON.stringify({
              survivalPct: prevOverride.survivalPct,
              mktFruits: prevOverride.mktFruits,
              actualHarvestKg: prevOverride.actualHarvestKg,
              statusOverride: prevOverride.statusOverride,
            })
          : 'baseline',
        afterValue: JSON.stringify({
          survivalPct: patch.survivalPct ?? prevOverride?.survivalPct,
          mktFruits: patch.mktFruits ?? prevOverride?.mktFruits,
          actualHarvestKg: patch.actualHarvestKg ?? prevOverride?.actualHarvestKg,
          statusOverride: patch.statusOverride ?? prevOverride?.statusOverride,
        }),
      });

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
    [addToast, apiUrl, appendAuditEntry, isLiveConnected, overrides, pushEvent]
  );

  const clearBlockOverride = useCallback(
    (blockId: string) => {
      const prevOverride = overrides[blockId];
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
      appendAuditEntry({
        actor: isLiveConnected ? 'Operator (Synced)' : 'Field Operator (Local)',
        action: 'override_cleared',
        blockId,
        summary: `Cleared session override and restored verified baseline for ${blockId}.`,
        beforeValue: prevOverride ? JSON.stringify(prevOverride) : 'baseline',
        afterValue: 'baseline',
      });
      addToast(`Block ${blockId} Restored`, 'Reverted to verified Red Sky 86 baseline.', 'info');
    },
    [addToast, appendAuditEntry, isLiveConnected, overrides]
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

  const resetToVerifiedBaseline = useCallback(() => {
    const prevOverrideCount = Object.keys(overrides).length;
    const prevWeighInCount = Object.keys(stage8WeighIns).length;
    setOverrides({});
    setStage8WeighIns({});
    setDailyUpdateLog([]);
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
    void dbClearWeighIns();
    try {
      localStorage.removeItem('rs86_block_overrides');
      localStorage.removeItem('rs86_cash_ledger');
      localStorage.removeItem('rs86_stage8_weighins');
      localStorage.removeItem(DAILY_UPDATES_STORAGE_KEY);
    } catch {
      // ignore
    }
    appendAuditEntry({
      actor: 'Operator',
      action: 'baseline_reset',
      blockId: 'ALL',
      summary: `Restored Verified DNTY Baseline (cleared ${prevOverrideCount} overrides & ${prevWeighInCount} Stage 8 weigh-ins). Audit log retained.`,
      beforeValue: `${prevOverrideCount} overrides / ${prevWeighInCount} weigh-ins`,
      afterValue: '0 overrides / 0 weigh-ins',
    });
    pushEvent({
      zone: null,
      blockId: null,
      category: 'sync',
      severity: 'nominal',
      message: 'All daily updates, block overrides & Stage 8 weigh-ins restored to Verified DNTY Baseline.',
    });
    addToast(
      'Restored Verified DNTY Baseline',
      'All daily field updates, overrides, weigh-ins, and stress adjustments have been cleared. Audit log retained.',
      'info'
    );
  }, [addToast, appendAuditEntry, overrides, pushEvent, stage8WeighIns]);

  const resetToBaseline = resetToVerifiedBaseline;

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
        stress,
        yieldScaleFactors.p50
      ),
    [overrides, density, yieldScenario, simulateAllIdle, stress, yieldScaleFactors.p50]
  );

  const liveBlockForecasts = useMemo(
    () => computeFrozenBlockForecasts(enrichedBlocks, truth),
    [enrichedBlocks, truth]
  );

  const activeFrozenSnapshot = useMemo(
    () => frozenSnapshots.find((s) => s.snapshotId === activeSnapshotId) ?? null,
    [activeSnapshotId, frozenSnapshots]
  );

  // When an immutable snapshot is locked & active, Stage 8 evaluates against it strictly.
  const frozenBlockForecasts = useMemo(
    () => activeFrozenSnapshot?.forecasts ?? liveBlockForecasts,
    [activeFrozenSnapshot, liveBlockForecasts]
  );

  const stage8Metrics = useMemo(
    () => computeStage8Metrics(frozenBlockForecasts, stage8WeighIns),
    [frozenBlockForecasts, stage8WeighIns]
  );

  const calibrationSummary = useMemo(
    () => computeCalibrationSummary(frozenBlockForecasts, stage8WeighIns, calibrationParams),
    [calibrationParams, frozenBlockForecasts, stage8WeighIns]
  );

  const pendingOfflineCount = useMemo(
    () =>
      Object.values(stage8WeighIns).filter(
        (w) => w && w.actualHarvestKg > 0 && !(w as Partial<Stage8WeighInRecord>).synced
      ).length,
    [stage8WeighIns]
  );

  const freezeCurrentForecast = useCallback(
    (label?: string, note?: string): FrozenForecastSnapshot => {
      const snap = createFrozenForecastSnapshot(
        liveBlockForecasts,
        truth.data_hash,
        label,
        note
      );
      setFrozenSnapshots((prev) => [snap, ...prev.filter((s) => s.snapshotId !== snap.snapshotId)]);
      setActiveSnapshotId(snap.snapshotId);
      void dbPutSnapshot(snap);
      void dbSetActiveSnapshotId(snap.snapshotId);
      pushEvent({
        zone: null,
        blockId: null,
        category: 'harvest',
        severity: 'nominal',
        message: `Locked immutable forecast ${snap.snapshotId} (${snap.totalP50Tonnes} t P50 · hash ${snap.integrityHash.slice(0, 8)}).`,
      });
      addToast(
        `Forecast Locked (${snap.snapshotId})`,
        `${snap.blockCount} block P10–P90 forecasts frozen in IndexedDB (hash ${snap.integrityHash.slice(0, 8)}).`,
        'local'
      );
      return snap;
    },
    [addToast, liveBlockForecasts, pushEvent]
  );

  const activateFrozenSnapshot = useCallback(
    (snapshotId: string | null) => {
      setActiveSnapshotId(snapshotId);
      void dbSetActiveSnapshotId(snapshotId);
      addToast(
        snapshotId ? `Benchmark Switched (${snapshotId})` : 'Using Live Dynamic Baseline',
        snapshotId
          ? 'Stage 8 MAE, shrinkage & EWMA now evaluate strictly against this locked snapshot.'
          : 'Stage 8 metrics switched back to live dynamic block forecasts.',
        'info'
      );
    },
    [addToast]
  );

  const deleteFrozenSnapshot = useCallback(
    (snapshotId: string) => {
      setFrozenSnapshots((prev) => prev.filter((s) => s.snapshotId !== snapshotId));
      setActiveSnapshotId((prev) => {
        const next = prev === snapshotId ? null : prev;
        void dbSetActiveSnapshotId(next);
        return next;
      });
      void dbDeleteSnapshot(snapshotId);
      addToast('Snapshot Deleted', `Removed ${snapshotId} from local IndexedDB.`, 'info');
    },
    [addToast]
  );

  const simulatorOutput = useMemo(
    () => runChainedThreeModelInference(simulatorInputs),
    [simulatorInputs]
  );

  const upsertStage8WeighIn = useCallback(
    (entry: Stage8WeighIn, source: Stage8WeighInRecord['source'] = 'manual') => {
      const prevWeighIn = stage8WeighIns[entry.blockId];
      const record: Stage8WeighInRecord = {
        ...entry,
        updatedAt: new Date().toISOString(),
        source,
        synced: isLiveConnected,
      };
      setStage8WeighIns((prev) => ({
        ...prev,
        [entry.blockId]: record,
      }));
      void dbPutWeighIn(record);
      appendAuditEntry({
        actor: `Stage 8 (${source})`,
        action: 'stage8_weighin',
        blockId: entry.blockId,
        summary: `Logged Stage 8 weigh-in on ${entry.harvestDate} (${entry.actualHarvestKg.toLocaleString()} kg).`,
        beforeValue: prevWeighIn ? `${prevWeighIn.actualHarvestKg} kg` : 'none',
        afterValue: `${entry.actualHarvestKg} kg`,
      });
      pushEvent({
        zone: null,
        blockId: entry.blockId,
        category: 'harvest',
        severity: 'nominal',
        message: `Stage 8 weigh-in logged for ${entry.blockId}: ${entry.actualHarvestKg.toLocaleString()} kg (${entry.harvestDate}).`,
      });
      addToast(
        `Weigh-In Saved (${entry.blockId})`,
        `Stored ${entry.actualHarvestKg.toLocaleString()} kg offline-first against frozen P10–P90 forecast.`,
        'local'
      );
    },
    [addToast, appendAuditEntry, isLiveConnected, pushEvent, stage8WeighIns]
  );

  const clearStage8WeighIn = useCallback(
    (blockId: string) => {
      const prevWeighIn = stage8WeighIns[blockId];
      setStage8WeighIns((prev) => {
        const next = { ...prev };
        delete next[blockId];
        return next;
      });
      void dbDeleteWeighIn(blockId);
      appendAuditEntry({
        actor: 'Stage 8 Operator',
        action: 'stage8_cleared',
        blockId,
        summary: `Cleared Stage 8 harvest weigh-in for ${blockId}.`,
        beforeValue: prevWeighIn ? `${prevWeighIn.actualHarvestKg} kg` : 'none',
        afterValue: 'none',
      });
      addToast(`Weigh-In Cleared (${blockId})`, 'Block returned to unverified pre-harvest queue.', 'info');
    },
    [addToast, appendAuditEntry, stage8WeighIns]
  );

  const loadSampleStage8Batch = useCallback(() => {
    const batch = buildSampleStage8Batch(frozenBlockForecasts);
    const nowIso = new Date().toISOString();
    const enrichedBatch: Record<string, Stage8WeighInRecord> = {};
    for (const [id, entry] of Object.entries(batch)) {
      enrichedBatch[id] = {
        ...entry,
        updatedAt: nowIso,
        source: 'sample',
        synced: false,
      };
    }
    setStage8WeighIns((prev) => ({ ...prev, ...enrichedBatch }));
    void dbPutWeighInsBatch(Object.values(enrichedBatch));
    pushEvent({
      zone: null,
      blockId: null,
      category: 'harvest',
      severity: 'nominal',
      message: `Loaded 12-block Stage 8 verification weigh-in batch across Zones 1–10.`,
    });
    addToast(
      'Sample Weigh-In Batch Loaded',
      '12 packhouse scale records persisted locally for Bayesian shrinkage & EWMA diagnostics.',
      'local'
    );
  }, [addToast, frozenBlockForecasts, pushEvent]);

  const clearAllStage8WeighIns = useCallback(() => {
    setStage8WeighIns({});
    void dbClearWeighIns();
    addToast('Stage 8 Reset', 'Cleared all weigh-in records (0 / 98 verified baseline).', 'info');
  }, [addToast]);

  const exportStage8JsonBackup = useCallback(() => {
    const payload = {
      schema: 'redsky86-stage8-backup-v1' as const,
      exportedAt: new Date().toISOString(),
      activeSnapshotId,
      params: calibrationParams,
      weighIns: Object.values(stage8WeighIns).map((w) => ({
        blockId: w.blockId,
        actualHarvestKg: w.actualHarvestKg,
        harvestDate: w.harvestDate,
        notes: w.notes,
        updatedAt: (w as Partial<Stage8WeighInRecord>).updatedAt ?? new Date().toISOString(),
        source: (w as Partial<Stage8WeighInRecord>).source ?? 'manual',
        synced: Boolean((w as Partial<Stage8WeighInRecord>).synced),
      })),
      frozenSnapshots,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RedSky86_Stage8_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast(
      'Stage 8 Backup Exported',
      `Exported ${payload.weighIns.length} weigh-ins and ${frozenSnapshots.length} frozen snapshots.`,
      'info'
    );
  }, [activeSnapshotId, addToast, calibrationParams, frozenSnapshots, stage8WeighIns]);

  const importStage8JsonBackup = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = Stage8BackupSchema.parse(JSON.parse(rawJson));
        const nextMap: Record<string, Stage8WeighInRecord> = {};
        for (const w of parsed.weighIns) {
          nextMap[w.blockId] = {
            blockId: w.blockId,
            actualHarvestKg: Math.round(w.actualHarvestKg),
            harvestDate: w.harvestDate,
            notes: w.notes,
            updatedAt: w.updatedAt ?? new Date().toISOString(),
            source: w.source ?? 'manual',
            synced: Boolean(w.synced),
          };
        }
        setStage8WeighIns(nextMap);
        setFrozenSnapshots(parsed.frozenSnapshots);
        setActiveSnapshotId(parsed.activeSnapshotId);
        setCalibrationParams(parsed.params);
        void dbClearWeighIns().then(() => dbPutWeighInsBatch(Object.values(nextMap)));
        for (const snap of parsed.frozenSnapshots) void dbPutSnapshot(snap);
        void dbSetActiveSnapshotId(parsed.activeSnapshotId);
        void dbSetCalibrationParams(parsed.params);
        addToast(
          'Stage 8 Backup Restored',
          `Loaded ${Object.keys(nextMap).length} weigh-ins and ${parsed.frozenSnapshots.length} frozen snapshots.`,
          'local'
        );
        return true;
      } catch (err) {
        addToast(
          'Invalid Stage 8 Backup',
          err instanceof Error ? err.message : 'Schema validation failed.',
          'error'
        );
        return false;
      }
    },
    [addToast]
  );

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
      stress,
    };
    const p10 = computeFarmCashflow({ ...baseArgs, yieldBaseScale: yieldScaleFactors.p10 });
    const p50 = computeFarmCashflow({ ...baseArgs, yieldBaseScale: yieldScaleFactors.p50 });
    const p90 = computeFarmCashflow({ ...baseArgs, yieldBaseScale: yieldScaleFactors.p90 });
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
    yieldScaleFactors.p10,
    yieldScaleFactors.p50,
    yieldScaleFactors.p90,
  ]);

  const cashflow = cashflowBandEnvelope[confidenceBand];

  // Helper: compute EstateHeadlines for any candidate (overrides, stage8WeighIns, enrichedBlocks)
  const computeHeadlinesForState = useCallback(
    (
      candOverrides: Record<string, BlockOverride>,
      candWeighIns: Record<string, Stage8WeighIn>,
      candEnriched: EnrichedBlock[]
    ): EstateHeadlines => {
      const overrideIds = Object.keys(candOverrides);
      const baseBlockMap = new Map(INITIAL_BLOCKS.map((b) => [b.id, b]));
      const frozenMap = new Map(frozenBlockForecasts.map((f) => [f.blockId, f]));

      const activatedIdleBlocks = candEnriched.filter(
        (b) => b.status === 'idle' && (b.effectiveStatus === 'planted' || b.effectiveStatus === 'simulated')
      );
      const deactivatedPlantedBlocks = candEnriched.filter(
        (b) => b.status === 'planted' && b.effectiveStatus === 'idle'
      ).length;

      const plantedBlocks =
        truthBaselineHeadlines.plantedBlocks + activatedIdleBlocks.length - deactivatedPlantedBlocks;
      const unplantedBlocks = Math.max(0, truthBaselineHeadlines.mappedBlocks - plantedBlocks);
      const plantedAreaHa = Number((plantedBlocks * truth.farm.ha_per_block_exact).toFixed(2));

      // Stage 8 actual weigh-in delta vs frozen P50 forecast
      let stage8DeltaTonnes = 0;
      let weighedCount = 0;
      for (const f of frozenBlockForecasts) {
        const w = candWeighIns[f.blockId];
        if (w && w.actualHarvestKg > 0) {
          stage8DeltaTonnes += (w.actualHarvestKg - f.p50Kg) / 1000;
          weighedCount += 1;
        }
      }

      // Override scouting / yield delta relative to each block's frozen P50 forecast
      let overrideDeltaTonnes = 0;
      for (const id of overrideIds) {
        const ov = candOverrides[id];
        const baseBlock = baseBlockMap.get(id);
        const f = frozenMap.get(id);
        if (!baseBlock || !f) continue;
        if (candWeighIns[id]?.actualHarvestKg && candWeighIns[id].actualHarvestKg > 0) {
          continue; // already accounted for in stage8DeltaTonnes
        }
        if (typeof ov.actualHarvestKg === 'number' && ov.actualHarvestKg > 0) {
          overrideDeltaTonnes += (ov.actualHarvestKg - f.p50Kg) / 1000;
        } else {
          const mult = computeScoutingYieldMultiplier(baseBlock, ov);
          overrideDeltaTonnes += (f.p50Kg / 1000) * (mult - 1);
        }
      }

      // Newly planted / simulated idle blocks contribution
      let idleBonusTonnes = 0;
      for (const b of activatedIdleBlocks) {
        const ov = candOverrides[b.id];
        const baseBlock = baseBlockMap.get(b.id);
        if (candWeighIns[b.id]?.actualHarvestKg) {
          idleBonusTonnes += candWeighIns[b.id].actualHarvestKg / 1000;
        } else if (typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0) {
          idleBonusTonnes += ov.actualHarvestKg / 1000;
        } else {
          const mult = baseBlock ? computeScoutingYieldMultiplier(baseBlock, ov) : 1.0;
          idleBonusTonnes += truth.farm.ha_per_block_exact * truthBaselineHeadlines.farmMeanTHa * mult;
        }
      }

      // Dynamic high-risk block count delta relative to verified baseline
      let highRiskDelta = 0;
      for (const b of candEnriched) {
        if (!candOverrides[b.id]) continue;
        const baseBlock = baseBlockMap.get(b.id);
        if (!baseBlock) continue;
        const wasHigh = baseBlock.status === 'planted' && computeBaselinePestScore(baseBlock, baseBlock.survivalPct) >= 55;
        const isHigh = b.effectiveStatus !== 'idle' && b.pestRiskScore >= 55;
        if (!wasHigh && isHigh) highRiskDelta += 1;
        else if (wasHigh && !isHigh) highRiskDelta -= 1;
      }
      const highRiskBlocksCount = Math.max(
        0,
        Math.min(plantedBlocks, truthBaselineHeadlines.highRiskBlocksCount + highRiskDelta)
      );

      const stressFactor = 1 + stress.yieldShockPct / 100 - stress.pestLossPct / 100;
      const rawP50 = Math.max(
        120,
        (truthBaselineHeadlines.p50HarvestTonnes + idleBonusTonnes) * stressFactor +
          stage8DeltaTonnes +
          overrideDeltaTonnes
      );
      const formatTonnes = (v: number) =>
        Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Number(v.toFixed(1));

      const p50Tonnes = formatTonnes(rawP50);
      const p10Tonnes = formatTonnes(
        rawP50 * (truthBaselineHeadlines.p10HarvestTonnes / Math.max(1, truthBaselineHeadlines.p50HarvestTonnes))
      );
      const p90Tonnes = formatTonnes(
        rawP50 * (truthBaselineHeadlines.p90HarvestTonnes / Math.max(1, truthBaselineHeadlines.p50HarvestTonnes))
      );
      const activeBandTonnes =
        confidenceBand === 'P10' ? p10Tonnes : confidenceBand === 'P90' ? p90Tonnes : p50Tonnes;
      const farmMeanTHa = Number((rawP50 / Math.max(1, plantedAreaHa)).toFixed(2));
      const next7DayMarketableTonnes = Number(
        (
          truthBaselineHeadlines.next7DayMarketableTonnes *
          (activeBandTonnes / Math.max(1, truthBaselineHeadlines.p50HarvestTonnes))
        ).toFixed(1)
      );

      return {
        plantedBlocks,
        unplantedBlocks,
        mappedBlocks: truthBaselineHeadlines.mappedBlocks,
        plantedAreaHa,
        p10Tonnes,
        p50Tonnes,
        p90Tonnes,
        activeBandTonnes,
        farmMeanTHa,
        next7DayMarketableTonnes,
        highRiskBlocksCount,
        weighedBlocksCount: weighedCount,
        overrideBlocksCount: overrideIds.length,
      };
    },
    [
      confidenceBand,
      frozenBlockForecasts,
      stress.pestLossPct,
      stress.yieldShockPct,
      truth.farm.ha_per_block_exact,
      truthBaselineHeadlines,
    ]
  );

  // Unified Single Source of Truth across all 5 pillars (derived from public/artifacts/truth.json)
  const estateHeadlines = useMemo<EstateHeadlines>(
    () => computeHeadlinesForState(overrides, stage8WeighIns, enrichedBlocks),
    [computeHeadlinesForState, enrichedBlocks, overrides, stage8WeighIns]
  );

  const computeCashflowForBand = useCallback(
    (candOverrides: Record<string, BlockOverride>) => {
      const bandScale =
        confidenceBand === 'P10'
          ? yieldScaleFactors.p10
          : confidenceBand === 'P90'
          ? yieldScaleFactors.p90
          : yieldScaleFactors.p50;
      return computeFarmCashflow({
        blocks: INITIAL_BLOCKS,
        overrides: candOverrides,
        params,
        density,
        yieldScenario,
        soilAdjusted,
        paymentTerms,
        pricingMode,
        simulateAllIdle,
        stress,
        cashLedger,
        yieldBaseScale: bandScale,
      });
    },
    [
      cashLedger,
      confidenceBand,
      density,
      params,
      paymentTerms,
      pricingMode,
      simulateAllIdle,
      soilAdjusted,
      stress,
      yieldScaleFactors.p10,
      yieldScaleFactors.p50,
      yieldScaleFactors.p90,
      yieldScenario,
    ]
  );

  const buildNextStateForDailyEntry = useCallback(
    (entry: DailyFieldEntryInput) => {
      const baseBlock = INITIAL_BLOCKS.find((b) => b.id === entry.blockId);
      const activatesIdleBlock = Boolean(
        baseBlock && baseBlock.status === 'idle' && overrides[entry.blockId]?.statusOverride !== 'planted'
      );
      const nowIso = new Date().toISOString();
      const prevOv = overrides[entry.blockId] ?? {};
      const nextOv: BlockOverride = {
        ...prevOv,
        updatedDate: entry.date,
        loggedAt: nowIso,
        ...(entry.notes ? { notes: entry.notes } : {}),
        ...(baseBlock?.status === 'idle' ? { statusOverride: 'planted' as const } : {}),
      };

      const nextWeighIns = { ...stage8WeighIns };

      if (entry.mode === 'scouting') {
        if (typeof entry.dat === 'number' && Number.isFinite(entry.dat)) {
          nextOv.datOverride = Math.max(0, Math.min(180, Math.round(entry.dat)));
        }
        if (typeof entry.canopyHeightCm === 'number' && Number.isFinite(entry.canopyHeightCm)) {
          nextOv.heightCm = Number(entry.canopyHeightCm.toFixed(1));
        }
        if (typeof entry.stemDiameterMm === 'number' && Number.isFinite(entry.stemDiameterMm)) {
          nextOv.stemDiameterMm = Number(entry.stemDiameterMm.toFixed(1));
        }
        if (typeof entry.survivalPct === 'number' && Number.isFinite(entry.survivalPct)) {
          nextOv.survivalPct = Math.max(0, Math.min(100, Number(entry.survivalPct.toFixed(1))));
        }
        if (typeof entry.pestPct === 'number' && Number.isFinite(entry.pestPct)) {
          nextOv.pestScore = Math.max(0, Math.min(100, Math.round(entry.pestPct)));
        }
        if (typeof entry.soilMoisturePct === 'number' && Number.isFinite(entry.soilMoisturePct)) {
          nextOv.soilMoisturePct = Math.max(0, Math.min(100, Number(entry.soilMoisturePct.toFixed(1))));
        }
      } else {
        if (typeof entry.actualHarvestKg === 'number' && entry.actualHarvestKg > 0) {
          const roundedKg = Math.round(entry.actualHarvestKg);
          nextOv.actualHarvestKg = roundedKg;
          nextWeighIns[entry.blockId] = {
            blockId: entry.blockId,
            actualHarvestKg: roundedKg,
            harvestDate: entry.date,
            notes: entry.notes || `Packhouse weigh-in (${entry.gradeASharePct ?? params.gradeASharePct}% Grade A)`,
          };
        }
        if (typeof entry.gradeASharePct === 'number' && Number.isFinite(entry.gradeASharePct)) {
          nextOv.gradeASharePct = Math.max(0, Math.min(100, Number(entry.gradeASharePct.toFixed(1))));
        }
      }

      const nextOverrides = {
        ...overrides,
        [entry.blockId]: nextOv,
      };

      return { nextOverrides, nextWeighIns, activatesIdleBlock };
    },
    [overrides, params.gradeASharePct, stage8WeighIns]
  );

  const previewDailyFieldEntry = useCallback(
    (entry: DailyFieldEntryInput): DailyImpactPreview => {
      const baseBlock = INITIAL_BLOCKS.find((b) => b.id === entry.blockId);
      const currentEnriched = enrichedBlocks.find((b) => b.id === entry.blockId);
      const frozen = frozenBlockForecasts.find((f) => f.blockId === entry.blockId);

      const { nextOverrides, nextWeighIns, activatesIdleBlock } = buildNextStateForDailyEntry(entry);
      const nextEnrichedAll = computeEnrichedBlocks(
        INITIAL_BLOCKS,
        nextOverrides,
        density,
        yieldScenario,
        simulateAllIdle,
        stress,
        yieldScaleFactors.p50
      );
      const nextEnriched = nextEnrichedAll.find((b) => b.id === entry.blockId);

      const getBlockP50Tonnes = (
        ovMap: Record<string, BlockOverride>,
        weighMap: Record<string, Stage8WeighIn>,
        enr?: EnrichedBlock
      ) => {
        if (!baseBlock) return 0;
        if (enr?.effectiveStatus === 'idle') return 0;
        const w = weighMap[entry.blockId];
        if (w && w.actualHarvestKg > 0) return Number((w.actualHarvestKg / 1000).toFixed(2));
        const ov = ovMap[entry.blockId];
        if (typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0) {
          return Number((ov.actualHarvestKg / 1000).toFixed(2));
        }
        const baseP50Kg = frozen ? frozen.p50Kg : truth.farm.ha_per_block_exact * truthBaselineHeadlines.farmMeanTHa * 1000;
        const mult = computeScoutingYieldMultiplier(baseBlock, ov);
        return Number(((baseP50Kg * mult) / 1000).toFixed(2));
      };

      const blockBeforeTonnes = getBlockP50Tonnes(overrides, stage8WeighIns, currentEnriched);
      const blockAfterTonnes = getBlockP50Tonnes(nextOverrides, nextWeighIns, nextEnriched);
      const blockDeltaPct =
        blockBeforeTonnes > 0
          ? Number((((blockAfterTonnes - blockBeforeTonnes) / blockBeforeTonnes) * 100).toFixed(1))
          : blockAfterTonnes > 0
          ? 100
          : 0;

      const nextHeadlines = computeHeadlinesForState(nextOverrides, nextWeighIns, nextEnrichedAll);
      const nextCf = computeCashflowForBand(nextOverrides);

      const farmYieldDeltaTonnes = Number((nextHeadlines.p50Tonnes - estateHeadlines.p50Tonnes).toFixed(2));
      const farmNetDeltaUsd = Math.round(nextCf.totals.netCashflowUsd - cashflow.totals.netCashflowUsd);

      return {
        blockId: entry.blockId,
        blockBeforeTonnes,
        blockAfterTonnes,
        blockDeltaPct,
        blockBeforeRisk: currentEnriched?.pestRiskLevel ?? 'Low',
        blockAfterRisk: nextEnriched?.pestRiskLevel ?? 'Low',
        farmBeforeP50Tonnes: estateHeadlines.p50Tonnes,
        farmAfterP50Tonnes: nextHeadlines.p50Tonnes,
        farmYieldDeltaTonnes,
        farmBeforeNetUsd: cashflow.totals.netCashflowUsd,
        farmAfterNetUsd: nextCf.totals.netCashflowUsd,
        farmNetDeltaUsd,
        activatesIdleBlock,
      };
    },
    [
      buildNextStateForDailyEntry,
      cashflow.totals.netCashflowUsd,
      computeCashflowForBand,
      computeHeadlinesForState,
      density,
      enrichedBlocks,
      estateHeadlines.p50Tonnes,
      frozenBlockForecasts,
      overrides,
      simulateAllIdle,
      stage8WeighIns,
      stress,
      yieldScenario,
    ]
  );

  const applyDailyFieldEntry = useCallback(
    (entry: DailyFieldEntryInput): DailyUpdateRecord => {
      const { nextOverrides, nextWeighIns, activatesIdleBlock } = buildNextStateForDailyEntry(entry);
      const preview = previewDailyFieldEntry(entry);

      setOverrides(nextOverrides);
      setStage8WeighIns(nextWeighIns);

      const nowIso = new Date().toISOString();
      const summary =
        entry.mode === 'weighin'
          ? `Block ${entry.blockId} packhouse weigh-in: ${(entry.actualHarvestKg ?? 0).toLocaleString()} kg (${entry.gradeASharePct ?? params.gradeASharePct}% Gr-A)`
          : `${activatesIdleBlock ? 'Planted & scouted' : 'Scouted'} Block ${entry.blockId}: Surv ${entry.survivalPct ?? '—'}%, Pest ${entry.pestPct ?? '—'}%, Ht ${entry.canopyHeightCm ?? '—'}cm`;

      const record: DailyUpdateRecord = {
        id: `upd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: entry.date,
        source: 'manual',
        blocksAffected: 1,
        summary,
        yieldDeltaTons: preview.farmYieldDeltaTonnes,
        netDeltaUsd: preview.farmNetDeltaUsd,
        timestamp: nowIso,
      };

      setDailyUpdateLog((prev) => [record, ...prev].slice(0, 50));
      appendAuditEntry({
        actor: 'Daily Field Form',
        action: entry.mode === 'weighin' ? 'stage8_weighin' : 'override_set',
        blockId: entry.blockId,
        summary,
        beforeValue: `${preview.farmBeforeP50Tonnes} t P50`,
        afterValue: `${preview.farmAfterP50Tonnes} t P50`,
      });

      const block = INITIAL_BLOCKS.find((b) => b.id === entry.blockId);
      pushEvent({
        zone: block?.zone ?? null,
        blockId: entry.blockId,
        category: entry.mode === 'weighin' ? 'harvest' : 'qaqc',
        severity: preview.blockAfterRisk === 'High' ? 'watch' : 'nominal',
        message: `${summary} · Farm P50 ${preview.farmYieldDeltaTonnes >= 0 ? '+' : ''}${preview.farmYieldDeltaTonnes.toFixed(2)} t.`,
      });
      logSyncEvent('local', 'ok', `Daily entry saved for ${entry.blockId} (${entry.date}).`);
      addToast(
        `Updated Block ${entry.blockId} for ${entry.date}`,
        `Farm P50 ${preview.farmYieldDeltaTonnes >= 0 ? '+' : ''}${preview.farmYieldDeltaTonnes.toFixed(2)} t · Net ${formatSignedUsd(preview.farmNetDeltaUsd)}`,
        'local'
      );

      return record;
    },
    [
      addToast,
      appendAuditEntry,
      buildNextStateForDailyEntry,
      logSyncEvent,
      params.gradeASharePct,
      previewDailyFieldEntry,
      pushEvent,
    ]
  );

  const buildNextStateForCsvBatch = useCallback(
    (rows: BulkCsvBatchRow[]) => {
      const validMap = new Map(INITIAL_BLOCKS.map((b) => [b.id, b]));
      const nextOverrides: Record<string, BlockOverride> = { ...overrides };
      const nextWeighIns: Record<string, Stage8WeighIn> = { ...stage8WeighIns };
      const touchedIds = new Set<string>();
      const newlyPlantedIds = new Set<string>();
      const weighInIds = new Set<string>();
      const todayIso = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();

      for (const row of rows) {
        const id = row.blockId.trim().toUpperCase();
        const baseBlock = validMap.get(id);
        if (!baseBlock) continue;

        touchedIds.add(id);
        const rowDate = row.date || todayIso;
        const prevOv = nextOverrides[id] ?? {};
        const patched: BlockOverride = {
          ...prevOv,
          updatedDate: rowDate,
          loggedAt: nowIso,
          notes: `CSV batch update (${rowDate})`,
        };

        if (baseBlock.status === 'idle') {
          patched.statusOverride = 'planted';
          if (overrides[id]?.statusOverride !== 'planted') {
            newlyPlantedIds.add(id);
          }
        }
        if (typeof row.dat === 'number' && Number.isFinite(row.dat)) {
          patched.datOverride = Math.max(0, Math.min(180, Math.round(row.dat)));
        }
        if (typeof row.canopyHeightCm === 'number' && Number.isFinite(row.canopyHeightCm)) {
          patched.heightCm = Number(row.canopyHeightCm.toFixed(1));
        }
        if (typeof row.stemDiameterMm === 'number' && Number.isFinite(row.stemDiameterMm)) {
          patched.stemDiameterMm = Number(row.stemDiameterMm.toFixed(1));
        }
        if (typeof row.survivalPct === 'number' && Number.isFinite(row.survivalPct)) {
          patched.survivalPct = Math.max(0, Math.min(100, Number(row.survivalPct.toFixed(1))));
        }
        if (typeof row.pestPct === 'number' && Number.isFinite(row.pestPct)) {
          patched.pestScore = Math.max(0, Math.min(100, Math.round(row.pestPct)));
        }
        if (typeof row.soilMoisturePct === 'number' && Number.isFinite(row.soilMoisturePct)) {
          patched.soilMoisturePct = Math.max(0, Math.min(100, Number(row.soilMoisturePct.toFixed(1))));
        }
        if (typeof row.mktFruits === 'number' && Number.isFinite(row.mktFruits)) {
          patched.mktFruits = Number(row.mktFruits.toFixed(1));
        }
        if (typeof row.gradeASharePct === 'number' && Number.isFinite(row.gradeASharePct)) {
          patched.gradeASharePct = Math.max(0, Math.min(100, Number(row.gradeASharePct.toFixed(1))));
        }
        if (typeof row.actualHarvestKg === 'number' && row.actualHarvestKg > 0) {
          const roundedKg = Math.round(row.actualHarvestKg);
          patched.actualHarvestKg = roundedKg;
          nextWeighIns[id] = {
            blockId: id,
            actualHarvestKg: roundedKg,
            harvestDate: rowDate,
            notes: `CSV batch weigh-in (${rowDate})`,
          };
          weighInIds.add(id);
        }

        nextOverrides[id] = patched;
      }

      return {
        nextOverrides,
        nextWeighIns,
        blocksAffected: touchedIds.size,
        newlyPlantedBlocks: newlyPlantedIds.size,
        weighInBlocks: weighInIds.size,
        batchDate: rows.find((r) => r.date)?.date || todayIso,
      };
    },
    [overrides, stage8WeighIns]
  );

  const previewBulkCsvBatch = useCallback(
    (rows: BulkCsvBatchRow[]): BulkBatchImpactPreview => {
      const { nextOverrides, nextWeighIns, blocksAffected, newlyPlantedBlocks, weighInBlocks } =
        buildNextStateForCsvBatch(rows);
      const nextEnrichedAll = computeEnrichedBlocks(
        INITIAL_BLOCKS,
        nextOverrides,
        density,
        yieldScenario,
        simulateAllIdle,
        stress,
        yieldScaleFactors.p50
      );
      const nextHeadlines = computeHeadlinesForState(nextOverrides, nextWeighIns, nextEnrichedAll);
      const nextCf = computeCashflowForBand(nextOverrides);

      return {
        blocksAffected,
        newlyPlantedBlocks,
        weighInBlocks,
        farmBeforeP50Tonnes: estateHeadlines.p50Tonnes,
        farmAfterP50Tonnes: nextHeadlines.p50Tonnes,
        farmYieldDeltaTonnes: Number((nextHeadlines.p50Tonnes - estateHeadlines.p50Tonnes).toFixed(2)),
        farmBeforeNetUsd: cashflow.totals.netCashflowUsd,
        farmAfterNetUsd: nextCf.totals.netCashflowUsd,
        farmNetDeltaUsd: Math.round(nextCf.totals.netCashflowUsd - cashflow.totals.netCashflowUsd),
      };
    },
    [
      buildNextStateForCsvBatch,
      cashflow.totals.netCashflowUsd,
      computeCashflowForBand,
      computeHeadlinesForState,
      density,
      estateHeadlines.p50Tonnes,
      simulateAllIdle,
      stress,
      yieldScenario,
    ]
  );

  const applyBulkCsvBatch = useCallback(
    (rows: BulkCsvBatchRow[], fileName: string): DailyUpdateRecord => {
      const {
        nextOverrides,
        nextWeighIns,
        blocksAffected,
        newlyPlantedBlocks,
        weighInBlocks,
        batchDate,
      } = buildNextStateForCsvBatch(rows);
      const preview = previewBulkCsvBatch(rows);

      setOverrides(nextOverrides);
      setStage8WeighIns(nextWeighIns);

      const parts = [`${fileName}: ${blocksAffected} block${blocksAffected === 1 ? '' : 's'} updated`];
      if (newlyPlantedBlocks > 0) parts.push(`${newlyPlantedBlocks} newly planted`);
      if (weighInBlocks > 0) parts.push(`${weighInBlocks} weigh-in${weighInBlocks === 1 ? '' : 's'}`);

      const record: DailyUpdateRecord = {
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: batchDate,
        source: 'csv_batch',
        blocksAffected,
        summary: parts.join(' · '),
        yieldDeltaTons: preview.farmYieldDeltaTonnes,
        netDeltaUsd: preview.farmNetDeltaUsd,
        timestamp: new Date().toISOString(),
      };

      setDailyUpdateLog((prev) => [record, ...prev].slice(0, 50));

      recordPipelineRun({
        trigger: 'File Import',
        durationSec: 0.92,
        rowsProcessed: rows.length,
        repairsApplied: Math.max(0, rows.length - blocksAffected),
        status: 'Completed',
        p50Tonnes: preview.farmAfterP50Tonnes,
        duplicateCount: Math.max(0, rows.length - new Set(rows.map((r) => r.blockId)).size),
        dataHash: `${truth.data_hash.slice(0, 10)}-b${blocksAffected}`,
      });
      appendAuditEntry({
        actor: 'CSV Batch Importer',
        action: 'csv_batch',
        blockId: blocksAffected === 1 ? rows[0].blockId : `${blocksAffected} BLOCKS`,
        summary: parts.join(' · '),
        beforeValue: `${preview.farmBeforeP50Tonnes} t P50`,
        afterValue: `${preview.farmAfterP50Tonnes} t P50`,
      });
      pushEvent({
        zone: null,
        blockId: null,
        category: 'qaqc',
        severity: 'nominal',
        message: `Applied ${fileName} (${blocksAffected} blocks) · Farm P50 ${preview.farmYieldDeltaTonnes >= 0 ? '+' : ''}${preview.farmYieldDeltaTonnes.toFixed(2)} t.`,
      });
      logSyncEvent(
        'local',
        'ok',
        `Applied bulk CSV batch ${fileName}: ${blocksAffected} blocks re-analyzed.`
      );
      addToast(
        `Applied ${blocksAffected}-Block Daily Batch`,
        `Farm P50 ${preview.farmYieldDeltaTonnes >= 0 ? '+' : ''}${preview.farmYieldDeltaTonnes.toFixed(2)} t · Net ${formatSignedUsd(preview.farmNetDeltaUsd)}`,
        'local'
      );

      return record;
    },
    [
      addToast,
      appendAuditEntry,
      buildNextStateForCsvBatch,
      logSyncEvent,
      previewBulkCsvBatch,
      pushEvent,
      recordPipelineRun,
    ]
  );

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

  const hasSessionModifications = sessionModCount > 0 || dailyUpdateLog.length > 0;

  const zones = useMemo(
    () =>
      computeZoneMetrics(
        enrichedBlocks,
        cashflow.totals.blendedGrossPriceKg,
        yieldScaleFactors.p50
      ),
    [enrichedBlocks, cashflow.totals.blendedGrossPriceKg, yieldScaleFactors.p50]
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
        cashLedger,
        yieldScaleFactors.p50
      ),
    [
      overrides,
      params,
      density,
      yieldScenario,
      soilAdjusted,
      simulateAllIdle,
      cashLedger,
      yieldScaleFactors.p50,
    ]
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
        rowCount: liveTableCounts.farm_blocks ?? truth.farm.mapped_blocks,
        purpose: `${truth.farm.planted_blocks} planted + ${truth.farm.idle_blocks} idle reserve estate blocks across Zones 1–${truth.farm.zones_count}.`,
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
    teacherGuideOpen,
    setTeacherGuideOpen,
    dailyInputModalOpen,
    setDailyInputModalOpen,
    dailyInputInitialBlockId,
    openDailyDataInput,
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
    dailyUpdateLog,
    lastDataUpdateDate,
    previewDailyFieldEntry,
    previewBulkCsvBatch,
    applyDailyFieldEntry,
    applyBulkCsvBatch,
    resetToVerifiedBaseline,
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
    stage8StorageMode,
    stage8DbReady,
    pendingOfflineCount,
    frozenSnapshots,
    activeFrozenSnapshot,
    freezeCurrentForecast,
    activateFrozenSnapshot,
    deleteFrozenSnapshot,
    calibrationParams,
    setCalibrationParams,
    calibrationSummary,
    exportStage8JsonBackup,
    importStage8JsonBackup,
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
    overrideAuditLog,
    exportAuditLogJson,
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
