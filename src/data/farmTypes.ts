import type { CopilotStructuredResponse } from '../lib/copilotTools';

export type WorkspaceId = 'executive' | 'blocks' | 'ml' | 'cashflow' | 'data';

export type ConfidenceBand = 'P10' | 'P50' | 'P90';

export interface EstateHeadlines {
  plantedBlocks: number;
  unplantedBlocks: number;
  mappedBlocks: number;
  plantedAreaHa: number;
  p10Tonnes: number;
  p50Tonnes: number;
  p90Tonnes: number;
  activeBandTonnes: number;
  farmMeanTHa: number;
  next7DayMarketableTonnes: number;
  highRiskBlocksCount: number;
  weighedBlocksCount: number;
  overrideBlocksCount: number;
}

export type ViewMode = 'executive' | 'technical';
export type RoleFocus = 'all' | 'manager' | 'agronomist' | 'finance';
export type DensityMode = 'Double Row' | 'Single Row';
export type YieldScenario = 'Base' | 'Conservative' | 'Optimistic';
export type PaymentTerms =
  | 'Spot Cash (0-Day)'
  | '15-Day Off-Taker Split'
  | '30-Day Credit';
export type PricingMode = 'Graded Commercial' | 'Flat Farm-Gate';

export type PresetKey =
  | 'benchmark'
  | 'conservative'
  | 'export'
  | 'custom';

export type StressPresetKey =
  | 'baseline'
  | 'optimal'
  | 'elnino'
  | 'crash';

export interface StressControls {
  yieldShockPct: number;      // -40 to +25
  pestLossPct: number;        // 0 to 25 (extra post-harvest/pest loss %)
  laborCostMultPct: number;   // 75 to 150 (100 = baseline)
  inputInflationPct: number;  // -15 to +40 (0 = baseline)
}

export interface FarmBlock {
  id: string;
  zone: number;
  category: 'A' | 'B';
  status: 'planted' | 'idle';
  plantingDate: string;
  areaHa: number;
  survivalPct: number;
  survivalBand: 'GREEN' | 'YELLOW' | 'RED' | 'UNVERIFIED' | 'IDLE' | string;
  mktFruits: number;
  sfvCm3: number;
  yriPct: number;
  kgPerPlantBase: number;
  harvestKgBase: number;
  forecastTier: string;
  tierCode: 'Tier 0' | 'Tier 1' | 'Tier 2' | 'Idle';
  qcIssues: number;
  flagged: boolean;
  youngFruits: number | null;
  heightCm: number | null;
  vigor: number | null;
  fruitShapeTttPct: number | null;
  harvestStart: string;
  harvestEnd: string;
}

export interface BlockOverride {
  actualHarvestKg?: number;
  simulatePlanting?: boolean;
  survivalPct?: number;
  mktFruits?: number;
  pestScore?: number; // 0-100
  datOverride?: number;
  heightCm?: number;
  stemDiameterMm?: number;
  soilMoisturePct?: number;
  gradeASharePct?: number;
  updatedDate?: string;
  statusOverride?: 'planted' | 'idle';
  notes?: string;
  loggedAt?: string;
}

export interface DailyUpdateRecord {
  id: string;
  date: string;
  source: 'manual' | 'csv_batch';
  blocksAffected: number;
  summary: string;
  yieldDeltaTons: number;
  netDeltaUsd: number;
  timestamp: string;
}

export interface DailyFieldEntryInput {
  blockId: string;
  date: string;
  mode: 'scouting' | 'weighin';
  dat?: number;
  canopyHeightCm?: number;
  stemDiameterMm?: number;
  survivalPct?: number;
  pestPct?: number;
  soilMoisturePct?: number;
  actualHarvestKg?: number;
  gradeASharePct?: number;
  notes?: string;
}

export interface BulkCsvBatchRow {
  date?: string;
  blockId: string;
  dat?: number;
  canopyHeightCm?: number;
  stemDiameterMm?: number;
  survivalPct?: number;
  pestPct?: number;
  soilMoisturePct?: number;
  mktFruits?: number;
  actualHarvestKg?: number;
  gradeASharePct?: number;
}

