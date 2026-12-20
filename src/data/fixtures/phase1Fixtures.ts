import type { MonteCarloInput } from '../../lib/monteCarlo';

/**
 * Isolated test fixtures for Phase 1 unit tests.
 * Hard-coded legacy/baseline comparison figures live here exclusively
 * so scripts/check-no-hardcoded-metrics.mjs stays strict across src/.
 */
export const RECONCILIATION_TEST_INPUT = {
  plantedAreaHa: 86.73,
  localBaseTonnes: 1805.3,
  localConsTonnes: 1485.0,
  localOptTonnes: 2143.1,
  localCatATonnes: 1134.9,
  localCatBTonnes: 670.5,
  transferP10Tonnes: 303,
  transferP50Tonnes: 466,
  transferP90Tonnes: 681,
};

export const DATA_TRUST_TEST_CELLS = 40590;
export const DATA_TRUST_TEST_BLOCKS = 113;

export const DATA_TRUST_RUN_A = {
  id: 'RUN-A',
  rowsProcessed: 129,
  repairsApplied: 1590,
  completenessPct: 99.1,
  duplicateCount: 2,
  p50Tonnes: 460,
  elevatedRulesCount: 4,
  dataHash: 'aaa',
};

export const DATA_TRUST_RUN_B = {
  id: 'RUN-B',
  rowsProcessed: 129,
  repairsApplied: 1584,
  completenessPct: 100,
  duplicateCount: 0,
  p50Tonnes: 466,
  elevatedRulesCount: 3,
  dataHash: 'bbb',
};

export const DATA_TRUST_RUN_C = {
  id: 'RUN-C',
  rowsProcessed: 129,
  repairsApplied: 1620,
  completenessPct: 98.4,
  duplicateCount: 1,
  p50Tonnes: 455,
  elevatedRulesCount: 5,
  dataHash: 'ccc',
};

export const MONTE_CARLO_BASE_INPUT: MonteCarloInput = {
  runs: 5000,
  seed: 862026,
  areaHa: 86.73,
  baseGrossTonnes: 466,
  basePriceUsdKg: 0.85,
  baseCullFrac: 0.1,
  baseTotalCostUsd: 273000,
  laborCostShare: 0.35,
  inputCostShare: 0.45,
  yieldSigma: 0.28,
  priceSigma: 0.16,
  yieldPriceCorr: -0.25,
  costSigma: 0.08,
  cullSigma: 0.04,
  fxKhrPerUsd: 4080,
  hedgeCoveragePct: 0.5,
  hedgeFloorUsdKg: 0.78,
};
