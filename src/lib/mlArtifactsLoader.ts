import rawCalibration from '../../public/artifacts/calibration.json';
import rawFeatureImportance from '../../public/artifacts/feature_importance.json';
import rawLearningCurve from '../../public/artifacts/learning_curve.json';
import rawManifest from '../../public/artifacts/manifest.json';
import rawMetrics from '../../public/artifacts/metrics.json';

export interface ZoneCoverageEntry {
  zone: number;
  zone_code: string;
  n: number;
  nominal_pct: number;
  empirical_pct: number;
  gap_pp: number;
  within_8pp: boolean;
  mean_bias: number;
  mae: number;
}

export interface CalibrationArtifact {
  schema_version: string;
  generated_at: string;
  data_hash: string;
  conformal_residuals: {
    q10_signed: number;
    q50_signed: number;
    q90_signed: number;
    nominal_coverage_pct: number;
    empirical_oof_coverage_pct: number;
    within_8pp_target: boolean;
    method: string;
  };
  zone_coverage: ZoneCoverageEntry[];
  calibration_bins: {
    bin_label: string;
    n: number;
    pred_mean: number;
    actual_mean: number;
    abs_bias: number;
  }[];
}

export interface LearningCurvePoint {
  n_blocks: number;
  cv_mae: number;
  cv_mae_std: number;
  cv_r2: number;
}

export interface LearningCurveArtifact {
  schema_version: string;
  generated_at: string;
  data_hash: string;
  retraining_threshold_blocks: number;
  points: LearningCurvePoint[];
}

export interface GroupedPermutationRow {
  feature: string;
  global_perm_mae_delta: number;
  within_zone_perm_mae_delta: number;
  confounded_drop_pct: number;
}

export interface FeatureImportanceArtifact {
  schema_version: string;
  generated_at: string;
  data_hash: string;
  shortcut_feature: string;
  cat_b_doy_importance_pct: number;
  grouped_permutation_importance: GroupedPermutationRow[];
  partial_dependence: Record<string, { x: number; pred: number }[]>;
  planting_week_zone_crosstab: {
    planting_week: string;
    counts: Record<string, number>;
  }[];
}

export interface ManifestArtifact {
  schema_version: string;
  generated_at: string;
  manifest_hash: string;
  data_hash: string;
  worldveg_external_benchmark: boolean;
  files: Record<string, { sha256: string; sha256_short: string; bytes: number }>;
}

export interface BootstrapMetricSet {
  r2: number;
  r2_ci95: [number, number];
  mae: number;
  mae_ci95: [number, number];
  rmse: number;
  rmse_ci95: [number, number];
  bias: number;
  bias_ci95: [number, number];
  within_15_pct: number;
  within_15_pct_ci95: [number, number];
  within_1_5_t_ha_pct: number;
  within_1_5_t_ha_pct_ci95: [number, number];
}

export interface MetricsArtifact {
  schema_version: string;
  generated_at: string;
  data_hash: string;
  n_samples: number;
  fruits_to_t_ha_factor: number;
  beats_lozo_baselines: boolean;
  beats_week_baseline: boolean;
  worldveg_status: {
    worldveg_raw_csv_present: boolean;
    external_benchmark: boolean;
    status: string;
    message?: string;
  };
  metrics: {
    lozo: Record<string, BootstrapMetricSet>;
    planting_week_cv: Record<string, BootstrapMetricSet>;
    repo_cv_rows: unknown[];
  };
}

export const BUNDLED_CALIBRATION = rawCalibration as unknown as CalibrationArtifact;
export const BUNDLED_LEARNING_CURVE = rawLearningCurve as unknown as LearningCurveArtifact;
export const BUNDLED_FEATURE_IMPORTANCE = rawFeatureImportance as unknown as FeatureImportanceArtifact;
export const BUNDLED_MANIFEST = rawManifest as unknown as ManifestArtifact;
export const BUNDLED_METRICS = rawMetrics as unknown as MetricsArtifact;
