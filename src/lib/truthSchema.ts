import { z } from 'zod';

export const BenchmarkProvenanceSchema = z.object({
  external_benchmark: z.boolean(),
  label: z.string(),
  source_note: z.string(),
});

export const LocalCvMetricSchema = z.object({
  category: z.enum(['Category_A', 'Category_B']),
  horizon: z.string(),
  horizon_code: z.enum(['H1', 'H2', 'H3']),
  is_nowcast: z.boolean(),
  algorithm: z.string(),
  n_blocks: z.number().int().positive(),
  cv_r2: z.number(),
  cv_mae: z.number().nonnegative(),
  cv_rmse: z.number().nonnegative(),
  unit: z.string(),
});

export const FeatureImportanceRowSchema = z.object({
  category: z.enum(['Category_A', 'Category_B']),
  feature: z.string(),
  importance_pct: z.number().nonnegative(),
});

export const ZoneBaselineSchema = z.object({
  zone: z.number().int().min(1).max(10),
  zone_code: z.string(),
  category: z.enum(['A', 'B']),
  planted_blocks: z.number().int().nonnegative(),
  idle_blocks: z.number().int().nonnegative(),
  area_ha: z.number().nonnegative(),
  idle_ha: z.number().nonnegative(),
  survival_pct: z.number().nonnegative(),
  mkt_fruits: z.number().nonnegative(),
  kg_per_plant_base: z.number().nonnegative(),
  local_base_tonnes: z.number().nonnegative(),
  local_cons_tonnes: z.number().nonnegative(),
  local_opt_tonnes: z.number().nonnegative(),
  local_mean_t_ha: z.number().nonnegative(),
  idle_potential_tonnes: z.number().nonnegative(),
  transfer_p10_t_ha: z.number().nonnegative(),
  transfer_p50_t_ha: z.number().nonnegative(),
  transfer_p90_t_ha: z.number().nonnegative(),
  transfer_p10_tonnes: z.number().nonnegative(),
  transfer_p50_tonnes: z.number().nonnegative(),
  transfer_p90_tonnes: z.number().nonnegative(),
  high_risk_blocks: z.number().int().nonnegative(),
  primary_hazard: z.string(),
});

export const ReconciliationCauseSchema = z.object({
  factor: z.string(),
  local_assumption: z.string(),
  transfer_assumption: z.string(),
  impact_direction: z.enum(['local_higher', 'transfer_lower', 'neutral', 'mixed']),
  estimated_share_note: z.string(),
  evidence_status: z.enum(['verified_in_repo', 'inferred_needs_source']),
});

export const CashflowBandSummarySchema = z.object({
  band: z.enum(['P10', 'P50', 'P90']),
  harvest_tonnes: z.number().nonnegative(),
  salable_tonnes: z.number().nonnegative(),
  revenue_usd: z.number(),
  total_outflow_usd: z.number().nonnegative(),
  net_cashflow_usd: z.number(),
  ending_cash_usd: z.number(),
  roi_pct: z.number(),
  break_even_price_kg: z.number().nonnegative(),
});

export const ReconciliationSummarySchema = z.object({
  local_method: z.object({
    id: z.literal('local_decomposed_plant_volume'),
    label: z.string(),
    tonnes_base: z.number().nonnegative(),
    tonnes_low: z.number().nonnegative(),
    tonnes_high: z.number().nonnegative(),
    mean_t_ha: z.number().nonnegative(),
    cat_a_tonnes: z.number().nonnegative(),
    cat_b_tonnes: z.number().nonnegative(),
    density_plants_ha: z.number().positive(),
    provenance: BenchmarkProvenanceSchema,
  }),
  transfer_method: z.object({
    id: z.literal('worldveg_transfer_regression'),
    label: z.string(),
    tonnes_p10: z.number().nonnegative(),
    tonnes_p50: z.number().nonnegative(),
    tonnes_p90: z.number().nonnegative(),
    mean_t_ha: z.number().nonnegative(),
    next_7d_marketable_tonnes: z.number().nonnegative(),
    high_risk_blocks: z.number().int().nonnegative(),
    provenance: BenchmarkProvenanceSchema,
  }),
  ratio_local_to_transfer: z.number().positive(),
  sanity_band: z.object({
    low_t_ha: z.number().positive(),
    high_t_ha: z.number().positive(),
    label: z.string(),
    citation_status: z.literal('needs source'),
    note: z.string(),
  }),
  reconciled: z.object({
    method_rule: z.string(),
    p50_tonnes: z.number().nonnegative(),
    p10_tonnes: z.number().nonnegative(),
    p90_tonnes: z.number().nonnegative(),
    p50_mean_t_ha: z.number().nonnegative(),
    p10_mean_t_ha: z.number().nonnegative(),
    p90_mean_t_ha: z.number().nonnegative(),
    spread_factor: z.number().positive(),
    local_weight: z.number().min(0).max(1),
    transfer_weight: z.number().min(0).max(1),
  }),
  likely_causes: z.array(ReconciliationCauseSchema).min(1),
  cashflow_impact: z.object({
    local_baseline_only: CashflowBandSummarySchema,
    transfer_prior_only: CashflowBandSummarySchema,
    reconciled_envelope: z.object({
      P10: CashflowBandSummarySchema,
      P50: CashflowBandSummarySchema,
      P90: CashflowBandSummarySchema,
    }),
  }),
});

