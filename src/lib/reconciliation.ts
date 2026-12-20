import type { CashflowBandSummary, ReconciliationCause } from './truthSchema';

export interface ReconciliationInput {
  plantedAreaHa: number;
  localBaseTonnes: number;
  localConsTonnes: number;
  localOptTonnes: number;
  localCatATonnes: number;
  localCatBTonnes: number;
  transferP10Tonnes: number;
  transferP50Tonnes: number;
  transferP90Tonnes: number;
  /** Weight on local decomposed method in log-space geometric blend (0..1). Defaults to 0.5 until Stage 8 weigh-ins arrive. */
  localWeight?: number;
  /** Sanity band in t/ha (marked needs source until citation added). */
  sanityBandLowTHa?: number;
  sanityBandHighTHa?: number;
  /** Economic assumptions for recomputed cashflow table */
  blendedPriceUsdKg?: number;
  salableShare?: number;
  fixedAndAreaOutflowUsd?: number;
  harvestCostPerKgUsd?: number;
  openingCashUsd?: number;
}

export interface ReconciliationOutput {
  ratioLocalToTransfer: number;
  localMeanTHa: number;
  transferMeanTHa: number;
  reconciledP50Tonnes: number;
  reconciledP10Tonnes: number;
  reconciledP90Tonnes: number;
  reconciledP50THa: number;
  reconciledP10THa: number;
  reconciledP90THa: number;
  spreadFactor: number;
  localWeight: number;
  transferWeight: number;
  sanityBand: {
    lowTHa: number;
    highTHa: number;
    localInside: boolean;
    transferInside: boolean;
    reconciledInside: boolean;
  };
  cashflowImpact: {
    localBaselineOnly: CashflowBandSummary;
    transferPriorOnly: CashflowBandSummary;
    reconciledEnvelope: {
      P10: CashflowBandSummary;
      P50: CashflowBandSummary;
      P90: CashflowBandSummary;
    };
  };
}

export const DEFAULT_RECONCILIATION_CAUSES: ReconciliationCause[] = [
  {
    factor: 'Plant density & scaling multiplier',
    local_assumption: '48,000 plants/ha × 0.23–0.77 kg/plant (double-row commercial target)',
    transfer_assumption: 'Direct t/ha regression transferred from WorldVeg multi-genotype plots (unknown density match)',
    impact_direction: 'local_higher',
    estimated_share_note: 'Major driver: effective plant stand vs research plot spacing changes t/ha linearly.',
    evidence_status: 'verified_in_repo',
  },
  {
    factor: 'Cumulative picks vs single-flush / stress-adjusted scale',
    local_assumption: '5 equal picks spanning 75–135 DAT across full harvest cycle',
    transfer_assumption: 'Likely incorporates stress-adjusted or partial-cycle fruiting prior (~2.4–9.3 t/ha)',
    impact_direction: 'transfer_lower',
    estimated_share_note: 'Explains large portion of the gap; exact WorldVeg training script & CSVs are missing from repo.',
    evidence_status: 'inferred_needs_source',
  },
  {
    factor: 'Fruit mass & marketable fraction',
    local_assumption: 'Single fruit cone volume (SFV ~1.42–1.69 cm³) scaled by YRI multiplier and 96% salable share',
    transfer_assumption: 'Model 1 fresh pod weight × Model 2 60-DAT fruit set with conservative stress scaling',
    impact_direction: 'local_higher',
    estimated_share_note: 'SFV-to-fresh-mass conversion uses geometric approximation without local packhouse weigh-ins (0/98).',
    evidence_status: 'verified_in_repo',
  },
  {
    factor: 'Planted area definition mismatch',
    local_assumption: '98 × (100 / 113) = 86.73 ha (0.885 ha/block in blocksRaw.ts & zone_summary.csv)',
    transfer_assumption: '98 × 0.89 rounded block factor in legacy UI (~0.49 ha higher)',
    impact_direction: 'neutral',
    estimated_share_note: 'Small ~0.57% area discrepancy (0.49 ha); fixed by deriving all totals from blocksRaw.ts.',
    evidence_status: 'verified_in_repo',
  },
  {
    factor: 'Zero local packhouse harvest calibration (0 / 98 weighed)',
    local_assumption: 'Unverified pre-harvest engineering ceiling until Stage 8 scale weights arrive',
    transfer_assumption: 'Unverified external transfer benchmark (WorldVeg raw CSVs not bundled)',
    impact_direction: 'mixed',
    estimated_share_note: 'Until ≥30 Stage 8 blocks are weighed, neither method can be declared ground truth alone.',
    evidence_status: 'verified_in_repo',
  },
];

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function computeBandCashflow(
  band: 'P10' | 'P50' | 'P90',
  harvestTonnes: number,
  opts: {
    blendedPriceUsdKg: number;
    salableShare: number;
    fixedAndAreaOutflowUsd: number;
    harvestCostPerKgUsd: number;
    openingCashUsd: number;
  }
): CashflowBandSummary {
  const safeHarvestTonnes = Math.max(0, harvestTonnes);
  const grossKg = safeHarvestTonnes * 1000;
  const salableKg = grossKg * opts.salableShare;
  const revenueUsd = Math.round(salableKg * opts.blendedPriceUsdKg);
  const variableOutflowUsd = grossKg * opts.harvestCostPerKgUsd;
  const totalOutflowUsd = Math.round(Math.max(0, opts.fixedAndAreaOutflowUsd + variableOutflowUsd));
  const netCashflowUsd = revenueUsd - totalOutflowUsd;
  const endingCashUsd = Math.round(opts.openingCashUsd + netCashflowUsd);
  const roiPct = totalOutflowUsd > 0 ? round1((netCashflowUsd / totalOutflowUsd) * 100) : 0;
  const breakEvenPriceKg = salableKg > 0 ? round2(totalOutflowUsd / salableKg) : 0;

  return {
    band,
    harvest_tonnes: round1(safeHarvestTonnes),
    salable_tonnes: round1(salableKg / 1000),
    revenue_usd: revenueUsd,
    total_outflow_usd: totalOutflowUsd,
    net_cashflow_usd: netCashflowUsd,
    ending_cash_usd: endingCashUsd,
    roi_pct: roiPct,
    break_even_price_kg: breakEvenPriceKg,
  };
}