export interface DailyImpactPreview {
  blockId: string;
  blockBeforeTonnes: number;
  blockAfterTonnes: number;
  blockDeltaPct: number;
  blockBeforeRisk: 'Low' | 'Moderate' | 'High';
  blockAfterRisk: 'Low' | 'Moderate' | 'High';
  farmBeforeP50Tonnes: number;
  farmAfterP50Tonnes: number;
  farmYieldDeltaTonnes: number;
  farmBeforeNetUsd: number;
  farmAfterNetUsd: number;
  farmNetDeltaUsd: number;
  activatesIdleBlock: boolean;
}

export interface BulkBatchImpactPreview {
  blocksAffected: number;
  newlyPlantedBlocks: number;
  weighInBlocks: number;
  farmBeforeP50Tonnes: number;
  farmAfterP50Tonnes: number;
  farmYieldDeltaTonnes: number;
  farmBeforeNetUsd: number;
  farmAfterNetUsd: number;
  farmNetDeltaUsd: number;
}

export interface EnrichedBlock extends FarmBlock {
  effectiveStatus: 'planted' | 'idle' | 'simulated';
  effectiveSurvivalPct: number;
  effectiveMktFruits: number;
  effectiveHeightCm: number;
  effectiveStemDiameterMm: number;
  effectiveSoilMoisturePct: number;
  effectiveHarvestKg: number;
  yieldKgPerHa: number;
  targetYieldKgPerHa: number;
  yieldGapPct: number;
  estimatedDat: number;
  growthStage: 'Unplanted' | 'Establishment' | 'Vegetative' | 'Flowering' | 'Fruit Set' | 'Harvest-Ready';
  pestRiskScore: number;
  pestRiskLevel: 'Low' | 'Moderate' | 'High';
  hasOverride: boolean;
  hasActualHarvest: boolean;
}

export interface ZoneMetrics {
  zone: number;
  category: 'A' | 'B';
  plantedBlocks: number;
  idleBlocks: number;
  simulatedIdleBlocks: number;
  activeAreaHa: number;
  idleAreaHa: number;
  avgSurvivalPct: number;
  avgMktFruits: number;
  avgSfvCm3: number;
  avgYriPct: number;
  avgDat: number;
  avgPestRisk: number;
  activeHarvestTonnes: number;
  targetHarvestTonnes: number;
  yieldPerHaTonnes: number;
  idlePotentialTonnes: number;
  grossRevenueUsd: number;
  status: 'benchmark' | 'healthy' | 'watch' | 'action';
  statusLabel: string;
  plainSummary: string;
}

export interface FinancialParameters {
  sellingPriceGradeA: number;
  sellingPriceGradeB: number;
  gradeASharePct: number;
  gradeBSharePct: number;
  postHarvestShrinkPct: number;
  ureaCostKg: number;
  npkCostKg: number;
  dapCostKg: number;
  kclCostKg: number;
  manureCostM3: number;
  limeCostKg: number;
  superPCostKg: number;
  seedNurseryHa: number;
  landPrepMulchDripHa: number;
  cropProtectionIrrigationHa: number;
  fieldMaintenanceLaborHa: number;
  harvestPickingPackingKg: number;
  fixedMonthlyOverheadUsd: number;
  openingCashUsd: number;
}

export interface FinancialPreset {
  key: PresetKey;
  label: string;
  shortLabel: string;
  badgeText: string;
  description: string;
  pricingMode: PricingMode;
  paymentTerms: PaymentTerms;
  params: FinancialParameters;
}

export interface StressPresetDefinition {
  key: StressPresetKey;
  label: string;
  shortLabel: string;
  description: string;
  priceGradeA: number;
  priceGradeB: number;
  paymentTerms: PaymentTerms;
  stress: StressControls;
}

