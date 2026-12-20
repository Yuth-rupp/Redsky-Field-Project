import { z } from 'zod';

/**
 * Compact JSON decision-tree node representation shared between
 * offline Python exporter (ml/export_forest_json.py), Node trainer, and browser runtime.
 */
export const ForestLeafSchema = z.object({
  t: z.literal('leaf'),
  v: z.number(),
  n: z.number().int().positive(),
});

export interface ForestNode {
  t: 'split' | 'leaf';
  f?: number; // feature index into ForestArtifact.features
  thr?: number; // <= goes left, > goes right
  l?: ForestNode;
  r?: ForestNode;
  v?: number; // leaf mean value
  n?: number; // leaf sample count
}

export const ForestNodeSchema: z.ZodType<ForestNode> = z.lazy(() =>
  z.discriminatedUnion('t', [
    ForestLeafSchema,
    z.object({
      t: z.literal('split'),
      f: z.number().int().nonnegative(),
      thr: z.number(),
      l: ForestNodeSchema,
      r: ForestNodeSchema,
    }),
  ])
);

export const FeatureStatSchema = z.object({
  name: z.string(),
  label: z.string(),
  unit: z.string(),
  min: z.number(),
  p05: z.number(),
  median: z.number(),
  p95: z.number(),
  max: z.number(),
  non_null_n: z.number().int().nonnegative(),
});

export const ForestArtifactSchema = z.object({
  schema_version: z.literal('1.0.0'),
  model_id: z.string(),
  model_name: z.string(),
  target: z.string(),
  target_unit: z.string(),
  trained_at: z.string(),
  data_hash: z.string(),
  source_file: z.string(),
  trainer: z.string(),
  n_samples: z.number().int().positive(),
  zones_covered: z.array(z.number().int().min(1).max(10)),
  zones_unobserved: z.array(z.number().int().min(1).max(10)),
  features: z.array(z.string()).min(1),
  feature_stats: z.array(FeatureStatSchema).min(1),
  conformal_residuals: z.object({
    q10_signed: z.number(),
    q50_signed: z.number(),
    q90_signed: z.number(),
    nominal_coverage_pct: z.number(),
    empirical_oof_coverage_pct: z.number(),
    method: z.string(),
  }),
  trees: z.array(ForestNodeSchema).min(1),
});

export const CvComparisonRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  family: z.string(),
  validation_scheme: z.string(),
  n_samples: z.number().int().positive(),
  r2: z.number(),
  mae: z.number().nonnegative(),
  rmse: z.number().nonnegative(),
  unit: z.string(),
  is_baseline: z.boolean(),
  is_nowcast: z.boolean(),
  external_benchmark: z.boolean(),
  note: z.string(),
});

export const CalibrationBinSchema = z.object({
  bin_label: z.string(),
  n: z.number().int().nonnegative(),
  pred_mean: z.number(),
  actual_mean: z.number(),
  abs_bias: z.number(),
});

export const OofPointSchema = z.object({
  block_id: z.string(),
  zone: z.number().int().min(1).max(10),
  actual: z.number(),
  predicted: z.number(),
  p10: z.number(),
  p90: z.number(),
  residual: z.number(),
  covered: z.boolean(),
});

export const ModelCardArtifactSchema = z.object({
  schema_version: z.literal('1.0.0'),
  generated_at: z.string(),
  data_hash: z.string(),
  model_id: z.string(),
  title: z.string(),
  target: z.string(),
  intended_use: z.string(),
  out_of_scope: z.array(z.string()).min(1),
  data_provenance: z.object({
    local_training_file: z.string(),
    local_obs_60dat: z.number().int().positive(),
    local_obs_75dat: z.number().int().nonnegative(),
    local_actual_harvest_weighed: z.number().int().nonnegative(),
    zones_covered: z.array(z.number().int()),
    zones_missing_target: z.array(z.number().int()),
    worldveg_raw_csv_present: z.boolean(),
  }),
  leakage_audit: z.object({
    legacy_cv_issue: z.string(),
    shortcut_feature: z.string(),
    shortcut_importance_cat_b_pct: z.number(),
    remediation: z.string(),
  }),
  primary_metrics: z.object({
    r2_lozo: z.number(),
    mae_lozo: z.number(),
    rmse_lozo: z.number(),
    mae_lift_vs_mean_pct: z.number(),
    empirical_p10_p90_coverage_pct: z.number(),
    r2_with_doy_ablation: z.number(),
    mae_with_doy_ablation: z.number(),
    mae_global_mean_baseline: z.number(),
    mae_median_baseline: z.number(),
  }),
  baseline_comparison: z.array(CvComparisonRowSchema).min(1),
  calibration_bins: z.array(CalibrationBinSchema).min(1),
  oof_points: z.array(OofPointSchema).min(1),
  external_reference_note: z.string(),
  offline_repro_command: z.string(),
});