/**
 * Forecast Reconciliation Engine:
 * Combines the local decomposed plant-volume forecast and the external WorldVeg transfer prior
 * without hiding the spread between them:
 * - P50 uses a weighted geometric mean in log-space (respects multiplicative yield ratios & avoids linear bias).
 * - P10–P90 is explicitly widened to envelope the union of both methods' uncertainty bounds plus
 *   half-ratio model-discrepancy margin when weights are uncalibrated (0 weighed Stage 8 blocks).
 */
export function reconcileForecasts(input: ReconciliationInput): ReconciliationOutput {
  const area = Math.max(0.01, input.plantedAreaHa);
  const localBase = Math.max(1, input.localBaseTonnes);
  const transferP50 = Math.max(1, input.transferP50Tonnes);
  const localWeight = Math.min(1, Math.max(0, input.localWeight ?? 0.5));
  const transferWeight = round2(1 - localWeight);

  const ratioLocalToTransfer = round2(localBase / transferP50);
  const localMeanTHa = round2(localBase / area);
  const transferMeanTHa = round2(transferP50 / area);

  // Geometric weighted blend for P50 (unbiased across multiplicative scale ratios)
  const reconciledP50Raw = Math.exp(
    localWeight * Math.log(localBase) + transferWeight * Math.log(transferP50)
  );
  const reconciledP50Tonnes = round1(reconciledP50Raw);

  // Widened P10–P90 strictly covers both methods' envelopes so decision-makers see true model disagreement
  const rawLow = Math.min(Math.max(0, input.transferP10Tonnes), Math.max(0, input.localConsTonnes), localBase * 0.85, transferP50 * 0.85);
  const rawHigh = Math.max(input.transferP90Tonnes, input.localOptTonnes, localBase, transferP50);

  const reconciledP10Tonnes = round1(Math.max(0, rawLow));
  const reconciledP90Tonnes = round1(Math.max(reconciledP50Tonnes, rawHigh));
  const spreadFactor = round2(
    reconciledP10Tonnes > 0 ? reconciledP90Tonnes / reconciledP10Tonnes : 0
  );

  const sanityLow = input.sanityBandLowTHa ?? 8;
  const sanityHigh = input.sanityBandHighTHa ?? 18;

  // Derived from baseline monthly_cashflow.csv totals:
  // Revenue $1,411,113 on 1,733.1 t salable ($0.8142/kg blended), total outflow $581,793 = fixed/area $383,207 + $0.11/kg × 1,805.33 t
  const econ = {
    blendedPriceUsdKg: input.blendedPriceUsdKg ?? 0.8142,
    salableShare: input.salableShare ?? 0.96,
    fixedAndAreaOutflowUsd: input.fixedAndAreaOutflowUsd ?? 383207,
    harvestCostPerKgUsd: input.harvestCostPerKgUsd ?? 0.11,
    openingCashUsd: input.openingCashUsd ?? 250000,
  };

  return {
    ratioLocalToTransfer,
    localMeanTHa,
    transferMeanTHa,
    reconciledP50Tonnes,
    reconciledP10Tonnes,
    reconciledP90Tonnes,
    reconciledP50THa: round2(reconciledP50Tonnes / area),
    reconciledP10THa: round2(reconciledP10Tonnes / area),
    reconciledP90THa: round2(reconciledP90Tonnes / area),
    spreadFactor,
    localWeight,
    transferWeight,
    sanityBand: {
      lowTHa: sanityLow,
      highTHa: sanityHigh,
      localInside: localMeanTHa >= sanityLow && localMeanTHa <= sanityHigh,
      transferInside: transferMeanTHa >= sanityLow && transferMeanTHa <= sanityHigh,
      reconciledInside:
        reconciledP50THaInRange(reconciledP50Tonnes, area, sanityLow, sanityHigh),
    },
    cashflowImpact: {
      localBaselineOnly: computeBandCashflow('P50', localBase, econ),
      transferPriorOnly: computeBandCashflow('P50', transferP50, econ),
      reconciledEnvelope: {
        P10: computeBandCashflow('P10', reconciledP10Tonnes, econ),
        P50: computeBandCashflow('P50', reconciledP50Tonnes, econ),
        P90: computeBandCashflow('P90', reconciledP90Tonnes, econ),
      },
    },
  };
}

function reconciledP50THaInRange(
  tonnes: number,
  areaHa: number,
  lowTHa: number,
  highTHa: number
): boolean {
  const tHa = tonnes / areaHa;
  return tHa >= lowTHa && tHa <= highTHa;
}