export interface CashflowMonthRow {
  month: string;
  monthLabel: string;
  blocksPlanted: number;
  haPlanted: number;
  catATonnes: number;
  catBTonnes: number;
  idleTonnes: number;
  grossHarvestKg: number;
  grossHarvestTonnes: number;
  salableHarvestTonnes: number;
  accruedRevenueUsd: number;
  cashInflowUsd: number;
  ledgerInflowUsd: number;
  ledgerOutflowUsd: number;
  accountsReceivableUsd: number;
  totalOutflowUsd: number;
  netCashflowUsd: number;
  cumulativeCashUsd: number;
  operatingCumCashUsd: number;
  soilSavingsUsd: number;
  soilAvoidedTonnes: number;
  chemFertCostUsd: number;
  manureCostUsd: number;
  establishmentCostUsd: number;
  cropProtCostUsd: number;
  maintLaborCostUsd: number;
  harvestLaborCostUsd: number;
  fixedOverheadCostUsd: number;
}

export interface SensitivityCell {
  yieldDeltaPct: number;
  priceDeltaPct: number;
  revenueUsd: number;
  netCashUsd: number;
  marginPct: number;
}

export interface SensitivityRow {
  yieldDeltaPct: number;
  yieldLabel: string;
  tonnes: number;
  cells: SensitivityCell[];
}

export interface CostBreakdownItem {
  key: string;
  label: string;
  amountUsd: number;
  sharePct: number;
  color: string;
  plainNote: string;
}

export interface CashflowResult {
  monthlyRows: CashflowMonthRow[];
  sensitivityMatrix: SensitivityRow[];
  costBreakdown: CostBreakdownItem[];
  totals: {
    activeBlocks: number;
    plantedBlocks: number;
    simulatedIdleBlocks: number;
    remainingIdleBlocks: number;
    activeHa: number;
    idleHa: number;
    livePlantsCount: number;
    grossHarvestTonnes: number;
    salableHarvestTonnes: number;
    gradeATonnes: number;
    gradeBTonnes: number;
    cullTonnes: number;
    yieldTonnesPerHa: number;
    accruedRevenueUsd: number;
    cashInflowUsd: number;
    totalOutflowUsd: number;
    netCashflowUsd: number;
    openingCashUsd: number;
    endingCashUsd: number;
    minTreasuryCashUsd: number;
    peakWorkingCapitalDeficitUsd: number;
    workingCapitalTroughMonth: string;
    paybackMonth: string;
    peakHarvestMonth: string;
    peakHarvestTonnes: number;
    blendedGrossPriceKg: number;
    blendedSalablePriceKg: number;
    breakEvenPriceKg: number;
    breakEvenYieldTHa: number;
    yieldSafetyBuffer: number;
    costPerHaUsd: number;
    netProfitPerHaUsd: number;
    netMarginPct: number;
    roiOnCostPct: number;
    cashRunwayMonths: number;
    soilSavingsUsd: number;
    soilAvoidedTonnes: number;
    soilAvoidedPct: number;
    idleAddedTonnes: number;
    idleAddedRevenueUsd: number;
    actualLoggedBlocks: number;
    ledgerNetUsd: number;
  };
}

export interface ScenarioComparisonRow {
  key: StressPresetKey;
  label: string;
  revenueUsd: number;
  totalOpexUsd: number;
  netProfitUsd: number;
  breakEvenMonth: string;
  roiPct: number;
  cashRunwayMonths: number;
  minTreasuryUsd: number;
}

export interface EtlAnomalyRule {
  code: string;
  plainTitle: string;
  category: 'formula_bug' | 'completeness' | 'consistency' | 'protocol_mismatch' | 'structural' | 'plausibility';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  affectedCells: number;
  affectedBlocks: number;
  plainExplanation: string;
  technicalAction: string;
  exampleCells: string;
  beforeExample?: string;
  afterExample?: string;
}

export interface CellRepairExample {
  id: string;
  blockId: string;
  cellRef: string;
  ruleCode: string;
  category: EtlAnomalyRule['category'];
  fieldLabel: string;
  rawValue: string;
  cleanedValue: string;
  whyItMatters: string;
  status?: 'Resolved' | 'Warning' | 'Critical';
}

export interface StageFunnelStep {
  stage: string;
  shortLabel: string;
  dat: string;
  blocks: number;
  pctOfFarm: number;
  plainNote: string;
}