export type ForestArtifact = z.infer<typeof ForestArtifactSchema>;
export type ModelCardArtifact = z.infer<typeof ModelCardArtifactSchema>;
export type FeatureStat = z.infer<typeof FeatureStatSchema>;
export type CalibrationBin = z.infer<typeof CalibrationBinSchema>;
export type CvComparisonRow = z.infer<typeof CvComparisonRowSchema>;

export interface OodWarning {
  feature: string;
  label: string;
  value: number;
  min: number;
  max: number;
  severity: 'outside_range' | 'edge_tail';
}

export interface ForestPrediction {
  mean: number;
  rawMean: number;
  rawTreeStd: number;
  p10: number;
  p50: number;
  p90: number;
  treeStd: number;
  treeCount: number;
  conformalBandWidth: number;
  missingFeatures: string[];
  oodWarnings: OodWarning[];
  zoneWarning: string | null;
}

export function validateForestArtifact(raw: unknown): ForestArtifact {
  return ForestArtifactSchema.parse(raw);
}

export function traverseTree(node: ForestNode, featureVector: number[]): number {
  let current = node;
  let guard = 0;
  while (current.t === 'split' && guard < 128) {
    const idx = current.f ?? 0;
    const thr = current.thr ?? 0;
    const val = featureVector[idx];
    current = val <= thr ? (current.l as ForestNode) : (current.r as ForestNode);
    guard += 1;
  }
  return current.v ?? 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Computes empirical quantiles from an unsorted numeric array using linear interpolation.
 */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * Math.min(1, Math.max(0, q));
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function checkInputDrift(
  artifact: ForestArtifact,
  input: Record<string, number | null | undefined>
): OodWarning[] {
  const warnings: OodWarning[] = [];
  for (const stat of artifact.feature_stats) {
    const raw = input[stat.name];
    if (raw === null || raw === undefined || !Number.isFinite(raw)) continue;
    if (raw < stat.min || raw > stat.max) {
      warnings.push({
        feature: stat.name,
        label: stat.label,
        value: round2(raw),
        min: round2(stat.min),
        max: round2(stat.max),
        severity: 'outside_range',
      });
    } else if (raw < stat.p05 || raw > stat.p95) {
      warnings.push({
        feature: stat.name,
        label: stat.label,
        value: round2(raw),
        min: round2(stat.p05),
        max: round2(stat.p95),
        severity: 'edge_tail',
      });
    }
  }
  return warnings;
}

/**
 * Deterministic in-browser ensemble inference with median imputation,
 * split-conformal residual P10–P90 bands, and OOD range drift detection.
 */
export function predictForest(
  artifact: ForestArtifact,
  input: Record<string, number | null | undefined>,
  options?: { zone?: number }
): ForestPrediction {
  const statMap = new Map(artifact.feature_stats.map((s) => [s.name, s]));
  const missingFeatures: string[] = [];

  const vector = artifact.features.map((fname) => {
    const raw = input[fname];
    if (raw === null || raw === undefined || !Number.isFinite(raw)) {
      missingFeatures.push(fname);
      return statMap.get(fname)?.median ?? 0;
    }
    return raw;
  });

  const treePreds = artifact.trees.map((tree) => traverseTree(tree, vector));
  const meanRaw = treePreds.reduce((acc, v) => acc + v, 0) / Math.max(1, treePreds.length);
  const variance =
    treePreds.reduce((acc, v) => acc + (v - meanRaw) ** 2, 0) / Math.max(1, treePreds.length);
  const treeStd = Math.sqrt(variance);

  const r = artifact.conformal_residuals;
  // Combine conformal OOF residual quantiles with point forecast and clamp non-negative
  const p50Raw = Math.max(0, meanRaw + r.q50_signed * 0.0);
  const p10Raw = Math.max(0, meanRaw + Math.min(r.q10_signed, -treeStd));
  const p90Raw = Math.max(p50Raw, meanRaw + Math.max(r.q90_signed, treeStd));

  const zoneWarning =
    options?.zone !== undefined && artifact.zones_unobserved.includes(options.zone)
      ? `Zone Z${String(options.zone).padStart(2, '0')} has 0 observed 60-DAT fruit samples in the training set (out-of-domain extrapolation).`
      : null;

  return {
    mean: round2(meanRaw),
    rawMean: meanRaw,
    rawTreeStd: treeStd,
    p10: round2(p10Raw),
    p50: round2(p50Raw),
    p90: round2(p90Raw),
    treeStd: round2(treeStd),
    treeCount: artifact.trees.length,
    conformalBandWidth: round2(p90Raw - p10Raw),
    missingFeatures,
    oodWarnings: checkInputDrift(artifact, input),
    zoneWarning,
  };
}
