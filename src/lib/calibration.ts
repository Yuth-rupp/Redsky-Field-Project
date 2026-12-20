import { z } from 'zod';
import type { FrozenBlockForecast, Stage8WeighIn } from '../data/scientificData';

export interface CalibrationParams {
  /** Global Empirical Bayes prior pseudo-count strength (kappa_farm). */
  priorKappa: number;
  /** Hierarchical zone Empirical Bayes shrinkage strength (kappa_zone). */
  zoneKappa: number;
  /** EWMA smoothing weight lambda in (0, 1]. */
  ewmaLambda: number;
  /** EWMA control limit width L (standard errors). */
  ewmaControlL: number;
  /** Nominal target interval coverage (default 0.80 for P10-P90). */
  nominalCoverage: number;
}

export const DEFAULT_CALIBRATION_PARAMS: CalibrationParams = {
  priorKappa: 8,
  zoneKappa: 5,
  ewmaLambda: 0.3,
  ewmaControlL: 2.5,
  nominalCoverage: 0.8,
};

export const Stage8WeighInRecordSchema = z.object({
  blockId: z.string().min(1),
  actualHarvestKg: z.number().finite().positive(),
  harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().optional(),
  updatedAt: z.string().optional(),
  source: z.enum(['manual', 'csv', 'sample']).optional(),
  synced: z.boolean().optional(),
});

export interface Stage8WeighInRecord extends Stage8WeighIn {
  updatedAt: string;
  source: 'manual' | 'csv' | 'sample';
  synced: boolean;
}

export const FrozenForecastItemSchema = z.object({
  blockId: z.string().min(1),
  zone: z.number().int().min(1).max(10),
  category: z.enum(['A', 'B']),
  areaHa: z.number().positive(),
  plantingDate: z.string(),
  p10Kg: z.number().nonnegative(),
  p50Kg: z.number().positive(),
  p90Kg: z.number().positive(),
  p10THa: z.number().nonnegative(),
  p50THa: z.number().positive(),
  p90THa: z.number().positive(),
  highRisk: z.boolean(),
  riskDriver: z.string(),
});

export const FrozenForecastSnapshotSchema = z.object({
  snapshotId: z.string().min(1),
  label: z.string().min(1),
  frozenAt: z.string().min(1),
  dataHash: z.string().min(1),
  integrityHash: z.string().min(8),
  note: z.string().optional(),
  blockCount: z.number().int().positive(),
  totalP10Tonnes: z.number().nonnegative(),
  totalP50Tonnes: z.number().positive(),
  totalP90Tonnes: z.number().positive(),
  forecasts: z.array(FrozenForecastItemSchema).min(1),
});

export type FrozenForecastSnapshot = z.infer<typeof FrozenForecastSnapshotSchema>;

export const Stage8BackupSchema = z.object({
  schema: z.literal('redsky86-stage8-backup-v1'),
  exportedAt: z.string(),
  activeSnapshotId: z.string().nullable(),
  params: z.object({
    priorKappa: z.number().finite().positive(),
    zoneKappa: z.number().finite().positive(),
    ewmaLambda: z.number().finite().gt(0).lte(1),
    ewmaControlL: z.number().finite().positive(),
    nominalCoverage: z.number().finite().gt(0).lt(1),
  }),
  weighIns: z.array(Stage8WeighInRecordSchema),
  frozenSnapshots: z.array(FrozenForecastSnapshotSchema),
});

export interface ZoneShrinkageEstimate {
  zone: number;
  zoneCode: string;
  n: number;
  rawMeanRatio: number | null;
  shrinkageWeight: number;
  posteriorMultiplier: number;
  rawBiasKgHa: number | null;
  posteriorBiasKgHa: number;
  maeKgHa: number | null;
  coveragePct: number | null;
}

export interface EwmaPoint {
  step: number;
  blockId: string;
  zone: number;
  harvestDate: string;
  residualKgHa: number;
  ratio: number;
  ewmaKgHa: number;
  uclKgHa: number;
  lclKgHa: number;
  status: 'in_control' | 'under_predicting_drift' | 'over_predicting_drift';
}

export type EwmaDriftStatus =
  | 'insufficient_data'
  | 'in_control'
  | 'under_predicting_drift'
  | 'over_predicting_drift';