export const TruthArtifactSchema = z.object({
  schema_version: z.literal('1.0.0'),
  generated_at: z.string(),
  pipeline_git_sha: z.string(),
  data_hash: z.string(),
  farm: z.object({
    site_name: z.string(),
    site_code: z.string(),
    variety: z.string(),
    location_label: z.string(),
    lat: z.number(),
    lng: z.number(),
    mapped_blocks: z.number().int().positive(),
    planted_blocks: z.number().int().nonnegative(),
    idle_blocks: z.number().int().nonnegative(),
    ha_per_block_exact: z.number().positive(),
    ha_per_block_fixture: z.number().positive(),
    total_area_ha: z.number().positive(),
    planted_area_ha: z.number().positive(),
    idle_area_ha: z.number().nonnegative(),
    zones_count: z.number().int().positive(),
    area_mismatch_note: z.string(),
  }),
  data_quality: z.object({
    source_workbook: z.string(),
    raw_rows_scanned: z.number().int().positive(),
    raw_cells_scanned: z.number().int().positive(),
    anomalies_repaired: z.number().int().nonnegative(),
    rules_count: z.number().int().positive(),
    orphan_rows_quarantined: z.number().int().nonnegative(),
    duplicate_records: z.number().int().nonnegative(),
    post_clean_completeness_pct: z.number().min(0).max(100),
    soil_avoided_tonnes: z.number().nonnegative(),
    soil_avoided_pct: z.number().nonnegative(),
    soil_savings_usd: z.number().nonnegative(),
  }),
  external_benchmarks: z.object({
    model1_pod_weight: z.object({
      r2: z.number(),
      sample_n: z.number().int().positive(),
      rmse_g: z.number().positive(),
      provenance: BenchmarkProvenanceSchema,
    }),
    model2_early_fruits: z.object({
      r2: z.number(),
      sample_n: z.number().int().positive(),
      train_mse: z.number().nonnegative(),
      holdout_mse: z.number().nonnegative(),
      provenance: BenchmarkProvenanceSchema,
    }),
    model3_tuned_extra_trees: z.object({
      test_r2: z.number(),
      cv_r2: z.number(),
      mae_kg_ha: z.number().nonnegative(),
      baseline_mae_kg_ha: z.number().nonnegative(),
      mae_reduction_pct: z.number(),
      rmse_kg_ha: z.number().nonnegative(),
      within_15_pct: z.number().min(0).max(100),
      within_1_5_t_ha_pct: z.number().min(0).max(100),
      sample_n: z.number().int().positive(),
      provenance: BenchmarkProvenanceSchema,
    }),
  }),
  local_cv_metrics: z.array(LocalCvMetricSchema).min(1),
  feature_importance: z.array(FeatureImportanceRowSchema).min(1),
  cashflow_baseline_csv: z.object({
    opening_cash_usd: z.number(),
    revenue_usd: z.number(),
    total_outflow_usd: z.number(),
    net_cashflow_usd: z.number(),
    ending_cash_usd: z.number(),
    peak_working_capital_deficit_usd: z.number(),
    trough_month: z.string(),
    soil_savings_usd: z.number(),
    gross_harvest_tonnes: z.number(),
    salable_harvest_tonnes: z.number(),
  }),
  workbook: z.object({
    base_sheets_count: z.number().int().positive(),
    sheets_with_ledger_count: z.number().int().positive(),
    python_exporter_legacy_sheets: z.number().int().positive(),
    note: z.string(),
  }),
  reconciliation: ReconciliationSummarySchema,
  zones: z.array(ZoneBaselineSchema).length(10),
});

export type TruthArtifact = z.infer<typeof TruthArtifactSchema>;
export type ZoneBaseline = z.infer<typeof ZoneBaselineSchema>;
export type LocalCvMetric = z.infer<typeof LocalCvMetricSchema>;
export type ReconciliationSummary = z.infer<typeof ReconciliationSummarySchema>;
export type ReconciliationCause = z.infer<typeof ReconciliationCauseSchema>;
export type CashflowBandSummary = z.infer<typeof CashflowBandSummarySchema>;
