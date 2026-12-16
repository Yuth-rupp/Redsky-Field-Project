export type WorkspaceId =
  | 'executive'
  | 'cleaning'
  | 'blocks'
  | 'ml'
  | 'cashflow'
  | 'sync';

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
  notes?: string;
  loggedAt?: string;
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
  activeHarvestTonnes: number;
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
    soilSavingsUsd: number;
    soilAvoidedTonnes: number;
    soilAvoidedPct: number;
    idleAddedTonnes: number;
    idleAddedRevenueUsd: number;
    actualLoggedBlocks: number;
  };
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
}

export interface StageFunnelStep {
  stage: string;
  shortLabel: string;
  dat: string;
  blocks: number;
  pctOfFarm: number;
  plainNote: string;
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

export interface SoilEvidenceItem {
  param: string;
  a1: string;
  a2: string;
  target: string;
  status: 'excess' | 'optimal' | 'priority';
  action: string;
  saving: string;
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