export interface CalibrationSummary {
  weighedCount: number;
  totalPlanted: number;
  retrainingReadinessPct: number;
  maeKgHa: number | null;
  rmseKgHa: number | null;
  biasKgHa: number | null;
  within15PctRate: number | null;
  bandCoveragePct: number | null;
  coverageGapPct: number | null;
  meanIntervalWidthKgHa: number | null;
  pinballLossAvgKgHa: number | null;
  rawFarmRatio: number | null;
  farmShrinkageWeight: number;
  farmPosteriorMultiplier: number;
  calibratedP50TotalTonnes: number;
  uncalibratedP50TotalTonnes: number;
  zoneEstimates: ZoneShrinkageEstimate[];
  ewmaSeries: EwmaPoint[];
  ewmaStatus: EwmaDriftStatus;
  ewmaLatestKgHa: number | null;
  ewmaLatestLimitKgHa: number | null;
  ewmaSigmaKgHa: number;
  totalActualTonnes: number;
  totalForecastForWeighedTonnes: number;
}

/** Deterministic FNV-1a 64-bit-like hex digest (browser & Node safe, zero async crypto requirement). */
export function computeForecastIntegrityHash(
  forecasts: FrozenBlockForecast[],
  dataHash: string
): string {
  const payload = `${dataHash}|${forecasts
    .map((f) => `${f.blockId}:${f.p10Kg}:${f.p50Kg}:${f.p90Kg}`)
    .join(',')}`;

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function createFrozenForecastSnapshot(
  forecasts: FrozenBlockForecast[],
  dataHash: string,
  label?: string,
  note?: string
): FrozenForecastSnapshot {
  const frozenAt = new Date().toISOString();
  const datePart = frozenAt.slice(0, 10).replace(/-/g, '');
  const integrityHash = computeForecastIntegrityHash(forecasts, dataHash);
  const sum = (fn: (f: FrozenBlockForecast) => number) =>
    Number((forecasts.reduce((acc, f) => acc + fn(f), 0) / 1000).toFixed(1));

  return {
    snapshotId: `FRZ-${datePart}-${integrityHash.slice(0, 6).toUpperCase()}`,
    label: label?.trim() || `Pre-Harvest Lock (${frozenAt.slice(0, 10)})`,
    frozenAt,
    dataHash,
    integrityHash,
    note: note?.trim() || 'Immutable pre-harvest P10–P90 benchmark locked for Stage 8 verification.',
    blockCount: forecasts.length,
    totalP10Tonnes: sum((f) => f.p10Kg),
    totalP50Tonnes: sum((f) => f.p50Kg),
    totalP90Tonnes: sum((f) => f.p90Kg),
    forecasts: forecasts.map((f) => ({ ...f })),
  };
}

function pinball(actual: number, pred: number, q: number): number {
  const diff = actual - pred;
  return diff >= 0 ? q * diff : (1 - q) * -diff;
}

/**
 * Computes full Empirical Bayes shrinkage calibration (farm + zone),
 * EWMA bias drift monitoring, and proper scoring metrics against
 * an immutable frozen forecast benchmark.
 */
export function computeCalibrationSummary(
  frozen: FrozenBlockForecast[],
  weighIns: Record<string, Stage8WeighIn>,
  params: CalibrationParams = DEFAULT_CALIBRATION_PARAMS
): CalibrationSummary {
  const priorKappa = Math.max(0.5, params.priorKappa);
  const zoneKappa = Math.max(0.5, params.zoneKappa);
  const lambda = Math.min(1, Math.max(0.05, params.ewmaLambda));
  const L = Math.max(1, params.ewmaControlL);

  const totalPlanted = frozen.length || 98;
  const uncalibratedP50TotalTonnes = Number(
    (frozen.reduce((acc, f) => acc + f.p50Kg, 0) / 1000).toFixed(1)
  );

  const matched = frozen
    .map((f) => ({ f, w: weighIns[f.blockId] }))
    .filter((x): x is { f: FrozenBlockForecast; w: Stage8WeighIn } =>
      Boolean(x.w && Number.isFinite(x.w.actualHarvestKg) && x.w.actualHarvestKg > 0)
    );

  const weighedCount = matched.length;
  const retrainingReadinessPct = Math.min(100, Math.round((weighedCount / 30) * 100));

  const emptyZones: ZoneShrinkageEstimate[] = Array.from({ length: 10 }, (_, idx) => {
    const z = idx + 1;
    return {
      zone: z,
      zoneCode: `Z${String(z).padStart(2, '0')}`,
      n: 0,
      rawMeanRatio: null,
      shrinkageWeight: 0,
      posteriorMultiplier: 1.0,
      rawBiasKgHa: null,
      posteriorBiasKgHa: 0,
      maeKgHa: null,
      coveragePct: null,
    };
  });

  if (weighedCount === 0) {
    return {
      weighedCount: 0,
      totalPlanted,
      retrainingReadinessPct: 0,
      maeKgHa: null,
      rmseKgHa: null,
      biasKgHa: null,
      within15PctRate: null,
      bandCoveragePct: null,
      coverageGapPct: null,
      meanIntervalWidthKgHa: null,
      pinballLossAvgKgHa: null,
      rawFarmRatio: null,
      farmShrinkageWeight: 0,
      farmPosteriorMultiplier: 1.0,
      calibratedP50TotalTonnes: uncalibratedP50TotalTonnes,
      uncalibratedP50TotalTonnes,
      zoneEstimates: emptyZones,
      ewmaSeries: [],
      ewmaStatus: 'insufficient_data',
      ewmaLatestKgHa: null,
      ewmaLatestLimitKgHa: null,
      ewmaSigmaKgHa: 1500,
      totalActualTonnes: 0,
      totalForecastForWeighedTonnes: 0,
    };
  }

  let absErrSum = 0;
  let sqErrSum = 0;
  let biasSum = 0;
  let within15Count = 0;
  let insideBandCount = 0;
  let widthSum = 0;
  let pinballSum = 0;
  let ratioSum = 0;
  let actualKgSum = 0;
  let forecastKgSum = 0;

  const byZone = new Map<
    number,
    Array<{ residualKgHa: number; ratio: number; inside: boolean }>
  >();

  for (const { f, w } of matched) {
    const actualKgHa = w.actualHarvestKg / f.areaHa;
    const p10KgHa = f.p10Kg / f.areaHa;
    const p50KgHa = f.p50Kg / f.areaHa;
    const p90KgHa = f.p90Kg / f.areaHa;

    const residualKgHa = actualKgHa - p50KgHa;
    const ratio = actualKgHa / Math.max(1, p50KgHa);
    const inside = w.actualHarvestKg >= f.p10Kg && w.actualHarvestKg <= f.p90Kg;

    absErrSum += Math.abs(residualKgHa);
    sqErrSum += residualKgHa * residualKgHa;
    biasSum += residualKgHa;
    ratioSum += ratio;
    if (Math.abs(residualKgHa) / Math.max(1, actualKgHa) <= 0.15) within15Count += 1;
    if (inside) insideBandCount += 1;
    widthSum += p90KgHa - p10KgHa;
    pinballSum +=
      (pinball(actualKgHa, p10KgHa, 0.1) +
        pinball(actualKgHa, p50KgHa, 0.5) +
        pinball(actualKgHa, p90KgHa, 0.9)) /
      3;

    actualKgSum += w.actualHarvestKg;
    forecastKgSum += f.p50Kg;

    const list = byZone.get(f.zone) ?? [];
    list.push({ residualKgHa, ratio, inside });
    byZone.set(f.zone, list);
  }

  const rawFarmRatio = ratioSum / weighedCount;
  const farmBiasKgHa = biasSum / weighedCount;
  const farmShrinkageWeight = weighedCount / (weighedCount + priorKappa);
  // Clamped safely inside [0.4, 2.2] to protect against extreme outlier data entry
  const farmPosteriorMultiplier = Math.max(
    0.4,
    Math.min(2.2, farmShrinkageWeight * rawFarmRatio + (1 - farmShrinkageWeight) * 1.0)
  );
  const farmPosteriorBiasKgHa = farmShrinkageWeight * farmBiasKgHa;

  const zoneEstimates: ZoneShrinkageEstimate[] = Array.from({ length: 10 }, (_, idx) => {
    const z = idx + 1;
    const rows = byZone.get(z) ?? [];
    const n = rows.length;
    if (n === 0) {
      return {
        zone: z,
        zoneCode: `Z${String(z).padStart(2, '0')}`,
        n: 0,
        rawMeanRatio: null,
        shrinkageWeight: 0,
        posteriorMultiplier: Number(farmPosteriorMultiplier.toFixed(3)),
        rawBiasKgHa: null,
        posteriorBiasKgHa: Math.round(farmPosteriorBiasKgHa),
        maeKgHa: null,
        coveragePct: null,
      };
    }

    const zRatioMean = rows.reduce((s, r) => s + r.ratio, 0) / n;
    const zBiasMean = rows.reduce((s, r) => s + r.residualKgHa, 0) / n;
    const zMae = rows.reduce((s, r) => s + Math.abs(r.residualKgHa), 0) / n;
    const zCov = (rows.filter((r) => r.inside).length / n) * 100;
    const wz = n / (n + zoneKappa);

    const postMult = Math.max(
      0.4,
      Math.min(2.2, wz * zRatioMean + (1 - wz) * farmPosteriorMultiplier)
    );
    const postBias = wz * zBiasMean + (1 - wz) * farmPosteriorBiasKgHa;

    return {
      zone: z,
      zoneCode: `Z${String(z).padStart(2, '0')}`,
      n,
      rawMeanRatio: Number(zRatioMean.toFixed(3)),
      shrinkageWeight: Number(wz.toFixed(3)),
      posteriorMultiplier: Number(postMult.toFixed(3)),
      rawBiasKgHa: Math.round(zBiasMean),
      posteriorBiasKgHa: Math.round(postBias),
      maeKgHa: Math.round(zMae),
      coveragePct: Number(zCov.toFixed(1)),
    };
  });

  const zoneMultMap = new Map(zoneEstimates.map((z) => [z.zone, z.posteriorMultiplier]));
  const calibratedP50TotalTonnes = Number(
    (
      frozen.reduce((acc, f) => {
        const w = weighIns[f.blockId];
        if (w && w.actualHarvestKg > 0) return acc + w.actualHarvestKg;
        const mult = zoneMultMap.get(f.zone) ?? farmPosteriorMultiplier;
        return acc + f.p50Kg * mult;
      }, 0) / 1000
    ).toFixed(1)
  );

  // Prior residual SD anchored at 1,500 kg/ha, blended with empirical residual SD as n grows
  const rmseKgHa = Math.sqrt(sqErrSum / weighedCount);
  const priorSigma = 1500;
  const empiricalVar =
    weighedCount > 1
      ? matched.reduce((acc, { f, w }) => {
          const r = w.actualHarvestKg / f.areaHa - f.p50Kg / f.areaHa - farmBiasKgHa;
          return acc + r * r;
        }, 0) /
        (weighedCount - 1)
      : priorSigma * priorSigma;
  const blendedSigma = Math.sqrt(
    ((weighedCount - 1) * empiricalVar + 4 * priorSigma * priorSigma) /
      Math.max(1, weighedCount - 1 + 4)
  );

  // Time-ordered EWMA residual control chart
  const ordered = [...matched].sort((a, b) => {
    const dc = a.w.harvestDate.localeCompare(b.w.harvestDate);
    return dc !== 0 ? dc : a.f.blockId.localeCompare(b.f.blockId);
  });

  let ewmaPrev = 0;
  const ewmaSeries: EwmaPoint[] = ordered.map(({ f, w }, idx) => {
    const t = idx + 1;
    const residualKgHa = w.actualHarvestKg / f.areaHa - f.p50Kg / f.areaHa;
    const ratio = w.actualHarvestKg / Math.max(1, f.p50Kg);
    const ewma = lambda * residualKgHa + (1 - lambda) * ewmaPrev;
    ewmaPrev = ewma;

    const factor = Math.sqrt((lambda / (2 - lambda)) * (1 - Math.pow(1 - lambda, 2 * t)));
    const limit = L * blendedSigma * factor;

    const status: EwmaPoint['status'] =
      ewma > limit
        ? 'under_predicting_drift'
        : ewma < -limit
        ? 'over_predicting_drift'
        : 'in_control';

    return {
      step: t,
      blockId: f.blockId,
      zone: f.zone,
      harvestDate: w.harvestDate,
      residualKgHa: Math.round(residualKgHa),
      ratio: Number(ratio.toFixed(3)),
      ewmaKgHa: Math.round(ewma),
      uclKgHa: Math.round(limit),
      lclKgHa: Math.round(-limit),
      status,
    };
  });

  const latest = ewmaSeries[ewmaSeries.length - 1];
  const ewmaStatus: EwmaDriftStatus =
    weighedCount < 3 ? 'insufficient_data' : latest?.status ?? 'in_control';

  const bandCoveragePct = Number(((insideBandCount / weighedCount) * 100).toFixed(1));
  const coverageGapPct = Number((bandCoveragePct - params.nominalCoverage * 100).toFixed(1));

  return {
    weighedCount,
    totalPlanted,
    retrainingReadinessPct,
    maeKgHa: Math.round(absErrSum / weighedCount),
    rmseKgHa: Math.round(rmseKgHa),
    biasKgHa: Math.round(farmBiasKgHa),
    within15PctRate: Number(((within15Count / weighedCount) * 100).toFixed(1)),
    bandCoveragePct,
    coverageGapPct,
    meanIntervalWidthKgHa: Math.round(widthSum / weighedCount),
    pinballLossAvgKgHa: Math.round(pinballSum / weighedCount),
    rawFarmRatio: Number(rawFarmRatio.toFixed(3)),
    farmShrinkageWeight: Number(farmShrinkageWeight.toFixed(3)),
    farmPosteriorMultiplier: Number(farmPosteriorMultiplier.toFixed(3)),
    calibratedP50TotalTonnes,
    uncalibratedP50TotalTonnes,
    zoneEstimates,
    ewmaSeries,
    ewmaStatus,
    ewmaLatestKgHa: latest?.ewmaKgHa ?? null,
    ewmaLatestLimitKgHa: latest?.uclKgHa ?? null,
    ewmaSigmaKgHa: Math.round(blendedSigma),
    totalActualTonnes: Number((actualKgSum / 1000).toFixed(1)),
    totalForecastForWeighedTonnes: Number((forecastKgSum / 1000).toFixed(1)),
  };
}