export interface ProductionModelArtifact {
  id: string;
  artifactName: string;
  category: 'A' | 'B';
  family: 'Extra Trees' | 'Random Forest';
  horizon: string;
  target: string;
  cvR2: number;
  cvRmse: number;
  cvMae: number;
  unit: string;
  trainSamples: number;
  cvFolds: number;
  status: 'Production' | 'Early-Warning';
}

export interface CvMetricRow {
  category: 'A' | 'B';
  categoryLabel: string;
  horizon: string;
  horizonShort: 'H1 Early' | 'H2 Early' | 'H3 Mid-Season';
  algorithm: string;
  nBlocks: number;
  cvR2: number;
  cvMae: number;
  cvRmse: number;
  unit: string;
  plainTakeaway: string;
}

export interface FeatureImportanceItem {
  feature: string;
  plainLabel: string;
  catAPct: number;
  catBPct: number;
}

export interface GrowthCurvePoint {
  dat: number;
  stageLabel: string;
  standardHeightCm: number;
  observedCatACm: number;
  observedCatBCm: number;
  standardCumYieldPct: number;
  projectedCumYieldPct: number;
}

export interface SoilEvidenceItem {
  param: string;
  a1: string;
  a2: string;
  target: string;
  status: 'excess' | 'optimal' | 'priority';
  action: string;
  saving: string;
}

export interface SoilLabMetricBar {
  metric: string;
  unit: string;
  fieldA1: number;
  fieldA2: number;
  optMin: number;
  optMax: number;
  status: 'excess' | 'optimal' | 'watch';
  recommendation: string;
}

export interface ProjectPhase {
  id: string;
  name: string;
  progressPct: number;
  status: 'complete' | 'active';
  summary: string;
  subtasks?: { label: string; pct: number; detail: string }[];
}

export interface HelpGuideContent {
  title: string;
  what: string;
  why: string;
  action: string;
  technicalFormula?: string;
}

export interface CashLedgerEntry {
  id: string;
  date: string;
  type: 'INFLOW' | 'OUTFLOW';
  category: string;
  description: string;
  amountUsd: number;
  source: 'postgresql' | 'local';
  createdAt: string;
}

export interface DatabaseTableStat {
  tableName:
    | 'farm_blocks'
    | 'field_qaqc_logs'
    | 'harvest_logs'
    | 'ml_predictions'
    | 'cash_ledger'
    | 'etl_audit_runs';
  label: string;
  rowCount: number;
  purpose: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'postgresql' | 'local' | 'error' | 'info';
}

export interface TelemetrySnapshot {
  soilMoisturePct: number;
  ambientTempC: number;
  vpdKpa: number;
  pestTrapIndex: number;
  dripPressureBar: number;
  activeIrrigationZones: number[];
  lastUpdated: string;
  tickCount: number;
}

export interface LiveFieldEvent {
  id: string;
  timestamp: string;
  zone: number | null;
  blockId: string | null;
  category: 'sensor' | 'qaqc' | 'weather' | 'harvest' | 'override' | 'sync';
  severity: 'nominal' | 'watch' | 'critical';
  message: string;
}

export interface WeatherDayForecast {
  date: string;
  dayLabel: string;
  tempMaxC: number;
  tempMinC: number;
  precipMm: number;
  humidityPct: number;
  et0Mm: number;
  windKmh: number;
  riskScore: number; // 0-100
  riskLevel: 'Low' | 'Moderate' | 'High';
  riskReason: string;
}

export interface WeatherFeedState {
  locationName: string;
  latitude: number;
  longitude: number;
  source: 'open-meteo' | 'seasonal-fallback';
  loading: boolean;
  lastFetched: string;
  current: {
    tempC: number;
    humidityPct: number;
    precipMm: number;
    windKmh: number;
    et0Mm: number;
    harvestRiskScore: number;
    harvestRiskLevel: 'Low' | 'Moderate' | 'High';
    fungalAlert: string;
    harvestWindowStatus: string;
  };
  daily: WeatherDayForecast[];
}

export interface CopilotChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: 'gemini-live' | 'analytical-fallback';
  notice?: string;
  structured?: CopilotStructuredResponse;
}
